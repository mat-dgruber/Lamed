#!/usr/bin/env python3
"""merge_agent_md.py [--check] <template> <alvo>: cria ou completa AGENTS.md sem perder o conteúdo do projeto.

AGENTS.md ausente com CLAUDE.md/GEMINI.md ao lado: semeia com o primário (CLAUDE.md, senão GEMINI.md) verbatim,
as seções novas do secundário e as do template que faltam; imprime `migrado de …`.
Sem --check: alvo ausente → copia o template; alvo existente → acrescenta ao final só as seções `## `
do template que faltam, sem tocar em nada do que já existe. Imprime `criado`, `mesclado: <seções>` ou `completo`.
No texto inserido, o bloco ```bash de comandos perde as linhas `make X` cujo alvo não existe no Makefile ao lado
do alvo (sem Makefile, todas; com `include` ou regra `%`, nenhuma; os de memória que o HN3-09 cria depois contam
como existentes) e os grupos `# …` que ficarem vazios.
--check: exit 1 se faltar alguma seção `## ` do template, se alguma linha do alvo versionada em HEAD sumiu (o
conteúdo customizado do projeto foi reescrito; só o `make X` órfão do template pode sumir) ou se sobrou um `make X` do
template sem alvo no Makefile.
--migrate [--check] <stub-template> <AGENTS.md>: CLAUDE.md vira o stub (`@AGENTS.md`) e o GEMINI.md da raiz sai
(`git rm` se versionado, senão `unlink`). Recusa (exit 1, nada tocado) se faltar no AGENTS.md qualquer linha não
vazia do primário (CLAUDE.md legado, senão GEMINI.md; o título `# ` da 1ª linha não conta) ou qualquer heading `## `
do secundário — ou qualquer linha dele, se o GEMINI.md não estiver versionado e idêntico a HEAD. Imprime `migrado` ou
`completo`. Com o CLAUDE.md já stub, as seções abaixo do `@AGENTS.md` que só repetem o AGENTS.md saem (as que
têm qualquer linha exclusiva do Claude ficam inteiras). Com --check: exit 1 se o CLAUDE.md não tem a linha
`@AGENTS.md`, se alguma seção dele só repete o AGENTS.md, se o GEMINI.md ainda existe ou se falta
no AGENTS.md (ou no CLAUDE.md atual) algo do que HEAD tinha nos arquivos legados; sem git/HEAD, isso é vacuamente ok.
--audit <AGENTS.md>: audita tamanho, seções duplicadas e subseções off-stack.
--prune-off-stack <AGENTS.md>: remove seções duplicadas e subseções off-stack coalescendo intervalos sobrepostos.
Nas comparações com HEAD, `docs/adr` e `docs/adrs` são a mesma linha (a migração de ADRs do /setup reescreve isso).
Fonte: templates/harness/merge_agent_md.py — HARNESS-05 (merge) e HARNESS-06 (--migrate).
"""
from __future__ import annotations

import importlib.util
import io
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Callable

SectionBlock = tuple[int, int, str, list[str]]


def _configure_stdio_utf8() -> None:
    """Configura stdin/stdout/stderr em UTF-8 com fallback seguro em pipes cp1252."""
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except (AttributeError, io.UnsupportedOperation, ValueError, OSError):
                pass


MAKE = re.compile(r"^make ([\w.-]+)")
BLOCO = re.compile(r"(```bash\n)(.*?)(```)", re.S)
ADR = re.compile(r"\bdocs/adr\b")  # a migração de ADRs do /setup (Fase 4) troca docs/adr → docs/adrs: não é perda
FENCE_STACK = {
    "javascript": "node", "js": "node", "typescript": "node", "ts": "node", "jsx": "node", "tsx": "node",
    "java": "java", "go": "go", "golang": "go", "rust": "rust", "php": "php",
    "swift": "mobile", "kotlin": "mobile", "dart": "mobile",
}
STACK_SUBSEC = {
    "node": re.compile(r"\b(javascript|typescript|node\.?js|express|nestjs|fastify|jest|vitest)\b", re.I),
    "frontend": re.compile(r"\b(frontend|react|vue|angular|svelte)\b", re.I),
    "java": re.compile(r"\b(java\b|spring\s*boot|quarkus|junit|maven|gradle)", re.I),
    "go": re.compile(r"\b(go\b|golang|gin|echo|fiber)\b", re.I),
    "rust": re.compile(r"\b(rust|cargo|actix)\b", re.I),
    "php": re.compile(r"\b(php|laravel|symfony|pest)\b", re.I),
    "mobile": re.compile(r"\b(mobile|flutter|dart|react\s*native|swift|kotlin|android|ios)\b", re.I),
    "python": re.compile(r"\b(python|fastapi|django|flask|pytest|pydantic|sqlalchemy)\b", re.I),
    "desktop": re.compile(r"\b(desktop|electron|tauri|pyqt|pyside|tkinter|mica|appindicator)\b", re.I),
    "godot": re.compile(r"\b(godot|gdscript|anti-?cheat|jogos?|game\s+dev)\b", re.I),
    "machine-learning": re.compile(r"\b(machine\s+learning|mlops|dvc|mlflow|drift\s+estat|pytorch|tensorflow)\b", re.I),
}
OFF_STACK_AUDIT_KEYS = ("mobile", "desktop", "godot", "machine-learning")
CONTEXTO_INTEGRACAO = re.compile(
    r"\b(integra\w*|contract\w*|contrat\w*|gateway|cors|bff|proxy|webhook\w*|consum\w*|client\w*)\b",
    re.I,
)
ML_DEPS_RE = re.compile(r"\b(mlflow|torch|scikit-learn|tensorflow|transformers)\b", re.I)
ORCAMENTO_SECUNDARIO = 20_000  # teto p/ secundário inchado recuperar do git sem estourar 40k do OpenClaude
_STACKS_CACHE: dict[Path, set[str] | None] = {}
_WALK_PRUNE = {".git", ".agents", "node_modules", ".venv", "venv", "dist", "build", "graphify-out"}


