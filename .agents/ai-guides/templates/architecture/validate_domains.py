#!/usr/bin/env python3
"""validate_domains.py [root_dir] [--strict]: valida estrutura canônica de docs/domains/.
Modo padrão (brownfield-safe): falha (exit 1) se faltar overview.md, business-rules.md ou tech-design.md (§1-§5),
ou se glossary.md existir malformado; emite WARN em stderr (exit 0) se glossary.md ou §6 Contratos de Dados faltarem.
Modo --strict: exige glossary.md válido e §6 Contratos de Dados em todo tech-design.md (exit 1 se ausentes)."""
import argparse
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")  # Windows: pipe em cp1252 não tem os acentos e o print quebraria
sys.stderr.reconfigure(encoding="utf-8")

REQUIRED = {
    "overview.md": [
        "## 1. Propósito e Contexto de Negócio",
        "## 2. Entidades Principais e Relacionamentos",
        "## 3. Fluxo de Trabalho Geral (Workflow)",
    ],
    "business-rules.md": [
        "## 1. Regras de Validação e Formatação",
        "## 2. Máquina de Estados e Ciclo de Vida",
        "## 3. Matriz de Permissões e Acessos (RBAC / ABAC)",
        "## 4. Auditoria, Rastreabilidade e Privacidade (LGPD / GDPR)",
    ],
    "tech-design.md": [
        "## 1. Camada Frontend (Agnóstica de Framework)",
        "## 2. Camada Backend (Agnóstica de Stack)",
        "## 3. Acesso a Dados, Persistência e Transacionalidade",
        "## 4. Assinatura de Endpoints (API Layer)",
        "## 5. Resiliência, Filas e Eventos Assíncronos",
    ],
}
STRICT_TECH_HEADING = "## 6. Contratos de Dados (Datasets & Consumo Analítico/IA)"
# Alias legado (títulos curtos aceitos em origin/main): PATCH 2.16.1 não quebra domínios existentes.
ALIAS_LEGADO = {
    "## 3. Fluxo de Trabalho Geral (Workflow)": "## 3. Fluxo de Trabalho Geral",
    "## 3. Matriz de Permissões e Acessos (RBAC / ABAC)": "## 3. Matriz de Permissões e Acessos",
    "## 4. Auditoria, Rastreabilidade e Privacidade (LGPD / GDPR)": "## 4. Auditoria, Rastreabilidade e Privacidade",
    "## 1. Camada Frontend (Agnóstica de Framework)": "## 1. Camada Frontend",
    "## 2. Camada Backend (Agnóstica de Stack)": "## 2. Camada Backend",
    "## 4. Assinatura de Endpoints (API Layer)": "## 4. Assinatura de Endpoints",
    STRICT_TECH_HEADING: "## 6. Contratos de Dados",
}


def _tem_secao(text: str, heading: str) -> bool:
    """Casa a linha inteira do cabeçalho com o título canônico ou com seu alias legado.

    Substring em parágrafo, título com sufixo extra (ex.: '(rascunho)') ou título
    truncado não casam.
    """
    aceitos = {heading, ALIAS_LEGADO.get(heading, heading)}
    return any(linha.rstrip() in aceitos for linha in text.splitlines())


def main() -> int:
    parser = argparse.ArgumentParser(description="Valida domínios DDD em docs/domains/.")
    parser.add_argument("root_dir", nargs="?", default="docs/domains", help="Diretório raiz de domínios")
    parser.add_argument("--strict", action="store_true", help="Exige glossary.md e §6 Contratos de Dados")
    args = parser.parse_args()

    root = Path(args.root_dir)
    if not root.is_dir():
        print(f"{root}: diretório ausente")
        return 1

    errors: list[str] = []
    warnings: list[str] = []

    glossary = root / "glossary.md"
    if glossary.exists():
        gtext = glossary.read_text(encoding="utf-8")
        if "| Termo |" not in gtext:
            errors.append(f"{glossary}: falta tabela canônica com cabeçalho '| Termo |'")
    elif args.strict:
        errors.append(f"{glossary}: ausente (obrigatório em modo --strict)")
    else:
        warnings.append(f"WARN: {glossary}: ausente (recomendado — use --strict para exigir)")

    for dom in sorted(p for p in root.iterdir() if p.is_dir() and not p.name.startswith("_")):
        if not re.fullmatch(r"[a-z0-9_]+", dom.name):
            errors.append(f"{dom}: nome deve ser snake_case")
        for name, headings in REQUIRED.items():
            f = dom / name
            if not f.exists():
                errors.append(f"{f}: ausente")
                continue
            text = f.read_text(encoding="utf-8")
            for h in headings:
                if not _tem_secao(text, h):
                    errors.append(f"{f}: falta a seção '{h}'")
            if name == "tech-design.md" and not _tem_secao(text, STRICT_TECH_HEADING):
                if args.strict:
                    errors.append(f"{f}: falta a seção '{STRICT_TECH_HEADING}' (obrigatória em modo --strict)")
                else:
                    warnings.append(f"WARN: {f}: falta a seção '{STRICT_TECH_HEADING}' (use --strict para exigir)")

    for w in warnings:
        print(w, file=sys.stderr)
    if errors:
        print("\n".join(errors))
        return 1
    print(f"ok: {root}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
