---
description: "Padrão Corporativo de Documentação de Domínio e Modelagem DDD (overview, business-rules, tech-design)."
trigger: model_decision
paths: ["docs/domains/**", "**/domain/**", "**/domains/**"]
globs: ["docs/domains/**", "**/domain/**", "**/domains/**"]
---

# Documentação de Domínio (DDD) (`.agents/rules/domain-documentation-standards.md`)

<!-- Fonte canônica: templates/rules/domain-documentation-standards.md (guides/architecture/domain-documentation-standards.md) — instalado por DOM-03 -->

Regra sob demanda (`model_decision`) ao receber "documente o domínio X", "crie as regras de negócio de X" ou "explique como o módulo X está estruturado":

1. Crie `docs/domains/<nome_em_snake_case>/` com **exatamente** `overview.md`, `business-rules.md` e `tech-design.md`, copiados de `docs/domains/_template/` (nunca invente outra estrutura nem misture com specs temporárias).
2. Mantenha o **Glossário Vivo de Linguagem Ubíqua** em `docs/domains/glossary.md` desambiguando termos críticos de negócio para devs e agentes de código.
3. Escreva em Português BR e mantenha os títulos canônicos das seções; preencha entidades, máquina de estados (Mermaid), matriz RBAC/ABAC, auditoria/LGPD, assinaturas de endpoints (incluindo HTTP 413) e **§6 Contratos de Dados** (schema, ownership, SLAs e evolução compatível).
4. Antes de commitar: `python3 .agents/scripts/domains/validate_domains.py` deve retornar `ok` (use `--strict` em projetos novos para exigir `glossary.md` e §6).
5. Regras de negócio ou entidades mudaram no código ⇒ atualize `business-rules.md`, `glossary.md` e os Contratos de Dados no mesmo PR.

Guia completo em `.agents/ai-guides/guides/architecture/domain-documentation-standards.md`.