def is_ai_guides_catalog_dir(pasta: Path) -> bool:
    """Detecta se `pasta` é o próprio repositório/catálogo ai-guides."""
    return (
        ((pasta / "guides" / "essentials").is_dir() and (pasta / "skills" / "setup" / "SKILL.md").is_file())
        or ((pasta / ".claude-plugin" / "marketplace.json").is_file() and (pasta / "skills" / "setup" / "VERSION").is_file())
    )


def _detect_extra_stacks(pasta: Path, max_depth: int = 3) -> set[str]:
    """Detecta godot e machine-learning até profundidade `max_depth`."""
    found: set[str] = set()
    if not pasta.is_dir():
        return found
    base_parts = len(pasta.resolve().parts)
    for root_str, dirs, files in os.walk(pasta):
        cur = Path(root_str)
        depth = len(cur.resolve().parts) - base_parts
        dirs[:] = [d for d in dirs if d not in _WALK_PRUNE and depth < max_depth]
        for fname in files:
            if fname == "project.godot":
                found.add("godot")
            elif fname == "dvc.yaml":
                found.add("machine-learning")
            elif fname == "pyproject.toml" or (fname.startswith("requirements") and fname.endswith(".txt")):
                try:
                    content = (cur / fname).read_text(encoding="utf-8", errors="replace")
                    if ML_DEPS_RE.search(content):
                        found.add("machine-learning")
                except OSError:
                    pass
    return found


def stacks_ativas(pasta: Path) -> set[str] | None:
    """Alvos detectados por `stack_detector.py` / `detect_stack.sh` + extras em `pasta`; None se nenhuma stack de código for detectada."""
    chave = pasta.resolve()
    alvos = ("python", "node", "php", "go", "rust", "java", "backend", "frontend", "api", "mobile", "desktop")
    extras = ("godot", "machine-learning")
    todos_alvos = alvos + extras

    raw_env = os.environ.get("AI_GUIDES_STACKS_JSON")
    if raw_env:
        try:
            env_data = json.loads(raw_env)
            if isinstance(env_data, dict) and env_data.get("root") == chave.as_posix():
                stacks_map = env_data.get("stacks", {})
                if isinstance(stacks_map, dict):
                    ativas_env = {a for a in todos_alvos if stacks_map.get(a)}
                    return ativas_env or None
        except Exception:
            pass

    if chave in _STACKS_CACHE:
        return _STACKS_CACHE[chave]

    sd = next(
        (
            p
            for p in (
                pasta / ".agents/ai-guides/templates/stack_detector.py",
                Path(__file__).resolve().parent.parent / "stack_detector.py",
            )
            if p.is_file()
        ),
        None,
    )
    if sd is not None:
        try:
            spec = importlib.util.spec_from_file_location("_ai_guides_stack_detector", sd)
            if spec and spec.loader:
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                stacks_map = mod.detect_all_stacks(pasta)
                ativas_sd = {a for a in todos_alvos if stacks_map.get(a)}
                res_sd = ativas_sd or None
                _STACKS_CACHE[chave] = res_sd
                return res_sd
        except Exception:
            pass

    ds = next(
        (p for p in (pasta / ".agents/ai-guides/templates/detect_stack.sh", Path(__file__).resolve().parent.parent / "detect_stack.sh") if p.exists()),
        None,
    )
    ativas: set[str] = set()
    if ds is not None:
        ativas = {
            a
            for a in alvos
            if subprocess.run(
                ["sh", str(ds), a],
                cwd=pasta,
                capture_output=True,
                encoding="utf-8",
                errors="replace",
            ).returncode == 0
        }
    ativas |= _detect_extra_stacks(pasta, max_depth=3)
    res = ativas or None
    _STACKS_CACHE[chave] = res
    return res


