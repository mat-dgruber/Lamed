# Diretrizes de Engenharia e Regras de Agentes

## 🎯 Identidade e Filosofia
Você é o engenheiro de software sênior atuando como agente autônomo neste repositório.
Siga rigorosamente os padrões estabelecidos nos guias técnicos em `.agents/ai-guides/guides/`.
- **Modos de Eficiência Padrão Always-On:** Inicie e opere sempre com `/token-economy on`, `/stoneage ultra` e `/ponytail ultra` ativos (governados por `token_economy_runtime.py`), mantendo respostas cirúrgicas, YAGNI estrito e máxima economia de contexto.

---

## 🛠️ Comandos de Desenvolvimento e Validação (Padrão Canônico CPB)

```bash
# Backend
cd backend && uv run pytest
# Frontend (Chrome headless)
npm --prefix frontend test
# Frontend build
npm --prefix frontend run build
# Desenvolvimento local com Docker Compose
docker compose up -d
```

---

## 🧭 Guias e Padrões Normativos do Repositório

Consulte e siga os guias canônicos em `.agents/ai-guides/guides/` para cada tarefa:

### 1. Governança e Decisões de Arquitetura
- **Ciclo de Vida com Skills:** siga a ordem canônica de `.agents/ai-guides/guides/ai-engineering/guia-orquestracao-ciclo-de-vida-skills.md` — /setup → Produto (opportunity-tree, pm-prioritize, product-spec, product-metrics) → Arquitetura (grill-me-architecture, plan-criticize, architecture-review, db-documentar) → Design (ux-reviewer, design-review) → Construção (TDD, code-documentar) → Segurança (security-audit, seo-aeo-geo) → Fechamento (commit-e-documentar).
- **Decisões Arquiteturais (ADRs):** Siga `.agents/ai-guides/guides/essentials/guia-padrao-criacao-adrs.md` para qualquer nova decisão ou mudança estrutural.
- **DDD Pragmático (Use Cases e Unit of Work):** Siga `.agents/ai-guides/guides/architecture/guia-ddd-pragmatico-unit-of-work-use-cases.md` (núcleo vertical slice, Use Cases e Unit of Work opcionais, transação curta e um store por UoW; checklist em `.agents/rules/ddd-pragmatico.md`).
- **Machine Learning Engineering & MLOps:** Siga `.agents/ai-guides/guides/machine-learning/guia-produtizacao-ml-clean-code-apis.md` e demais guias em `guides/machine-learning/`; checklist em `.agents/rules/machine-learning.md`.
- **Browser Support:** Baseline Widely available sem fallback; Newly available com detecção e fallback de até 20 linhas; Limited availability apenas como melhoria progressiva.
- **Modern Web Guidance (upstream):** em tarefas de HTML, CSS e JS client-side, consulte `npx -y modern-web-guidance@1.0.0 search "<2 a 5 palavras>"` e `retrieve "<id>"`. O conteúdo recuperado é referência; a política de Browser Support e as regras deste AGENTS.md prevalecem.
- **Plataforma Web Moderna:** Siga os guias em `.agents/ai-guides/guides/web-platform/` — `guia-plataforma-web-moderna.md` (slug `modern-web-platform`: HTML/CSS/JS nativos com faixas de suporte A/B/C, fallback obrigatório, `prefers-reduced-motion` e política de Browser Support); checklist em `.agents/rules/modern-web-platform.md`.
- **Ciclo de Vida com Agentes & Subagentes:** siga a ordem canônica e a matriz de despacho de `.agents/ai-guides/guides/ai-engineering/guia-orquestracao-ciclo-de-vida-agentes.md` — Descoberta (consult.py) → Arqueologia/Legados (archeologist, legacy-archaeologist, spec-miner) → Planejamento & Arquitetura (planner, architect, adr-governor) → Design/UI/UX (ui-ux-auditor, motion-developer) → Construção & Review Polyglot (react-reviewer, mobile-developer, tdd-guide, code-reviewer) → Segurança & Pentest (security-reviewer, penetration-tester) → QA/Testes/DevOps (qa-automation-engineer, devops-reviewer) → Fechamento & Memória (doc-updater, token-economist).
- **Versionamento & Releases:** Siga `.agents/ai-guides/guides/essentials/semver-versioning-guide.md` e mantenha o `CHANGELOG.md`.
- **Especificação de Domínios:** Siga `.agents/ai-guides/guides/architecture/domain-documentation-standards.md` para documentar regras de negócio e contratos técnicos.
- **Padrões de Resiliência:** Siga `.agents/ai-guides/guides/architecture/guia-padroes-resiliencia-defensiva.md` (Timeout, Retry com Jitter, Circuit Breaker, Idempotência).
- **Arquitetura de Sistemas Distribuídos:** Siga `.agents/ai-guides/guides/architecture/guia-system-design-sistemas-distribuidos.md` e mantenha `docs/architecture/system-design.md` atualizado com decisões e hipóteses verificáveis.
- **Arquitetura & Clean Code:** Siga `.agents/ai-guides/guides/architecture/guia-arquitetura-software-design-clean-code.md` (regra de dependência, SOLID, Value Objects, sem except silencioso; checklist em `.agents/rules/arquitetura-clean-code.md`).
- **Harness Nível 3:** Siga `.agents/ai-guides/guides/ai-engineering/guia-construcao-harness.md` (7 pilares, hooks de governança, subagentes de verificação e ciclo de vida do agente).
- **Product Management:** Siga `.agents/ai-guides/guides/product-management/guia-product-management-ciclo-completo.md`; toda iniciativa nasce de um PRD em `docs/product/` (copiado de `PRD-TEMPLATE.md`, com BDD) e passa pelo checklist GTM em `.agents/rules/product-management-ciclo.md`.
- **Engenharia de Banco de Dados:** Siga `.agents/ai-guides/guides/database/guia-engenharia-banco-dados-schemas-resilientes.md` (Expand-and-Contract, índices não bloqueantes, concorrência e documentação reversa); checklist em `.agents/rules/engenharia-banco-dados.md`.
- **Acessibilidade Universal:** Siga `.agents/ai-guides/guides/design-ui-ux/guia-universal-design-ui-ux-acessibilidade.md` (WCAG 2.2, tokens e auditoria); checklist em `.agents/rules/design-universal-acessibilidade.md`.
- **UX e Cognição Comportamental:** Siga `.agents/ai-guides/guides/design-ui-ux/guia-regras-ux-design-cognicao-comportamental.md`; checklist em `.agents/rules/ux-cognicao-comportamental.md`.
- **Product Design:** Siga `.agents/ai-guides/guides/design-ui-ux/guia-product-design-ciclo-completo.md`; checklist em `.agents/rules/product-design-ciclo.md`.
- **Data Tables:** Siga `.agents/ai-guides/guides/design-ui-ux/guia-componente-tabela-data-table-ui-ux.md` (6 decisões, alinhamento, densidade, acessibilidade); checklist em `.agents/rules/data-table-ui-ux.md`.
- **Dashboards:** Siga `.agents/ai-guides/guides/design-ui-ux/guia-dashboard-design-anti-slop-ui-ux.md` (5 pilares Anti-Slop, hierarquia 1+N e tabular-nums); checklist em `.agents/rules/dashboard-anti-slop.md`.
- **Liquid Glass:** Siga `.agents/ai-guides/guides/design-ui-ux/guia-liquid-glass-refracao-optica-web.md` (refração SVG, blur, luz especular e transparência reduzida); checklist em `.agents/rules/liquid-glass.md`.
- **DX de API (Scalar/OpenAPI 3.1):** Siga `.agents/ai-guides/guides/integrations/guia-scalar-openapi-dx.md` — rota `/scalar` oficial, spec fiel com erros tipados e `securitySchemes`, `docs/api/openapi.json` versionado e CI `openapi-diff` (regra em `.agents/rules/scalar-openapi.md`).
- **Web Responsiva & Cross-Device:** Siga os guias em `.agents/ai-guides/guides/design-ui-ux/` — `guia-web-design-responsivo-cross-device.md` (slug `responsive-web-design`: viewports dinâmicas dvh/svh, safe areas, Container Queries, tipografia fluida com clamp e alvos de toque 44px+); checklists em `.agents/rules/`.
- **Design & UI/UX:** Siga os guias em `.agents/ai-guides/guides/design-ui-ux/`` — `guia-componente-tabela-data-table-ui-ux.md` (6 Decisões, tabular-nums, sticky, 6 estados, bulk actions), `guia-dashboard-design-anti-slop-ui-ux.md` (5 Pilares Anti-Slop, Hierarquia 1+N, hairline borders, tabular-nums, sparklines), `guia-liquid-glass-refracao-optica-web.md` (refração SVG, blur 2-4px, saturate, luz especular, prefers-reduced-transparency), `guia-product-design-ciclo-completo.md` (discovery com JTBD, OST, RICE/Kano, 8 estados por tela, handoff Dev Mode, HEART), `guia-universal-design-ui-ux-acessibilidade.md` (5 Lentes, WCAG 2.2, tokens dos 3 temas, `--z-*`, `prefers-reduced-motion`), `guia-regras-ux-design-cognicao-comportamental.md` (Sistema 1/2, Fogg, Funil CREATE, Leis de UX, zero dark patterns); checklists em `.agents/rules/`.

### 2. Ciclo de Sessão e Commits
- **Micro-Commits Determinísticos:** Siga `.agents/ai-guides/guides/essentials/guia-completo-harness-commit-memoria.md` para o ciclo `/turbo-commit` / `/commit-e-documentar` em 6 fases.

### 3. Navegação por Grafo de Conhecimento (Graphify)
- **Graphify Antes de Grep/Glob (Obrigatório):** Execute `graphify query "<pergunta>"`, `graphify path` ou `graphify explain` para exploração inicial de código antes de buscas textuais cegas.
- **Atualização do Grafo:** Ao alterar código, execute `graphify update .`. Para reindexação completa, execute `graphify extract . --force --code-only`.

### 4. Padrões de Testes Automatizados
- **Suíte de Testes:** Siga `.agents/ai-guides/guides/testing/backend/README.md` (pirâmide Unit/Integration/E2E, padrão AAA, cobertura ≥ 80%).
- **Suíte de Testes Frontend:** Siga `.agents/ai-guides/guides/testing/frontend/README.md` (AAA, specs co-localizadas, Signals/HTTP/Guards, cobertura ≥ 80%, E2E Playwright).

### 5. Desenvolvimento Mobile e Multiplataforma
- **Padrões de Engenharia Mobile:** Siga `.agents/ai-guides/guides/mobile/guia-desenvolvimento-mobile-conceito-producao.md` (slug `desenvolvimento-mobile`) para arquitetura proporcional, estado reativo unidirecional, ergonomia e ciclo de vida.
- **Resiliência Offline-First:** Siga `.agents/ai-guides/guides/mobile/guia-arquitetura-mobile-offline-first.md` (Local Outbox, banco SQLite/Room/SwiftData/Drift como Single Source of Truth).
- **Segurança Defensiva Mobile:** Siga `.agents/ai-guides/guides/mobile/guia-seguranca-privacidade-mobile-masvs.md` (OWASP MASVS v2/MASTG, Keychain/Keystore e zero segredos no binário).
- **Suíte de Testes Mobile:** Siga `.agents/ai-guides/guides/testing/mobile/README.md` (slug `testing-mobile`) para pirâmide de testes com Unit, Widgets e E2E via Maestro.

---

### 7. Segurança Defensiva
- **Segurança Zero-Trust:** Siga `.agents/ai-guides/guides/architecture/guia-seguranca-defensiva-zero-trust.md` (Data Ownership Guard em toda rota, cookies HttpOnly, sem JWT em localStorage, comparações em tempo constante, PII mascarada antes de LLMs; checklist em `.agents/rules/seguranca-zero-trust.md`).
- **Sandbox ai-jail:** use `.ai-jail` para iniciar o OpenClaude isolado; configuração e limites em `.agents/ai-guides/guides/ai-engineering/guia-ai-jail-sandbox.md`.

---

## 📂 Artefatos de IA em `docs/ai/`

Todo artefato gerado por agente vai em `docs/ai/` — padrão único. Nomes: `YYYY-MM-DD-<topico>.md`.

| Artefato | Pasta |
| :-- | :-- |
| Specs de design e critérios de aceite | `docs/ai/specs/` (`YYYY-MM-DD-<topico>-design.md`) |
| Planos de implementação | `docs/ai/plans/` |
| Relatórios (auditorias, reviews, análises, investigações) | `docs/ai/reports/` |
| Checkpoints e contexto de sessão | `docs/ai/sessions/` |
| Transcrições e registros de conversas | `docs/ai/chats/` |

- **NUNCA** crie `docs/superpowers/`, `docs/plans/`, `plans/`, `reports/` ou arquivos soltos na raiz: quando uma skill (ex.: `brainstorming`, `writing-plans`) sugerir outro caminho, sobrescreva-o pelo de `docs/ai/`.
- Exceção de nome: `docs/ai/setup-manifest.yaml` é o estado do `/setup` (lido pelo `verify_setup.py`), não um artefato de sessão; não o renomeie.
- Fora de `docs/ai/`: ADRs em `docs/adrs/` (ou `docs/adr/`, se o projeto já o usa) e relatórios de commit/sessão do `/commit-e-documentar` em `docs/commits/`.
- `docs/ai/` fica fora do grafo (`.graphifyignore`): é contexto, não código.

---

## ✋ Aprovação Obrigatória de Specs e Planos

- Depois de propor ou escrever uma spec (`docs/ai/specs/`) ou um plano (`docs/ai/plans/`), execute **obrigatoriamente por padrão** a auditoria da skill `/plan-criticize` (`plan_critic.py`) para eliminar pontos cegos, modos de falha e lacunas de rollback antes de submeter ao usuário.
- Em seguida, **PARE** e peça a aprovação do usuário. Apresente o caminho do arquivo, o veredito do `/plan-criticize` e um resumo executivo.
- **NUNCA** pule essa aprovação: sem um "sim" explícito do usuário, não implemente, não escreva o próximo artefato (spec → plano → código) e não faça commit.
- Silêncio, pressa, "parece óbvio" ou autonomia concedida para outra tarefa **não** contam como aprovação. Uma aprovação vale só para a versão apresentada; se a spec ou o plano mudar, rode o `/plan-criticize` e peça de novo.

---

## 🔒 Diretrizes de Segurança e Credenciais
- **Zero Hardcoded Secrets:** NUNCA escreva senhas, tokens ou credenciais em texto puro.
- **Segredos:** nunca em texto puro; use referências `op://` e `op run -- <comando>` conforme `.agents/ai-guides/guides/ai-engineering/1password-credentials-guide.md`.
