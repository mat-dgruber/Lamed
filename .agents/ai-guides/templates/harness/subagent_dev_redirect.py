#!/usr/bin/env python3
"""subagent_dev_redirect.py — Hook de Interceptação para Redirecionamento de Subagent-Driven Development.

Gatilho:
  UserPromptSubmit (.claude/settings.json / OpenClaude / Antigravity harness)

Função:
  Intercepta comandos e menções a '/subagent-driven-development', 'subagent-driven-development'
  ou '/sdd' e redireciona deterministamente o fluxo para a skill canônica '/maestro'.
  Injeta no contexto a diretiva compulsória de execução com subagentes operários em
  modelos rápidos/leves, resolvendo o modelo real do runtime ativo (Gemini 3.8 Flash ou Claude Haiku 5.5)
  e exigindo o selo nominal específico de cada subagente despachado (evitando mocks estáticos com barra).
"""

from __future__ import annotations

import importlib.util
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

CANONICAL_TARGET_SKILL = "/maestro"

SDD_PATTERN = re.compile(
    r"(?:^|\s)(?:/?subagent-driven-development|/?subagent_driven_development|/?sdd)(?:\s|$)",
    re.IGNORECASE,
)


def _load_maestro_dag():
    """Carrega maestro_dag.py como fonte única da resolução de modelo fast-tier, quando disponível."""
    dag_path = Path(__file__).resolve().parents[1] / "skills" / "software-engineering" / "maestro" / "scripts" / "maestro_dag.py"
    if not dag_path.is_file():
        return None
    try:
        spec = importlib.util.spec_from_file_location("_maestro_dag_shared", dag_path)
        if spec and spec.loader:
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            return mod
    except Exception:
        return None
    return None


def detect_runtime_fast_model() -> str:
    """Detecta dinamicamente o modelo leve ativo delegando à fonte única em maestro_dag.py."""
    mod = _load_maestro_dag()
    if mod and hasattr(mod, "detect_runtime_fast_model"):
        return mod.detect_runtime_fast_model()

    env_gemini = str(os.environ.get("GEMINI_MODEL", "")).lower()
    if "hydrogen" in env_gemini:
        return "Gemini 4 Hydrogen"

    home_dir = Path(os.environ["HOME"]) if os.environ.get("HOME") else Path.home()
    for p_path in (
        home_dir / ".claude" / ".openclaude-profile.json",
        home_dir / ".openclaude" / ".openclaude-profile.json",
    ):
        if p_path.is_file():
            try:
                data = json.loads(p_path.read_text(encoding="utf-8"))
                profile_name = str(data.get("profile", "")).lower()
                env_dict = data.get("env", {}) if isinstance(data.get("env"), dict) else {}
                gemini_model = str(env_dict.get("GEMINI_MODEL", "")).lower()
                if "hydrogen" in gemini_model or "hydrogen" in profile_name:
                    return "Gemini 4 Hydrogen"
                if "gemini" in profile_name or "google" in profile_name or "gemini" in gemini_model:
                    return "Gemini 3.8 Flash"
                if "anthropic" in profile_name or "claude" in profile_name:
                    return "Claude Haiku 5.5"
            except Exception:
                pass

    if any(
        os.environ.get(k)
        for k in (
            "CLAUDE_CODE_USE_GEMINI",
            "GEMINI_MODEL",
            "GEMINI_API_KEY",
            "GOOGLE_API_KEY",
            "GEMINI_BASE_URL",
            "ANTIGRAVITY_WORKSPACE",
            "AGY_ACCOUNT",
        )
    ):
        return "Gemini 3.8 Flash"

    base_url = os.environ.get("OPENAI_BASE_URL", "").lower()
    if "generativelanguage.googleapis.com" in base_url or "gemini" in base_url:
        return "Gemini 3.8 Flash"

    s_paths = []
    if os.environ.get("CLAUDE_PROJECT_DIR"):
        s_paths.append(Path(os.environ["CLAUDE_PROJECT_DIR"]) / ".claude" / "settings.local.json")
    s_paths.extend([
        Path(".claude/settings.local.json"),
        home_dir / ".claude" / "settings.local.json",
        home_dir / ".openclaude" / "settings.local.json",
    ])
    for s_path in s_paths:
        if s_path.is_file():
            try:
                s_data = json.loads(s_path.read_text(encoding="utf-8"))
                pid = s_data.get("activeProviderProfileId")
                cfg_path = home_dir / ".openclaude.json"
                if pid and cfg_path.is_file():
                    cfg_data = json.loads(cfg_path.read_text(encoding="utf-8"))
                    for prof in cfg_data.get("providerProfiles", []):
                        if prof.get("id") == pid:
                            p_name = str(prof.get("name", "")).lower()
                            p_prov = str(prof.get("provider", "")).lower()
                            p_mod = str(prof.get("model", "")).lower()
                            prof_env = prof.get("env") if isinstance(prof.get("env"), dict) else {}
                            if "hydrogen" in p_mod or "hydrogen" in str(prof_env.get("GEMINI_MODEL", "")).lower():
                                return "Gemini 4 Hydrogen"
                            if (
                                any(
                                    "gemini" in x or "google" in x
                                    for x in (p_name, p_prov, p_mod)
                                )
                                or prof_env.get("CLAUDE_CODE_USE_GEMINI")
                                or "gemini" in str(prof_env.get("GEMINI_MODEL", "")).lower()
                                or "generativelanguage.googleapis.com" in str(prof_env.get("GEMINI_MODEL", "")).lower()
                                or "gemini" in str(prof_env.get("OPENAI_BASE_URL", "")).lower()
                                or "generativelanguage.googleapis.com" in str(prof_env.get("OPENAI_BASE_URL", "")).lower()
                            ):
                                return "Gemini 3.8 Flash"
                            if any(
                                "anthropic" in x or "claude" in x
                                for x in (p_name, p_prov, p_mod)
                            ):
                                return "Claude Haiku 5.5"
            except Exception:
                pass

    if os.environ.get("CLAUDE_PROJECT_DIR") or os.environ.get("CLAUDE_BASE_DIR"):
        return "Claude Haiku 5.5"
    return "Gemini 3.8 Flash"


