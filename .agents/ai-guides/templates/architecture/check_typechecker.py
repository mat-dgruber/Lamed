#!/usr/bin/env python3
"""check_typechecker.py: exit 0 se ty, mypy, pyright ou basedpyright estiver declarado no projeto (dependência em
pyproject.toml, requirements*.txt ou hook do pre-commit). Exit 1 se nenhum estiver declarado ou se pyproject.toml for
inválido (aviso ⚠️, sem traceback). [tool.mypy] sozinho não conta: configuração sem dependência não instala checador."""
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")  # Windows: pipe em cp1252 não tem ⚠️ e o print quebraria

try:
    import tomllib
except ImportError:  # Python < 3.11
    sys.exit(2)

# Nome do checador no início de linha ou entre aspas, seguido de fronteira (evita mypy-extensions, types-*, pytest-ty);
# hooks do pre-commit por repo (mirrors-mypy, pyright-python) ou por id (id: ty, id: mypy).
DECLARADO = re.compile(r"""(?:^|["'])\s*(?:ty|mypy|pyright|basedpyright)(?=["'\s<>=!~\[;,]|$)"""
                       r"""|mirrors-mypy|pyright-python|id:\s*(?:ty|mypy)(?=["'\s]|$)""", re.M)
FONTES = [Path("pyproject.toml"), *sorted(Path(".").glob("requirements*.txt")), Path(".pre-commit-config.yaml")]


def main() -> int:
    pyproject = Path("pyproject.toml")
    if pyproject.exists():
        try:
            tomllib.loads(pyproject.read_text(encoding="utf-8"))
        except (tomllib.TOMLDecodeError, UnicodeDecodeError) as erro:
            print(f"⚠️ pyproject.toml inválido ({erro}): não é possível verificar o checador de tipos")
            return 1
    if any(p.exists() and DECLARADO.search(p.read_text(encoding="utf-8")) for p in FONTES):
        print("ok")
        return 0
    print("⚠️ nenhum checador de tipos declarado (ty, mypy, pyright ou basedpyright)")
    return 1


sys.exit(main())
