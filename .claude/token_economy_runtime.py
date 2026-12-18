#!/usr/bin/env python3
"""Motor Runtime determinístico para Token Economy, Stoneage Ultra e Ponytail Ultra.

Eventos suportados:
- session-start  : Inicializa ~/.config/stoneage/ e ~/.config/ponytail/ em modo ultra/on,
                   zera o session-budget da sessão e emite diretivas compactas no contexto.
- subagent-start : Propaga diretivas de economia de tokens e YAGNI para subagentes.
- prompt-submit  : Processa comandos (/stoneage, /token-economy, /ponytail, stop stoneage,
                   modo normal, stop budget) e atualiza o score em session-budget.json.
- init-defaults  : Garante que os arquivos globais de configuração existam com padrão ultra/on.
- status         : Exibe o estado atual em JSON (sessão mais recente ou --session SID).
- --reset        : Restaura configurações padrão e zera o orçamento da sessão mais recente
                   (--session SID para uma específica, --all para todas).
"""

from __future__ import annotations

import contextlib
import io
import json
import os
import random
import re
import sys
import tempfile
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _configure_stdio_utf8() -> None:
    """Configura stdin/stdout/stderr em UTF-8 com fallback seguro em pipes cp1252."""
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except (AttributeError, io.UnsupportedOperation, ValueError, OSError):
                pass


def _safe_ts(entry: Any) -> float:
    """Extrai timestamp numérico seguro de uma entrada do mapa active_agents."""
    if not isinstance(entry, dict):
        return 0.0
    try:
        return float(entry.get("timestamp", 0.0))
    except (TypeError, ValueError):
        return 0.0


_LOCK_BACKOFF_STEPS = (0.002, 0.005, 0.01)
CANONICAL_TARGET_SKILL = "/maestro"
# só o comando no início do prompt; antes casava "SDD" em qualquer frase e injetava diretiva espúria
SDD_PATTERN = re.compile(
    r"^\s*/(?:subagent[-_]driven[-_]development|sdd)\b",
    re.IGNORECASE,
)