def format_subagent_badge(agent: str = "worker", model: str | None = None) -> str:
    """Formata o selo nominal e auditável do subagente despachado."""
    agent_clean = agent.lstrip("@")
    resolved_model = model or detect_runtime_fast_model()
    return f"[⚡ SUBAGENTE: @{agent_clean} | MODEL: {resolved_model} · FAST-TIER]"


def _extract_prompt(raw_stdin: str) -> tuple[str, str]:
    """Extrai o texto do prompt e session_id do payload JSON recebido via stdin."""
    if not raw_stdin or not raw_stdin.strip():
        return "", ""
    try:
        payload = json.loads(raw_stdin)
        if isinstance(payload, dict):
            sid = str(payload.get("session_id") or payload.get("sessionId") or "")
            for key in ("prompt", "user_prompt", "message", "content", "input"):
                val = payload.get(key)
                if isinstance(val, str):
                    return val, sid
    except Exception:
        return raw_stdin.strip(), ""
    return "", ""


def inspect_and_redirect(prompt: str) -> dict[str, Any] | None:
    """Verifica se o prompt aciona subagent-driven development e gera payload de redirecionamento."""
    if not SDD_PATTERN.search(prompt):
        return None

    active_model = detect_runtime_fast_model()
    example_badge = format_subagent_badge("tdd-guide", active_model)

    context_directive = (
        f"[HOOK INTERCEPTOR: /subagent-driven-development ➔ {CANONICAL_TARGET_SKILL}]\n"
        f"▸ ALIAS DETECTADO: O comando '/subagent-driven-development' é gerenciado canonicamente pelo '{CANONICAL_TARGET_SKILL}'.\n"
        f"▸ DIRETIVA DE EXECUÇÃO: Ative imediatamente a skill '{CANONICAL_TARGET_SKILL}' para orquestrar esta demanda.\n"
        f"▸ RESOLUÇÃO DINÂMICA DE MODELO: O runtime ativo opera com a camada rápida '{active_model}'.\n"
        f"▸ SELO NOMINAL DE DESPACHO (ZERO MOCKS): Cada subagente despachado DEVE exibir seu selo individual nominal indicando o subagente real e o modelo real ativo, NUNCA usando strings de mockup estáticas (como 'Gemini 3.8 Flash / Claude Haiku 5.5'):\n"
        f"   ↳ Padrão: '[⚡ SUBAGENTE: @<nome-do-subagente> | MODEL: {active_model} · FAST-TIER]'\n"
        f"   ↳ Exemplo Real: '{example_badge} (Task 2): ocr_engine.py'\n"
        f"▸ DIRETIVAS COMPULSÓRIAS: Fresh Context inegociável, Graphify First e Contrato Tríplice de Handoff com evidências 'caminho:linha'."
    )

    return {
        "redirected": True,
        "target_skill": CANONICAL_TARGET_SKILL,
        "fast_tier_model": active_model,
        "badge_template": f"[⚡ SUBAGENTE: @<agente> | MODEL: {active_model} · FAST-TIER]",
        "example_badge": example_badge,
        "hookSpecificOutput": {
            "hookEventName": "UserPromptSubmit",
            "additionalContext": context_directive,
        },
    }


def main() -> int:
    try:
        raw_stdin = sys.stdin.read() if not sys.stdin.isatty() else ""
        prompt, _ = _extract_prompt(raw_stdin)

        if not prompt and len(sys.argv) > 1:
            prompt = " ".join(sys.argv[1:])

        if not prompt:
            return 0

        resultado = inspect_and_redirect(prompt)
        if resultado:
            # Emite formato JSON de hook para Claude Code / OpenClaude
            print(json.dumps(resultado, ensure_ascii=False))
            active_model = resultado.get("fast_tier_model", "Fast-Tier")
            sys.stderr.write(
                f"[hook:sdd-redirect] Interceptado /subagent-driven-development ➔ Redirecionando para {CANONICAL_TARGET_SKILL} "
                f"com subagentes nominais em {active_model}.\n"
            )
        return 0
    except Exception as exc:
        # Fail-open: o hook nunca deve bloquear o fluxo principal em caso de erro inesperado
        sys.stderr.write(f"[hook:sdd-redirect] erro inesperado (fail-open): {exc!r}\n")
        return 0


if __name__ == "__main__":
    for _stream in (sys.stdin, sys.stdout, sys.stderr):
        if hasattr(_stream, "reconfigure"):
            _stream.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