def _resolve_stacks(
    stacks: set[str] | Callable[[], set[str] | None] | None,
    pasta: Path | None = None,
) -> set[str] | None:
    if callable(stacks):
        return stacks()
    if stacks is not None:
        return stacks
    if pasta is not None:
        return stacks_ativas(pasta)
    return None


def _normalize_heading(heading_line: str) -> str:
    return re.sub(r"^#+\s*[^\w\s]*\s*", "", heading_line).strip().lower()


def _parse_section_blocks(lines: list[str]) -> list[SectionBlock]:
    """Extrai blocos de seções `##`, `###`, `####` ignorando cercas de código e absorvendo `---` antes de `## `."""
    headings: list[tuple[int, int, str]] = []
    in_fence = False
    fence_marker = ""
    for idx, line in enumerate(lines):
        stripped = line.lstrip()
        if stripped.startswith("```") or stripped.startswith("~~~"):
            marker = stripped[:3]
            if not in_fence:
                in_fence = True
                fence_marker = marker
            elif stripped.startswith(fence_marker):
                in_fence = False
                fence_marker = ""
            continue
        if in_fence:
            continue
        m = re.match(r"^(#{2,4})\s+(.+)", line)
        if m:
            headings.append((idx, len(m.group(1)), line.rstrip("\r\n")))

    total_lines = len(lines)

    def _effective_h2_boundary(h_idx: int) -> int:
        k = h_idx - 1
        while k >= 0 and not lines[k].strip():
            k -= 1
        if k >= 0 and lines[k].strip() == "---":
            return k
        return h_idx

    blocks: list[SectionBlock] = []
    for i, (h_idx, lvl, h_line) in enumerate(headings):
        start_idx = _effective_h2_boundary(h_idx) if lvl == 2 else h_idx
        end_idx = total_lines
        for j in range(i + 1, len(headings)):
            next_idx, next_lvl, _ = headings[j]
            if next_lvl <= lvl:
                end_idx = _effective_h2_boundary(next_idx) if next_lvl == 2 else next_idx
                break
        blocks.append((start_idx, end_idx, h_line, lines[start_idx:end_idx]))
    return blocks


def detect_duplicate_sections(text: str) -> list[SectionBlock]:
    """Detecta seções `#{2,4}` duplicadas usando chave tripla `(parent_h2, parent_h3, heading_norm)` e retorna 2ª+ ocorrências."""
    lines = text.splitlines(keepends=True)
    blocks = _parse_section_blocks(lines)
    seen: set[tuple[str | None, str | None, str]] = set()
    duplicates: list[SectionBlock] = []
    cur_h2: str | None = None
    cur_h3: str | None = None

    for block in blocks:
        _, _, h_line, _ = block
        m = re.match(r"^(#{2,4})\s+(.+)", h_line)
        if not m:
            continue
        lvl = len(m.group(1))
        norm = _normalize_heading(h_line)
        if lvl == 2:
            cur_h2 = norm
            cur_h3 = None
            key = (None, None, norm)
        elif lvl == 3:
            cur_h3 = norm
            key = (cur_h2, None, norm)
        else:
            key = (cur_h2, cur_h3, norm)
        if key in seen:
            duplicates.append(block)
        else:
            seen.add(key)
    return duplicates


def detect_off_stack_sections(text: str, stacks: set[str] | None) -> list[SectionBlock]:
    """Retorna `SectionBlock`s `#{2,4}` cuja stack não pertence a `stacks` (respeitando `CONTEXTO_INTEGRACAO`)."""
    if not stacks:
        return []
    lines = text.splitlines(keepends=True)
    blocks = _parse_section_blocks(lines)
    off_stack: list[SectionBlock] = []
    for block in blocks:
        _, _, h_line, _ = block
        m = re.match(r"^(#{2,4})\s+(.+)", h_line)
        if not m:
            continue
        titulo = m.group(2)
        if CONTEXTO_INTEGRACAO.search(titulo):
            continue
        # Verifica primeiro as stacks canônicas de subseção de domínio e demais em STACK_SUBSEC
        matched_off = any(
            STACK_SUBSEC[st].search(titulo)
            for st in OFF_STACK_AUDIT_KEYS
            if st not in stacks and st in STACK_SUBSEC
        ) or any(
            rx.search(titulo)
            for st, rx in STACK_SUBSEC.items()
            if st not in stacks and st not in ("node", "frontend", "python")
        )
        matched_active = any(
            rx.search(titulo)
            for st, rx in STACK_SUBSEC.items()
            if st in stacks
        )
        if matched_off and not matched_active:
            off_stack.append(block)
    return off_stack


def _coalesce_intervals(intervals: list[tuple[int, int]]) -> list[tuple[int, int]]:
    if not intervals:
        return []
    sorted_iv = sorted(intervals, key=lambda x: (x[0], x[1]))
    merged: list[tuple[int, int]] = [sorted_iv[0]]
    for start, end in sorted_iv[1:]:
        cur_start, cur_end = merged[-1]
        if start <= cur_end:
            merged[-1] = (cur_start, max(cur_end, end))
        else:
            merged.append((start, end))
    return merged


