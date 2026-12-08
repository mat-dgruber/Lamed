#!/usr/bin/env python3
"""Adaptador de hooks do Antigravity -> scripts do harness (formato Claude Code).

Uso: agy_adapter.py <agy_event> <comando...> [<args...>]

- Lê o JSON do stdin no formato do Antigravity
  ({hookEventName, sessionId, cwd, toolCall:{name,args}}).
- Converte para o payload esperado pelos scripts do harness
  ({tool_name, tool_input, session_id, cwd}) e repassa no stdin.
- Exporta CLAUDE_PROJECT_DIR/ANTIGRAVITY_WORKSPACE = cwd para os comandos herdados.
- Converte a saída/exit do script para o schema de decision do Antigravity:
    PreToolUse  -> {"decision":"allow"|"deny","reason":...}  (exit 2 do script = deny)
    PostToolUse -> {"reason":<stdout>} | {}
    Stop        -> {"decision":"continue","reason":<stdout>}
    SessionStart/PreInvocation -> {"additionalContext":<stdout>} | {}
- Fail-open: script ausente ou erro -> {} (nunca bloqueia a sessão).

ponytail: adaptador único de conversão; acrescente mapeamento aqui, não em hook.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from typing import Any

# tool name Antigravity -> tool name Claude Code (compatível com graphify_guard/mods)
TOOL_MAP = {
    "run_command": "Bash",
    "run_shell_command": "Bash",
    "write_file": "Write",
    "edit_file": "Edit",
    "replace": "Edit",
}
# chaves de comando no args do Antigravity -> tool_input.command
CMD_KEYS = ("CommandLine", "commandLine", "command", "cmd", "script", "args")
# chaves de arquivo no args do Antigravity -> tool_input.file_path
PATH_KEYS = ("Path", "path", "filePath", "AbsolutePath", "file_path")
# evento Antigravity -> evento Claude Code equivalente (payload interno dos scripts)
EVENT_MAP = {"PreInvocation": "UserPromptSubmit", "PostInvocation": "PostToolUse"}


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        return 0
    event = argv[0]
    cmd = argv[1:]
    if not cmd:
        return 0

    # fail-open: script alvo ausente -> sem decisão (python exit 2 não pode virar deny)
    for tok in cmd:
        if tok.endswith((".py", ".sh", ".js")) and not os.path.exists(tok):
            emit({})
            return 0

    raw = ""
    if not sys.stdin.isatty():
        try:
            raw = sys.stdin.read()
        except OSError:
            raw = ""

    payload: dict[str, Any] = {}
    if raw.strip():
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                payload = parsed
        except json.JSONDecodeError:
            payload = {}

    cwd = str(payload.get("cwd") or os.environ.get("ANTIGRAVITY_WORKSPACE") or os.getcwd())
    env = dict(os.environ)
    env.setdefault("CLAUDE_PROJECT_DIR", cwd)
    env["ANTIGRAVITY_WORKSPACE"] = cwd
    env["PYTHONIOENCODING"] = "utf-8"

    # -> payload Claude
    claude: dict[str, Any] = {
        "session_id": payload.get("sessionId") or payload.get("session_id") or "",
        "transcript_path": payload.get("transcriptPath") or "",
        "cwd": cwd,
        "hook_event_name": EVENT_MAP.get(event, event),
    }
    tool_call = payload.get("toolCall") or payload.get("tool_call") or {}
    tool_name = str(tool_call.get("name") or payload.get("toolName") or "")
    tool_input = tool_call.get("args") or tool_call.get("input") or payload.get("toolInput") or {}
    if isinstance(tool_input, dict):
        # normaliza CommandLine -> command
        if "command" not in tool_input:
            for key in CMD_KEYS:
                if isinstance(tool_input.get(key), str):
                    tool_input = {**tool_input, "command": tool_input[key]}
                    break
        # normaliza Path -> file_path
        if "file_path" not in tool_input:
            for key in PATH_KEYS:
                if isinstance(tool_input.get(key), str):
                    tool_input = {**tool_input, "file_path": tool_input[key]}
                    break
    claude["tool_name"] = TOOL_MAP.get(tool_name, tool_name)
    claude["tool_input"] = tool_input if isinstance(tool_input, dict) else {}
    if event in ("UserPromptSubmit", "PreInvocation"):
        prompt = payload.get("prompt") or payload.get("currentPrompt") or payload.get("userPrompt")
        if isinstance(prompt, str):
            claude["prompt"] = prompt

    env["AGY_HOOK_EVENT"] = event
    try:
        proc = subprocess.run(
            cmd,
            input=json.dumps(claude, ensure_ascii=False),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            cwd=cwd,
            env=env,
            timeout=45,
        )
    except (OSError, subprocess.SubprocessError):
        emit({})
        return 0

    out = (proc.stdout or "").strip()

    if event == "PreToolUse":
        deny_reason = ""
        if proc.returncode == 2:
            deny_reason = out or "hook bloqueou a ferramenta"
        else:
            for line in out.splitlines():
                try:
                    j = json.loads(line)
                except json.JSONDecodeError:
                    continue
                hso = j.get("hookSpecificOutput") or {}
                if hso.get("permissionDecision") == "deny":
                    deny_reason = hso.get("permissionDecisionReason") or out
                    break
        if deny_reason:
            emit({"decision": "deny", "reason": deny_reason})
        else:
            emit({})
        return 0

    if event == "PostToolUse":
        # stdout vira contexto de feedback do tool result
        emit({"reason": out} if out else {})
        return 0

    if event == "Stop":
        # decision obrigatório: "continue" evita re-enter loop
        emit({"decision": "continue", "reason": out} if out else {"decision": "continue"})
        return 0

    # SessionStart / PreInvocation / demais: additionalContext (melhor esforço)
    if out:
        try:
            json.loads(out)  # saída já é JSON -> repassa como está
            emit(json.loads(out))
        except json.JSONDecodeError:
            emit({"additionalContext": out})
    else:
        emit({})
    return 0


def emit(obj: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
