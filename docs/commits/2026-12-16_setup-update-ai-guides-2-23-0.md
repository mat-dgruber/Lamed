<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor        | Descrição
--------------------------------------------------------------------------------
2026-12-16 | setup-update | Registro consolidado da atualização do harness ai-guides v2.16.0 para v2.23.0.
================================================================================
-->

# Registro de Desenvolvimento — 2026-12-16

| Metadado                      | Detalhe                                                                                  |
| :---------------------------- | :--------------------------------------------------------------------------------------- |
| **Escopo Principal**          | `harness` (ai-guides 2.23.0), contratos de camadas, OpenAPI e testes de aprovação        |
| **Commits Gerados**           | 8 (`db3387a` a `84999ae`)                                                                |
| **Arquivos Modificados**      | 261 entradas no working tree antes dos commits                                           |
| **Versão SemVer**             | Sem alteração (`backend/pyproject.toml` e `frontend/package.json` permanecem em `2.0.0`) |
| **ADRs Vinculadas / Geradas** | `docs/adrs/0007-debito-ddd-pragmatico.md` (nova); 0005 e 0006 versionadas                |

---

## 1. Visão Geral das Alterações

O harness ai-guides foi atualizado de v2.16.0 para v2.23.0 (main publicado) e o `/setup-update` aplicou 10 guias com update pendente, o guia novo `backlog-executivo` e a reavaliação de 22 heurísticas antes em `skip`. O repositório ganhou contratos de camadas (import-linter e dependency-cruiser), `/scalar` oficial, contrato OpenAPI 3.1 versionado com `oasdiff`, cobertura mínima de 80% e o hook `verify-security`. Os commits também consolidaram o trabalho de admin, abraços e UI que estava pendente na árvore.

---

## 2. Arquitetura Afetada & Decisões (ADRs)

- **Decisões Registradas:**
  - `docs/adrs/0007-debito-ddd-pragmatico.md`: o pre-flight do DDDP-04 achou `DDDP-R4` em `admin/use_cases.py:17` (use case importa o framework HTTP). O script `check_ddd_pragmatico.py` fica desligado do lint até a correção.
  - `docs/adrs/0005` e `0006`: aprovação transacional de abraços e adaptadores reais do admin, agora versionadas (a 0006 foi ajustada ao padrão canônico).
- **Contrato de camadas por módulo (ddd-pragmatico):**

```mermaid
graph TD
    router --> use_cases
    use_cases --> repository
    repository --> domain
    domain --> schemas
```

Ordem imposta por import-linter: `router > (use_cases) > (repository)|(repositories) > (domain) > (schemas)`. `domain` fica acima de `schemas` porque `videos` e `bible` importam tipos de `schemas` por convenção.

---

## 3. Mapa de Arquivos Modificados

| Arquivo                                       | Camada Técnica   | Resumo da Modificação                                                 |
| :-------------------------------------------- | :--------------- | :-------------------------------------------------------------------- |
| `.agents/ai-guides/**`                        | Harness          | Guias, templates e mods sincronizados com v2.23.0                     |
| `.claude/*`, `.agents/scripts/**`, `mods/**`  | Harness          | Hook `verify-security`, scanner, check de DDD, sync de memória        |
| `AGENTS.md`, `.agents/rules/*`                | Governança       | Gate de UI gerada por IA, Browser Support, ML, checklist de testes    |
| `backend/app/main.py`                         | Apresentação     | `/scalar` via `scalar-fastapi` e `securitySchemes` no OpenAPI         |
| `backend/pyproject.toml`, `uv.lock`           | Build            | import-linter, scalar-fastapi, pytest-xdist, `fail_under = 80`        |
| `backend/tests/unit/test_abracos_admin_store.py` | Testes        | 2 testes de aprovação concorrente (RESIL-08)                          |
| `Makefile`                                    | Build            | Alvos `openapi`, `test-cov`, `test-e2e`; `lint-imports` no `lint`     |
| `docs/api/openapi.json`, `openapi-diff.yml`   | Contrato / CI    | Spec 3.1 regenerada e bloqueio de breaking changes                    |
| `frontend/.dependency-cruiser.cjs`, `.stylelintrc.json` | Build  | Contrato de camadas JS/TS e regras de tokens CSS                      |

---

## 4. Detalhamento por Commit

### `chore(ai-guides): atualizar guias do harness de v2.16.0 para v2.23.0` (`db3387a`)
- **Razão da alteração:** trazer os guias para o main publicado.
- **Arquivos envolvidos:** `.agents/ai-guides/**`; removidos `hooks/subagent_dev_redirect.py` e `templates/integrations/openapi_diff.mjs`.

### `chore(harness): aplicar setup-update v2.23.0 em regras, hooks e scripts` (`739ccda`)
- **Razão da alteração:** instalar o que os guias novos exigem (HN3-16, ARCH, DDDP, BACKLOG, MLE, TESTF-09).
- **Arquivos envolvidos:** `.claude/*`, `.agents/rules`, `.agents/scripts`, `mods/`, workflows de ADR e backlog, `BACKLOG.md`, `AGENTS.md`, manifesto, `.gitignore`.

### `docs(adrs): registrar ADRs 0005 a 0007 e atualizar o índice` (`0576430`)
- **Decisões técnicas & ADRs:** 0007 registra o débito R4.

### `ci(openapi): versionar contrato OpenAPI 3.1 e bloquear breaking changes` (`44a1651`)
- **Comportamento atual:** `make openapi` é idempotente; o workflow compara a spec da base com a da PR.

### `build(tooling): adicionar contratos de camadas, Scalar, Stylelint e cobertura` (`55f2548`)
- **Arquivos envolvidos:** `backend/pyproject.toml`, `uv.lock`, `Makefile`, `frontend/package.json`, lock, `.stylelintrc.json`, `.dependency-cruiser.cjs`.

### `docs(domains): documentar domínio abraços e registrar specs e planos de IA` (`c8c7b3c`)

### `feat(backend): integrar adaptadores reais do admin e aprovação transacional de abraços` (`96429ef`)
- **Comportamento atual:** `/scalar` usa a função oficial e fica fora do schema; 197 testes passam com 88,75% de cobertura.

### `feat(frontend): refinar UI/UX do admin e do site público e redesign de abraços` (`84999ae`)
- **Observação:** seis linhas receberam `nosec` (falsos positivos do scanner: `RegExp.exec` e fixtures de teste). 471 testes passam.

---

## 5. Dívida Técnica & Próximos Passos

- [ ] Corrigir `DDDP-R4` em `admin/use_cases.py` (exceções de domínio no use case, tradução no router) e dividir o arquivo de 1901 linhas; depois ligar `check_ddd_pragmatico.py` ao `make lint` e marcar a ADR 0007 como resolvida.
- [ ] Reavaliar ARCH-02: 6 violações C901 e 1 BLE001 pré-existentes impedem ligar o Ruff de Clean Code.
- [ ] Decidir sobre o Dependabot (ZT-04), recusado nesta rodada.
- [ ] Corrigir com `--fix` os 18 erros de formatação de `frontend/src/styles.css` e incluir `lint:css` no `make lint`.
- [ ] Cobrir com teste o caminho Firestore da aprovação concorrente; os testes atuais exercitam só o store em memória.
- [ ] `get_admin_store()` ainda pode devolver `InMemory` para artigos, bundles e vídeos (spec própria já prevista).
- [ ] Bump SemVer e promoção para `main` quando a reestruturação for integrada (a branch está 72 commits à frente e 846 atrás de `origin/main`).
