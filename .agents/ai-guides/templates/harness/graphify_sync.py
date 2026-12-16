#!/usr/bin/env python3
"""AI Guides — Sincronização desacoplada, higiene de cache AST e auditoria de .graphifyignore.

Substitui a execução síncrona de `graphify update .` em PostToolUse/AfterTool por marcação
rápida O(1) (`mark`, < 20 ms) e consolidação assíncrona em background (`flush --background`)
com poda de cache AST (`prune-cache`) e verificação de subgrafos (`check-ignore`).
"""
from __future__ import annotations

import argparse
import ctypes
import importlib.util
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import PurePosixPath, Path


def _configure_stdio_utf8() -> None:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except (AttributeError, io.UnsupportedOperation, ValueError, OSError):
                pass


IGNORED_SEGMENTS: frozenset[str] = frozenset({
    "docs",
    ".agents",
    ".claude",
    ".gemini",
    "graphify-out",
    ".git",
    ".worktrees",
    "node_modules",
    ".venv",
    "venv",
    "dist",
    "build",
})

WALK_PRUNE_DIRS: frozenset[str] = frozenset({
    ".git",
    ".agents",
    "node_modules",
    ".venv",
    "venv",
    "dist",
    "build",
    "graphify-out",
})

CANONICAL_IGNORE_ALLOWLIST: frozenset[str] = frozenset({
    "docs/",
    "docs/ai/",
    ".agents/",
    ".claude/",
    ".gemini/",
    ".superpowers/",
    "graphify-out/",
    ".git/",
    ".worktrees/",
    ".trunk/",
    "node_modules/",
    ".venv/",
    "venv/",
    "vendor/",
    "__pycache__/",
    "dist/",
    "build/",
    ".egg-info/",
    ".angular/",
    ".next/",
    ".nuxt/",
    "target/",
    ".pytest_cache/",
    ".ruff_cache/",
    "coverage/",
    "htmlcov/",
})

CODE_EXT_RE = re.compile(r"\.(py|ts|js|go|rs|java|php|cs)$", re.IGNORECASE)
AST_DIR_RE = re.compile(r"v(\d+)\.(\d+)\.(\d+)(?:-s(\d+))?.*")
MAX_PENDING_FILES = 200
LOCK_GRACE_SECONDS = 3.0
LOCK_MAX_AGE_SECONDS = 960.0


def _home_dir() -> Path:
    env_home = os.environ.get("HOME")
    if env_home:
        return Path(env_home)
    try:
        return Path.home()
    except RuntimeError:
        return Path.cwd()


def resolve_repo_root() -> Path:
    for env_var in ("CLAUDE_PROJECT_DIR", "GEMINI_PROJECT_DIR"):
        val = os.environ.get(env_var, "").strip()
        if val:
            p = Path(val)
            if p.is_dir():
                return p.resolve()
    try:
        r = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=3,
        )
        if r.returncode == 0 and r.stdout.strip():
            p = Path(r.stdout.strip())
            if p.is_dir():
                return p.resolve()
    except (OSError, subprocess.SubprocessError):
        pass
    return Path.cwd().resolve()


