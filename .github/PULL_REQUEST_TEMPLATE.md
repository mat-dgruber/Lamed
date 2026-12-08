## Resumo

<!-- O que muda e por quê. Vincule a ADR em docs/adrs/ quando houver decisão arquitetural. -->

### 📋 Checklist de Qualidade do Ciclo de Vida

<!-- Fonte canônica: guides/ai-engineering/guia-orquestracao-ciclo-de-vida-skills.md §7 — instalado por LIFE-01 -->

- [ ] **Produto**: PRD estruturado com cenários BDD (`product-spec`)
- [ ] **Métricas**: Plano de telemetria definido (`product-metrics`)
- [ ] **Arquitetura**: Sabatina arquitetural realizada (`grill-me-architecture`)
- [ ] **Planejamento**: Plano de implementação/spec estressado e blindado (`plan-criticize`)
- [ ] **Decisões**: ADR registrada em docs/adrs/ (`architecture-review`)
- [ ] **Banco de Dados**: DDL e ERD Mermaid sincronizados (`db-documentar`)
- [ ] **UX/Acessibilidade**: WCAG 2.2 AAA e fluxo sem atrito cognitivo (`design-review` & `ux-reviewer`)
- [ ] **Qualidade de Código**: Testes unitários passando e docstrings idiomáticas (`code-documentar`)
- [ ] **Segurança**: Auditoria SAST OWASP Top 10 aprovada sem vulnerabilidades críticas (`security-audit`)
- [ ] **SEO/AEO**: Metadados semânticos validados (`seo-aeo-geo`) [se aplicável]
- [ ] **Release**: Commits atômicos padronizados com Conventional Commits (`commit-e-documentar`)

### 🤖 Governança de Subagentes

<!-- Fonte canônica: guides/ai-engineering/guia-orquestracao-ciclo-de-vida-agentes.md — instalado por AGNT-01 -->

- [ ] **Despacho**: Especialistas escolhidos pela matriz de despacho (`scripts/consult.py`), cada um com fresh context
- [ ] **Privilégios**: Auditorias e investigações rodaram read-only (`archeologist`, `security-reviewer`, `ui-ux-auditor`)
- [ ] **Isolamento**: Refatorações estruturais e testes pesados rodaram em git worktree isolada
- [ ] **Graphify First**: Subagentes consultaram o grafo (`graphify query`) antes de Grep/Glob
- [ ] **Síntese**: Entregáveis dos subagentes revisados e consolidados pelo orquestrador antes do merge
