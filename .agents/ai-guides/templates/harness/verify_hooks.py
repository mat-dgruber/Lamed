#!/usr/bin/env python3
"""verify_hooks.py [settings.json …]: prova que os hooks configurados rodam sem erro.

Por hook: (1) o settings é JSON válido e segue o schema {evento: [{matcher?, hooks: [{type, command…}]}]},
(2) a linha de comando tem sintaxe de shell válida (`sh -n`), (3) todo executável citado existe no PATH
(inclui ~/.local/bin) ou, citado por caminho (/…, ~/…, $HOME/…), existe e é executável, (4) todo script
local ou do home referenciado existe, é executável e compila in-process, e (5) não há hooks duplicados
nem chamadas síncronas legadas do Graphify em PostToolUse/AfterTool. Exit 1 em qualquer falha.
Padrão: .claude/settings.json e .gemini/settings.json. Fonte: templates/harness/verify_hooks.py — HARNESS-16.
"""
from __future__ import annotations

import io
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path


def _configure_stdio_utf8() -> None:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except (AttributeError, io.UnsupportedOperation, ValueError, OSError):
                pass


DEFAULTS = [".claude/settings.json", ".gemini/settings.json"]


def _home_dir() -> Path | None:
    home = os.environ.get("HOME")
    if home:
        return Path(home)
    try:
        return Path.home()
    except RuntimeError:
        return None


_HOME = _home_dir()
PATH = os.environ.get("PATH", "") + (os.pathsep + str(_HOME / ".local" / "bin") if _HOME else "")
KEYWORDS = {
    "if", "then", "elif", "else", "fi", "for", "while", "until", "do", "done", "case", "esac",
    "function", "return", "exit", "echo", "printf", "true", "false", "cd", "export", "set",
    "read", "local", "eval", "exec", "shift", "trap", "wait", "time", "source",
}
SCRIPT_RE = re.compile(r"[\w./~$-]+\.(?:sh|py|js)\b")
LEGACY_SYNC_GRAPHIFY_RE = re.compile(
    r'^\(jq -r [^|]*\| grep -E [^&]*&& (?:PATH=\S+ )?(?:\S*/)?graphify update \.\) \|\| true$'
    r'|^FILE=\$\(jq -r [^;]*; if echo "\$FILE" \| grep -q [\x27"]\\\.graphifyignore\$[\x27"].*graphify update \.; fi \|\| true$'
)
CUSTOM_SYNC_GRAPHIFY_RE = re.compile(r"\bgraphify\s+(?:update|extract)\b")
WORKTREE_FALLBACK_RE = re.compile(r"--git-common-dir\b")
FOR_LOOP_RE = re.compile(r"\bfor\s+\w+\s+in\s+(.+?)\s*;\s*do\b")
MODS_SCRIPT_RE = re.compile(r"(?:^|[\s\"'./])mods/[^\s\"';&|]+\.js\b")
MODS_GUARD_RE = re.compile(r"(?:\[\s*-[efr]\b|test\s+-[efr]\b|--git-common-dir\b)")


def commands(node) -> list[str]:
    if isinstance(node, dict):
        found = [node["command"]] if isinstance(node.get("command"), str) else []
        return found + [c for v in node.values() for c in commands(v)]
    if isinstance(node, list):
        return [c for v in node for c in commands(v)]
    return []


def iter_commands(node: object) -> list[tuple[str, str, str]]:
    """Retorna lista de (event, matcher_norm, command) preservando a ordem."""
    if not isinstance(node, dict):
        return []
    hooks_dict = node.get("hooks") if isinstance(node.get("hooks"), dict) else node
    if not isinstance(hooks_dict, dict):
        return []
    result: list[tuple[str, str, str]] = []
    for ev, entries in hooks_dict.items():
        if not isinstance(entries, list):
            continue
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            matcher_norm = str(entry.get("matcher") or "")
            hs = entry.get("hooks")
            if isinstance(hs, list):
                for h in hs:
                    if isinstance(h, dict) and isinstance(h.get("command"), str):
                        result.append((str(ev), matcher_norm, h["command"]))
            elif isinstance(entry.get("command"), str):
                result.append((str(ev), matcher_norm, entry["command"]))
    return result