def resolve_graph_root(repo_root: Path) -> Path:
    """Resolve onde mora `graphify-out/`, com fallback ao checkout principal em worktrees."""
    repo_root = repo_root.resolve()
    if (
        (repo_root / "graphify-out" / "graph.json").is_file()
        or (repo_root / "graphify-out" / "cache" / ".sync-pending.json").is_file()
    ):
        return repo_root
    try:
        r = subprocess.run(
            ["git", "-C", str(repo_root), "rev-parse", "--git-common-dir"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=3,
        )
        if r.returncode == 0 and r.stdout.strip():
            raw_common = Path(r.stdout.strip())
            common_dir = (
                (repo_root / raw_common).resolve()
                if not raw_common.is_absolute()
                else raw_common.resolve()
            )
            main_root = common_dir.parent.resolve()
            if main_root != repo_root and (
                (main_root / "graphify-out" / "graph.json").is_file()
                or (main_root / "graphify-out" / "cache" / ".sync-pending.json").is_file()
            ):
                return main_root
    except (OSError, subprocess.SubprocessError):
        pass
    return repo_root


def normalize_rel_path(raw_path: str, repo_root: Path) -> str | None:
    if not raw_path or not isinstance(raw_path, str):
        return None
    cleaned = raw_path.strip()
    if not cleaned:
        return None
    repo_root_resolved = repo_root.resolve()
    norm_input = cleaned.replace("\\", "/")
    candidate = Path(norm_input)
    try:
        if not candidate.is_absolute():
            resolved = (repo_root_resolved / candidate).resolve()
        else:
            resolved = candidate.resolve()
        rel = resolved.relative_to(repo_root_resolved)
    except (ValueError, OSError):
        return None
    rel_str = str(rel).replace("\\", "/")
    if not rel_str or rel_str == ".":
        return None
    return rel_str


def extract_file_path_from_stdin(raw_stdin: str) -> str:
    if not raw_stdin or not raw_stdin.strip():
        return ""
    try:
        data = json.loads(raw_stdin)
    except (ValueError, TypeError):
        return ""
    if not isinstance(data, dict):
        return ""
    tool_resp = data.get("tool_response")
    if isinstance(tool_resp, dict):
        fp = tool_resp.get("filePath")
        if isinstance(fp, str) and fp.strip():
            return fp.strip()
    tool_in = data.get("tool_input")
    if isinstance(tool_in, dict):
        for key in ("file_path", "filePath", "path", "target_file", "TargetFile"):
            val = tool_in.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
    return ""


def _atomic_write_json(target: Path, payload: dict) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False)
        for attempt in range(10):  # Windows: os.replace falha se outro processo tem o alvo aberto
            try:
                os.replace(str(tmp_path), str(target))
                break
            except PermissionError:
                if attempt == 9:
                    raise
                time.sleep(0.02 * (attempt + 1))
    except Exception:
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def _atomic_write_text(target: Path, content: str) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(content)
        os.replace(str(tmp_path), str(target))
    except Exception:
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def _is_pid_alive(pid: int) -> bool:
    if not isinstance(pid, int) or isinstance(pid, bool) or pid <= 0:
        return False
    if os.name == "nt":
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        ERROR_ACCESS_DENIED = 5
        STILL_ACTIVE = 259
        kernel32 = ctypes.windll.kernel32  # type: ignore[attr-defined]
        handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
        if not handle:
            err = kernel32.GetLastError()
            return err == ERROR_ACCESS_DENIED
        try:
            exit_code = ctypes.c_ulong()
            if kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code)):
                return exit_code.value == STILL_ACTIVE
            return False
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
        return True
    except PermissionError:
        return True
    except (ProcessLookupError, OSError):
        return False


def _read_lock_info(lock_path: Path) -> tuple[int, float, float]:
    try:
        st = lock_path.stat()
        mtime = float(st.st_mtime)
    except OSError:
        return -1, 0.0, 0.0
    try:
        raw = lock_path.read_text(encoding="utf-8")
        data = json.loads(raw)
        if isinstance(data, dict):
            raw_pid = data.get("pid", -1)
            pid = raw_pid if isinstance(raw_pid, int) and not isinstance(raw_pid, bool) else -1
            raw_ts = data.get("ts", 0.0)
            ts = float(raw_ts) if isinstance(raw_ts, (int, float)) and not isinstance(raw_ts, bool) else 0.0
            return pid, (ts if ts > 0.0 else mtime), mtime
    except (OSError, ValueError, TypeError):
        pass
    return -1, mtime, mtime


def _is_lock_active(lock_path: Path, max_age_s: float = LOCK_MAX_AGE_SECONDS) -> bool:
    if not lock_path.exists():
        return False
    pid, lock_ts, lock_mtime = _read_lock_info(lock_path)
    now = time.time()
    if (now - lock_mtime) <= LOCK_GRACE_SECONDS and (now - lock_ts) <= LOCK_GRACE_SECONDS:
        return True
    if (now - lock_ts) > max_age_s:
        return False
    return _is_pid_alive(pid)


def _merge_pending_payload(existing: dict | None, new_mode: str, new_files: list[str], now: float) -> dict:
    prev_mode = existing.get("mode") if isinstance(existing, dict) else None
    final_mode = "extract" if (prev_mode == "extract" or new_mode == "extract") else "update"
    prev_files = existing.get("files") if isinstance(existing, dict) and isinstance(existing.get("files"), list) else []
    merged: list[str] = []
    seen: set[str] = set()
    for item in [*prev_files, *new_files]:
        if isinstance(item, str) and item and item not in seen:
            seen.add(item)
            merged.append(item)
    if len(merged) > MAX_PENDING_FILES:
        merged = merged[-MAX_PENDING_FILES:]
    return {"mode": final_mode, "ts": now, "files": merged}


