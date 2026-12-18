#!/usr/bin/env python3
"""Parser, validador, arquivador e gerador de próximo ID para BACKLOG.md e BACKLOG-DONE.md (stdlib).

Compatível com o `python3` do sistema (sem sintaxe PEP 604 nem dependências externas).
"""

import argparse
import datetime
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ITEM_RE = re.compile(
    r"^- \[( |~|x|X|-)\] (BL-\d{3,}) · (P[0-3]) · (\d{4}-\d{2}-\d{2}) · "
    r"(@[A-Za-z0-9_.-]+) · origem: (.+?) — (.+)$"
)
SUB_BULLET_RE = re.compile(r"^  - ([A-Za-z0-9_-]+):\s*(.*)$")
SECTION_RE = re.compile(r"^##\s+(.+?)\s*$")
ARCHIVE_NAME_RE = re.compile(r"^(\d{4}-Q[1-4])$")

DONE_FILENAME = "BACKLOG-DONE.md"
ARCHIVE_AGE_DAYS = 90
ARCHIVE_SECTION = "arquivo"
DONE_PREAMBLE = (
    "# Backlog concluído\n",
    "> Append-only: gerado por `backlog_tool.py archive`. Não editar à mão.\n",
    "\n",
)

KNOWN_SECTIONS = (
    "Pendências",
    "Implementações futuras",
    "Problemas / Bugs",
    "Dívida técnica",
    "Concluído",
)
KNOWN_SECTION_SET = set(KNOWN_SECTIONS)
KNOWN_META_KEYS = set(("ref", "sev", "decisao", "revisar", "esforco", "concluido"))
VALID_SEV = set(("SEV1", "SEV2", "SEV3", "SEV4"))
VALID_ESFORCO = set(("P", "M", "G"))
CLOSED_STATES = set(("x", "-"))
OPEN_STATES = set((" ", "~"))


def _parse_iso_date(value):
    try:
        return datetime.date.fromisoformat(value)
    except ValueError:
        return None


def _diag(message, line=None, path=None, code=None):
    return {
        "message": message,
        "line": line,
        "path": str(path) if path is not None else None,
        "code": code,
    }


def _numbering_warnings(items, path):
    nums = sorted(int(item["id"].split("-", 1)[1]) for item in items)
    found = []
    for prev_n, curr_n in zip(nums, nums[1:]):
        if curr_n > prev_n + 1:
            missing_id = "BL-%03d" % (prev_n + 1)
            found.append(
                _diag(
                    "Salto na numeração de IDs detectado (ausente: %s entre BL-%03d e BL-%03d)."
                    % (missing_id, prev_n, curr_n),
                    line=None,
                    path=path,
                )
            )
    return found