def audit_agent_md(alvo: Path) -> int:
    """Executa `--audit <AGENTS.md>`."""
    if not alvo.is_file():
        print(f"erro: {alvo} não encontrado", file=sys.stderr)
        return 1
    text = alvo.read_text(encoding="utf-8")
    size_bytes = len(text.encode("utf-8"))
    line_count = len(text.splitlines())
    tokens_est = max(1, round(size_bytes / 4))
    duplicates = detect_duplicate_sections(text)
    pasta = alvo.parent.resolve()
    if is_ai_guides_catalog_dir(pasta):
        off_stack: list[SectionBlock] = []
    else:
        off_stack = detect_off_stack_sections(text, stacks_ativas(pasta))

    dup_headings = [b[2] for b in duplicates]
    off_headings = [b[2] for b in off_stack]
    print(
        f"bytes={size_bytes} lines={line_count} tokens_est={tokens_est} "
        f"duplicates={len(duplicates)} off_stack={len(off_stack)}"
    )
    if size_bytes > 25_600 or duplicates:
        if size_bytes > 25_600:
            print(f"❌ ERRO: {alvo} excede 25.600 bytes ({size_bytes} B).", file=sys.stderr)
        if duplicates:
            print(f"❌ ERRO: seções duplicadas em {alvo}: {', '.join(dup_headings)}", file=sys.stderr)
        return 1
    if size_bytes > 16_384 or off_stack:
        if size_bytes > 16_384:
            print(f"⚠️ AVISO: {alvo} acima de 16.384 bytes ({size_bytes} B).")
        if off_stack:
            print(f"⚠️ AVISO: seções off-stack em {alvo}: {', '.join(off_headings)}")
    return 0


def prune_off_stack_file(alvo: Path) -> int:
    """Executa `--prune-off-stack <AGENTS.md>` coalescendo intervalos sobrepostos."""
    if not alvo.is_file():
        print(f"erro: {alvo} não encontrado", file=sys.stderr)
        return 1
    pasta = alvo.parent.resolve()
    if is_ai_guides_catalog_dir(pasta):
        print("sem podas")
        return 0
    text = alvo.read_text(encoding="utf-8")
    duplicates = detect_duplicate_sections(text)
    stacks = stacks_ativas(pasta)
    off_stack = detect_off_stack_sections(text, stacks)
    all_blocks = duplicates + off_stack
    if not all_blocks:
        print("sem podas")
        return 0

    headings_removed: list[str] = []
    for b in all_blocks:
        if b[2] not in headings_removed:
            headings_removed.append(b[2])

    intervals = _coalesce_intervals([(b[0], b[1]) for b in all_blocks])
    lines = text.splitlines(keepends=True)
    for start, end in reversed(intervals):
        del lines[start:end]

    new_text = "".join(lines)
    new_text = re.sub(r"\n{3,}", "\n\n", new_text)
    if not new_text.endswith("\n") and new_text:
        new_text += "\n"
    alvo.write_text(new_text, encoding="utf-8")
    print("podado: " + ", ".join(headings_removed))
    return 0


def eh_boilerplate_inchado(
    secundario: str | None,
    stacks: set[str] | Callable[[], set[str] | None] | None,
) -> bool:
    """Secundário ≥ 20k chars contendo ≥ 2 blocos de código de stacks ausentes no projeto."""
    if not secundario or len(secundario) < ORCAMENTO_SECUNDARIO:
        return False
    resolved = _resolve_stacks(stacks)
    if not resolved:
        return len(secundario) > ORCAMENTO_SECUNDARIO
    estranhas = {
        FENCE_STACK[m.lower()]
        for m in re.findall(r"^```\s*([a-zA-Z0-9_-]+)", secundario, re.M)
        if m.lower() in FENCE_STACK and FENCE_STACK[m.lower()] not in resolved
    }
    return len(estranhas) >= 2


def _tem_candidato_filtro_stack(texto: str) -> bool:
    """Verifica rapidamente em memória se `texto` tem blocos de linguagem ou headings `#{3,4}` de stack."""
    if not texto:
        return False
    for m in re.findall(r"^```\s*([a-zA-Z0-9_-]+)", texto, re.M):
        if m.lower() in FENCE_STACK:
            return True
    for m in re.finditer(r"^(#{3,4})\s+(.+)", texto, re.M):
        titulo = m.group(2)
        if any(rx.search(titulo) for rx in STACK_SUBSEC.values()):
            return True
    return False