def _read_last_flush_ts(cache_dir: Path) -> float:
    for fname in (".sync-last-flush", ".last-flush-ts"):
        p = cache_dir / fname
        if p.is_file():
            try:
                return float(p.read_text(encoding="utf-8").strip())
            except (OSError, ValueError):
                pass
    return 0.0


def _write_last_flush_ts(cache_dir: Path, ts: float) -> None:
    text = f"{ts:.6f}\n"
    for fname in (".sync-last-flush", ".last-flush-ts"):
        try:
            _atomic_write_text(cache_dir / fname, text)
        except OSError:
            pass


def mark_pending(repo_root: Path, file_path: str, auto_flush_debounce_s: int = 0) -> int:
    graph_root = resolve_graph_root(repo_root)
    rel = normalize_rel_path(file_path, repo_root)
    if not rel and graph_root != repo_root.resolve():
        rel = normalize_rel_path(file_path, graph_root)
    if not rel:
        return 0

    parts = PurePosixPath(rel).parts
    if rel == ".graphifyignore" or rel.endswith("/.graphifyignore"):
        if any(seg in IGNORED_SEGMENTS for seg in parts[:-1]):
            return 0
        mode = "extract"
    else:
        if any(seg in IGNORED_SEGMENTS for seg in parts):
            return 0
        if rel.lower().endswith(".md"):
            return 0
        if not CODE_EXT_RE.search(rel):
            return 0
        mode = "update"

    cache_dir = graph_root / "graphify-out" / "cache"
    pending_path = cache_dir / ".sync-pending.json"
    # lock curto e próprio do pendente (não o .sync.lock do flush, que dura o graphify inteiro):
    # sem ele, PostToolUse paralelos fazem read-modify-write concorrente e perdem arquivos marcados
    pending_lock = cache_dir / ".pending.lock"
    locked = _wait_sync_lock(pending_lock, timeout=5.0)
    try:
        existing: dict | None = None
        if pending_path.is_file():
            try:
                loaded = json.loads(pending_path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    existing = loaded
            except (OSError, ValueError):
                existing = None

        now = time.time()
        payload = _merge_pending_payload(existing, mode, [rel], now)
        try:
            _atomic_write_json(pending_path, payload)
        except OSError:
            return 0
    finally:
        if locked:  # ponytail: sem lock após 5 s segue sem ele (degrada para o comportamento antigo)
            _release_sync_lock(pending_lock)

    if auto_flush_debounce_s > 0:
        last_flush = _read_last_flush_ts(cache_dir)
        lock_path = cache_dir / ".sync.lock"
        if (now - last_flush) >= auto_flush_debounce_s and not _is_lock_active(lock_path):
            flush_pending(graph_root, background=True)

    return 0


def _acquire_sync_lock(lock_path: Path, max_age_s: float = LOCK_MAX_AGE_SECONDS) -> bool:
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    for _attempt in range(2):
        try:
            fd = os.open(str(lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o644)
            try:
                os.write(fd, json.dumps({"pid": os.getpid(), "ts": time.time()}).encode("utf-8"))
            finally:
                os.close(fd)
            return True
        except FileExistsError:
            _, judged_ts, _ = _read_lock_info(lock_path)  # ts do lock que está sendo julgado vencido
            if _is_lock_active(lock_path, max_age_s=max_age_s):
                return False
            if not _break_stale_lock(lock_path, judged_ts):
                return False
        except OSError:
            return False
    return False


def _release_sync_lock(lock_path: Path) -> None:
    try:
        pid, _, _ = _read_lock_info(lock_path)
        if pid in (-1, os.getpid()):
            lock_path.unlink(missing_ok=True)
    except OSError:
        pass


def _wait_sync_lock(lock_path: Path, timeout: float = 5.0) -> bool:
    """Tenta o lock por até `timeout` s. Não é reentrante: quem chama não pode já segurá-lo."""
    deadline = time.monotonic() + timeout
    while True:
        if _acquire_sync_lock(lock_path, max_age_s=2.0):
            return True
        if time.monotonic() >= deadline:
            return False
        time.sleep(0.01)


def _break_stale_lock(lock_path: Path, judged_ts: float) -> bool:
    """Remove um lock vencido sem apagar um lock novo que outro processo criou no intervalo.

    `judged_ts` é o ts lido ANTES da decisão de vencimento. Renomeia o lock para `*.stale.<pid>`
    e confere o `ts`: se for o mesmo que foi julgado vencido, apaga o renomeado; se não for
    (outro processo já recriou o lock), devolve-o ao nome original e informa que não houve quebra.
    """
    stale = lock_path.with_name(f"{lock_path.name}.stale.{os.getpid()}")
    try:
        os.replace(str(lock_path), str(stale))
    except OSError:
        return False
    _, moved_ts, _ = _read_lock_info(stale)
    if moved_ts != judged_ts:
        try:
            os.replace(str(stale), str(lock_path))
        except OSError:
            pass
        return False
    try:
        stale.unlink(missing_ok=True)
    except OSError:
        pass
    return True


def _extended_path() -> str:
    home_local = _home_dir() / ".local" / "bin"
    search_path = os.environ.get("PATH", "")
    parts = [p for p in search_path.split(os.pathsep) if p]
    if str(home_local) not in parts:
        parts.append(str(home_local))
    return os.pathsep.join(parts)


def _find_graphify_bin() -> str | None:
    return shutil.which("graphify", path=_extended_path())


def _refresh_fact_force_index(repo_root: Path) -> None:
    candidates = [
        repo_root / "hooks" / "fact_force_gate.py",
        Path(__file__).resolve().parent / "fact_force_gate.py",
    ]
    for script in candidates:
        if script.is_file():
            try:
                spec = importlib.util.spec_from_file_location("fact_force_gate_sync", script)
                if spec and spec.loader:
                    mod = importlib.util.module_from_spec(spec)
                    spec.loader.exec_module(mod)
                    if hasattr(mod, "build_index_file"):
                        mod.build_index_file(repo_root)
                        return
            except Exception:
                pass


def _promote_pending_to_inflight(pending_path: Path, inflight_path: Path) -> bool:
    """Move o pendente para o inflight sob o .pending.lock. False = nada consumido (sem lock ou sem pendente)."""
    pending_lock = pending_path.with_name(".pending.lock")
    if not _wait_sync_lock(pending_lock, timeout=5.0):
        return False
    try:
        if inflight_path.is_file():
            if pending_path.is_file():
                try:
                    inf_loaded = json.loads(inflight_path.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    inf_loaded = {}
                try:
                    pend_loaded = json.loads(pending_path.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    pend_loaded = {}
                pend_mode = pend_loaded.get("mode", "update") if isinstance(pend_loaded, dict) else "update"
                pend_files = pend_loaded.get("files", []) if isinstance(pend_loaded, dict) else []
                merged = _merge_pending_payload(
                    inf_loaded if isinstance(inf_loaded, dict) else None,
                    pend_mode,
                    pend_files if isinstance(pend_files, list) else [],
                    time.time(),
                )
                _atomic_write_json(inflight_path, merged)
                pending_path.unlink(missing_ok=True)
            return True
        if pending_path.is_file():
            try:
                os.replace(str(pending_path), str(inflight_path))
            except OSError:
                return False
            return True
        return False
    finally:
        _release_sync_lock(pending_lock)


def _rollback_inflight(inflight_path: Path, pending_path: Path) -> None:
    if not inflight_path.is_file():
        return
    pending_lock = pending_path.with_name(".pending.lock")
    # Sem o lock não reescreve o pendente: o inflight fica no disco e o próximo flush retoma
    if not _wait_sync_lock(pending_lock, timeout=5.0):
        return
    try:
        try:
            inflight_data = json.loads(inflight_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            inflight_data = {}
        current_data: dict | None = None
        if pending_path.is_file():
            try:
                loaded = json.loads(pending_path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    current_data = loaded
            except (OSError, ValueError):
                current_data = None
        inf_mode = inflight_data.get("mode", "update") if isinstance(inflight_data, dict) else "update"
        inf_files = inflight_data.get("files", []) if isinstance(inflight_data, dict) else []
        merged = _merge_pending_payload(current_data, inf_mode, inf_files if isinstance(inf_files, list) else [], time.time())
        try:
            _atomic_write_json(pending_path, merged)
            inflight_path.unlink(missing_ok=True)
        except OSError:
            pass
    finally:
        _release_sync_lock(pending_lock)


def flush_pending(
    repo_root: Path,
    background: bool = False,
    prune_cache: bool = True,
    update_timeout_s: int = 120,
    extract_timeout_s: int = 900,
) -> int:
    repo_root = resolve_graph_root(repo_root.resolve())
    cache_dir = repo_root / "graphify-out" / "cache"
    pending_path = cache_dir / ".sync-pending.json"
    inflight_path = cache_dir / ".sync-pending.inflight.json"
    lock_path = cache_dir / ".sync.lock"

    if background:
        if (pending_path.is_file() or inflight_path.is_file()) and not _is_lock_active(lock_path):
            cmd = [sys.executable, str(Path(__file__).resolve()), "flush"]
            if prune_cache:
                cmd.append("--prune-cache")
            popen_kwargs: dict = {
                "cwd": str(repo_root),
                "stdin": subprocess.DEVNULL,
                "stdout": subprocess.DEVNULL,
                "stderr": subprocess.DEVNULL,
                "env": {**os.environ, "CLAUDE_PROJECT_DIR": str(repo_root)},
            }
            if os.name == "nt":
                creationflags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0x00000200) | getattr(
                    subprocess, "DETACHED_PROCESS", 0x00000008
                )
                popen_kwargs["creationflags"] = creationflags
            else:
                popen_kwargs["start_new_session"] = True
            try:
                subprocess.Popen(cmd, **popen_kwargs)
            except OSError:
                pass
        return 0

    if not pending_path.is_file() and not inflight_path.is_file():
        return 0

    graphify_bin = _find_graphify_bin()
    if not graphify_bin:
        return 0

    if not _acquire_sync_lock(lock_path, max_age_s=float(extract_timeout_s + 60)):
        return 0

    try:
        if not _promote_pending_to_inflight(pending_path, inflight_path):
            return 0

        try:
            inflight_data = json.loads(inflight_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            inflight_data = {"mode": "update", "files": []}

        mode = inflight_data.get("mode", "update") if isinstance(inflight_data, dict) else "update"
        if mode == "extract":
            cmd = [graphify_bin, "extract", ".", "--force", "--code-only"]
            timeout_s = extract_timeout_s
        else:
            cmd = [graphify_bin, "update", "."]
            timeout_s = update_timeout_s

        try:
            r = subprocess.run(
                cmd,
                cwd=str(repo_root),
                env={**os.environ, "PATH": _extended_path()},
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=timeout_s,
            )
            ok = r.returncode == 0
        except (OSError, subprocess.SubprocessError):
            ok = False

        if not ok:
            _rollback_inflight(inflight_path, pending_path)
            return 0

        try:
            inflight_path.unlink(missing_ok=True)
        except OSError:
            pass
        _write_last_flush_ts(cache_dir, time.time())
        _refresh_fact_force_index(repo_root)
        if prune_cache:
            ast_dir = cache_dir / "ast"
            prune_ast_cache(ast_dir if ast_dir.is_dir() else cache_dir)
        return 0
    finally:
        _release_sync_lock(lock_path)


def _parse_ast_version(name: str) -> tuple[int, int, int, int] | None:
    m = AST_DIR_RE.fullmatch(name)
    if not m:
        return None
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    schema_rev = int(m.group(4)) if m.group(4) is not None else 0
    return (major, minor, patch, schema_rev)


def _detect_active_cli_semver() -> tuple[int, int, int] | None:
    graphify_bin = _find_graphify_bin()
    if not graphify_bin:
        return None
    try:
        r = subprocess.run(
            [graphify_bin, "--version"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=3,
        )
        m = re.search(r"(\d+)\.(\d+)\.(\d+)", (r.stdout or "") + " " + (r.stderr or ""))
        if m:
            return (int(m.group(1)), int(m.group(2)), int(m.group(3)))
    except (OSError, subprocess.SubprocessError):
        pass
    return None


def _dir_stats(directory: Path) -> tuple[int, int]:
    total_files = 0
    total_bytes = 0
    for root_str, _dirs, files in os.walk(directory):
        root_p = Path(root_str)
        for fname in files:
            fp = root_p / fname
            try:
                total_bytes += fp.stat().st_size
                total_files += 1
            except OSError:
                pass
    return total_files, total_bytes


def prune_ast_cache(
    cache_dir: Path,
    active_cli_version: str | None = None,
    max_mb: int = 50,
    max_files: int = 500,
) -> dict[str, int]:
    removed_dirs = 0
    removed_files = 0
    freed_bytes = 0

    for candidate_lock in (cache_dir / ".sync.lock", cache_dir.parent / ".sync.lock"):
        if candidate_lock.exists():
            pid, _, _ = _read_lock_info(candidate_lock)
            if pid != os.getpid() and not _is_lock_active(candidate_lock):
                try:
                    st = candidate_lock.stat()
                    candidate_lock.unlink(missing_ok=True)
                    removed_files += 1
                    freed_bytes += st.st_size
                except OSError:
                    pass

    if not cache_dir.is_dir():
        return {"removed_dirs": 0, "removed_files": removed_files, "freed_bytes": freed_bytes}

    target_semver: tuple[int, int, int] | None = None
    if active_cli_version:
        m = re.search(r"(\d+)\.(\d+)\.(\d+)", active_cli_version)
        if m:
            target_semver = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
    else:
        target_semver = _detect_active_cli_semver()

    versioned_dirs: list[tuple[tuple[int, int, int, int], Path]] = []
    for entry in cache_dir.iterdir():
        if entry.is_dir():
            parsed = _parse_ast_version(entry.name)
            if parsed is not None:
                versioned_dirs.append((parsed, entry))

    kept_dir: Path | None = None
    if versioned_dirs:
        matching = [
            (ver, d)
            for ver, d in versioned_dirs
            if target_semver is not None and ver[:3] == target_semver
        ]
        pool = matching if matching else versioned_dirs
        pool.sort(key=lambda item: (item[0], item[1].name))
        kept_dir = pool[-1][1]

        for _ver, d in versioned_dirs:
            if d != kept_dir:
                f_cnt, b_cnt = _dir_stats(d)
                try:
                    shutil.rmtree(d)
                    removed_dirs += 1
                    removed_files += f_cnt
                    freed_bytes += b_cnt
                except OSError:
                    pass

    check_dirs = [kept_dir] if kept_dir is not None else [cache_dir]
    max_bytes = max_mb * 1024 * 1024
    target_bytes = int(0.7 * max_bytes)
    target_files = max(1, int(0.7 * max_files)) if max_files > 1 else max_files

    for d in check_dirs:
        if d is None or not d.is_dir():
            continue
        json_entries: list[tuple[float, int, Path]] = []
        total_bytes = 0
        for root_str, _dirs, files in os.walk(d):
            root_p = Path(root_str)
            for fname in files:
                if not fname.endswith(".json") or fname.startswith(".sync-pending"):
                    continue
                fp = root_p / fname
                try:
                    st = fp.stat()
                    json_entries.append((st.st_mtime, st.st_size, fp))
                    total_bytes += st.st_size
                except OSError:
                    pass

        total_count = len(json_entries)
        if total_bytes > max_bytes or total_count > max_files:
            json_entries.sort(key=lambda item: (item[0], str(item[2])))
            for _mtime, sz, fp in json_entries:
                if total_bytes <= target_bytes and total_count <= target_files:
                    break
                try:
                    fp.unlink()
                    total_bytes -= sz
                    total_count -= 1
                    removed_files += 1
                    freed_bytes += sz
                except OSError:
                    pass

    return {
        "removed_dirs": removed_dirs,
        "removed_files": removed_files,
        "freed_bytes": freed_bytes,
    }


def check_graphifyignore(repo_root: Path) -> dict[str, list[str]]:
    repo_root = repo_root.resolve()
    ignore_file = repo_root / ".graphifyignore"
    raw_lines: list[str] = []
    if ignore_file.is_file():
        try:
            raw_lines = ignore_file.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            raw_lines = []

    ignored_entries: set[str] = set()
    stale_entries: list[str] = []

    for line in raw_lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or stripped.startswith("!"):
            continue
        norm = stripped.lstrip("/")
        ignored_entries.add(norm)
        if norm.endswith("/"):
            ignored_entries.add(norm.rstrip("/"))
        else:
            ignored_entries.add(norm + "/")

        if (
            stripped.endswith("/")
            and not any(ch in stripped for ch in ("*", "?", "["))
            and norm not in CANONICAL_IGNORE_ALLOWLIST
            and stripped not in CANONICAL_IGNORE_ALLOWLIST
        ):
            candidate_dir = repo_root / norm.rstrip("/")
            if not candidate_dir.exists():
                stale_entries.append(stripped)

    unignored_subgraphs: list[str] = []
    for root_str, dirs, _files in os.walk(repo_root):
        root_p = Path(root_str)
        try:
            rel_parts = root_p.relative_to(repo_root).parts
        except ValueError:
            continue
        depth = len(rel_parts)
        if depth >= 3:
            dirs[:] = []
        else:
            dirs[:] = [d for d in dirs if d not in WALK_PRUNE_DIRS]

        if depth >= 1:
            subgraph = root_p / "graphify-out" / "graph.json"
            if subgraph.is_file():
                rel_subpkg = "/".join(rel_parts)
                prefixes_to_check = [
                    f"{rel_subpkg}/",
                    rel_subpkg,
                    f"{rel_subpkg}/graphify-out/",
                    f"{rel_subpkg}/graphify-out",
                ]
                for i in range(1, len(rel_parts)):
                    parent_prefix = "/".join(rel_parts[:i])
                    prefixes_to_check.extend([f"{parent_prefix}/", parent_prefix])
                if not any(p in ignored_entries for p in prefixes_to_check):
                    unignored_subgraphs.append(f"{rel_subpkg}/graphify-out/graph.json")

    return {
        "unignored_subgraphs": sorted(set(unignored_subgraphs)),
        "stale_entries": sorted(set(stale_entries)),
    }


def main(argv: list[str] | None = None) -> int:
    _configure_stdio_utf8()
    parser = argparse.ArgumentParser(description="Graphify async sync & cache hygiene utility")
    sub = parser.add_subparsers(dest="subcommand")

    p_mark = sub.add_parser("mark", help="Registra arquivo modificado em .sync-pending.json")
    p_mark.add_argument("--file", default="", help="Caminho explícito (se ausente, lê JSON da stdin)")
    p_mark.add_argument("--auto-flush-debounce", type=int, default=0, help="Dispara flush background após N segundos")

    p_flush = sub.add_parser("flush", help="Consolida .sync-pending.json no grafo")
    p_flush.add_argument("--background", action="store_true", help="Despacha flush em subprocesso detached")
    p_flush.add_argument("--prune-cache", action="store_true", help="Executa poda do cache AST após o flush")

    p_prune = sub.add_parser("prune-cache", help="Poda versões obsoletas e excesso do cache AST")
    p_prune.add_argument("--max-mb", type=int, default=50)
    p_prune.add_argument("--max-files", type=int, default=500)
    p_prune.add_argument("--active-version", default=None)
    p_prune.add_argument("--json", action="store_true")

    p_check = sub.add_parser("check-ignore", help="Audita subgrafos aninhados e entradas órfãs no .graphifyignore")
    p_check.add_argument("--json", action="store_true")

    args = parser.parse_args(argv)
    repo_root = resolve_repo_root()

    if args.subcommand == "mark":
        file_path = args.file
        if not file_path:
            try:
                raw_stdin = sys.stdin.read() if not sys.stdin.isatty() else ""
            except OSError:
                raw_stdin = ""
            file_path = extract_file_path_from_stdin(raw_stdin)
        return mark_pending(repo_root, file_path, auto_flush_debounce_s=args.auto_flush_debounce)

    if args.subcommand == "flush":
        return flush_pending(repo_root, background=args.background, prune_cache=args.prune_cache)

    if args.subcommand == "prune-cache":
        base_cache = repo_root / "graphify-out" / "cache"
        ast_dir = base_cache / "ast"
        target_cache = ast_dir if ast_dir.is_dir() else base_cache
        stats = prune_ast_cache(
            target_cache,
            active_cli_version=args.active_version,
            max_mb=args.max_mb,
            max_files=args.max_files,
        )
        if args.json:
            print(json.dumps(stats, ensure_ascii=False))
        else:
            print(
                f"prune-cache: removed_dirs={stats['removed_dirs']} "
                f"removed_files={stats['removed_files']} freed_bytes={stats['freed_bytes']}"
            )
        return 0

    if args.subcommand == "check-ignore":
        report = check_graphifyignore(repo_root)
        if args.json:
            print(json.dumps(report, ensure_ascii=False))
        else:
            for s in report["unignored_subgraphs"]:
                print(f"⚠️ subgrafo não ignorado: {s}")
            for e in report["stale_entries"]:
                print(f"⚠️ entrada inexistente no .graphifyignore: {e}")
        return 0

    return 0


if __name__ == "__main__":
    sys.exit(main())