@contextlib.contextmanager
def _state_lock(path: Path, timeout_s: float = 2.0, stale_s: float = 5.0):
    """Lock de arquivo cross-OS via O_CREAT|O_EXCL sem fcntl e com recuperação de lock órfão."""
    lock_path = path.with_name(f"{path.name}.lock")
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    deadline = time.monotonic() + timeout_s
    acquired = False
    attempt = 0
    try:
        while not acquired:
            try:
                fd = os.open(lock_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                os.close(fd)
                acquired = True
                break
            except (FileExistsError, PermissionError):
                # Windows: O_EXCL sobre arquivo em remoção por outro processo retorna PermissionError
                try:
                    if time.time() - lock_path.stat().st_mtime > stale_s:
                        lock_path.unlink()
                        continue
                except (FileNotFoundError, OSError):
                    pass
                if time.monotonic() >= deadline:
                    raise TimeoutError(f"Lock timeout on {lock_path}")
                step = _LOCK_BACKOFF_STEPS[min(attempt, len(_LOCK_BACKOFF_STEPS) - 1)]
                attempt += 1
                time.sleep(step + random.uniform(0.0, 0.001))
        yield
    finally:
        if acquired:
            for _ in range(len(_LOCK_BACKOFF_STEPS) + 1):
                try:
                    lock_path.unlink()
                    break
                except FileNotFoundError:
                    break
                except PermissionError:
                    time.sleep(0.01)

DEFAULT_SKILLS = [
    "answer-first",
    "task-batch",
    "session-budget",
    "silent-tools",
    "context-trim",
    "memory-prune",
    "stoneage",
    "stoneage-commit",
    "stoneage-review",
]

DEFAULT_STONEAGE_CONFIG = {
    "defaultMode": "ultra",
    "activeMode": "ultra",
    "tokenEconomy": "on",
    "ponytailMode": "ultra",
    "activeSkills": DEFAULT_SKILLS,
}

DEFAULT_PONYTAIL_CONFIG = {
    "defaultMode": "ultra",
}


def _home_dir() -> Path:
    home = os.environ.get("HOME")
    return Path(home) if home else Path.home()


def _stoneage_dir() -> Path:
    env_dir = os.environ.get("STONEAGE_CONFIG_DIR")
    if env_dir:
        return Path(env_dir)
    return _home_dir() / ".config" / "stoneage"


def _ponytail_dir() -> Path:
    env_dir = os.environ.get("PONYTAIL_CONFIG_DIR")
    if env_dir:
        return Path(env_dir)
    return _home_dir() / ".config" / "ponytail"


def _read_json(path: Path) -> dict:
    try:
        if path.is_file():
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
    except Exception as exc:
        sys.stderr.write(f"[token_economy] JSON ilegível em {path}: {exc}\n")
    return {}


def _write_json(path: Path, data: dict) -> None:
    # Escrita atômica: evita leitura parcial por hooks concorrentes (UserPromptSubmit x SubagentStart)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def _sid_from_stdin() -> str:
    """session_id do payload do hook (sanitizado para uso em nome de arquivo)."""
    try:
        raw = sys.stdin.read() if not sys.stdin.isatty() else ""
        payload = json.loads(raw) if raw.strip() else {}
        sid = str(payload.get("session_id") or payload.get("sessionId") or "") if isinstance(payload, dict) else ""
    except Exception:
        sid = ""
    return re.sub(r"[^A-Za-z0-9_-]", "", sid)[:64]


def _budget_path(sid: str = "") -> Path:
    return _stoneage_dir() / (f"session-budget-{sid}.json" if sid else "session-budget.json")


def ensure_configs(force_ultra: bool = False) -> tuple[dict, dict]:
    """Garante a existência e integridade de ~/.config/stoneage/config.json e ~/.config/ponytail/config.json."""
    s_dir = _stoneage_dir()
    p_dir = _ponytail_dir()
    s_cfg_path = s_dir / "config.json"
    p_cfg_path = p_dir / "config.json"

    s_cfg = _read_json(s_cfg_path)
    s_corrupt = s_cfg_path.is_file() and not s_cfg
    changed_s = False
    for k, v in DEFAULT_STONEAGE_CONFIG.items():
        if force_ultra or k not in s_cfg:
            if s_cfg.get(k) != v:
                s_cfg[k] = v
                changed_s = True
    if (changed_s or not s_cfg_path.is_file()) and not s_corrupt:
        _write_json(s_cfg_path, s_cfg)

    p_cfg = _read_json(p_cfg_path)
    p_corrupt = p_cfg_path.is_file() and not p_cfg
    changed_p = False
    if force_ultra or "defaultMode" not in p_cfg:
        if p_cfg.get("defaultMode") != "ultra":
            p_cfg["defaultMode"] = "ultra"
            changed_p = True
    if (changed_p or not p_cfg_path.is_file()) and not p_corrupt:
        _write_json(p_cfg_path, p_cfg)

    return s_cfg, p_cfg


def _budget_files() -> list[Path]:
    return list(_stoneage_dir().glob("session-budget*.json"))


def _mtime(f: Path) -> float:
    try:
        return f.stat().st_mtime
    except OSError:  # removido por poda/reset concorrente
        return 0.0


def _latest_budget() -> Path | None:
    """Budget da sessão mais recente; o legado sem session_id só quando não há outro."""
    files = sorted(_budget_files(), key=_mtime)
    sessions = [f for f in files if f.name != "session-budget.json"]
    pool = sessions or files
    return pool[-1] if pool else None


def _target_budgets(args: list[str]) -> list[Path]:
    """--session SID → só ela; --all → todas; padrão → a sessão mais recente."""
    if "--session" in args:
        i = args.index("--session")
        sid = re.sub(r"[^A-Za-z0-9_-]", "", args[i + 1] if i + 1 < len(args) else "")[:64]
        return [_budget_path(sid)]
    if "--all" in args:
        return _budget_files() or [_budget_path()]
    latest = _latest_budget()
    return [latest or _budget_path()]


def _prune_budgets(max_age_days: int = 7) -> None:
    """Remove budgets de sessões antigas (um arquivo por session_id se acumularia indefinidamente)."""
    cutoff = datetime.now(timezone.utc).timestamp() - max_age_days * 86400
    for f in _budget_files():
        try:
            if f.stat().st_mtime < cutoff:
                f.unlink()
        except OSError:
            pass


def init_session_budget(s_cfg: dict, b_path: Path | None = None) -> dict:
    """Inicializa o budget da sessão (arquivo por session_id quando disponível)."""
    b_path = b_path or _budget_path()
    mode = s_cfg.get("activeMode") or s_cfg.get("defaultMode", "ultra")
    budget = {
        "turns": 0,
        "score": 0.0,
        "mode": mode,
        "tokenEconomy": s_cfg.get("tokenEconomy", "on"),
        "ponytailMode": s_cfg.get("ponytailMode", "ultra"),
        "userOverride": False,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    _write_json(b_path, budget)
    return budget


def _extract_prompt(raw_stdin: str) -> tuple[str, str]:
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


def _scale_mode_by_score(score: float, current_mode: str, default_mode: str, user_override: bool) -> str:
    if current_mode == "off" or user_override:
        return current_mode
    if default_mode == "ultra":
        return "ultra"
    if score >= 50:
        return "ultra"
    if score >= 25:
        return "full"
    if score >= 10:
        return "lite"
    return current_mode


def handle_session_start() -> int:
    s_cfg, _ = ensure_configs(force_ultra=False)
    _prune_budgets()
    budget = init_session_budget(s_cfg, _budget_path(_sid_from_stdin()))
    te_state = s_cfg.get("tokenEconomy", "on").upper()
    st_mode = budget.get("mode", "ultra").upper()
    pt_mode = s_cfg.get("ponytailMode", "ultra").upper()

    if te_state == "OFF" and st_mode == "OFF":
        return 0

    skills_str = ", ".join(s_cfg.get("activeSkills", DEFAULT_SKILLS))
    print(
        f"TOKEN ECONOMY ACTIVE ({te_state}) · STONEAGE MODE: {st_mode} · PONYTAIL MODE: {pt_mode}\n"
        f"- Stoneage ({st_mode.lower()}): respostas ultra-compactas (~75% economia), sem preâmbulos ou artigos supérfluos, "
        f"setas para causalidade (X -> Y), preservando 100% da precisão técnica, blocos de código e idioma pt-BR.\n"
        f"- Ponytail ({pt_mode.lower()}): menor diff correto, stdlib/nativo primeiro, zero abstrações especulativas (YAGNI absoluto).\n"
        f"- Skills Ativas: {skills_str}.\n"
        f"- Controle: /stoneage [lite|full|ultra|off] | /token-economy [on|off] | /ponytail [lite|full|ultra|off] | stop stoneage"
    )
    return 0


def _detect_runtime_fast_model(allow_dag_import: bool | None = None) -> str:
    """Resolve o modelo fast-tier ativo via maestro_dag.py (sob demanda) ou fallback de ambiente/perfis."""
    if allow_dag_import is None:
        allow_dag_import = os.environ.get("AI_GUIDES_MAESTRO_DAG") == "1"
    if allow_dag_import:
        try:
            maestro_script = Path(__file__).resolve().parents[1] / "skills/software-engineering/maestro/scripts/maestro_dag.py"
            if maestro_script.is_file():
                import importlib.util

                spec = importlib.util.spec_from_file_location("maestro_dag", maestro_script)
                if spec and spec.loader:
                    mod = importlib.util.module_from_spec(spec)
                    spec.loader.exec_module(mod)
                    return getattr(mod, "detect_runtime_fast_model", lambda: "Gemini 3.8 Flash")()
        except Exception:
            pass

    env_gemini = str(os.environ.get("GEMINI_MODEL", "")).lower()
    if "hydrogen" in env_gemini:
        return "Gemini 4 Hydrogen"

    for p_path in (
        _home_dir() / ".claude" / ".openclaude-profile.json",
        _home_dir() / ".openclaude" / ".openclaude-profile.json",
    ):
        if p_path.is_file():
            data = _read_json(p_path)
            profile_name = str(data.get("profile", "")).lower()
            env_dict = data.get("env", {}) if isinstance(data.get("env"), dict) else {}
            gemini_model = str(env_dict.get("GEMINI_MODEL", "")).lower()
            if "hydrogen" in gemini_model or "hydrogen" in profile_name:
                return "Gemini 4 Hydrogen"
            if "gemini" in profile_name or "google" in profile_name or "gemini" in gemini_model:
                return "Gemini 3.8 Flash"
            if "anthropic" in profile_name or "claude" in profile_name:
                return "Claude Haiku 5.5"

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
        _home_dir() / ".claude" / "settings.local.json",
        _home_dir() / ".openclaude" / "settings.local.json",
    ])
    for s_path in s_paths:
        if s_path.is_file():
            try:
                s_data = json.loads(s_path.read_text(encoding="utf-8"))
                pid = s_data.get("activeProviderProfileId")
                cfg_path = _home_dir() / ".openclaude.json"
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