def filtrar_por_stack(
    texto: str,
    stacks: set[str] | Callable[[], set[str] | None] | None,
) -> str:
    """Remove subseções (`###`/`####`) e blocos ``` de stacks ausentes no projeto."""
    if not _tem_candidato_filtro_stack(texto):
        return texto
    resolved = _resolve_stacks(stacks)
    if not resolved:
        return texto
    out, skip_lvl, cerca, skip_cerca = [], None, False, False
    for line in texto.splitlines(keepends=True):
        s = line.lstrip()
        if s.startswith("```"):
            lang = s[3:].strip().split()[0].lower() if s[3:].strip() else ""
            if not cerca:
                cerca = True
                req = FENCE_STACK.get(lang)
                if skip_lvl is not None or (req and req not in resolved):
                    skip_cerca = True
                    continue
            else:
                cerca = False
                if skip_cerca:
                    skip_cerca = False
                    continue
        if cerca:
            if not skip_cerca and skip_lvl is None:
                out.append(line)
            continue
        m = re.match(r"^(#{2,4})\s+(.+)", line)
        if m:
            lvl, titulo = len(m.group(1)), m.group(2)
            if skip_lvl is not None and lvl <= skip_lvl:
                skip_lvl = None
            if skip_lvl is None and lvl >= 3:
                estranha = any(rx.search(titulo) for st, rx in STACK_SUBSEC.items() if st not in resolved)
                nativa = any(rx.search(titulo) for st, rx in STACK_SUBSEC.items() if st in resolved)
                if estranha and not nativa and not CONTEXTO_INTEGRACAO.search(titulo):
                    skip_lvl = lvl
                    continue
        if skip_lvl is None:
            out.append(line)
    return "".join(out)


def linha(s: str) -> str:
    """Forma comparável de uma linha: sem espaço nas pontas e com `docs/adr` lido como `docs/adrs`."""
    return ADR.sub("docs/adrs", s.strip())


# ponytail: alvos que o HN3-09 (construcao-harness, sempre obrigatório) acrescenta ao Makefile depois do
# HARNESS-05/06; lista fixa — mude junto com o `do` do HN3-09
ALVOS_DO_SETUP = frozenset({"pull-memory", "push-memory", "setup-gemini-hook"})


def sections(text: str) -> dict[str, str]:
    out: dict[str, str] = {}
    cur = None
    for line in text.splitlines(keepends=True):
        if line.startswith("## "):
            cur = line.rstrip()
            out[cur] = ""
        if cur:
            out[cur] += line
    return out


def missing(template: str, target: str) -> dict[str, str]:
    have = {line.rstrip() for line in target.splitlines()}
    return {h: body for h, body in sections(template).items() if h not in have}


STUB = "@AGENTS.md"


def append(base: str, secoes: dict[str, str]) -> str:
    """`base` seguido das `secoes` (cada uma terminada em \\n), separadas por uma linha em branco; sem seções, `base`."""
    if not secoes:
        return base
    return base + ("" if base.endswith("\n") else "\n") + "\n" + "".join(b if b.endswith("\n") else b + "\n" for b in secoes.values())


def seed(pasta: Path) -> tuple[str, list[str]]:
    """AGENTS.md novo ao lado de CLAUDE.md/GEMINI.md: primário (CLAUDE.md, senão GEMINI.md) verbatim e, do
    secundário, só as seções `## ` cujo heading ainda não existe (exceto se o secundário for boilerplate
    multi-linguagem inchado e recuperável no Git). Um CLAUDE.md que já é stub não conta."""
    fontes = []
    for nome in ("CLAUDE.md", "GEMINI.md"):
        p = pasta / nome
        if p.exists():
            texto = "".join(l for l in p.read_text(encoding="utf-8").splitlines(keepends=True) if l.strip() != STUB)
            if texto.strip():
                fontes.append((nome, texto))
    if not fontes:
        return "", []
    lazy_stacks = lambda: stacks_ativas(pasta)  # noqa: E731
    texto = fontes[0][1]
    nomes = [fontes[0][0]]
    for nome, sec in fontes[1:]:
        if eh_boilerplate_inchado(sec, lazy_stacks) and recuperavel(pasta):
            continue
        sec_f = filtrar_por_stack(sec, lazy_stacks)
        texto = append(texto, missing(sec_f, texto))
        nomes.append(nome)
    return texto, nomes


def alvos_make(pasta: Path) -> set[str] | None:
    """Alvos do Makefile ao lado do alvo (sem Makefile: nenhum). None quando não dá para saber — `include` ou
    regra de padrão (`%`) — e aí nada é podado nem acusado."""
    mk = next((pasta / n for n in ("GNUmakefile", "makefile", "Makefile") if (pasta / n).exists()), None)
    if mk is None:
        return set()
    texto = mk.read_text(encoding="utf-8", errors="replace")
    if re.search(r"^-?s?include\s", texto, re.M):
        return None
    nomes = {n for regra in re.findall(r"^([^\s:=#][^:=#]*?)\s*:(?!=)", texto, re.M) for n in regra.split()}
    return None if any("%" in n for n in nomes) else nomes | ALVOS_DO_SETUP


def sem_alvo(linha: str, alvos: set[str] | None) -> bool:
    m = MAKE.match(linha)
    return bool(m) and alvos is not None and m.group(1) not in alvos


