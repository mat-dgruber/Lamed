#!/usr/bin/env python3
"""stack_detector.py — Detecção unificada de stacks em travessia única (os.walk).

Equivalente 100% semântico ao `templates/detect_stack.sh`, cobrindo os 14 alvos
canônicos (`python`, `node`, `php`, `go`, `rust`, `java`, `backend`, `frontend`,
`api`, `mobile`, `desktop`, `docker`, `ci`, `legacy`) além de aliases e extras
(`node_ts`, `java_kt`, `csharp`, `db`, `openapi`, `godot`, `machine-learning`).

Modos CLI:
  stack_detector.py [--project <dir>] --all --json
  stack_detector.py [--project <dir>] --table
  stack_detector.py [--project <dir>] <alvo> [--list]
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
from pathlib import Path

CANONICAL_TARGETS: tuple[str, ...] = (
    "python",
    "node",
    "php",
    "go",
    "rust",
    "java",
    "backend",
    "frontend",
    "api",
    "mobile",
    "desktop",
    "docker",
    "ci",
    "legacy",
)

EXTRA_TARGETS: tuple[str, ...] = (
    "godot",
    "machine-learning",
    "node_ts",
    "java_kt",
    "csharp",
    "db",
    "openapi",
)

ALL_TARGETS: tuple[str, ...] = CANONICAL_TARGETS + EXTRA_TARGETS

PRUNE: set[str] = {
    "node_modules",
    ".venv",
    "venv",
    "vendor",
    "__pycache__",
    ".git",
    "dist",
    "build",
    ".agents",
    ".claude",
    ".gemini",
    ".worktrees",
    ".angular",
    ".next",
    ".nuxt",
    "target",
    "graphify-out",
    "Pods",
    "bower_components",
}

JAVA_LEGADO_ATE = 8
PHP_LEGADO_ATE = 7

PY_WEB_RE = re.compile(r"fastapi|django|flask|starlette|litestar|sanic|tornado|aiohttp")
NODE_API_RE = re.compile(r'"(express|fastify|@nestjs/core|koa|hono|@hapi/hapi)"')
NODE_UI_RE = re.compile(r'"(react|react-dom|vue|@angular/core|svelte|next|nuxt|solid-js|astro|preact|lit)"')
JVM_WEB_RE = re.compile(
    r"spring-boot|quarkus|micronaut|io\.ktor|jakarta\.|javax\.servlet|dropwizard|io\.vertx|helidon"
)
JVM_API_RE = re.compile(
    r"spring-boot-starter-web|quarkus-rest|quarkus-resteasy|micronaut-http-server|ktor-server|jakarta\.ws\.rs|javax\.ws\.rs"
)
ANDROID_RE = re.compile(r"com\.android|plugins\.android|^[ \t]*android[ \t]*\{", re.MULTILINE)
NODE_STUB_RE = re.compile(r'^\{"type":"[a-z]+"\}$')
PHP_LARAVEL_SYMFONY_RE = re.compile(r"laravel/framework|symfony/")
PHP_LARAVEL_RE = re.compile(r"laravel/framework")
RUST_WEB_RE = re.compile(r"actix-web|axum|rocket")
MOBILE_PKG_RE = re.compile(r'"(react-native|expo)"')
DESKTOP_PKG_RE = re.compile(r'"(electron|@tauri-apps/api|tauri)"')
ML_DEPS_RE = re.compile(r"\b(mlflow|torch|scikit-learn|tensorflow|transformers)\b", re.IGNORECASE)
DB_DEPS_RE = re.compile(
    r"\b(sqlalchemy|psycopg|asyncpg|pymysql|prisma|drizzle|typeorm|sequelize|knex|mongoose|hibernate|gorm|sqlx|diesel|sea-orm|entityframework|dapper|eloquent|doctrine)\b",
    re.IGNORECASE,
)
OPENAPI_DEPS_RE = re.compile(
    r"fastapi|flasgger|drf-spectacular|@nestjs/swagger|swagger-ui|@scalar|swaggo|utoipa|springdoc|swashbuckle",
    re.IGNORECASE,
)

JAVA_VER_DECL_RE = re.compile(
    r"(?:java\.version|maven\.compiler\.(?:source|target|release))>[ \t]*[0-9.]+"
    r"|<(?:release|source|target)>[ \t]*[0-9.]+"
    r"|(?:source|target)Compatibility[^0-9\n]*[0-9._]+"
    r"|JavaLanguageVersion\.of\([0-9]+"
    r"|jvmTarget[^0-9\n]*[0-9._]+"
)
JAVA_VER_TAIL_RE = re.compile(r"[0-9][0-9._]*$")
PHP_Constraint_RE = re.compile(r'"php"[ \t]*:[ \t]*"([^"]*)"')
PHP_NUM_RE = re.compile(r"(?:^|[^0-9.])([0-9]+)")


def _configure_stdio_utf8() -> None:
    """Configura stdin/stdout/stderr em UTF-8 e newline LF (evita \\r\\n no Git Bash Windows)."""
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace", newline="\n")
            except (AttributeError, io.UnsupportedOperation, ValueError, OSError):
                try:
                    stream.reconfigure(encoding="utf-8", errors="replace")
                except (AttributeError, io.UnsupportedOperation, ValueError, OSError):
                    pass


def _to_posix_rel(dir_path: Path, project_root: Path) -> str:
    try:
        rel = dir_path.relative_to(project_root)
    except ValueError:
        return "."
    parts = rel.parts
    if not parts:
        return "."
    return "./" + "/".join(parts)


def _parent_posix(rel_dir: str) -> str:
    if rel_dir in (".", "./"):
        return "."
    idx = rel_dir.rfind("/")
    if idx <= 1:
        return "."
    return rel_dir[:idx]


def _extract_java_ver_from_text(content: str) -> int | None:
    versions: list[int] = []
    for m in JAVA_VER_DECL_RE.finditer(content):
        snippet = m.group(0)
        tm = JAVA_VER_TAIL_RE.search(snippet)
        if not tm:
            continue
        raw = tm.group(0)
        m1 = re.match(r"^1[._]([0-9]+)", raw)
        if m1:
            num_str = m1.group(1)
        else:
            num_str = re.split(r"[._]", raw)[0]
        if num_str.isdigit():
            versions.append(int(num_str))
    return max(versions) if versions else None


def _extract_php_max_ver(content: str) -> int | None:
    nums: list[int] = []
    for m in PHP_Constraint_RE.finditer(content):
        constraint = f'"{m.group(1)}"'
        for nm in PHP_NUM_RE.finditer(constraint):
            val = nm.group(1)
            if val.isdigit():
                nums.append(int(val))
    return max(nums) if nums else None


def detect_all_stacks(project: Path) -> dict[str, list[str]]:
    """Percorre `project` até profundidade 4 (como `find . -maxdepth 4`) e retorna os diretórios de cada alvo."""
    root = project.resolve()
    raw_sets: dict[str, set[str]] = {k: set() for k in ALL_TARGETS}
    if not root.is_dir():
        return {k: [] for k in ALL_TARGETS}

    # Mapas auxiliares indexados por diretório relativo POSIX ("." ou "./sub")
    jvm_candidates: set[str] = set()
    android_dirs: set[str] = set()
    jvm_files_content: dict[str, list[str]] = {}
    composer_dirs: dict[str, str] = {}
    index_php_dirs: set[str] = set()
    legacy_candidate_found = False

    # Read cache para evitar releituras dentro da única travessia
    def _read(p: Path) -> str:
        try:
            return p.read_text(encoding="utf-8", errors="replace")
        except OSError:
            return ""

    for cur_root, dirs, files in os.walk(root):
        cur_path = Path(cur_root)
        try:
            rel_parts = cur_path.relative_to(root).parts
        except ValueError:
            continue
        dir_depth = len(rel_parts)  # "." = 0; arquivos em cur_path têm depth = dir_depth + 1

        # Poda diretórios ignorados
        pruned_dirs: list[str] = []
        for d in dirs:
            if d in PRUNE or d.endswith(".egg-info"):
                continue
            child_depth = dir_depth + 1
            # Diretório workflows em */.github/workflows (depth <= 4)
            if d == "workflows" and child_depth <= 4 and rel_parts and rel_parts[-1] == ".github":
                wf_rel = "./" + "/".join((*rel_parts, d))
                raw_sets["ci"].add(wf_rel)
            if child_depth < 4:
                pruned_dirs.append(d)
        dirs[:] = pruned_dirs

        # Arquivos neste diretório estão na profundidade dir_depth + 1 (máximo 4)
        if dir_depth + 1 > 4:
            continue

        rel_dir = "." if not rel_parts else "./" + "/".join(rel_parts)

        for fname in files:
            fpath = cur_path / fname

            # Python
            if fname in ("pyproject.toml", "requirements.txt", "setup.py"):
                raw_sets["python"].add(rel_dir)
                if fname in ("pyproject.toml", "requirements.txt"):
                    txt = _read(fpath)
                    if PY_WEB_RE.search(txt):
                        raw_sets["backend"].add(rel_dir)
                    if "fastapi" in txt:
                        raw_sets["api"].add(rel_dir)
                    if ML_DEPS_RE.search(txt):
                        raw_sets["machine-learning"].add(rel_dir)
                    if DB_DEPS_RE.search(txt):
                        raw_sets["db"].add(rel_dir)
                    if OPENAPI_DEPS_RE.search(txt):
                        raw_sets["openapi"].add(rel_dir)
            elif fname.startswith("requirements") and fname.endswith(".txt"):
                txt = _read(fpath)
                if ML_DEPS_RE.search(txt):
                    raw_sets["machine-learning"].add(rel_dir)
                if DB_DEPS_RE.search(txt):
                    raw_sets["db"].add(rel_dir)

            # Node / Frontend / Mobile / Desktop
            elif fname == "package.json":
                txt = _read(fpath)
                compact = re.sub(r"\s+", "", txt)
                if not NODE_STUB_RE.match(compact):
                    raw_sets["node"].add(rel_dir)
                    raw_sets["node_ts"].add(rel_dir)
                if NODE_API_RE.search(txt):
                    raw_sets["backend"].add(rel_dir)
                    raw_sets["api"].add(rel_dir)
                if NODE_UI_RE.search(txt):
                    raw_sets["frontend"].add(rel_dir)
                if MOBILE_PKG_RE.search(txt):
                    raw_sets["mobile"].add(rel_dir)
                if DESKTOP_PKG_RE.search(txt):
                    raw_sets["desktop"].add(rel_dir)
                if DB_DEPS_RE.search(txt):
                    raw_sets["db"].add(rel_dir)
                if OPENAPI_DEPS_RE.search(txt):
                    raw_sets["openapi"].add(rel_dir)

            # PHP
            elif fname == "composer.json":
                legacy_candidate_found = True
                txt = _read(fpath)
                composer_dirs[rel_dir] = txt
                raw_sets["php"].add(rel_dir)
                if PHP_LARAVEL_SYMFONY_RE.search(txt):
                    raw_sets["backend"].add(rel_dir)
                if PHP_LARAVEL_RE.search(txt):
                    raw_sets["api"].add(rel_dir)
                if DB_DEPS_RE.search(txt):
                    raw_sets["db"].add(rel_dir)

            elif fname == "index.php":
                legacy_candidate_found = True
                index_php_dirs.add(rel_dir)

            # Go
            elif fname == "go.mod":
                raw_sets["go"].add(rel_dir)
                raw_sets["backend"].add(rel_dir)
                txt = _read(fpath)
                if DB_DEPS_RE.search(txt):
                    raw_sets["db"].add(rel_dir)
                if OPENAPI_DEPS_RE.search(txt):
                    raw_sets["openapi"].add(rel_dir)

            # Rust
            elif fname == "Cargo.toml":
                raw_sets["rust"].add(rel_dir)
                txt = _read(fpath)
                if RUST_WEB_RE.search(txt):
                    raw_sets["backend"].add(rel_dir)
                if DB_DEPS_RE.search(txt):
                    raw_sets["db"].add(rel_dir)
                if OPENAPI_DEPS_RE.search(txt):
                    raw_sets["openapi"].add(rel_dir)

            # JVM (Maven / Gradle)
            elif fname in ("pom.xml", "build.gradle", "build.gradle.kts"):
                legacy_candidate_found = True
                txt = _read(fpath)
                jvm_candidates.add(rel_dir)
                jvm_files_content.setdefault(rel_dir, []).append(txt)
                if fname in ("build.gradle", "build.gradle.kts") and ANDROID_RE.search(txt):
                    android_dirs.add(rel_dir)
                    raw_sets["mobile"].add(rel_dir)
                if DB_DEPS_RE.search(txt):
                    raw_sets["db"].add(rel_dir)
                if OPENAPI_DEPS_RE.search(txt):
                    raw_sets["openapi"].add(rel_dir)

            # Ant (legado)
            elif fname == "build.xml":
                legacy_candidate_found = True
                txt = _read(fpath)
                if "<javac" in txt:
                    raw_sets["legacy"].add(rel_dir)

            # Delphi (legado)
            elif fname.endswith((".dpr", ".dproj", ".dpk")):
                legacy_candidate_found = True
                raw_sets["legacy"].add(rel_dir)

            # Mobile (Flutter, SwiftPM, Xcode)
            elif fname == "pubspec.yaml":
                raw_sets["mobile"].add(rel_dir)
            elif fname == "Package.swift":
                raw_sets["mobile"].add(rel_dir)
            elif fname == "project.pbxproj":
                xcode_stripped = re.sub(r"/[^/]*\.xcodeproj$", "", rel_dir)
                raw_sets["mobile"].add(xcode_stripped or ".")

            # Desktop
            elif fname in (
                "electron-builder.yml",
                "electron-builder.json",
                "electron.vite.config.ts",
                "electron.vite.config.js",
                "tauri.conf.json",
                "wails.json",
            ):
                raw_sets["desktop"].add(rel_dir)

            # Docker
            elif fname in ("Dockerfile", "docker-compose.yml", "compose.yaml"):
                raw_sets["docker"].add(rel_dir)

            # Godot & Machine Learning
            elif fname == "project.godot":
                raw_sets["godot"].add(rel_dir)
            elif fname == "dvc.yaml":
                raw_sets["machine-learning"].add(rel_dir)

            # C# / DB / OpenAPI extras
            elif fname.endswith((".csproj", ".sln")):
                raw_sets["csharp"].add(rel_dir)
            elif fname in ("schema.prisma", "alembic.ini") or fname.startswith(("drizzle.config.", "knexfile.", "ormconfig.")) or fname.endswith(".sql"):
                raw_sets["db"].add(rel_dir)
            elif fname.startswith(("openapi.", "swagger.")) and fname.endswith((".json", ".yaml", ".yml")):
                raw_sets["openapi"].add(rel_dir)

    # Resolução JVM fora do Android
    jvm_non_android = jvm_candidates - android_dirs
    for d in jvm_non_android:
        raw_sets["java"].add(d)
        raw_sets["java_kt"].add(d)
        combined = "\n".join(jvm_files_content.get(d, []))
        if JVM_WEB_RE.search(combined):
            raw_sets["backend"].add(d)
        if JVM_API_RE.search(combined):
            raw_sets["api"].add(d)

    # Resolução de java_dir_ver (com herança do pai até ".")
    def _java_dir_ver(d: str) -> int:
        cur = d
        while True:
            vers: list[int] = []
            for p_name in ("pom.xml", "build.gradle", "build.gradle.kts"):
                p_file = root / ("" if cur == "." else cur[2:]) / p_name
                if p_file.is_file():
                    v = _extract_java_ver_from_text(_read(p_file))
                    if v is not None:
                        vers.append(v)
            if vers:
                return max(vers)
            if cur == ".":
                return 0
            cur = _parent_posix(cur)

    if legacy_candidate_found:
        for d in jvm_non_android:
            if _java_dir_ver(d) <= JAVA_LEGADO_ATE:
                raw_sets["legacy"].add(d)

        # php_legado: composer.json com php <= 7
        for d, txt in composer_dirs.items():
            v = _extract_php_max_ver(txt)
            if v is not None and v <= PHP_LEGADO_ATE:
                raw_sets["legacy"].add(d)

        # index.php sem composer.json no diretório nem ancestral até "."
        for d in index_php_dirs:
            c = d
            while True:
                c_path = root / ("" if c == "." else c[2:]) / "composer.json"
                if c_path.is_file():
                    break
                if c == ".":
                    raw_sets["legacy"].add(d)
                    break
                c = _parent_posix(c)

    legacy_dirs = raw_sets["legacy"]
    if legacy_dirs:
        for k in ALL_TARGETS:
            if k not in ("legacy", "docker", "ci"):
                raw_sets[k] = raw_sets[k] - legacy_dirs

    return {k: sorted(raw_sets[k]) for k in ALL_TARGETS}


# Alias conveniente
detect_all = detect_all_stacks


def format_markdown_table(stacks: dict[str, list[str]]) -> str:
    """Formata a tabela Markdown de alvos canônicos detectados."""
    lines = [
        "| Alvo | Detectado? | Onde |",
        "| :--- | :---: | :--- |",
    ]
    for alvo in CANONICAL_TARGETS:
        dirs = stacks.get(alvo, [])
        status = "sim" if dirs else "não"
        onde = ", ".join(dirs) if dirs else "-"
        lines.append(f"| {alvo} | {status} | {onde} |")
    return "\n".join(lines)


def _load_cached_stacks(project: Path) -> dict[str, list[str]] | None:
    raw = os.environ.get("AI_GUIDES_STACKS_JSON")
    if not raw:
        return None
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            return None
        cached_root = data.get("root")
        stacks = data.get("stacks")
        if isinstance(cached_root, str) and isinstance(stacks, dict):
            if cached_root == project.resolve().as_posix():
                return {str(k): [str(x) for x in v] for k, v in stacks.items() if isinstance(v, list)}
    except Exception:
        return None
    return None


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Detector de stacks em travessia única (ai-guides).")
    ap.add_argument("alvo", nargs="?", help="Alvo de stack a consultar (ex.: python, backend, frontend)")
    ap.add_argument("extra", nargs="?", help="Flag posicional opcional (--list)")
    ap.add_argument("--list", dest="list_flag", action="store_true", help="Imprime os diretórios detectados (1 por linha)")
    ap.add_argument("--all", dest="all_flag", action="store_true", help="Detecta todos os alvos")
    ap.add_argument("--json", dest="json_flag", action="store_true", help="Saída em JSON (usado com --all)")
    ap.add_argument("--table", dest="table_flag", action="store_true", help="Imprime tabela Markdown de todos os alvos")
    ap.add_argument("--project", type=Path, default=Path("."), help="Diretório raiz do projeto (padrão: .)")
    args = ap.parse_args(argv)

    project = args.project.resolve()
    stacks = _load_cached_stacks(project)
    if stacks is None:
        stacks = detect_all_stacks(project)

    if args.all_flag and args.json_flag:
        payload = {"root": project.as_posix(), "stacks": stacks}
        print(json.dumps(payload, ensure_ascii=False))
        return 0

    if args.table_flag or (args.all_flag and not args.json_flag):
        print(format_markdown_table(stacks))
        return 0

    if not args.alvo:
        print(format_markdown_table(stacks))
        return 0

    alvo = args.alvo
    if alvo not in stacks:
        print(f"alvo desconhecido: {alvo}", file=sys.stderr)
        return 2

    dirs = stacks.get(alvo, [])
    if not dirs:
        return 1

    if args.list_flag or args.extra == "--list":
        print("\n".join(dirs))
    return 0


if __name__ == "__main__":
    _configure_stdio_utf8()
    sys.exit(main())