def parse_backlog(text, *, today=None, path=None, archive=False, numbering=True):
    """Parseia BACKLOG.md (ou, com archive=True, BACKLOG-DONE.md) retornando items, errors e warnings."""
    if today is None:
        today = datetime.date.today()

    items = []
    errors = []
    warnings = []
    seen_ids = {}
    current_section = None
    current_item = None
    in_html_comment = False
    path_str = str(path) if path is not None else None

    for lineno, raw_line in enumerate(text.splitlines(), start=1):
        stripped = raw_line.strip()

        if in_html_comment:
            if "-->" in stripped:
                in_html_comment = False
            continue
        if stripped.startswith("<!--"):
            if "-->" not in stripped[4:]:
                in_html_comment = True
            current_item = None
            continue

        sec_match = SECTION_RE.match(raw_line)
        if sec_match:
            sec_name = sec_match.group(1).strip()
            archive_match = ARCHIVE_NAME_RE.match(sec_name) if archive else None
            if archive_match:
                current_section = ARCHIVE_SECTION
            else:
                current_section = sec_name if sec_name in KNOWN_SECTION_SET else None
            current_item = None
            continue

        if current_section is None:
            current_item = None
            continue

        if raw_line.startswith("- ["):
            current_item = None
            m = ITEM_RE.match(raw_line)
            if not m:
                errors.append(
                    _diag(
                        "Linha de item malformada (não corresponde ao formato canônico BL-NNN).",
                        line=lineno,
                        path=path_str,
                        code="formato",
                    )
                )
                continue

            raw_status, item_id, priority, date_str, owner, origin, title = m.groups()
            status = "x" if raw_status == "X" else raw_status

            if item_id in seen_ids:
                errors.append(
                    _diag(
                        "ID duplicado %s (já definido na linha %d)." % (item_id, seen_ids[item_id]),
                        line=lineno,
                        path=path_str,
                        code="duplicado",
                    )
                )
                continue

            seen_ids[item_id] = lineno

            if _parse_iso_date(date_str) is None:
                errors.append(
                    _diag(
                        "Data inválida '%s' no item %s." % (date_str, item_id),
                        line=lineno,
                        path=path_str,
                    )
                )

            if archive:
                if status in OPEN_STATES:
                    errors.append(
                        _diag(
                            "Item aberto %s não pode ficar em %s." % (item_id, DONE_FILENAME),
                            line=lineno,
                            path=path_str,
                        )
                    )
            elif current_section == "Concluído" and status in OPEN_STATES:
                errors.append(
                    _diag(
                        "Item aberto %s não pode ficar na seção 'Concluído'." % item_id,
                        line=lineno,
                        path=path_str,
                    )
                )
            elif current_section != "Concluído" and status in CLOSED_STATES:
                errors.append(
                    _diag(
                        "Item fechado %s deve ficar na seção 'Concluído' (encontrado em '%s')."
                        % (item_id, current_section),
                        line=lineno,
                        path=path_str,
                    )
                )

            item = {
                "id": item_id,
                "status": status,
                "priority": priority,
                "date": date_str,
                "owner": owner,
                "origin": origin.strip(),
                "title": title.strip(),
                "section": current_section,
                "metadata": {},
                "line": lineno,
            }
            items.append(item)
            current_item = item
            continue

        if current_item is not None:
            sub_m = SUB_BULLET_RE.match(raw_line)
            if sub_m:
                key, val = sub_m.group(1).strip(), sub_m.group(2).strip()
                if key in KNOWN_META_KEYS:
                    current_item["metadata"][key] = val
                continue
            if stripped:
                current_item = None

    # Validações de metadados por item
    for item in items:
        meta = item["metadata"]
        item_id = item["id"]
        lineno = item["line"]

        if "sev" in meta:
            if item["section"] != "Problemas / Bugs" and item["status"] not in CLOSED_STATES:
                errors.append(
                    _diag(
                        "Metadado 'sev' no item %s só é permitido na seção 'Problemas / Bugs'." % item_id,
                        line=lineno,
                        path=path_str,
                    )
                )
            elif meta["sev"] not in VALID_SEV:
                errors.append(
                    _diag(
                        "Severidade inválida '%s' no item %s (esperado SEV1–SEV4)." % (meta["sev"], item_id),
                        line=lineno,
                        path=path_str,
                    )
                )

        if "esforco" in meta and meta["esforco"] not in VALID_ESFORCO:
            errors.append(
                _diag(
                    "Esforço inválido '%s' no item %s (esperado P, M ou G)." % (meta["esforco"], item_id),
                    line=lineno,
                    path=path_str,
                )
            )

        if item["status"] in CLOSED_STATES:
            concl = meta.get("concluido")
            if not concl:
                errors.append(
                    _diag(
                        "Item fechado %s exige metadado 'concluido: AAAA-MM-DD'." % item_id,
                        line=lineno,
                        path=path_str,
                    )
                )
            elif _parse_iso_date(concl) is None:
                errors.append(
                    _diag(
                        "Data 'concluido' inválida '%s' no item %s." % (concl, item_id),
                        line=lineno,
                        path=path_str,
                    )
                )
        elif "concluido" in meta and _parse_iso_date(meta["concluido"]) is None:
            errors.append(
                _diag(
                    "Data 'concluido' inválida '%s' no item %s." % (meta["concluido"], item_id),
                    line=lineno,
                    path=path_str,
                )
            )

        if "revisar" in meta:
            rev_date = _parse_iso_date(meta["revisar"])
            if rev_date is None:
                errors.append(
                    _diag(
                        "Data 'revisar' inválida '%s' no item %s." % (meta["revisar"], item_id),
                        line=lineno,
                        path=path_str,
                    )
                )
            elif item["status"] in OPEN_STATES and rev_date < today:
                warnings.append(
                    _diag(
                        "Item %s está com data 'revisar' vencida (%s)." % (item_id, meta["revisar"]),
                        line=lineno,
                        path=path_str,
                    )
                )

    if numbering:
        warnings.extend(_numbering_warnings(items, path_str))

    return {
        "items": items,
        "errors": errors,
        "warnings": warnings,
    }