def find_duplicate_commands(hooks_obj: object) -> list[tuple[str, str, str]]:
    """Detecta comandos idênticos registrados mais de uma vez no mesmo (event, matcher_norm)."""
    seen: set[tuple[str, str, str]] = set()
    duplicates: list[tuple[str, str, str]] = []
    seen_dups: set[tuple[str, str, str]] = set()
    for item in iter_commands(hooks_obj):
        if item in seen:
            if item not in seen_dups:
                seen_dups.add(item)
                duplicates.append(item)
        else:
            seen.add(item)
    return duplicates


def normalize(cmd: str) -> str:
    """"$VAR/x", "$VAR"/x e ${VAR}/x viram $VAR/x; $HOME vira ~ e a raiz do projeto ($ROOT, $CLAUDE_PROJECT_DIR, $GEMINI_PROJECT_DIR) vira ./."""
    cmd = re.sub(r'"(\$\{?\w+\}?)(/[^"]*)"', r"\1\2", cmd)
    cmd = re.sub(r'"(\$\{?\w+\}?)"', r"\1", cmd)
    cmd = re.sub(r"\$\{(\w+)\}", r"$\1", cmd)
    cmd = re.sub(r"\$HOME\b", "~", cmd)
    return re.sub(r"\$(ROOT|CLAUDE_PROJECT_DIR|GEMINI_PROJECT_DIR)/", "./", cmd)


def _strip_quotes(cmd: str) -> str:
    """Remove trechos entre aspas preservando o pareamento de $(... "..." ...) aninhado."""
    out: list[str] = []
    i, n = 0, len(cmd)
    stack: list[str] = []
    while i < n:
        ch = cmd[i]
        top = stack[-1] if stack else None
        if top == "sq":
            if ch == "'":
                stack.pop()
            i += 1
        elif top == "dq":
            if ch == "\\" and i + 1 < n:
                i += 2
            elif ch == '"':
                stack.pop()
                if not any(s in ("sq", "dq") for s in stack):
                    out.append(" ")
                i += 1
            elif ch == "$" and i + 1 < n and cmd[i + 1] == "(":
                stack.append("sub")
                i += 2
            else:
                i += 1
        else:
            if ch == "\\" and i + 1 < n:
                if not any(s in ("sq", "dq") for s in stack):
                    out.append(cmd[i : i + 2])
                i += 2
            elif ch == "'":
                stack.append("sq")
                i += 1
            elif ch == '"':
                stack.append("dq")
                i += 1
            elif top == "sub" and ch == "(":
                stack.append("paren")
                i += 1
            elif top in ("sub", "paren") and ch == ")":
                stack.pop()
                i += 1
            elif ch == "$" and i + 1 < n and cmd[i + 1] == "(":
                if not any(s in ("sq", "dq") for s in stack):
                    out.append(" ")
                stack.append("sub")
                i += 2
            else:
                if not any(s in ("sq", "dq") for s in stack):
                    out.append(ch)
                i += 1
    return "".join(out)


def executables(cmd: str) -> set[str]:
    """Programas invocados na linha (nome ou caminho), ignorando o que está entre aspas."""
    bare = _strip_quotes(cmd)
    names = set()
    for part in re.split(r"[|;&]+|\$\(|\(|\)|`|\n", bare):
        for word in part.split():
            if "=" in word.split("/")[0]:  # VAR=valor antes do comando
                continue
            if word == "exec":
                continue
            if word.startswith(("/", "~/")) or (re.fullmatch(r"[A-Za-z][\w.+-]*", word) and word not in KEYWORDS):
                names.add(word)
            break
    return names


def schema_errors(hooks) -> list[str]:
    """Schema dos dois harnesses: {evento: [{matcher?, hooks: [{type, command…}]}]}."""
    if not isinstance(hooks, dict):
        return ["'hooks' deve ser objeto {evento: [entradas]}"]
    errs = []
    for ev, entries in hooks.items():
        if not isinstance(entries, list):
            errs.append(f"{ev}: deve ser lista de entradas")
            continue
        for i, e in enumerate(entries):
            hs = e.get("hooks") if isinstance(e, dict) else None
            if not isinstance(hs, list) or not all(isinstance(h, dict) for h in hs):
                veio = sorted(e) if isinstance(e, dict) else type(e).__name__
                errs.append(f"{ev}[{i}]: esperado {{matcher, hooks: [{{type, command}}]}}, veio {veio}")
    return errs