def _subagent_state_paths() -> tuple[Path, Path]:
    return (
        _home_dir() / ".claude" / ".active-subagent.json",
        Path(tempfile.gettempdir()) / ".active_subagent.json",
    )


def _subagent_identity(payload: dict) -> tuple[str, str, str, str]:
    agent_type = str(
        payload.get("agent_type")
        or payload.get("agentType")
        or payload.get("agent_name")
        or payload.get("agent")
        or "subagent"
    ).lstrip("@")
    agent_id = str(payload.get("agent_id") or payload.get("agentId") or "")
    session_id = str(payload.get("session_id") or payload.get("sessionId") or "")
    key = agent_id or f"{agent_type}:{session_id}"
    return agent_type, agent_id, session_id, key


def _track_subagent_start(payload: dict) -> None:
    """Registra subagente ativo por identificador, preservando workers paralelos."""
    agent_type, agent_id, session_id, key = _subagent_identity(payload)
    model = _detect_runtime_fast_model()
    entry = {
        "active": True,
        "agent_name": agent_type,
        "agent_type": agent_type,
        "agent_id": agent_id,
        "session_id": session_id,
        "model": model,
        "timestamp": time.time(),
    }

    for p in _subagent_state_paths():
        try:
            if p.is_symlink():
                continue
            with _state_lock(p):
                if p.is_symlink():
                    continue
                existing = _read_json(p)
                raw_active = existing.get("active_agents") if isinstance(existing, dict) else None
                active_agents = (
                    {k: v for k, v in raw_active.items() if isinstance(v, dict)}
                    if isinstance(raw_active, dict)
                    else {}
                )
                active_agents[key] = entry
                data = {**entry, "active_agents": active_agents}
                _write_json(p, data)
        except Exception as exc:
            sys.stderr.write(f"[token_economy] falha ao registrar subagente em {p}: {exc}\n")