def _tem_marcador_prune_stack(text: str) -> bool:
    return (
        "### 5. Desenvolvimento Mobile" in text
        or "guides/testing/backend/README.md" in text
        or "guides/testing/frontend/README.md" in text
    )


def prune_stack(
    text: str,
    stacks: set[str] | Callable[[], set[str] | None] | None,
) -> str:
    """Ajusta o template canônico à stack real do projeto (remove seção 5 Mobile e menções Node/Frontend quando ausentes)."""
    if not _tem_marcador_prune_stack(text):
        return text
    resolved = _resolve_stacks(stacks)
    if not resolved:
        return text
    if "mobile" not in resolved:
        text = re.sub(r"\n### 5\. Desenvolvimento Mobile e Multiplataforma\n.*?(?=\n---|\n## |\Z)", "", text, flags=re.S)
    no_front = "frontend" not in resolved and "node" not in resolved
    no_back = "python" not in resolved and "backend" not in resolved
    if no_front and no_back:
        text = re.sub(
            r"\n- \*\*Suíte de Testes:\*\* Siga os padrões em `\.agents/ai-guides/guides/testing/backend/README\.md` ou `\.agents/ai-guides/guides/testing/frontend/README\.md`[^\n]*",
            "",
            text,
        )
    elif no_front:
        text = text.replace(" ou `.agents/ai-guides/guides/testing/frontend/README.md`", "")
        text = text.replace("Node/Python, browsers Playwright", "Python")
        text = text.replace("uvicorn / npm start", "uvicorn")
        text = text.replace("Ruff / Prettier", "Ruff")
    elif no_back:
        text = text.replace("`.agents/ai-guides/guides/testing/backend/README.md` ou ", "")
    return text


def prune(
    text: str,
    alvos: set[str] | None,
    stacks: set[str] | Callable[[], set[str] | None] | None = None,
) -> str:
    """No bloco ```bash, tira `make X` sem alvo e o grupo `# …` que ficar sem comando, além de podar seções fora da stack."""
    def bloco(m: re.Match) -> str:
        grupos = []
        for g in m.group(2).strip("\n").split("\n\n"):
            linhas = [line for line in g.splitlines() if not sem_alvo(line, alvos)]
            if any(not line.startswith("#") for line in linhas):
                grupos.append("\n".join(linhas))
        corpo = "\n\n".join(grupos) or "# (sem alvo no Makefile: documente aqui os comandos do projeto)"
        return m.group(1) + corpo + "\n" + m.group(3)
    return prune_stack(BLOCO.sub(bloco, text), stacks)


