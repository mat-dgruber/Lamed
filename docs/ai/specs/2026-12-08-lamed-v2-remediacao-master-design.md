# Spec Master — Remediação Integral Pós-Review Max (`Lamed v2`)

- **Data:** 2026-12-08
- **Status:** Aguardando aprovação explícita do usuário
- **Origem:** Auditoria `/review max geral` (4 revisores cegos *Goldfish Zero-History* + execução local `make start`)
- **Escopo:** Correção de todos os apontamentos `BLOQUEADOR`, `IMPORTANTE` e `SUGESTÃO` em Runtime SSR/Proxy, Contratos REST, Persistência Firestore/Dev Seed, Segurança Zero-Trust, UI/UX/A11y/Performance e DevOps/CI/E2E.

---

## 1. Objetivo e Critério de Sucesso Global

Garantir que o ecossistema **Lamed v2** (`Angular 19.2 SSR` + `FastAPI` + `Cloud Firestore` + `Firebase Auth/App Check`) funcione de ponta a ponta tanto em desenvolvimento local (`make start`) quanto em produção (`Cloud Run`), atendendo aos gates de qualidade, segurança Zero-Trust, WCAG 2.2 AAA e Core Web Vitals.

**Critérios globais de aceite:**
1. `make start` sobe backend (`:8000`) e frontend SSR (`:4000`) **sem erros `404` de API** e **sem `Bad Request` de `Host` no SSR**.
2. Todas as rotas públicas (`/`, `/artigos`, `/materiais`, `/videos`, `/guia-de-estudos`, `/abracos`, `/sobre`, `/apoie`, `/siga-nos`) renderizam com dados reais (Firestore em produção ou *seed* dev compartilhado localmente) nos temas **Claro**, **Escuro** e **Alto Contraste AAA**.
3. Bundle inicial do Angular `< 500 kB` (eliminando o warning de `+146.85 kB`).
4. Todos os gates de CI (`pytest >= 80%`, `ruff`, `mypy`, `vitest --coverage >= 80%`, `eslint`, `tsc`, `openapi-diff`, `gitleaks`, `playwright` E2E SSR) passam com exit code `0`.

---

## 2. Frentes de Remediação (Especificação Técnica)

### Frente A — Runtime SSR, Proxy `/api` e Contratos REST (`BLOQUEADOR`)

| Item | Arquivo(s) | Especificação da Correção |
| :--- | :--- | :--- |
| **A1. Stripping de `/api` no proxy SSR** | `frontend/src/server.ts` | Em `app.use('/api', ...)`, usar `stripTrackingParams(req.url)` (pois o Express já remove o prefixo `/api` de `req.url`, mantendo `req.originalUrl` com `/api`). Assim `/api/home/summary` encaminha para `${BACKEND_ORIGIN}/home/summary`. |
| **A2. `allowedHosts` no SSR** | `frontend/src/server.ts` | Instanciar `new AngularNodeAppEngine({ allowedHosts })` lendo `NG_ALLOWED_HOSTS` (fallback: `localhost`, `127.0.0.1`, `lamed148.com.br`, `www.lamed148.com.br`). |
| **A3. Limite de payload, headers e log no proxy** | `frontend/src/server.ts` | Limitar `readRawBody` a `16 MiB` (retornando `413 Payload Too Large`); sanitizar headers encaminhados em `copyRequestHeaders` (whitelist segura, removendo `x-forwarded-*` não confiáveis em dev); capturar `catch (err)` em `proxyToBackend()` emitindo log estruturado sem PII antes do `503`. |
| **A4. Contrato de listagem `articles` e `bundles`** | `backend/app/modules/articles/router.py`, `backend/app/modules/bundles/router.py`, schemas | Padronizar `GET /articles/` e `GET /bundles/` para retornar `{ items, next_cursor, total }` (igual a `GET /videos/`), alinhando com `ArticleService` e `BundleService`. Atualizar `docs/api/openapi.json`. |
| **A5. Contrato `teen-bases/ranking` e `GET /admin/session`** | `backend/app/modules/teen_bases/router.py`, `frontend/src/app/core/services/teen-bases.service.ts`, `backend/app/modules/admin/router.py` | Alinhar `GET /teen-bases/ranking` e `TeenBaseRankingResponse`; implementar `GET /admin/session` retornando `{ uid, email, role }` para o guard/checkSession em `AdminApiService`. |
| **A6. RFC 9457 global em rotas públicas** | `backend/app/main.py` | Registrar `@application.exception_handler` globais para `ProblemHTTPException`, `RequestValidationError`, `HTTPException` e `Exception`, retornando `application/problem+json` em toda a API, além de logar falhas em `health/router.py` (`/readyz`). |