def _read_git_base_file(path, base_ref):
    """Lê a versão do arquivo em `base_ref` via `git show`. Retorna None se ausente na base."""
    if str(base_ref).startswith("-"):
        raise ValueError("Referência --base inválida: '%s'." % base_ref)
    resolved = pathlib.Path(path).resolve()
    parent_dir = resolved.parent
    # Mensagens do git em inglês: a detecção de 'arquivo ausente na base' compara texto.
    git_env = dict(os.environ, LC_ALL="C", GIT_TERMINAL_PROMPT="0")

    top_proc = subprocess.run(
        ["git", "rev-parse", "--show-toplevel"],
        cwd=str(parent_dir),
        env=git_env,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
        timeout=15,
        check=False,
    )
    if top_proc.returncode != 0:
        raise RuntimeError("Falha ao localizar raiz git para --base: %s" % top_proc.stderr.strip())

    repo_root = pathlib.Path(top_proc.stdout.strip()).resolve()
    rel_posix = resolved.relative_to(repo_root).as_posix()

    show_proc = subprocess.run(
        ["git", "show", "%s:%s" % (base_ref, rel_posix)],
        cwd=str(repo_root),
        env=git_env,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
        timeout=15,
        check=False,
    )
    if show_proc.returncode != 0:
        err_lower = show_proc.stderr.lower()
        if (
            "does not exist" in err_lower
            or "exists on disk, but not in" in err_lower
            or "path" in err_lower and "not in" in err_lower
        ):
            return None
        raise RuntimeError("Falha ao ler '%s:%s': %s" % (base_ref, rel_posix, show_proc.stderr.strip()))

    return show_proc.stdout


def _base_items(backlog_path, base_ref, today):
    """Itens de BACKLOG.md e BACKLOG-DONE.md na base. Retorna None se nenhum dos dois existe lá."""
    done_path = backlog_path.with_name(DONE_FILENAME)
    main_text = _read_git_base_file(backlog_path, base_ref)
    done_text = _read_git_base_file(done_path, base_ref)
    if main_text is None and done_text is None:
        return None
    items = []
    if main_text is not None:
        items.extend(parse_backlog(main_text, today=today, path=backlog_path, numbering=False)["items"])
    if done_text is not None:
        items.extend(
            parse_backlog(done_text, today=today, path=done_path, archive=True, numbering=False)["items"]
        )
    return items


def check_backlog(path, *, base_ref=None, today=None):
    """Valida BACKLOG.md e o BACKLOG-DONE.md irmão (opcionalmente comparando com base_ref)."""
    backlog_path = pathlib.Path(path)
    done_path = backlog_path.with_name(DONE_FILENAME)
    main = parse_backlog(
        backlog_path.read_text(encoding="utf-8-sig"), today=today, path=backlog_path, numbering=False
    )
    done_text = done_path.read_text(encoding="utf-8-sig") if done_path.is_file() else ""
    done = parse_backlog(done_text, today=today, path=done_path, archive=True, numbering=False)

    errors = list(main["errors"]) + list(done["errors"])
    warnings = list(main["warnings"]) + list(done["warnings"])

    main_ids = set(item["id"] for item in main["items"])
    for item in done["items"]:
        if item["id"] in main_ids:
            errors.append(
                _diag(
                    "ID %s aparece em BACKLOG.md e em %s (rode 'archive --apply' para reparar)."
                    % (item["id"], DONE_FILENAME),
                    line=item["line"],
                    path=str(done_path),
                )
            )

    all_items = main["items"] + done["items"]
    warnings.extend(_numbering_warnings(all_items, str(backlog_path)))

    if base_ref:
        base_items = _base_items(backlog_path, base_ref, today)
        if base_items is not None:
            head_by_id = dict((item["id"], item) for item in all_items)
            for base_item in base_items:
                bid = base_item["id"]
                if bid not in head_by_id:
                    errors.append(
                        _diag(
                            "ID %s presente na base '%s' foi removido em HEAD." % (bid, base_ref),
                            line=None,
                            path=str(backlog_path),
                        )
                    )
                elif head_by_id[bid]["title"] != base_item["title"]:
                    errors.append(
                        _diag(
                            "Colisão de ID %s: título diverge da base '%s' ('%s' vs '%s')."
                            % (bid, base_ref, base_item["title"], head_by_id[bid]["title"]),
                            line=head_by_id[bid]["line"],
                            path=str(backlog_path),
                        )
                    )

    return errors, warnings


