### 🤖 Governança de Subagentes

<!-- Fonte canônica: guides/ai-engineering/guia-orquestracao-ciclo-de-vida-agentes.md — instalado por AGNT-01 -->

- [ ] **Despacho**: Especialistas escolhidos pela matriz de despacho (`scripts/consult.py`), cada um com fresh context
- [ ] **Privilégios**: Auditorias e investigações rodaram read-only (`archeologist`, `security-reviewer`, `ui-ux-auditor`)
- [ ] **Isolamento**: Refatorações estruturais e testes pesados rodaram em git worktree isolada
- [ ] **Graphify First**: Subagentes consultaram o grafo (`graphify query`) antes de Grep/Glob
- [ ] **Síntese**: Entregáveis dos subagentes revisados e consolidados pelo orquestrador antes do merge
