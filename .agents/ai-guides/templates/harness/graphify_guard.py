#!/usr/bin/env python3
"""
graphify_guard.py — Guarda de Sessão Graphify-First (Claude Code / OpenClaude & Gemini CLI)
============================================================================================
Substitui `graphify hook-guard` binário no caminho crítico de PreToolUse / BeforeTool
por um script leve (< 15 ms em comandos comuns) que:
  1. Em comandos Bash/shell que NÃO são de busca textual, retorna exit 0 imediatamente.
  2. Quando o agente executa `graphify query|path|explain` via Bash/shell, grava o
     carimbo da sessão (`graphify-out/cache/.guard-session-<hash>.stamp`), silenciando
     lembretes futuros na mesma sessão.
  3. Ignora leituras de arquivos de documentação, configuração, testes e metadados
     (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/`, `tests/`, `.md`, `.json`, `.yaml`, etc.).
  4. Em buscas (`Grep`, `Glob`, `Bash` de busca, `search_file_content`, `grep_search`,
     `list_directory`, `glob`) ou leituras de código-fonte não isentas quando
     `graphify-out/graph.json` existe, emite um lembrete `additionalContext` UMA ÚNICA
     VEZ por sessão (TTL padrão de 1800s) e permanece silencioso nas chamadas seguintes.
  5. Com `GRAPHIFY_STRICT=1`, delega para `graphify hook-guard` se disponível ou emite
     bloqueio explícito (`permissionDecision: "deny"`).
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

EXEMPT_BASENAMES: frozenset[str] = frozenset({
    "AGENTS.md",
    "CLAUDE.md",
    "GEMINI.md",
})

EXEMPT_SEGMENTS: frozenset[str] = frozenset({
    ".agents",
    ".claude",
    ".gemini",
    "docs",
    "tests",
    "test",
    "graphify-out",
})

EXEMPT_SUFFIXES: frozenset[str] = frozenset({
    ".md",
    ".json",
    ".yaml",
    ".yml",
    ".txt",
    ".toml",
    ".ini",
    ".cfg",
    ".lock",
})

SEARCH_SHELL_RE = re.compile(r"\b(grep|egrep|fgrep|rg|ag|ack|find)\b")

GRAPHIFY_QUERY_RE = re.compile(
    r"(?:^|[;&|]\s*)(?:[A-Za-z_]\w*=\S+\s+)*(?:uv\s+run\s+|python3?\s+-m\s+)?(?:\S*/)?graphify\s+(?:query|path|explain)\b"
)

SEARCH_TOOLS: frozenset[str] = frozenset({
    "Grep",
    "Glob",
    "search_file_content",
    "grep_search",
    "list_directory",
    "glob",
})

READ_TOOLS: frozenset[str] = frozenset({
    "Read",
    "read_file",
})

SHELL_TOOLS: frozenset[str] = frozenset({
    "Bash",
    "run_shell_command",
})

REMINDER_MESSAGE = (
    '💡 [GraphifyFirst] Grafo disponível em graphify-out/graph.json. '
    'Prefira `graphify query "<termo>"` antes de buscas amplas.'
)


def format_reminder_message(graph_json: Path, from_main_checkout: bool = False) -> str:
    """Formata o lembrete GraphifyFirst, incluindo `--graph <abs>` em worktrees."""
    if not from_main_checkout:
        return REMINDER_MESSAGE
    abs_graph = str(graph_json.resolve())
    return (
        f'💡 [GraphifyFirst] Grafo disponível no checkout principal em {abs_graph}. '
        f'Prefira `graphify query "<termo>" --graph {abs_graph}` antes de buscas amplas.'
    )


def _configure_stdio_utf8(streams: tuple[object, ...] = (sys.stdout, sys.stderr)) -> None:
    """Força UTF-8 em stdout/stderr no Windows (cp1252) sem falhar em streams customizados."""
    for stream in streams:
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except (io.UnsupportedOperation, ValueError, AttributeError):
                pass


def resolve_repo_root() -> Path:
    """Resolve o diretório raiz do repositório via env vars ou git."""
    for env_key in ("CLAUDE_PROJECT_DIR", "GEMINI_PROJECT_DIR"):
        env_val = os.environ.get(env_key, "").strip()
        if env_val:
            return Path(env_val).resolve()
    try:
        res = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=3,
            check=False,
        )
        if res.returncode == 0 and res.stdout.strip():
            return Path(res.stdout.strip()).resolve()
    except (OSError, subprocess.SubprocessError):
        pass
    return Path.cwd().resolve()


def resolve_graph_root(repo_root: Path) -> tuple[Path, bool]:
    """Resolve onde mora `graphify-out/graph.json`, com fallback ao checkout principal em worktrees."""
    repo_root = repo_root.resolve()
    if (repo_root / "graphify-out" / "graph.json").is_file():
        return repo_root, False
    try:
        res = subprocess.run(
            ["git", "-C", str(repo_root), "rev-parse", "--git-common-dir"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=3,
            check=False,
        )
        if res.returncode == 0 and res.stdout.strip():
            raw_common = Path(res.stdout.strip())
            common_dir = (
                (repo_root / raw_common).resolve()
                if not raw_common.is_absolute()
                else raw_common.resolve()
            )
            main_root = common_dir.parent.resolve()
            if main_root != repo_root and (main_root / "graphify-out" / "graph.json").is_file():
                return main_root, True
    except (OSError, subprocess.SubprocessError):
        pass
    return repo_root, False


def derive_session_hash(payload: dict[str, Any], repo_root: Path) -> str:
    """Deriva um identificador de sessão/subagente determinístico (16 hex chars)."""
    session_token = ""
    agent_token = ""
    if isinstance(payload, dict):
        for key in ("session_id", "sessionId", "conversation_id"):
            val = payload.get(key)
            if isinstance(val, str) and val.strip():
                session_token = val.strip()
                break
        for key in ("agent_id", "agentId"):
            val = payload.get(key)
            if isinstance(val, str) and val.strip():
                agent_token = val.strip()
                break
    if not session_token:
        for env_key in ("CLAUDE_SESSION_ID", "GEMINI_SESSION_ID"):
            val = os.environ.get(env_key, "").strip()
            if val:
                session_token = val
                break
    if not session_token:
        session_token = str(os.getppid())
    raw = f"{repo_root.as_posix()}::{session_token}"
    if agent_token:
        raw = f"{raw}::{agent_token}"
    return hashlib.sha256(raw.encode("utf-8", errors="replace")).hexdigest()[:16]


def is_exempt_read_path(raw_path: str) -> bool:
    """Retorna True se o caminho de leitura for isento de aviso do Graphify."""
    cleaned = (raw_path or "").strip()
    if not cleaned:
        return True
    normalized = cleaned.replace("\\", "/")
    p = Path(normalized)
    if p.name in EXEMPT_BASENAMES:
        return True
    parts = [seg for seg in normalized.split("/") if seg and seg != "."]
    if any(seg in EXEMPT_SEGMENTS for seg in parts):
        return True
    if p.suffix.lower() in EXEMPT_SUFFIXES:
        return True
    return False


def is_search_shell_command(cmd: str) -> bool:
    """Identifica se um comando shell invoca utilitários de busca textual/arquivos."""
    if not cmd or not cmd.strip():
        return False
    return bool(SEARCH_SHELL_RE.search(cmd))


def is_graphify_query_command(cmd: str) -> bool:
    """Identifica se um comando shell executa consulta ao Graphify (query|path|explain)."""
    if not cmd or not cmd.strip():
        return False
    return bool(GRAPHIFY_QUERY_RE.search(cmd))


def _stamp_path(graph_dir: Path, session_hash: str) -> Path:
    return graph_dir / "cache" / f".guard-session-{session_hash}.stamp"


def touch_session_stamp(graph_dir: Path, session_hash: str) -> None:
    """Registra/atualiza atomicamente o carimbo de sessão do Graphify."""
    stamp = _stamp_path(graph_dir, session_hash)
    try:
        stamp.parent.mkdir(parents=True, exist_ok=True)
        tmp = stamp.with_suffix(f".tmp.{os.getpid()}")
        tmp.write_text(f"{time.time():.3f}\n", encoding="utf-8")
        os.replace(tmp, stamp)
    except OSError:
        pass


def try_claim_session_stamp(graph_dir: Path, session_hash: str, ttl_seconds: int = 1800) -> bool:
    """
    Retorna True na primeira ativação da sessão (ou após expiração do TTL),
    gravando o carimbo atomicamente. Retorna False se o carimbo já existir e estiver fresco.
    """
    stamp = _stamp_path(graph_dir, session_hash)
    now = time.time()
    try:
        if stamp.is_file():
            age = now - stamp.stat().st_mtime
            if age <= ttl_seconds:
                return False
    except OSError:
        pass
    touch_session_stamp(graph_dir, session_hash)
    return True


def _extract_tool_input(payload: dict[str, Any]) -> dict[str, Any]:
    for key in ("tool_input", "toolInput", "input", "args", "arguments"):
        val = payload.get(key)
        if isinstance(val, dict):
            return val
    return {}


def _extract_read_path(tool_input: dict[str, Any]) -> str:
    for key in ("file_path", "path", "filePath", "target_file"):
        val = tool_input.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


def _extract_shell_command(tool_input: dict[str, Any]) -> str:
    for key in ("command", "cmd", "script"):
        val = tool_input.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


def _handle_strict_mode(
    mode: str,
    raw_stdin: str,
    session_stamped: bool,
    reminder_message: str = REMINDER_MESSAGE,
) -> int:
    """Delega para `graphify hook-guard` ou bloqueia quando GRAPHIFY_STRICT=1."""
    if session_stamped:
        return 0
    sub_mode = "gemini" if mode == "gemini" else ("read" if mode == "claude-read" else "search")
    graphify_bin = shutil.which("graphify")
    if graphify_bin:
        try:
            res = subprocess.run(
                [graphify_bin, "hook-guard", sub_mode, "--strict"],
                input=raw_stdin,
                capture_output=True,
                encoding="utf-8",
                errors="replace",
                timeout=5,
                check=False,
            )
            if res.stdout:
                sys.stdout.write(res.stdout)
            return res.returncode
        except (OSError, subprocess.SubprocessError):
            pass

    event_name = "BeforeTool" if mode == "gemini" else "PreToolUse"
    deny_payload = {
        "hookSpecificOutput": {
            "hookEventName": event_name,
            "permissionDecision": "deny",
            "permissionDecisionReason": reminder_message,
        }
    }
    sys.stdout.write(json.dumps(deny_payload, ensure_ascii=False) + "\n")
    return 0


def main(argv: list[str] | None = None) -> int:
    _configure_stdio_utf8()
    args = argv if argv is not None else sys.argv[1:]
    mode = args[0].strip().lower() if args else "claude-search"

    raw_stdin = ""
    if not sys.stdin.isatty():
        try:
            raw_stdin = sys.stdin.read()
        except OSError:
            raw_stdin = ""

    payload: dict[str, Any] = {}
    if raw_stdin.strip():
        try:
            parsed = json.loads(raw_stdin)
            if isinstance(parsed, dict):
                payload = parsed
        except json.JSONDecodeError:
            payload = {}

    repo_root = resolve_repo_root()
    graph_root, from_main_checkout = resolve_graph_root(repo_root)
    graph_dir = graph_root / "graphify-out"
    graph_json = graph_dir / "graph.json"

    tool_name = str(payload.get("tool_name") or payload.get("toolName") or "").strip()
    tool_input = _extract_tool_input(payload)
    session_hash = derive_session_hash(payload, repo_root)

    # Determina se a chamada é comando shell, leitura ou busca
    is_shell = tool_name in SHELL_TOOLS or (not tool_name and "command" in tool_input)
    is_read = mode == "claude-read" or tool_name in READ_TOOLS or (
        not is_shell and not tool_name and any(k in tool_input for k in ("file_path", "path", "filePath"))
    )

    if is_shell:
        cmd = _extract_shell_command(tool_input)
        # Precedência obrigatória (Errata 4):
        # 1. Se NÃO é comando de busca E é `graphify query|path|explain`, carimba a sessão e sai 0
        if not is_search_shell_command(cmd) and is_graphify_query_command(cmd):
            if graph_json.is_file():
                touch_session_stamp(graph_dir, session_hash)
            return 0
        # 2. Se NÃO é comando de busca, sai imediatamente em < 15 ms sem stdout
        if not is_search_shell_command(cmd):
            return 0
    elif is_read:
        read_path = _extract_read_path(tool_input)
        if is_exempt_read_path(read_path):
            return 0
    else:
        # Ferramenta de busca (Grep, Glob, search_file_content, grep_search, list_directory, glob)
        # Se no modo gemini for outra ferramenta que não busca/leitura/shell, ignora
        if mode == "gemini" and tool_name and tool_name not in SEARCH_TOOLS:
            return 0

    if not graph_json.is_file():
        return 0

    reminder_msg = format_reminder_message(graph_json, from_main_checkout=from_main_checkout)

    if os.environ.get("GRAPHIFY_STRICT") == "1":
        stamp = _stamp_path(graph_dir, session_hash)
        stamped = stamp.is_file() and (time.time() - stamp.stat().st_mtime <= 1800)
        return _handle_strict_mode(mode, raw_stdin, stamped, reminder_message=reminder_msg)

    if try_claim_session_stamp(graph_dir, session_hash):
        event_name = "BeforeTool" if mode == "gemini" else "PreToolUse"
        out = {
            "hookSpecificOutput": {
                "hookEventName": event_name,
                "additionalContext": reminder_msg,
            }
        }
        sys.stdout.write(json.dumps(out, ensure_ascii=False) + "\n")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
