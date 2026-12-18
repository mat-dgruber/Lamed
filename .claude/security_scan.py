#!/usr/bin/env python3
"""AG Kit security scanner.

Performs lightweight, local checks for dependency hygiene, hard-coded secrets,
dangerous code patterns, and common security misconfiguration.

The scanner is intentionally dependency-free. It is a guardrail, not a
replacement for a full SAST/SCA product.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tokenize
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

def _configure_stdio_utf8() -> None:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, io.UnsupportedOperation, ValueError, OSError):
            pass


_configure_stdio_utf8()

SECRET_PATTERNS: tuple[tuple[str, str, str], ...] = (
    (r"api[_-]?key\s*[=:]\s*[\"'][^\"']{10,}[\"']", "API Key", "high"),
    (r"token\s*[=:]\s*[\"'][^\"']{10,}[\"']", "Token", "high"),
    (r"bearer\s+[a-zA-Z0-9\-_.]{16,}", "Bearer Token", "critical"),
    (r"AKIA[0-9A-Z]{16}", "AWS Access Key", "critical"),
    (r"aws[_-]?secret[_-]?access[_-]?key\s*[=:]\s*[\"'][^\"']+[\"']", "AWS Secret", "critical"),
    (r"AZURE[_-]?[A-Z_]+\s*[=:]\s*[\"'][^\"']+[\"']", "Azure Credential", "critical"),
    (r"GOOGLE[_-]?[A-Z_]+\s*[=:]\s*[\"'][^\"']+[\"']", "GCP Credential", "critical"),
    (r"password\s*[=:]\s*[\"'][^\"']{6,}[\"']", "Password", "high"),
    (r"(?:mongodb|postgres(?:ql)?|mysql|redis):\/\/[^\s\"']+", "Database Connection String", "critical"),
    (r"-----BEGIN\s+(?:RSA|PRIVATE|EC|OPENSSH)\s+KEY-----", "Private Key", "critical"),
    (r"ssh-rsa\s+[A-Za-z0-9+/]{80,}", "SSH Key", "critical"),
    (r"eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", "JWT Token", "high"),
)

DANGEROUS_PATTERNS: tuple[tuple[str, str, str, str, bool], ...] = (
    (r"\beval\s*\(", "eval() usage", "critical", "Code injection risk", False),
    (r"\bexec\s*\(", "exec() usage", "critical", "Code injection risk", False),
    (r"new\s+Function\s*\(", "Function constructor", "high", "Code injection risk", False),
    (r"child_process\.exec\s*\(", "child_process.exec", "high", "Command injection risk", False),
    (r"subprocess\.(?:call|run|Popen)\s*\([^\n]*shell\s*=\s*True", "subprocess shell=True", "high", "Command injection risk", False),
    (r"dangerouslySetInnerHTML", "dangerouslySetInnerHTML", "high", "XSS risk", False),
    (r"\.innerHTML\s*=", "innerHTML assignment", "medium", "XSS risk", False),
    (r"document\.write\s*\(", "document.write", "medium", "XSS risk", False),
    (r"[\"'][^\"']*\+\s*[a-zA-Z_]\w*\s*\+\s*[\"'][^\n]*(?:SELECT|INSERT|UPDATE|DELETE)", "SQL string concatenation", "critical", "SQL injection risk", True),
    (r"f[\"'][^\"']*(?:SELECT|INSERT|UPDATE|DELETE)[^\"']*\{", "SQL f-string", "critical", "SQL injection risk", True),
    (r"verify\s*=\s*False", "SSL verification disabled", "high", "MITM risk", False),
    (r"--insecure\b", "Insecure flag", "medium", "Security disabled", False),
    (r"disable[_-]?ssl", "SSL disabled", "high", "MITM risk", False),
    (r"pickle\.loads?\s*\(", "pickle usage", "high", "Unsafe deserialization risk", False),
    (r"yaml\.load\s*\(", "yaml.load usage", "high", "Unsafe deserialization risk", False),
    (r"ldap://[a-zA-Z0-9_\-\.]+(:389)?\b", "Unencrypted LDAP URL", "high", "Cleartext transmission risk", True),
    (r"localStorage\.setItem\s*\(\s*['\"][^'\"]*(?:token|jwt|session|auth)[^'\"]*['\"]", "Insecure token storage", "high", "Sensitive data exposure", True),
    (r"(?:simple_bind_s|ldap_bind)\s*\(", "Direct LDAP bind", "medium", "Verify pre-bind rate limit against AD account lockout", False),
    (r"ini_set\s*\(\s*['\"]display_errors['\"]\s*,\s*['\"]?(?:1|On|true)", "PHP display_errors enabled", "high", "Verbose error exposure", True),
    (r"['\"]?send_default_pii['\"]?\s*(?:=>|[:=])\s*true\b", "APM send_default_pii enabled", "high", "APM PII/Secret leakage", True),
    (r"file_get_contents\s*\(\s*\$_(?:GET|POST|REQUEST)", "PHP file_get_contents with user input", "high", "SSRF risk", True),
    (r"curl_setopt\s*\([^,]+,\s*CURLOPT_URL\s*,\s*\$_(?:GET|POST|REQUEST)", "PHP curl_setopt CURLOPT_URL with user input", "high", "SSRF risk", True),
)

_BEARER_LITERAL_RE = re.compile(
    r"['\"]Authorization['\"]\s*(?:\]\s*=|[:=])\s*['\"`]Bearer\s+(?!\$\{)[^\s'\"`]+",
    re.IGNORECASE,
)
_FINANCIAL_CTX_RE = re.compile(
    r"(?:(?:^|(?<![A-Za-z0-9])|(?<=[a-z0-9])(?=[A-Z]))(?:[Tt]ransfers?|[Pp]ayouts?|[Cc]heckouts?|[Pp]ix)(?![a-z]))|(?:(?:^|(?<![A-Za-z0-9]))(?:TRANSFERS?|PAYOUTS?|CHECKOUTS?|PIX)(?![A-Za-z0-9]))"
)

SEVERITY_RANK = {"none": 99, "low": 1, "medium": 2, "high": 3, "critical": 4}
SKIP_DIRS = {
    "node_modules", ".git", "dist", "build", "__pycache__", ".venv", "venv",
    ".next", ".agents", ".agent", ".tox", ".mypy_cache", ".pytest_cache",
    "coverage", ".coverage", "vendor",
}
MAX_FILE_BYTES = 2 * 1024 * 1024
CODE_EXTENSIONS = {".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".go", ".java", ".rb", ".php", ".html", ".twig", ".ctp", ".xml", ".xhtml", ".jsp"}
CONFIG_EXTENSIONS = {".json", ".yaml", ".yml", ".toml", ".env", ".ini", ".conf", ".tf", ".hcl", ".properties"}
CONFIG_FILENAMES = {".htaccess"}
IAM_BUCKET_EXTENSIONS = {".tf", ".hcl", ".yaml", ".yml", ".json"}
EXAMPLE_ENV_SUFFIXES = (".example", ".sample", ".template")
PLACEHOLDER_MARKERS = (
    "YOUR_", "EXAMPLE", "CHANGEME", "CHANGE_ME", "REPLACE_ME", "PLACEHOLDER",
    "DUMMY", "SAMPLE", "FAKE_", "TEST_TOKEN", "TEST_KEY", "OP://",
)
SELF_PATH = Path(__file__).resolve()


def _new_result(tool: str, status: str) -> dict[str, Any]:
    return {"tool": tool, "findings": [], "status": status, "scanned_files": 0}


def _is_example_env(path: Path) -> bool:
    name = path.name.lower()
    return name.startswith(".env") and name.endswith(EXAMPLE_ENV_SUFFIXES)


_SUPPRESSION_RE = re.compile(r"(?:agkit:\s*allow-secret|(?:#|//)\s*nosec\b)", re.IGNORECASE)


def _is_suppressed(source_line: str) -> bool:
    return bool(_SUPPRESSION_RE.search(source_line))


def _read_text_safe(path: Path) -> str | None:
    try:
        if path.stat().st_size > MAX_FILE_BYTES:
            return None
        raw = path.read_bytes()
    except OSError:
        return None
    if b"\x00" in raw:
        return None
    return raw.decode("utf-8", errors="ignore")


def _resolve_paths(project: Path, paths: list[str] | None) -> list[Path] | None:
    if paths is None:
        return None
    resolved: list[Path] = []
    for raw in paths:
        candidate = Path(raw)
        if not candidate.is_absolute():
            candidate = project / candidate
        try:
            candidate = candidate.resolve()
        except OSError:
            continue
        if candidate.is_file() and candidate != SELF_PATH:
            resolved.append(candidate)
    return resolved


def _matches_extension_or_special(path: Path, extensions: set[str]) -> bool:
    name = path.name.lower()
    return path.suffix.lower() in extensions or name.startswith(".env") or name in CONFIG_FILENAMES


def _iter_files(project: Path, extensions: set[str], explicit_paths: list[Path] | None = None):
    if explicit_paths is not None:
        for path in explicit_paths:
            if _matches_extension_or_special(path, extensions) and not _is_example_env(path):
                yield path
        return
    if project.is_file():
        if _matches_extension_or_special(project, extensions) and not _is_example_env(project):
            yield project
        return
    for root, dirs, files in os.walk(project):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for filename in files:
            path = Path(root) / filename
            if path.resolve() == SELF_PATH:
                continue
            if _matches_extension_or_special(path, extensions) and not _is_example_env(path):
                yield path


def _relative(path: Path, project: Path) -> str:
    if project.is_file():
        return path.name
    try:
        return path.relative_to(project).as_posix()
    except ValueError:
        return path.as_posix()


def _is_placeholder(value: str) -> bool:
    if "op://" in value.lower():
        return True
    upper = value.upper()
    return any(marker in upper for marker in PLACEHOLDER_MARKERS)


def _redact(value: str) -> str:
    value = value.strip().replace("\n", " ")
    if len(value) <= 12:
        return "<redacted>"
    return f"{value[:4]}…{value[-4:]}"


def _python_code_without_strings(text: str) -> list[str]:
    lines = [list(line) for line in text.splitlines(keepends=True)]
    try:
        tokens = tokenize.generate_tokens(io.StringIO(text).readline)
        for tok in tokens:
            if tok.type not in {tokenize.STRING, tokenize.COMMENT}:
                continue
            (srow, scol), (erow, ecol) = tok.start, tok.end
            for row in range(srow, erow + 1):
                if not (1 <= row <= len(lines)):
                    continue
                start = scol if row == srow else 0
                end = ecol if row == erow else len(lines[row - 1])
                for col in range(start, min(end, len(lines[row - 1]))):
                    if lines[row - 1][col] not in "\r\n":
                        lines[row - 1][col] = " "
    except (tokenize.TokenError, IndentationError):
        pass
    return ["".join(line) for line in lines]


def _generic_code_without_strings(text: str) -> list[str]:
    cleaned = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), text, flags=re.DOTALL)
    output: list[str] = []
    string_re = re.compile(r"(?:\"(?:\\.|[^\"\\])*\"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)")
    for line in cleaned.splitlines(keepends=True):
        no_comment = re.sub(r"//.*$", "", line)
        output.append(string_re.sub("", no_comment))
    return output


def _python_code_without_comments(text: str) -> list[str]:
    lines = [list(line) for line in text.splitlines(keepends=True)]
    try:
        tokens = tokenize.generate_tokens(io.StringIO(text).readline)
        for tok in tokens:
            if tok.type != tokenize.COMMENT:
                continue
            (srow, scol), (erow, ecol) = tok.start, tok.end
            for row in range(srow, erow + 1):
                if not (1 <= row <= len(lines)):
                    continue
                start = scol if row == srow else 0
                end = ecol if row == erow else len(lines[row - 1])
                for col in range(start, min(end, len(lines[row - 1]))):
                    if lines[row - 1][col] not in "\r\n":
                        lines[row - 1][col] = " "
    except (tokenize.TokenError, IndentationError):
        pass
    return ["".join(line) for line in lines]


def _generic_code_without_comments(text: str) -> list[str]:
    cleaned = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), text, flags=re.DOTALL)
    output: list[str] = []
    for line in cleaned.splitlines(keepends=True):
        # ponytail: "//" precedido de ":" é URL (ldap://, https://), não comentário
        output.append(re.sub(r"(?<!:)//.*$", "", line))
    return output


def scan_dependencies(project_path: str) -> dict[str, Any]:
    project = Path(project_path)
    if project.is_file():
        project = project.parent
    result = _new_result("dependency_scanner", "[OK] Supply chain checks passed")

    ecosystems = {
        "node": (["package.json"], ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb"]),
        "python": (["pyproject.toml", "setup.py", "setup.cfg", "requirements.in"], ["poetry.lock", "Pipfile.lock", "uv.lock", "requirements.txt"]),
        "ruby": (["Gemfile"], ["Gemfile.lock"]),
        "rust": (["Cargo.toml"], ["Cargo.lock"]),
        "go": (["go.mod"], ["go.sum"]),
    }
    for name, (manifests, locks) in ecosystems.items():
        if any((project / f).exists() for f in manifests) and not any((project / f).exists() for f in locks):
            result["findings"].append({
                "type": "Missing lock file",
                "severity": "high",
                "ecosystem": name,
                "message": f"{name}: manifest found but no supported lock file is present.",
            })

    if (project / "package.json").exists():
        try:
            proc = subprocess.run(
                [shutil.which("npm") or "npm", "audit", "--json"], cwd=project, capture_output=True,  # Windows: npm.cmd
                encoding="utf-8", errors="replace", timeout=90, check=False,
            )
            raw = proc.stdout.strip() or proc.stderr.strip()
            if raw:
                data = json.loads(raw)
                metadata = data.get("metadata", {}).get("vulnerabilities", {})
                counts = {key: int(metadata.get(key, 0) or 0) for key in ("critical", "high", "moderate", "low")}
                result["npm_audit"] = counts
                for severity in ("critical", "high"):
                    if counts[severity]:
                        result["findings"].append({
                            "type": "npm audit", "severity": severity,
                            "message": f"{counts[severity]} {severity} dependency vulnerabilities.",
                        })
        except FileNotFoundError:
            result["notes"] = ["npm is unavailable; npm audit was skipped."]
        except subprocess.TimeoutExpired:
            result["notes"] = ["npm audit timed out."]
        except (json.JSONDecodeError, OSError) as exc:
            result["notes"] = [f"npm audit output could not be parsed: {exc}"]

    if result["findings"]:
        result["status"] = "[!] Dependency risks found"
    return result


def scan_secrets(project_path: str, explicit_paths: list[Path] | None = None) -> dict[str, Any]:
    project = Path(project_path).resolve()
    result = _new_result("secret_scanner", "[OK] No secrets detected")
    counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}

    for path in _iter_files(project, CODE_EXTENSIONS | CONFIG_EXTENSIONS, explicit_paths):
        content = _read_text_safe(path)
        if content is None:
            continue
        result["scanned_files"] += 1
        lines_list = content.splitlines()
        for pattern, secret_type, severity in SECRET_PATTERNS:
            for match in re.finditer(pattern, content, re.IGNORECASE):
                matched = match.group(0)
                line = content.count("\n", 0, match.start()) + 1
                source_line = lines_list[line - 1] if 0 < line <= len(lines_list) else ""
                if _is_placeholder(matched) or _is_suppressed(source_line):
                    continue
                result["findings"].append({
                    "file": _relative(path, project), "line": line, "type": secret_type,
                    "severity": severity, "preview": _redact(matched),
                })
                counts[severity] += 1

    result["by_severity"] = counts
    if counts["critical"]:
        result["status"] = "[!!] CRITICAL: Potential secrets exposed"
    elif counts["high"]:
        result["status"] = "[!] HIGH: Potential secrets found"
    elif sum(counts.values()):
        result["status"] = "[?] Potential secrets need review"
    return result


def scan_code_patterns(project_path: str, explicit_paths: list[Path] | None = None) -> dict[str, Any]:
    project = Path(project_path).resolve()
    result = _new_result("pattern_scanner", "[OK] No dangerous patterns")
    by_category: dict[str, int] = {}

    for path in _iter_files(project, CODE_EXTENSIONS, explicit_paths):
        text = _read_text_safe(path)
        if text is None:
            continue
        result["scanned_files"] += 1
        lines = _python_code_without_strings(text) if path.suffix.lower() == ".py" else _generic_code_without_strings(text)
        lines_raw = _python_code_without_comments(text) if path.suffix.lower() == ".py" else _generic_code_without_comments(text)
        original = text.splitlines()
        for line_number, code_line in enumerate(lines, 1):
            source_line = original[line_number - 1] if line_number <= len(original) else ""
            if _is_suppressed(source_line):
                continue
            raw_line = lines_raw[line_number - 1] if line_number <= len(lines_raw) else code_line
            for pattern, name, severity, category, match_raw in DANGEROUS_PATTERNS:
                target_line = raw_line if match_raw else code_line
                if re.search(pattern, target_line, re.IGNORECASE):
                    snippet = source_line.strip()[:120]
                    result["findings"].append({
                        "file": _relative(path, project), "line": line_number,
                        "pattern": name, "severity": severity, "category": category,
                        "snippet": snippet,
                    })
                    by_category[category] = by_category.get(category, 0) + 1
        for line_number, raw_line in enumerate(lines_raw, 1):
            source_line = original[line_number - 1] if line_number <= len(original) else ""
            if _is_suppressed(source_line):
                continue
            if _BEARER_LITERAL_RE.search(raw_line):
                window = lines_raw[max(0, line_number - 6) : min(len(lines_raw), line_number + 5)]
                if any(_FINANCIAL_CTX_RE.search(w_line) for w_line in window):
                    snippet = source_line.strip()[:120]
                    cat = "Consider DPoP (RFC 9449) sender-constrained tokens"
                    result["findings"].append({
                        "file": _relative(path, project), "line": line_number,
                        "pattern": "Static Bearer on financial endpoint", "severity": "medium", "category": cat,
                        "snippet": snippet,
                    })
                    by_category[cat] = by_category.get(cat, 0) + 1
    result["by_category"] = by_category
    critical = sum(f["severity"] == "critical" for f in result["findings"])
    high = sum(f["severity"] == "high" for f in result["findings"])
    if critical:
        result["status"] = f"[!!] CRITICAL: {critical} dangerous pattern(s)"
    elif high:
        result["status"] = f"[!] HIGH: {high} risky pattern(s)"
    elif result["findings"]:
        result["status"] = "[?] Patterns need review"
    return result


def _looks_like_web_project(project: Path) -> bool:
    indicators = (
        "package.json", "next.config.js", "next.config.mjs", "vite.config.ts",
        "vite.config.js", "nuxt.config.ts", "angular.json", "nginx.conf",
    )
    return any((project / name).exists() for name in indicators)


def scan_configuration(project_path: str, explicit_paths: list[Path] | None = None) -> dict[str, Any]:
    project = Path(project_path).resolve()
    result = _new_result("config_scanner", "[OK] Configuration checks passed")
    if project.is_file() and explicit_paths is None:
        return result
    checks: dict[str, Any] = {}
    patterns: tuple[tuple[str, str, str, set[str] | None], ...] = (
        (r'"DEBUG"\s*:\s*true', "Debug mode enabled", "high", None),
        (r"\bdebug\s*=\s*True", "Debug mode enabled", "high", None),
        (r'^\s*(?:export\s+|-\s+)?["\']?APP_DEBUG["\']?\s*[:=]\s*["\']?(?:true|1)["\']?(?:\s|$)', "Laravel/App debug mode enabled", "high", None),
        (r'^\s*display_errors\s*=\s*["\']?(?:On|1|true)["\']?(?:\s|$)', "PHP display_errors enabled", "high", None),
        (r'^\s*php_(?:admin_)?(?:flag|value)\s+display_errors\s+["\']?(?:On|1|true)["\']?(?:\s|$)', "PHP display_errors enabled", "high", None),
        (r'^\s*(?:php_(?:admin_)?(?:flag|value)\s+)?session\.cookie_secure\s*(?:=|\s)\s*["\']?(?:0|false|off)["\']?(?:\s|$)', "Session cookie without Secure flag", "high", None),
        (r'^\s*(?:php_(?:admin_)?(?:flag|value)\s+)?session\.cookie_httponly\s*(?:=|\s)\s*["\']?(?:0|false|off)["\']?(?:\s|$)', "Session cookie without HttpOnly flag", "high", None),
        (r"['\"]?send_default_pii['\"]?\s*(?:=>|[:=])\s*true\b", "APM send_default_pii enabled", "high", None),
        (r"\b(?:allUsers|allAuthenticatedUsers)\b", "Public Cloud Storage IAM (allUsers)", "critical", IAM_BUCKET_EXTENSIONS),
        (r'"CORS_ALLOW_ALL"\s*:\s*true', "CORS allows every origin", "high", None),
        (r'Access-Control-Allow-Origin[^\n]*[\"\']\*[\"\']', "CORS wildcard", "high", None),
        (r"allowCredentials[^\n]*true[^\n]*origin[^\n]*\*", "Credentials with wildcard CORS", "critical", None),
    )

    extra_names = {"next.config.js", "next.config.mjs", "next.config.ts", "webpack.config.js", ".eslintrc.js", "nginx.conf"} | CONFIG_FILENAMES
    header_files = {"next.config.js", "next.config.mjs", "next.config.ts", "middleware.ts", "middleware.js", "nginx.conf", "vercel.json"}
    header_pattern = re.compile(
        r"Content-Security-Policy|Strict-Transport-Security|X-Frame-Options|frame-ancestors|Referrer-Policy",
        re.IGNORECASE,
    )
    has_security_headers = False

    if explicit_paths is not None:
        candidates = [
            p for p in explicit_paths
            if (p.suffix.lower() in CONFIG_EXTENSIONS or p.name.lower() in extra_names or p.name.startswith(".env"))
            and not _is_example_env(p)
        ]
    else:
        candidates = []
        for root, dirs, files in os.walk(project):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for filename in files:
                path = Path(root) / filename
                if path.resolve() == SELF_PATH:
                    continue
                if (path.suffix.lower() not in CONFIG_EXTENSIONS and filename.lower() not in extra_names and not filename.startswith(".env")) or _is_example_env(path):
                    continue
                candidates.append(path)

    for path in candidates:
        content = _read_text_safe(path)
        if content is None:
            continue
        result["scanned_files"] += 1
        if path.name in header_files and header_pattern.search(content):
            has_security_headers = True
        suffix = path.suffix.lower()
        for line_number, line_text in enumerate(content.splitlines(), 1):
            stripped = line_text.lstrip()
            if not stripped or stripped.startswith(("#", "//", ";")):
                continue
            if _is_suppressed(line_text):
                continue
            for pattern, issue, severity, allowed_exts in patterns:
                if allowed_exts is not None and suffix not in allowed_exts:
                    continue
                if re.search(pattern, line_text, re.IGNORECASE):
                    result["findings"].append({
                        "file": _relative(path, project), "line": line_number,
                        "issue": issue, "severity": severity,
                    })

    if explicit_paths is None and _looks_like_web_project(project):
        checks["security_headers_config"] = has_security_headers
        if not checks["security_headers_config"]:
            result["findings"].append({
                "issue": "No obvious security-header configuration found",
                "severity": "medium",
                "recommendation": "Configure CSP, HSTS, frame-ancestors/X-Frame-Options, and Referrer-Policy as appropriate.",
            })
    else:
        checks["security_headers_config"] = "not_applicable"
    result["checks"] = checks

    if any(f["severity"] == "critical" for f in result["findings"]):
        result["status"] = "[!!] CRITICAL: Configuration issues"
    elif any(f["severity"] == "high" for f in result["findings"]):
        result["status"] = "[!] HIGH: Configuration review needed"
    elif result["findings"]:
        result["status"] = "[?] Configuration review recommended"
    return result


def run_full_scan(project_path: str, scan_type: str = "all", paths: list[str] | None = None) -> dict[str, Any]:
    project_dir = Path(project_path).resolve()
    project = str(project_dir)
    explicit_paths = _resolve_paths(project_dir, paths)
    report: dict[str, Any] = {
        "project": project,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "scan_type": scan_type,
        "scans": {},
        "summary": {"total_findings": 0, "critical": 0, "high": 0, "medium": 0, "low": 0, "overall_status": "[OK] SECURE"},
    }
    scanners: dict[str, tuple[str, Callable[..., dict[str, Any]]]] = {
        "deps": ("dependencies", scan_dependencies),
        "secrets": ("secrets", scan_secrets),
        "patterns": ("code_patterns", scan_code_patterns),
        "config": ("configuration", scan_configuration),
    }
    for key, (name, scanner) in scanners.items():
        if scan_type not in {"all", key}:
            continue
        if explicit_paths is not None and key == "deps":
            continue
        scan_result = scanner(project) if key == "deps" else scanner(project, explicit_paths)
        report["scans"][name] = scan_result
        findings = scan_result.get("findings", [])
        report["summary"]["total_findings"] += len(findings)
        for finding in findings:
            severity = finding.get("severity", "low")
            if severity in {"critical", "high", "medium", "low"}:
                report["summary"][severity] += 1

    summary = report["summary"]
    if summary["critical"]:
        summary["overall_status"] = "[!!] CRITICAL ISSUES FOUND"
    elif summary["high"]:
        summary["overall_status"] = "[!] HIGH RISK ISSUES"
    elif summary["total_findings"]:
        summary["overall_status"] = "[?] REVIEW RECOMMENDED"
    return report


def _should_fail(report: dict[str, Any], threshold: str) -> bool:
    if threshold == "none":
        return False
    required_rank = SEVERITY_RANK[threshold]
    return any(
        report["summary"].get(severity, 0) > 0 and rank >= required_rank
        for severity, rank in SEVERITY_RANK.items()
        if severity != "none"
    )


def _print_compact(report: dict[str, Any]) -> None:
    for scan in report["scans"].values():
        for finding in scan.get("findings", []):
            file_path = finding.get("file", "<project>")
            line = finding.get("line")
            loc = f"{file_path}:{line}" if line is not None else file_path
            severity = str(finding.get("severity", "low")).upper()
            label = finding.get("pattern") or finding.get("type") or finding.get("issue") or "Security issue"
            print(f"{loc} — [{severity}] {label}")


def main() -> int:
    _configure_stdio_utf8()
    parser = argparse.ArgumentParser(description="Run lightweight AG Kit security checks")
    parser.add_argument("project_path", nargs="?", default=".", help="Project directory to scan")
    parser.add_argument("--scan-type", choices=["all", "deps", "secrets", "patterns", "config"], default="all")
    parser.add_argument("--output", choices=["json", "summary", "compact"], default="json")
    parser.add_argument(
        "--paths", nargs="+", default=None,
        help="Scan only the given relative or absolute file paths (skips dependency audit)",
    )
    parser.add_argument(
        "--fail-on", choices=["none", "low", "medium", "high", "critical"], default="high",
        help="Return exit code 1 when a finding at or above this severity exists (default: high)",
    )
    args = parser.parse_args()
    project = Path(args.project_path).resolve()
    if not project.exists():
        print(json.dumps({"error": f"Path not found: {project}"}))
        return 2

    report = run_full_scan(str(project), args.scan_type, args.paths)
    if args.output == "compact":
        _print_compact(report)
    elif args.output == "summary":
        summary = report["summary"]
        print(f"\n{'=' * 60}\nSecurity Scan: {report['project']}\n{'=' * 60}")
        print(f"Status: {summary['overall_status']}")
        print(f"Total Findings: {summary['total_findings']}")
        print(f"  Critical: {summary['critical']}\n  High: {summary['high']}\n  Medium: {summary['medium']}\n  Low: {summary['low']}")
        print("=" * 60)
        for name, scan in report["scans"].items():
            print(f"\n{name.upper()}: {scan['status']}")
            for finding in scan.get("findings", [])[:10]:
                print(f"  - {finding}")
    else:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    return 1 if _should_fail(report, args.fail_on) else 0


if __name__ == "__main__":
    raise SystemExit(main())