**Critério de Aceite (Frente A):**
- *Dado* `make start` rodando localmente, *quando* o navegador acessa `http://localhost:4000/`, `/artigos`, `/materiais`, `/videos`, `/guia-de-estudos` e `/abracos`, *então* o SSR responde `200 OK` sem fallback CSR e todas as chamadas `/api/*` retornam `200 OK` no Uvicorn.

---

### Frente B — Persistência Firestore + Store Compartilhado Dev (`BLOQUEADOR` / `IMPORTANTE`)

| Item | Arquivo(s) | Especificação da Correção |
| :--- | :--- | :--- |
| **B1. Dependência `firebase-admin`** | `backend/pyproject.toml`, `backend/uv.lock` | Declarar `firebase-admin>=6.6.0` em `dependencies` e regenerar `uv.lock`. |
| **B2. Repositórios Firestore de Produção + DI** | `backend/app/core/firestore_client.py`, `backend/app/modules/*/repository.py`, `backend/app/main.py` | Criar provider/repositórios Firestore (`articles`, `bundles`, `home`, `teen_bases`, `videos`, `bible`, `seo`, `admin`) selecionáveis quando `Settings.env != "development"` (ou quando `GOOGLE_APPLICATION_CREDENTIALS` / Firestore Emulator estiver configurado). |
| **B3. Store InMemory compartilhado e Seed Dev** | `backend/app/core/dev_seed.py`, `backend/app/modules/*/router.py` | Em `env == "development"` sem Firestore configurado, usar um store em memória **compartilhado** entre módulos públicos e `/admin` pré-populado com dados iniciais realistas (resumo da semana, 2 artigos, 2 bundles, 2 vídeos, livros bíblicos de referência, trilha de estudo e ranking teen inicial) para que o `make start` exiba o portal completo e alterações no `/admin` reflitam imediatamente na vitrine. |
| **B4. `FirestoreBackfillStore` em `backfill_v2.py`** | `backend/scripts/backfill_v2.py` | Implementar `FirestoreBackfillStore(BackfillStore)` respeitando batches `<= 400` operações e imprimir resumo estruturado (`planned`/`committed`) ao final de `main()`. |

**Critério de Aceite (Frente B):**
- *Dado* ambiente `development` sem credenciais Firebase, *quando* `uvicorn` sobe, *então* as rotas públicas retornam dados do seed dev compartilhado e mutações em `/admin` ficam visíveis na vitrine.
- *Dado* `backfill_v2.py --apply`, *quando* executado em ambiente com credenciais, *então* utiliza `FirestoreBackfillStore` e grava em chunks `<= 400`.

---

### Frente C — Segurança Zero-Trust (`BLOQUEADOR` / `IMPORTANTE`)