def _track_subagent_stop(payload: dict | None = None) -> None:
    """Remove apenas o subagente finalizado; preserva outros workers paralelos ativos."""
    payload = payload or {}
    agent_type, agent_id, session_id, key = _subagent_identity(payload)
    has_explicit_agent_id = bool(agent_id)
    raw_type = payload.get("agent_type") or payload.get("agentType") or payload.get("agent_name") or payload.get("agent")
    has_type = bool(raw_type)

    for p in _subagent_state_paths():
        try:
            if p.is_symlink() or not p.is_file():
                continue
            with _state_lock(p):
                if p.is_symlink() or not p.is_file():
                    continue
                existing = _read_json(p)
                active_agents = existing.get("active_agents") if isinstance(existing, dict) else None
                if isinstance(active_agents, dict):
                    clean_agents = {k: v for k, v in active_agents.items() if isinstance(v, dict)}
                    mutated = len(clean_agents) != len(active_agents)
                    if has_explicit_agent_id:
                        if key in clean_agents:
                            clean_agents.pop(key, None)
                            mutated = True
                    else:
                        items = list(clean_agents.items())
                        if session_id and has_type:
                            candidates = [
                                (k, v)
                                for k, v in items
                                if v.get("session_id") == session_id
                                and (v.get("agent_type") or v.get("agent_name")) == agent_type
                            ]
                        elif session_id:
                            candidates = [(k, v) for k, v in items if v.get("session_id") == session_id]
                        elif has_type:
                            candidates = [
                                (k, v)
                                for k, v in items
                                if (v.get("agent_type") or v.get("agent_name")) == agent_type
                            ]
                        else:
                            candidates = []
                        if candidates:
                            oldest_key = min(candidates, key=lambda kv: _safe_ts(kv[1]))[0]
                            clean_agents.pop(oldest_key, None)
                            mutated = True
                    if clean_agents:
                        if mutated:
                            latest = max(clean_agents.values(), key=_safe_ts)
                            _write_json(p, {**latest, "active_agents": clean_agents})
                    else:
                        p.unlink(missing_ok=True)
                else:
                    p.unlink(missing_ok=True)
        except Exception as exc:
            sys.stderr.write(f"[token_economy] falha ao limpar subagente em {p}: {exc}\n")