def expand(p: str) -> str:
    """~ do hook é o $HOME do shell que o roda; no Windows, o expanduser do Python usaria o USERPROFILE."""
    home = os.environ.get("HOME")
    return home + p[1:] if home and (p == "~" or p.startswith("~/")) else os.path.expanduser(p)


def runnable(name: str, root: Path) -> bool:
    if "/" in name:
        return os.access(expand(name), os.X_OK)
    return bool(shutil.which(name, path=PATH)) or (root / name).exists()


def _git_common_root(root: Path) -> Path | None:
    """Resolve a raiz do repositório principal via `git rev-parse --git-common-dir`."""
    try:
        r = subprocess.run(
            ["git", "-C", str(root), "rev-parse", "--git-common-dir"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=5,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if r.returncode != 0 or not r.stdout.strip():
        return None
    common = Path(r.stdout.strip())
    if not common.is_absolute():
        common = root / common
    return common.resolve().parent


def _is_mods_gitignored(root: Path) -> bool:
    """True se mods/ está ignorado pelo Git em `root`."""
    try:
        r = subprocess.run(["git", "-C", str(root), "check-ignore", "-q", "mods/"], capture_output=True, timeout=5)
        return r.returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def warnings(cmd: str, root: Path, event: str = "", *, mods_ignored: bool | None = None) -> list[str]:
    """Avisos não-fatais para hooks válidos com risco de latência ou quebra em worktree."""
    warns: list[str] = []
    if (
        event in ("PostToolUse", "AfterTool")
        and not LEGACY_SYNC_GRAPHIFY_RE.search(cmd.strip())
        and CUSTOM_SYNC_GRAPHIFY_RE.search(cmd)
    ):
        warns.append(f"aviso: graphify síncrono customizado em {event} pode adicionar latência")
    norm_cmd = normalize(cmd)
    if (
        MODS_SCRIPT_RE.search(norm_cmd)
        and not MODS_GUARD_RE.search(cmd)
        and (_is_mods_gitignored(root) if mods_ignored is None else mods_ignored)
    ):
        warns.append(
            "aviso: hook em mods/ sem guard/fallback de worktree (--git-common-dir) e mods/ está no .gitignore — atualize via /setup-update (MODS-03)"
        )
    return warns


def check(cmd: str, root: Path, event: str = "") -> list[str]:
    errs = []
    if event in ("PostToolUse", "AfterTool") and LEGACY_SYNC_GRAPHIFY_RE.search(cmd.strip()):
        errs.append("hook síncrono legado do Graphify em PostToolUse/AfterTool (use graphify_sync.py mark)")
    # pelo stdin: no Windows, o Git Bash reparte o argv com regras próprias e quebra comando que começa com aspas
    if subprocess.run(["sh", "-n"], input=cmd.encode("utf-8"), capture_output=True).returncode:
        errs.append("sintaxe de shell inválida")
    norm_cmd = normalize(cmd)
    for name in sorted(executables(norm_cmd)):
        if not runnable(name, root):
            errs.append(f"{name}: executável ausente ou sem permissão" if "/" in name else f"{name}: não encontrado no PATH")
    uses_common_dir = bool(WORKTREE_FALLBACK_RE.search(cmd))
    common_root = _git_common_root(root) if uses_common_dir else None

    def resolve(ref: str) -> tuple[str, Path]:
        rel = re.sub(r"^(\./)+", "", ref)  # ./… (e $ROOT/…, já normalizado) parte da raiz
        path = Path(expand(rel)) if rel.startswith(("/", "~")) else root / rel
        if not path.exists() and rel.startswith(".agents/ai-guides/"):
            alt = root / rel[len(".agents/ai-guides/"):]
            if alt.exists() and (root / "skills" / "setup" / "VERSION").is_file():
                path = alt
        if not path.exists() and uses_common_dir and common_root is not None and not rel.startswith(("/", "~")):
            alt = common_root / rel
            if alt.exists():
                path = alt
        return rel, path

    # `for f in "a.py" "b.py"; do [ -f "$f" ] && exec …; done` lista caminhos ALTERNATIVOS: basta um existir
    alternatives = [
        {r for r in SCRIPT_RE.findall(m.group(1)) if not r.startswith("$")}
        for m in FOR_LOOP_RE.finditer(norm_cmd)
    ]
    for ref in sorted(set(SCRIPT_RE.findall(norm_cmd))):
        rel, path = resolve(ref)
        if rel.startswith("$"):
            continue
        if not path.exists():
            group = next((g for g in alternatives if ref in g), None)
            if group and any(resolve(other)[1].exists() for other in group if other != ref):
                continue  # outro caminho do mesmo laço existe (e é validado na própria volta)
            errs.append(f"{ref}: script referenciado ausente")
            continue
        if path.suffix == ".sh":
            r = subprocess.run(["sh", "-n", str(path)], capture_output=True, encoding="utf-8", errors="replace")
            if r.returncode:
                errs.append(f"{ref}: erro de sintaxe ({r.stderr.strip()[:60]})")
            elif not os.access(path, os.X_OK):
                errs.append(f"{ref}: sem permissão de execução")
        elif path.suffix == ".js":
            node_bin = shutil.which("node", path=PATH)
            if node_bin:
                try:
                    r = subprocess.run([node_bin, "-c", str(path)], capture_output=True, encoding="utf-8", errors="replace", env={**os.environ, "PATH": PATH})
                    if r.returncode:
                        errs.append(f"{ref}: erro de sintaxe JS ({r.stderr.strip()[:60]})")
                except FileNotFoundError:
                    node_bin = None
            if not node_bin and "mods/" not in rel and not any("node" in e for e in errs):
                errs.append(f"{ref}: node não encontrado no PATH")
        else:
            try:
                compile(path.read_text(encoding="utf-8"), str(path), "exec")
            except (SyntaxError, UnicodeDecodeError, ValueError) as exc:
                errs.append(f"{ref}: não compila ({str(exc)[-60:]})")
    return errs


def main(argv: list[str]) -> int:
    root = Path.cwd()
    paths = [Path(p) for p in (argv or DEFAULTS)]
    total = failures = 0
    mods_ignored: bool | None = None
    for path in paths:
        if not path.exists():
            if argv:
                print(f"❌ {path}: ausente")
                failures += 1
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            print(f"❌ {path}: JSON inválido ({e})")
            failures += 1
            continue
        hooks_node = data.get("hooks", data)
        cmd_tuples = iter_commands(hooks_node)
        if not cmd_tuples and isinstance(hooks_node, (dict, list)):
            cmd_tuples = [("", "", c) for c in commands(hooks_node)]
        print(f"• {path}: JSON válido, {len(cmd_tuples)} hook(s)")
        for e in schema_errors(data["hooks"]) if isinstance(data, dict) and "hooks" in data else []:
            print(f"  ❌ {e}")
            failures += 1
        for ev, matcher, dup_cmd in find_duplicate_commands(hooks_node):
            print(f"  ❌ duplicata em {ev}[{matcher or '*'}]: {dup_cmd.splitlines()[0][:80]}")
            failures += 1
        for ev, _matcher, cmd in cmd_tuples:
            total += 1
            errs = check(cmd, root, event=ev)
            failures += bool(errs)
            print(f"  {'✅' if not errs else '❌'} {cmd.splitlines()[0][:88]}")
            for e in errs:
                print(f"     ↳ {e}")
            if not errs:
                if mods_ignored is None and MODS_SCRIPT_RE.search(normalize(cmd)) and not MODS_GUARD_RE.search(cmd):
                    mods_ignored = _is_mods_gitignored(root)
                for w in warnings(cmd, root, event=ev, mods_ignored=mods_ignored):
                    print(f"     ⚠️ {w}")
    print(f"ok: {total} hook(s) executáveis" if not failures else f"❌ {failures} hook(s) com problema")
    return 1 if failures else 0


if __name__ == "__main__":
    _configure_stdio_utf8()  # Windows: pipe em cp1252 não tem ✅/⚠️/→ e o print quebraria
    sys.exit(main(sys.argv[1:]))