| Item | Arquivo(s) | Especificação da Correção |
| :--- | :--- | :--- |
| **C1. `FirebaseSessionVerifier` & `FirebaseAppCheckVerifier`** | `backend/app/core/auth.py`, `backend/app/modules/teen_bases/router.py` | Implementar verificadores criptográficos reais via `firebase_admin.auth` (`create_session_cookie`, `verify_session_cookie(..., check_revoked=True)`) e `firebase_admin.app_check.verify_token(..., consume=True)` quando `Settings.env != "development"`; manter `InMemory*` apenas para testes unitários/dev local explícito. |
| **C2. Headers `CSP` e `HSTS`** | `frontend/src/server.ts`, `backend/app/main.py` | Adicionar `Content-Security-Policy` restritiva (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`) no SSR e na API; adicionar `Strict-Transport-Security: max-age=31536000; includeSubDomains` fora de ambiente local HTTP. |
| **C3. Bloqueio de `.svg` público em `covers/`** | `backend/app/modules/admin/use_cases.py` | Remover `.svg` de `IMAGE_EXTENSIONS` para evitar Stored XSS no bucket público `covers/**` (mantendo `.svg` apenas empacotado em `.zip` com download forçado). |
| **C4. Hardening Admin & Cookies & LGPD** | `backend/app/modules/admin/router.py`, `backend/app/modules/admin/use_cases.py`, `frontend/src/app/features/abracos/` | Definir `max_age` explícito nos cookies `__session` e `csrf_token`; impedir auto-revogação do próprio papel `admin` em `assign_user_role`; exibir aviso claro na UI de Abraços para não informar telefone/e-mail no campo livre `message` (LGPD Art. 14). |

**Critério de Aceite (Frente C):**
- Testes unitários provam rejeição de tokens inválidos/revogados nos verificadores, presença de `CSP`/`HSTS` nos headers de resposta, rejeição de `.svg` em `covers/` e bloqueio de auto-revogação `admin`.

---

### Frente D — UI/UX, Acessibilidade AAA, Rota `/videos` e Budget `< 500 kB` (`BLOQUEADOR` / `IMPORTANTE`)

| Item | Arquivo(s) | Especificação da Correção |
| :--- | :--- | :--- |
| **D1. Rota `/videos` + Lazy Loading (`< 500 kB`)** | `frontend/src/app/features/videos/videos.routes.ts`, `frontend/src/app/app.routes.ts`, `home.routes.ts`, `abracos.routes.ts`, `institucional.routes.ts` | Corrigir `path: 'videos'` em `videos.routes.ts` e converter todas as rotas públicas em `app.routes.ts` para `loadChildren` / `loadComponent`, reduzindo o chunk inicial para `< 500 kB`. |
| **D2. Contraste Dark/AAA no Mapa do Brasil + UFs pequenas** | `frontend/src/app/features/abracos/brazil-map.component.ts`, `abracos-page.component.ts` | Adicionar `:host-context([data-theme='dark'])` (`--lmd-map-tier-0`, `--lmd-map-stroke`, `--lmd-map-label-dark`), corrigir borda de seleção em `tier-4`, adicionar seletor/lista acessível complementar de UFs (garantindo touch target `>= 44×44px` para `DF`, `SE`, `AL`, `RJ`) e navegação por setas (roving `tabindex`). |
| **D3. Tokens CSS semânticos em `/sobre`, `/apoie`, `/siga-nos` e Footer** | `sobre.component.ts`, `apoie.component.ts`, `siga-nos.component.ts`, `app-shell.component.ts` | Substituir hexes hardcoded por tokens semânticos (`--bg-sculpt`, `--bg-surface`, `--bg-footer`, `--brand-accent`), adicionar suporte completo a `[data-theme='dark']` e `[data-theme='high-contrast']`, e corrigir contraste de `text-[#c2410c]` em `/apoie`. |
| **D4. Touch Targets `>= 44px` em Artigos** | `frontend/src/app/features/articles/article-detail.component.ts` | Atualizar chips/links de pilar, série e livros bíblicos de `min-h-[34px]`/`36px` para `min-h-[44px]`. |

**Critério de Aceite (Frente D):**
- `ng build` finaliza **sem warning de budget** (`initial < 500 kB`), `/videos` renderiza `VideosPageComponent`, e testes Vitest validam classes/tokens dos 3 temas e `min-h-[44px]`.

---

### Frente E — DevOps, CI/CD, Dockerfile e E2E (`IMPORTANTE` / `SUGESTÃO`)

| Item | Arquivo(s) | Especificação da Correção |
| :--- | :--- | :--- |
| **E1. CI Coverage + OpenAPI Drift + E2E** | `.github/workflows/ci.yml` | Trocar `npm test` por `npm run test:ci` (enforçando 80%); validar `openapi.json` comparando diff contra `export_openapi.py`; adicionar job E2E SSR (`playwright test`). |
| **E2. Dockerfile & `.dockerignore`** | `backend/Dockerfile`, `backend/.dockerignore` | Remover fallback `|| uv sync --no-dev` mantendo `uv sync --no-dev --frozen --no-install-project`; adicionar `.env*`, `.git/`, `htmlcov/`, `.coverage.*` no `.dockerignore`. |
| **E3. Playwright SSR + Smoke Assertions + Makefile** | `frontend/playwright.config.ts`, `frontend/e2e/smoke.spec.ts`, `Makefile` | Apontar `baseURL` para `http://localhost:4000` com `webServer` SSR (`BACKEND_ORIGIN=...`); validar `status < 400` e zero `pageerror` no `smoke.spec.ts`; adicionar targets `lint`, `typecheck`, `e2e`, `verify` e `set -e` em `Makefile`. |

---

### Frente F — Refinamentos de Produto, UI Kit e Conteúdo de Produção (`SOLICITAÇÃO DO USUÁRIO`)

| Item | Arquivo(s) | Especificação |
| :--- | :--- | :--- |
| **F1. Copy do Hero na Home** | `frontend/src/app/features/home/home.component.ts` | Atualizar o título principal do Hero para *"Onde você estuda a Bíblia de um jeito diferenciado"* e o subtítulo destacando os materiais semanais (slides, PDFs, infográficos) e estudos bíblicos/exegéticos gratuitos. |
| **F2. Footer Desacoplado + Botões Sociais com Ícones** | `frontend/src/app/core/layout/app-shell.component.ts`, `frontend/src/app/core/constants/social-links.ts` | Estilizar o `<footer>` como container arredondado (`rounded-3xl`) e visualmente desacoplado das bordas da viewport (margem lateral/inferior responsiva + `--bg-footer`); substituir os links textuais de redes sociais por botões/pills com ícones SVG dedicados (YouTube, Instagram, TikTok, etc.) e `min-h-[44px]`. |
| **F3. `<lmd-select>` Canônico (sem `<select>` nativo)** | `frontend/src/app/shared/ui/select/` + `article-list`, `bundle-list`, `videos-page`, `guia-de-estudos`, `abracos-page`, `contato` e `admin/*` | Criar `<lmd-select>` no UI Kit compartilhado (`ControlValueAccessor` / Signals, `role="combobox"` + `role="listbox"` + `role="option"`, navegação por teclado `ArrowUp`/`ArrowDown`/`Enter`/`Escape`, `min-h-[44px]`, suporte aos 3 temas Claro/Escuro/AAA com tokens Lamed) e substituir todos os `<select>` nativos que renderizam popup roxo do SO. |
| **F4. Conteúdo Real de Produção em `/sobre`** | `frontend/src/app/features/institucional/sobre.component.ts` | Atualizar a página `/sobre` com as informações reais de `https://lamed148.com.br/sobre`: (1) **Nossa História** (origem familiar, cultos domésticos com livros da CPB, "O Povo da Bíblia", criação do canal aos 15 anos, alcance de >11.700 pessoas/semana com Roteiro Teen e países como Portugal, Cabo Verde, Bolívia, Paraguai, EUA, Inglaterra); (2) **Simbolismo da Letra Lamed (ל)** (*לָמַד / lamad* — aprender, estudar, ensinar; *lilmod*, *lelamed*, discípulo; elevação acima da linha de base); (3) **Nossa Equipe (5 integrantes com bios, versículos, fotos em `assets/team/` e "parte favorita")**: Matheus Diniz (Apresentador), Neila Oliveira (Roteirista e Apresentadora), Maria Izabela (Escritora e Pesquisadora), Levi Gruber (Diretor de Arte) e Lucas Nóbrega (Design e Editor de Vídeos). |

**Critério de Aceite (Frente F):**
- Home exibe o novo título/subtítulo no Hero; Footer aparece arredondado e desacoplado com botões/ícones sociais; nenhum `<select>` nativo permanece nas páginas públicas/admin (todos usam `<lmd-select>`); `/sobre` apresenta fielmente história, letra Lamed e os 5 integrantes de produção.

---

## 3. Restrições Técnicas, Resiliência & Matriz de Alternativas

### Restrições & Limites
- **Infraestrutura alvo:** Cloud Run (backend FastAPI + frontend Angular SSR Node) com Cloud Firestore (`lamed-148`) e Firebase Storage/Auth/App Check; sem banco relacional.
- **Limites operacionais:** Proxy SSR limita corpo de requisição a `16 MiB` (`413 Payload Too Large`), timeout upstream `15s` (rotas `/api`) e `8s` (rotas SEO); escrita em lote no Firestore respeita chunks `<= 400` operações; bundle inicial Angular `< 500 kB`.
- **Degradação & Isolamento:** Em `env == "development"` sem credenciais Firebase, o backend opera em modo degradado seguro com store `InMemory` compartilhado + seed dev; falhas no upstream retornam `503 application/problem+json` sem vazar stack trace ou segredos.
- **Privacidade (LGPD Art. 14):** Zero PII de menores em `teen_bases` (`extra="forbid"`, TTL 90 dias); remoção de `.svg` público em `covers/`.

### Matriz de Alternativas

| Abordagem | Descrição | Prós | Contras | Decisão |
| :--- | :--- | :--- | :--- | :--- |
| **1. Patch mínimo (apenas runtime)** | Corrigir só `server.ts` (`/api` + `allowedHosts`) e `/videos`. | Mudança mínima em 10 min. | Mantém stubs `InMemory` em prod, CSP/HSTS ausentes, mapa dark quebrado e budget `> 500 kB`. | ❌ Rejeitada (incompleta) |
| **2. Prefixo `/api` no FastAPI** | Mover todos os routers FastAPI para `/api/*` e manter `req.originalUrl`. | Sem rewrite no Express. | Quebra `docs/api/openapi.json` e todos os testes backend existentes (`84` testes). | ❌ Rejeitada (alto blast radius) |
| **3. Remediação Integral em 3 Ondas (Escolhida)** | Corrigir rewrite `req.url` no `server.ts`, alinhar contratos REST, adicionar DI Firestore + seed dev, Zero-Trust (`CSP`/`HSTS`/`Firebase`), UI AAA + lazy-loading e CI/Playwright. | Preserva contratos dos 84 testes backend, resolve 100% dos bloqueadores em ondas atômicas e reversíveis. | Exige 3 ondas sequenciais de execução TDD. | ✅ **Escolhida** |

---

## 4. Estratégia de Execução e Rollback

- **Ordem recomendada de execução (em ondas curtas TDD):**
  1. **Onda R1 (Desbloqueio Imediato + Contrato):** Frente A + Frente B (B1, B3) + Frente D (D1) — restaura 100% do runtime `make start`, elimina 404s, corrige `/videos` e zera o warning de bundle `< 500 kB`.
  2. **Onda R2 (Segurança & Firestore):** Frente B (B2, B4) + Frente C — blindagem Zero-Trust e persistência real Firestore.
  3. **Onda R3 (UI/UX AAA, Produto & DevOps):** Frente D (D2, D3, D4) + Frente E + Frente F — contraste dark/AAA, `<lmd-select>`, Hero/Footer/Sobre de produção, touch targets 44px e paridade total de CI/Docker/Playwright.
- **Rollback:** Cada onda gera commit atômico convencional; regressões pontuais são revertidas por `git revert <sha>` sem afetar as especificações originais em `docs/ai/specs/lamed-v2/`.