def handle_subagent_start(raw_stdin: str = "") -> int:
    try:
        raw = raw_stdin if raw_stdin else (sys.stdin.read() if not sys.stdin.isatty() else "")
        payload = json.loads(raw) if raw.strip() else {}
        if not isinstance(payload, dict):
            payload = {}
    except Exception:
        payload = {}

    _track_subagent_start(payload)

    s_cfg, _ = ensure_configs(force_ultra=False)
    te_state = s_cfg.get("tokenEconomy", "on").upper()
    sid = re.sub(r"[^A-Za-z0-9_-]", "", str(payload.get("session_id") or payload.get("sessionId") or ""))[:64]
    budget = _read_json(_budget_path(sid))
    te_state = str(budget.get("tokenEconomy") or te_state).upper()
    st_mode = str(budget.get("mode") or s_cfg.get("activeMode") or s_cfg.get("defaultMode", "ultra")).upper()
    pt_mode = str(budget.get("ponytailMode") or s_cfg.get("ponytailMode", "ultra")).upper()

    if te_state == "OFF" or st_mode == "OFF":
        return 0

    out = {
        "hookSpecificOutput": {
            "hookEventName": "SubagentStart",
            "additionalContext": (
                f"TOKEN ECONOMY {te_state} · STONEAGE {st_mode} · PONYTAIL {pt_mode}: "
                f"opera em modo {st_mode.lower()}-compacto (answer-first, silent-tools, task-batch) e YAGNI estrito."
            ),
        }
    }
    print(json.dumps(out, ensure_ascii=False))
    return 0


def handle_subagent_stop(raw_stdin: str = "") -> int:
    try:
        raw = raw_stdin if raw_stdin else (sys.stdin.read() if not sys.stdin.isatty() else "")
        payload = json.loads(raw) if raw.strip() else {}
        if not isinstance(payload, dict):
            payload = {}
    except Exception:
        payload = {}
    _track_subagent_stop(payload)
    return 0