def lost_lines(
    alvo: Path,
    target: str,
    isentas: set[str] = frozenset(),
    stacks: set[str] | Callable[[], set[str] | None] | None = None,
) -> list[str]:
    """Linhas não vazias da versão em HEAD que não existem mais no alvo, exceto as `isentas` (comandos do template
    sem alvo no Makefile e linhas podadas por duplicata/off-stack). Sem git/sem HEAD: nada a comparar."""
    r = subprocess.run(["git", "show", f"HEAD:./{alvo.name}"], cwd=alvo.parent, capture_output=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        return []
    head_text = r.stdout
    norm = lambda line: ADR.sub("docs/adrs", line.rstrip())  # noqa: E731 — aqui a indentação conta
    have = {norm(line) for line in target.splitlines()} | {norm(line) for line in isentas}
    faltantes = [line for line in head_text.splitlines() if line.strip() and norm(line) not in have]
    if not faltantes:
        return []
    # Isenta linhas vindas de seções duplicadas ou off-stack em HEAD (poda via --prune-off-stack)
    dup_blocks = detect_duplicate_sections(head_text)
    off_blocks = detect_off_stack_sections(head_text, _resolve_stacks(stacks, alvo.parent))
    pruned_norms = {
        norm(raw_line)
        for blk in (dup_blocks + off_blocks)
        for raw_line in blk[3]
        if raw_line.strip()
    }
    return [line for line in faltantes if norm(line) not in pruned_norms]


def head(pasta: Path, nome: str) -> str | None:
    """Conteúdo de `nome` em HEAD; None sem git, sem HEAD ou arquivo não versionado."""
    r = subprocess.run(["git", "show", f"HEAD:./{nome}"], cwd=pasta, capture_output=True, encoding="utf-8", errors="replace")
    return r.stdout if r.returncode == 0 else None


def ler(p: Path) -> str | None:
    return p.read_text(encoding="utf-8") if p.exists() else None


def conjunto(texto: str | None) -> set[str]:
    return {linha(l) for l in (texto or "").splitlines()}


def atual(pasta: Path, nome: str, texto: str | None) -> str | None:
    """`texto` (árvore de trabalho) se existir e não for o stub; senão HEAD; sem HEAD, o próprio `texto`."""
    if texto is not None and STUB not in conjunto(texto):
        return texto
    h = head(pasta, nome)
    return h if h is not None else texto


def fontes(c: str | None, g: str | None) -> tuple[str | None, str | None]:
    """(primário, secundário), a mesma regra no --check e no --migrate: CLAUDE.md legado é o primário; CLAUDE.md
    stub não é conteúdo (as linhas exclusivas do Claude ficam nele) e o GEMINI.md é secundário; sem CLAUDE.md, o
    GEMINI.md é o primário."""
    if c is not None and STUB not in conjunto(c):
        return c, g
    return (None, g) if c is not None else (g, None)


def recuperavel(pasta: Path) -> bool:
    """GEMINI.md versionado e idêntico a HEAD: removê-lo não perde nada que o git não guarde."""
    git = lambda *a: subprocess.run(["git", *a], cwd=pasta, capture_output=True, encoding="utf-8", errors="replace").returncode == 0
    return git("ls-files", "--error-unmatch", "GEMINI.md") and git("diff", "--quiet", "HEAD", "--", "GEMINI.md")


def faltas(
    primario: str | None,
    secundario: str | None,
    tem: set[str],
    secundario_inteiro: bool = False,
    stacks: set[str] | Callable[[], set[str] | None] | None = None,
) -> list[str]:
    """Linhas não vazias do primário (menos o título `# ` da 1ª linha) e headings `## ` do secundário ausentes em
    `tem`; com `secundario_inteiro`, todas as linhas do secundário (sem cópia no git, nada dele pode sumir).
    Quando o secundário é recuperável no git (`not secundario_inteiro`) e for boilerplate multi-linguagem inchado,
    suas seções não são exigidas no AGENTS.md para não estourar o limite de 40k caracteres do OpenClaude."""
    presentes = tem | {STUB}

    def corpo(texto: str | None) -> list[str]:
        ls = [l.rstrip() for l in (texto or "").splitlines() if l.strip()]
        ls = ls[1:] if ls and ls[0].startswith("# ") else ls  # o AGENTS.md já tem o seu título
        return [l for l in ls if linha(l) not in presentes]

    if not secundario:
        sec = []
    elif secundario_inteiro:
        sec = corpo(secundario)
    else:
        # Gap P0-4a: se todos os headings ## do secundário já estão em `tem`, não precisa invocar stacks_ativas
        raw_sec_headings = [h for h in sections(secundario) if h not in tem]
        if not raw_sec_headings:
            sec = []
        elif eh_boilerplate_inchado(secundario, stacks):
            sec = []
        else:
            sec_f = filtrar_por_stack(secundario, stacks)
            sec = [h for h in sections(sec_f) if h not in tem]
    return corpo(primario) + sec


def poda(c: str, modelo: set[str], tem: set[str]) -> tuple[list[str], list[str]]:
    """CLAUDE.md stub → (linhas que ficam abaixo do stub, 1ª linha de cada seção que só repete o AGENTS.md).
    Seção = heading `#` até o próximo (o `#` dentro de bloco ``` não conta); o trecho antes do 1º heading também."""
    secoes, cerca = [[]], False
    for l in c.splitlines():
        if l.lstrip().startswith("```"):
            cerca = not cerca
        elif re.match(r"#+ ", l) and not cerca:
            secoes.append([])
        secoes[-1].append(l)
    fica, repetidas = [], []
    for sec in secoes:
        corpo = [l for l in sec if l.strip() and linha(l) not in modelo]
        if corpo and all(linha(l) in tem for l in corpo):
            repetidas.append(corpo[0].strip())
        elif corpo:
            fica += [l for l in sec if not (l.strip() and linha(l) in modelo)]
    return fica, repetidas


def migrate(stub_tpl: Path, agents: Path, check: bool) -> int:
    """HARNESS-06: CLAUDE.md vira stub `@AGENTS.md` e GEMINI.md da raiz sai, só se nada do primário nem nenhum
    heading do secundário (ou o secundário inteiro, se o git não o guarda) faltar no AGENTS.md."""
    pasta, claude, gemini = agents.parent, agents.parent / "CLAUDE.md", agents.parent / "GEMINI.md"
    c, g, a = ler(claude), ler(gemini), ler(agents)
    tem = conjunto(a) | conjunto(ler(stub_tpl))  # o stub nunca conta como conteúdo do primário perdido
    inteiro = g is not None and not recuperavel(pasta)
    lazy_stacks = lambda: stacks_ativas(pasta)  # noqa: E731 — Gap P0-4a: lazy evaluation
    stub = c is not None and STUB in conjunto(c)
    fica, repetidas = poda(c, conjunto(ler(stub_tpl)) | {STUB}, tem) if stub else ([], [])
    if check:
        prim, sec = fontes(atual(pasta, "CLAUDE.md", c), g if g is not None else head(pasta, "GEMINI.md"))
        erros = ([] if stub else ["CLAUDE.md sem a linha @AGENTS.md"]) \
            + (["GEMINI.md ainda existe na raiz"] if g is not None else []) \
            + [f"CLAUDE.md repete o AGENTS.md abaixo do @AGENTS.md: {x} (rode o --migrate)" for x in repetidas] \
            + [f"falta no AGENTS.md: {x}" for x in faltas(prim, sec, tem | (conjunto(c) if stub else set()), inteiro, lazy_stacks)]
        for e in erros:
            print(e, file=sys.stderr)
        return 1 if erros else 0
    if stub and g is None and not repetidas:
        print("completo")
        return 0
    if a is None:
        print("recusado: AGENTS.md ausente (rode a HARNESS-05 antes)", file=sys.stderr)
        return 1
    falta = faltas(*fontes(c, g), tem, inteiro, lazy_stacks)
    if falta:
        for x in falta:
            print(f"recusado, falta no AGENTS.md: {x}", file=sys.stderr)
        return 1
    if not stub or repetidas:  # stub já presente: preserva as seções exclusivas do Claude abaixo dele
        resto = "\n".join(fica).strip("\n")
        claude.write_text(stub_tpl.read_text(encoding="utf-8") + (f"\n{resto}\n" if resto else ""), encoding="utf-8")
    if g is not None:
        versionado = subprocess.run(["git", "ls-files", "--error-unmatch", "GEMINI.md"], cwd=pasta, capture_output=True, encoding="utf-8", errors="replace").returncode == 0
        if versionado:
            r = subprocess.run(["git", "rm", "-q", "-f", "GEMINI.md"], cwd=pasta, capture_output=True, encoding="utf-8", errors="replace")
            if r.returncode:
                print(f"erro: git rm GEMINI.md falhou: {r.stderr.strip()}", file=sys.stderr)
                return 1
        else:
            gemini.unlink()
    print("migrado")
    return 0


def main(argv: list[str]) -> int:
    if "--audit" in argv:
        args = [a for a in argv if a != "--audit"]
        if len(args) != 1:
            print(__doc__, file=sys.stderr)
            return 2
        return audit_agent_md(Path(args[0]))
    if "--prune-off-stack" in argv:
        args = [a for a in argv if a != "--prune-off-stack"]
        if len(args) != 1:
            print(__doc__, file=sys.stderr)
            return 2
        return prune_off_stack_file(Path(args[0]))

    check = "--check" in argv
    if "--migrate" in argv:
        args = [a for a in argv if a not in ("--check", "--migrate")]
        if len(args) != 2:
            print(__doc__, file=sys.stderr)
            return 2
        return migrate(Path(args[0]), Path(args[1]), check)
    args = [a for a in argv if a != "--check"]
    if len(args) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    raw, alvo = Path(args[0]).read_text(encoding="utf-8"), Path(args[1])
    alvos = alvos_make(alvo.parent)
    lazy_stacks = lambda: stacks_ativas(alvo.parent)  # noqa: E731 — Gap P0-4a: lazy evaluation
    target = alvo.read_text(encoding="utf-8") if alvo.exists() else None

    if check:
        if target is None:
            print(f"{alvo}: ausente", file=sys.stderr)
            return 1
        # Gap P0-4a: se todas as seções ## brutas do template já estão presentes no target,
        # não precisa chamar stacks_ativas(alvo.parent) para podar o template.
        falta_bruta = missing(raw, target)
        template = prune(raw, alvos, lazy_stacks) if falta_bruta else raw
        falta = missing(template, target) if falta_bruta else {}
        orfas_do_template = {line for line in raw.splitlines() if sem_alvo(line, alvos)}
        perdidas = lost_lines(alvo, target, orfas_do_template, lazy_stacks)
        orfas = [line for line in target.splitlines() if line in orfas_do_template]
        for h in falta:
            print(f"{alvo}: falta a seção {h}", file=sys.stderr)
        for line in perdidas:
            print(f"{alvo}: linha do projeto removida (restaure de git show HEAD:{alvo.name}): {line}", file=sys.stderr)
        for line in orfas:
            print(f"{alvo}: comando do template sem alvo no Makefile (apague a linha): {line}", file=sys.stderr)
        return 1 if falta or perdidas or orfas else 0

    template = prune(raw, alvos, lazy_stacks)
    if target is None:
        semente, fontes_nomes = seed(alvo.parent) if alvo.name == "AGENTS.md" else ("", [])
        if not fontes_nomes:
            alvo.write_text(template, encoding="utf-8")
            print("criado")
            return 0
        alvo.write_text(append(semente, missing(template, semente)), encoding="utf-8")
        print("migrado de " + ", ".join(fontes_nomes))
        return 0
    falta = missing(template, target)
    if not falta:
        print("completo")
        return 0
    alvo.write_text(append(target, falta), encoding="utf-8")
    print("mesclado: " + ", ".join(falta))
    return 0


if __name__ == "__main__":
    _configure_stdio_utf8()
    sys.exit(main(sys.argv[1:]))