def next_id(paths):
    """Calcula o próximo ID sequencial (mínimo BL-001) a partir dos arquivos informados."""
    max_num = 0
    for raw_path in paths:
        p = pathlib.Path(raw_path)
        if not p.is_file():
            continue
        text = p.read_text(encoding="utf-8-sig")
        parsed = parse_backlog(text, path=p, archive=p.name == DONE_FILENAME, numbering=False)
        for item in parsed["items"]:
            num = int(item["id"].split("-", 1)[1])
            if num > max_num:
                max_num = num
    return "BL-%03d" % (max_num + 1)


def _read_raw(path):
    """Lê preservando quebras de linha originais (CRLF) para a edição por faixas."""
    with pathlib.Path(path).open(encoding="utf-8-sig", newline="") as fh:
        return fh.read()


def _write_atomic(path, text):
    """Grava via temporário exclusivo no mesmo diretório, preservando o modo e sem deixar sobras."""
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".%s." % path.name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
            fh.write(text)
            fh.flush()
            os.fsync(fh.fileno())
        if path.exists():
            shutil.copymode(str(path), tmp)
        else:
            os.chmod(tmp, 0o666 & ~_current_umask())
        os.replace(tmp, str(path))
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def _current_umask():
    mask = os.umask(0)
    os.umask(mask)
    return mask


def _item_fingerprints(items):
    """Conteúdo de cada item (sem seção/linha) para provar que o arquivamento não perde metadados."""
    return dict(
        (
            item["id"],
            (
                item["status"],
                item["priority"],
                str(item["date"]),
                item["owner"],
                item["origin"],
                item["title"],
                tuple(sorted(item["metadata"].items())),
            ),
        )
        for item in items
    )