def handle_prompt_submit(raw_stdin: str) -> int:
    s_cfg, p_cfg = ensure_configs(force_ultra=False)
    prompt, session_id = _extract_prompt(raw_stdin)
    session_id = re.sub(r"[^A-Za-z0-9_-]", "", session_id)[:64]
    b_path = _budget_path(session_id)
    budget = _read_json(b_path)
    if not budget:
        budget = init_session_budget(s_cfg, b_path)

    lower = prompt.lower().strip()
    notices: list[str] = []

    # 1. Detecta comandos /stoneage ou stop stoneage / modo normal (apenas ancorados)
    m_stone = re.match(r"^\s*/?stoneage\s+(lite|full|ultra|off)\b", lower)
    if m_stone:
        new_mode = m_stone.group(1)
        budget["mode"] = new_mode
        budget["userOverride"] = True
        notices.append(f"STONEAGE MODE -> {new_mode.upper()}")
    elif re.match(r"^\s*(?:stop\s+stoneage|modo\s+normal|normal\s+mode)\s*$", lower):
        budget["mode"] = "off"
        budget["score"] = 0.0
        budget["turns"] = 0
        budget["userOverride"] = True
        notices.append("STONEAGE MODE -> OFF (budget resetado)")

    # 2. Detecta comandos /token-economy ou liga/desliga token economy (apenas ancorados)
    m_te = re.match(r"^\s*/?token[- ]economy\s+(on|off)\b", lower)
    if not m_te:
        if re.match(r"^\s*(?:liga|ativa)\s+token[- ]economy\s*$", lower):
            te_val = "on"
        elif re.match(r"^\s*(?:desliga|desativa)\s+token[- ]economy\s*$", lower):
            te_val = "off"
        else:
            te_val = None
    else:
        te_val = m_te.group(1)

    if te_val:
        budget["tokenEconomy"] = te_val
        if te_val == "on" and budget.get("mode") == "off":
            budget["mode"] = s_cfg.get("defaultMode", "ultra")
            budget["userOverride"] = False
        notices.append(f"TOKEN ECONOMY -> {te_val.upper()}")

    # 3. Detecta comandos /ponytail ou stop ponytail (apenas ancorados)
    m_pony = re.match(r"^\s*/?ponytail\s+(lite|full|ultra|off)\b", lower)
    if m_pony:
        p_mode = m_pony.group(1)
        budget["ponytailMode"] = p_mode
        notices.append(f"PONYTAIL MODE -> {p_mode.upper()}")
    elif re.match(r"^\s*stop\s+ponytail\s*$", lower):
        budget["ponytailMode"] = "off"
        notices.append("PONYTAIL MODE -> OFF")

    # 4. Detecta stop budget (apenas ancorado)
    if re.match(r"^\s*(?:stop\s+budget|reset\s+budget)\s*$", lower):
        budget["score"] = 0.0
        budget["turns"] = 0
        notices.append("SESSION BUDGET -> RESET (0.0)")
    else:
        turns = int(budget.get("turns", 0)) + 1
        delta = 1.0 + (0.5 if len(prompt) > 500 else 0.0)
        score = round(float(budget.get("score", 0.0)) + delta, 1)
        budget["turns"] = turns
        budget["score"] = score
        budget["mode"] = _scale_mode_by_score(
            score,
            str(budget.get("mode", s_cfg.get("activeMode", "ultra"))),
            str(s_cfg.get("defaultMode", "ultra")),
            bool(budget.get("userOverride", False)),
        )

    budget["updatedAt"] = datetime.now(timezone.utc).isoformat()
    _write_json(b_path, budget)

    if notices:
        print(" · ".join(notices))
        return 0

    if SDD_PATTERN.search(prompt):
        active_model = _detect_runtime_fast_model(allow_dag_import=True)
        example_badge = f"[⚡ SUBAGENTE: @tdd-guide | MODEL: {active_model} · FAST-TIER]"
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
        sdd_payload = {  # só chaves do schema oficial de hooks
            "hookSpecificOutput": {
                "hookEventName": "UserPromptSubmit",
                "additionalContext": context_directive,
            },
        }
        print(json.dumps(sdd_payload, ensure_ascii=False))
        sys.stderr.write(
            f"[hook:sdd-redirect] Interceptado /subagent-driven-development ➔ Redirecionando para {CANONICAL_TARGET_SKILL} "
            f"com subagentes nominais em {active_model}.\n"
        )
    return 0


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    cmd = args[0] if args else "session-start"

    if cmd in ("init-defaults", "--init-defaults", "reset", "--reset"):
        # Reinicia no lugar só os budgets-alvo: sessões concorrentes ficam intactas sem --all.
        s_cfg, _ = ensure_configs(force_ultra=True)
        for b_path in _target_budgets(args[1:]):
            init_session_budget(s_cfg, b_path)
        if cmd.lstrip("-") == "reset":
            print("Token Economy, Stoneage Ultra e Ponytail Ultra restaurados para o padrão.")
        return 0
    if cmd in ("status", "--status"):
        s_cfg, p_cfg = ensure_configs(force_ultra=False)
        target = _target_budgets(args[1:])[0] if "--session" in args else _latest_budget()
        budget = _read_json(target) if target else {}
        print(json.dumps({"stoneage": s_cfg, "ponytail": p_cfg, "budget": budget}, indent=2, ensure_ascii=False))
        return 0
    if cmd == "subagent-start":
        raw = sys.stdin.read() if not sys.stdin.isatty() else ""
        return handle_subagent_start(raw)
    if cmd == "subagent-stop":
        raw = sys.stdin.read() if not sys.stdin.isatty() else ""
        return handle_subagent_stop(raw)
    if cmd == "prompt-submit":
        raw = sys.stdin.read() if not sys.stdin.isatty() else ""
        return handle_prompt_submit(raw)
    return handle_session_start()


if __name__ == "__main__":
    try:
        _configure_stdio_utf8()
        sys.exit(main())
    except Exception as exc:
        sys.stderr.write(f"[token_economy] erro inesperado (fail-open): {exc!r}\n")
        # Fail-open estrito: nenhum erro inesperado deve bloquear o agente
        sys.exit(0)