def _quarter_label(day):
    return "%d-Q%d" % (day.year, (day.month - 1) // 3 + 1)


def _item_block_end(lines, start):
    """Fim do bloco do item pela mesma regra do parser: sub-bullets seguem o item mesmo após linhas em branco."""
    end = start + 1
    idx = start + 1
    while idx < len(lines):
        line = lines[idx].rstrip("\r\n")
        if not line.strip():
            idx += 1
            continue
        contiguous = idx == end and line.startswith("  ")
        if not (contiguous or SUB_BULLET_RE.match(line)):
            break
        idx += 1
        end = idx
    return end


def _append_to_quarter(lines, quarter, block, nl="\n"):
    for idx, line in enumerate(lines):
        sec_match = SECTION_RE.match(line.rstrip("\r\n"))
        if sec_match and sec_match.group(1).strip() == quarter:
            end = idx + 1
            while end < len(lines) and not lines[end].startswith("## "):
                end += 1
            pos = end
            while pos > idx + 1 and not lines[pos - 1].strip():
                pos -= 1
            if not lines[pos - 1].endswith("\n"):
                lines[pos - 1] += nl
            lines[pos:pos] = block
            return lines
    # Seção nova entra antes do primeiro trimestre posterior, mantendo a ordem cronológica.
    pos = len(lines)
    for idx, line in enumerate(lines):
        q_match = ARCHIVE_NAME_RE.match(line[3:].strip()) if line.startswith("## ") else None
        if q_match and q_match.group(1) > quarter:
            pos = idx
            break
    head, tail = lines[:pos], lines[pos:]
    if head and not head[-1].endswith("\n"):
        head[-1] += nl
    if head and head[-1].strip():
        head.append(nl)
    head.append("## %s%s" % (quarter, nl))
    head.extend(block)
    if tail:
        head.append(nl)
    return head + tail


def _drop_with_separator(lines, drop):
    extra = set()
    for idx in sorted(drop):
        if idx == 0 or idx - 1 in drop:
            continue
        run_end = idx
        while run_end in drop:
            run_end += 1
        if run_end < len(lines) and not lines[idx - 1].strip() and not lines[run_end].strip():
            extra.add(run_end)
    return drop | extra


def archive_backlog(path, *, older_than=ARCHIVE_AGE_DAYS, today=None, apply=False):
    """Move itens fechados há mais de `older_than` dias para BACKLOG-DONE.md. Retorna (código, linhas)."""
    if today is None:
        today = datetime.date.today()
    main_path = pathlib.Path(path)
    done_path = main_path.with_name(DONE_FILENAME)
    main_text = _read_raw(main_path)
    done_text = _read_raw(done_path) if done_path.is_file() else ""

    main = parse_backlog(main_text, today=today, path=main_path)
    done = parse_backlog(done_text, today=today, path=done_path, archive=True)
    parse_errors = main["errors"] + done["errors"]
    if parse_errors:
        out = [_format_diag("error", err, "plain") for err in parse_errors]
        return 1, out + ["Corrija os erros com 'check' antes de arquivar."]

    done_ids = set(item["id"] for item in done["items"])
    before = _item_fingerprints(main["items"] + done["items"])
    nl = "\r\n" if "\r\n" in (done_text or main_text) else "\n"
    main_lines = main_text.splitlines(keepends=True)
    done_lines = done_text.splitlines(keepends=True) or [line.replace("\n", nl) for line in DONE_PREAMBLE]

    drop = set()
    blocks = {}
    plan = []
    for item in main["items"]:
        if item["status"] not in CLOSED_STATES:
            continue
        concl = _parse_iso_date(item["metadata"]["concluido"])
        if (today - concl).days <= older_than:
            continue
        start = item["line"] - 1
        end = _item_block_end(main_lines, start)
        drop.update(range(start, end))
        quarter = _quarter_label(concl)
        plan.append("  %s → %s § %s" % (item["id"], DONE_FILENAME, quarter))
        if item["id"] in done_ids:
            continue
        # _item_block_end termina na última linha com conteúdo: brancos internos seguem intactos.
        block = main_lines[start:end]
        if not block[-1].endswith("\n"):
            block[-1] += nl
        blocks.setdefault(quarter, []).extend(block)

    if not plan:
        return 0, ["Nada a arquivar: nenhum item fechado há mais de %d dias." % older_than]

    drop = _drop_with_separator(main_lines, drop)
    new_main_text = "".join(line for idx, line in enumerate(main_lines) if idx not in drop)
    new_done_lines = done_lines
    for quarter in sorted(blocks):
        new_done_lines = _append_to_quarter(new_done_lines, quarter, blocks[quarter], nl)
    new_done_text = "".join(new_done_lines) if blocks else done_text

    after_main = parse_backlog(new_main_text, today=today, path=main_path)
    after_done = parse_backlog(new_done_text, today=today, path=done_path, archive=True)
    after_items = after_main["items"] + after_done["items"]
    after_ids = [item["id"] for item in after_items]
    if (
        after_main["errors"]
        or after_done["errors"]
        or len(after_ids) != len(set(after_ids))
        or _item_fingerprints(after_items) != before
    ):
        return 1, ["Pós-condição violada: itens não conservados ou arquivo resultante inválido. Nada foi escrito."]

    out = ["Plano de arquivamento (%d item(ns)):" % len(plan)] + plan
    if not apply:
        return 0, out + ["Simulação: nenhum arquivo foi escrito. Use --apply para aplicar."]

    if blocks:
        done_existed = done_path.is_file()
        _write_atomic(done_path, new_done_text)
        try:
            _write_atomic(main_path, new_main_text)
        except BaseException:
            if done_existed:
                _write_atomic(done_path, done_text)
            else:
                done_path.unlink()
            raise
    else:
        _write_atomic(main_path, new_main_text)
    return 0, out + ["Aplicado."]


def escape_github_data(text):
    return str(text).replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def escape_github_property(text):
    return (
        escape_github_data(text)
        .replace(":", "%3A")
        .replace(",", "%2C")
    )


def _format_diag(level, diag, fmt):
    if fmt == "github":
        props = []
        if diag.get("path"):
            props.append("file=%s" % escape_github_property(diag["path"]))
        if diag.get("line") is not None:
            props.append("line=%d" % diag["line"])
        props.append("title=%s" % escape_github_property("BACKLOG %s" % level))
        return "::%s %s::%s" % (level, ",".join(props), escape_github_data(diag["message"]))

    loc = diag.get("path") or "BACKLOG.md"
    if diag.get("line") is not None:
        loc = "%s:%d" % (loc, diag["line"])
    return "[%s] %s: %s" % (level.upper(), loc, diag["message"])


def _parse_today_arg(raw):
    if raw is None:
        return datetime.date.today()
    return _parse_iso_date(raw)


def build_parser():
    parser = argparse.ArgumentParser(
        prog="backlog_tool.py",
        description="Validador, arquivador e gerador de IDs para BACKLOG.md.",
    )
    sub = parser.add_subparsers(dest="command")

    p_check = sub.add_parser("check", help="Valida o formato e regras de BACKLOG.md e BACKLOG-DONE.md.")
    p_check.add_argument("--base", dest="base_ref", default=None, help="Referência git base para detectar colisões/remoções.")
    p_check.add_argument("--format", dest="fmt", choices=("plain", "github"), default="plain")
    p_check.add_argument("--today", dest="today", default=None, help="Data de referência AAAA-MM-DD.")
    p_check.add_argument("path", nargs="?", default="BACKLOG.md", help="Caminho para BACKLOG.md.")

    p_next = sub.add_parser("next-id", help="Imprime o próximo ID disponível (BL-NNN).")
    p_next.add_argument("paths", nargs="*", help="Arquivos de backlog (padrão: BACKLOG.md e BACKLOG-DONE.md).")

    p_arch = sub.add_parser("archive", help="Move itens fechados antigos para BACKLOG-DONE.md.")
    p_arch.add_argument("--older-than", dest="older_than", type=int, default=ARCHIVE_AGE_DAYS, help="Idade mínima em dias (padrão: 90).")
    p_arch.add_argument("--apply", action="store_true", help="Escreve os arquivos (sem a flag, só mostra o plano).")
    p_arch.add_argument("--today", dest="today", default=None, help="Data de referência AAAA-MM-DD.")
    p_arch.add_argument("path", nargs="?", default="BACKLOG.md", help="Caminho para BACKLOG.md.")

    return parser


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)

    if not args.command:
        parser.print_help(sys.stderr)
        return 2

    try:
        if args.command == "check":
            today = _parse_today_arg(args.today)
            if today is None:
                sys.stderr.write("Data inválida em --today: %s\n" % args.today)
                return 2
            errors, warnings = check_backlog(args.path, base_ref=args.base_ref, today=today)
            for err in errors:
                sys.stdout.write(_format_diag("error", err, args.fmt) + "\n")
            for warn in warnings:
                sys.stdout.write(_format_diag("warning", warn, args.fmt) + "\n")
            return 1 if errors else 0

        if args.command == "next-id":
            paths = args.paths if args.paths else ["BACKLOG.md", DONE_FILENAME]
            sys.stdout.write(next_id(paths) + "\n")
            return 0

        if args.command == "archive":
            today = _parse_today_arg(args.today)
            if today is None:
                sys.stderr.write("Data inválida em --today: %s\n" % args.today)
                return 2
            if args.older_than < 0:
                sys.stderr.write("--older-than não pode ser negativo.\n")
                return 2
            code, lines = archive_backlog(
                args.path, older_than=args.older_than, today=today, apply=args.apply
            )
            for line in lines:
                sys.stdout.write(line + "\n")
            return code
    except Exception as exc:
        sys.stderr.write("Erro operacional: %s\n" % exc)
        return 2

    return 2


if __name__ == "__main__":
    sys.exit(main())
