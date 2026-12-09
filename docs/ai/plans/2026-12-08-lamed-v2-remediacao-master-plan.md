# Plano de Execução Maestro — Remediação Integral Lamed v2

- **Data:** 2026-12-08
- **Spec de Origem:** `docs/ai/specs/2026-12-08-lamed-v2-remediacao-master-design.md`
- **Branch:** `reestruturacao`
- **Estratégia:** 3 ondas sequenciais sob TDD estrito (`RED -> GREEN -> REFACTOR`), com validação determinística ao final de cada onda e rollback isolado por commit atômico.

---

## 1. Restrições, Casos de Borda, Pre-Mortem & Matriz de Alternativas

### Restrições & Limites
- **Cobertura mínima:** `>= 80%` no backend (`pytest --cov=app --cov-fail-under=80`) e no frontend (`vitest run --coverage`).
- **Bundle budget:** `Initial total < 500 kB` no `ng build` (zero warnings).
- **Runtime local:** `make start` sobe backend (`:8000`) e frontend SSR (`:4000`) com `200 OK` em todas as rotas públicas e chamadas `/api/*` (zero `404`, zero `Bad Request` de `Host`).
- **Limites operacionais:** Proxy SSR limita corpo de requisição a `16 MiB` (`413`), timeouts `15s` (`/api`) e `8s` (SEO), chunks Firestore `<= 400` ops, e lazy-init obrigatório de `firebase_admin` (nunca no import time).

### Casos de Borda & Invariantes
- **Import-time safety (84 testes existentes):** `backend/app/main.py` executa `create_app()` no import time e testes validam `isinstance(get_*_repository(), InMemory*)`. Invariante: em `Settings.env == "development"` (sem credenciais), todos os providers retornam `InMemory*` sem tocar `firebase_admin`.
- **Contratos de listagem:** Alterar `GET /articles/`, `GET /bundles/` e `GET /teen-bases/ranking` exige atualizar `test_wave1a_{articles,bundles,teen_bases}.py` no mesmo passo.
- **21 `<select>` em 3 padrões de binding:** `formControlName` + `aria-invalid`/`aria-describedby`, `[ngModel]`/`(ngModelChange)`, e `[value]` + `(change)` com `$event.target.value` (que deve migrar para `(valueChange)` emitindo `string`).
- **Assets da equipe (`/assets/team/*.jpg`):** Somam ~7,7 MB; invariante de performance exige `loading="lazy"` e `width`/`height` explícitos na página `/sobre`.

### Pre-Mortem & Modos de Falha
- **Falha 1 (Quebra em `create_app()` no import time):** Se `Firestore*Repository` inicializar cliente no módulo, os 84 testes quebram sem ADC. *Mitigação:* factory lazy acionada apenas quando `env != "development"`.
- **Falha 2 (Estouro de budget via barrel `shared/ui/index.ts`):** Como `app-shell.component.ts` importa de `shared/ui/index.ts`, `<lmd-select>` deve ser standalone leve sem dependências externas pesadas.
- **Falha 3 (Upstream indisponível / payload gigante):** Proxy SSR protege com `AbortSignal.timeout` + limite `16 MiB` (`413`) + fallback `503 application/problem+json` sem vazar PII.

### Matriz de Alternativas
1. **Alternativa Lean (apenas fix de proxy + `/videos`):** Resolve 404s em 10 min, mas mantém stubs `InMemory` em produção, CSP/HSTS ausentes, mapa dark quebrado e budget `> 500 kB`. ❌ Rejeitada.
2. **Alternativa escolhida (3 ondas TDD completas):** Resolve runtime, contratos, Firestore DI lazy, Zero-Trust, UI AAA, `<lmd-select>` e CI/E2E em commits atômicos reversíveis (`git revert <sha>`). ✅ Escolhida.

---

## 2. Onda R1 — Desbloqueio SSR, Proxy `/api`, Contratos REST, Dev Seed & Budget `< 500 kB`

**Objetivo:** Restaurar 100% do funcionamento de `make start`, eliminar os 404s de API, liberar `/videos` e derrubar o bundle inicial abaixo de `500 kB`.

### Tarefas (TDD)
1. **R1.1 — SSR `allowedHosts` + Proxy `/api` + Segurança de Proxy (`frontend/src/server.ts`)**
   - *RED:* Adicionar testes em `frontend/src/server.spec.ts` cobrindo:
     - `/api/home/summary` encaminhado como `/home/summary` (sem prefixo `/api`);
     - `Host: localhost:4000` aceito pelo `AngularNodeAppEngine` (via `NG_ALLOWED_HOSTS` / fallback);
     - body `> 16 MiB` retornando `413 Payload Too Large`;
     - stripping de headers internos (`x-forwarded-*` não confiáveis) e log estruturado no `catch (err)` antes do `503`.
   - *GREEN:* Atualizar `frontend/src/server.ts` (`stripTrackingParams(req.url)`, `allowedHosts`, limite de `16 MiB` em `readRawBody`, whitelist em `copyRequestHeaders`, `catch (err)` logando sem PII).
2. **R1.2 — Contratos REST (`articles`, `bundles`, `teen-bases`, `admin/session`) & RFC 9457 Global**
   - *RED:* Atualizar/criar testes em `backend/tests/unit/test_wave1a_{articles,bundles,teen_bases}.py`, `test_wave3a_hug_requests.py`, `test_wave4a_auth_csrf.py`, `test_wave4a_admin_drive_and_crud.py` e `test_wave5a_seo.py` exigindo (e migrando asserções existentes de lista para envelope):
     - `GET /articles/` e `GET /bundles/` retornando `{ items, next_cursor, total }`;
     - `GET /teen-bases/ranking` alinhado ao contrato de `TeenBaseRankingResponse` (`{ items }`);
     - `GET /admin/session` retornando `{ uid, email, role }` para sessão válida (`401` se ausente);
     - `@application.exception_handler` globais em `backend/app/main.py` retornando `application/problem+json` (RFC 9457) em rotas públicas.
   - *GREEN:* Ajustar `articles/router.py`, `bundles/router.py`, `teen_bases/router.py`, `admin/router.py`, `health/router.py` (log em `/readyz`) e `main.py`, regenerando `docs/api/openapi.json` via `scripts/export_openapi.py`.
3. **R1.3 — Store InMemory Compartilhado + Seed Dev (`backend/app/core/dev_seed.py`)**
   - *RED:* Testar em `backend/tests/unit/test_dev_seed.py` que em `env == "development"` o store compartilhado entrega resumo da semana, artigos, bundles, vídeos, livros bíblicos, trilha e ranking teen, e que mutações em `/admin` refletem nas rotas públicas.
   - *GREEN:* Criar `backend/app/core/dev_seed.py` e conectar os routers no modo `development` sem Firestore.
4. **R1.4 — Rota `/videos` + Lazy Loading (`< 500 kB`)**
   - *RED:* Testar em `frontend/src/app/app.routes.spec.ts` que `/videos` resolve para `VideosPageComponent` e todas as rotas públicas usam lazy loading.
   - *GREEN:* Corrigir `path: 'videos'` em `videos.routes.ts` e converter `app.routes.ts` (`home`, `abracos`, `institucional`, `videos`) para `loadChildren` / `loadComponent`.

**Gate R1:** `cd backend && uv run pytest && uv run ruff check . && uv run mypy app` + `cd frontend && npm run typecheck && npm run lint && npm run test:ci && CI=true HOME=/tmp npm run build` (confirmando `Initial total < 500 kB`).

---

## 3. Onda R2 — Persistência Firestore Real & Blindagem Zero-Trust

**Objetivo:** Eliminar stubs `InMemory` em produção, ativar verificação criptográfica Firebase (Session Cookie + App Check) e fechar lacunas OWASP (`CSP`, `HSTS`, `.svg`).

### Tarefas (TDD)
1. **R2.1 — Dependência `firebase-admin` + Repositórios Firestore + `FirestoreBackfillStore`**
   - *RED:* Testes unitários com fake/mock de Firestore Client para `FirestoreBackfillStore` (chunks `<= 400` ops, resumo `planned`/`committed`) e factory de repositórios por `Settings.env`.
   - *GREEN:* Adicionar `firebase-admin>=6.6.0` em `backend/pyproject.toml` (`uv lock`), criar `backend/app/core/firestore_client.py` (lazy-init, nunca no import time) + adaptadores Firestore em `repository.py`/`repositories.py` selecionáveis via `Settings.env != "development"`, e implementar `FirestoreBackfillStore` em `backend/scripts/backfill_v2.py`.
2. **R2.2 — `FirebaseSessionVerifier` & `FirebaseAppCheckVerifier` + Proteções Admin/Cookies**
   - *RED:* Testes provando rejeição de cookie revogado/inválido e token App Check inválido no modo não-dev; bloqueio de auto-revogação `admin` em `assign_user_role`; presença de `max_age` em `__session`/`csrf_token`.
   - *GREEN:* Implementar verificadores reais em `backend/app/core/auth.py` e `backend/app/modules/teen_bases/router.py`, atualizar `admin/router.py` e `admin/use_cases.py`.
3. **R2.3 — Headers `CSP` e `HSTS` + Bloqueio `.svg` em `covers/`**
   - *RED:* Testes validando `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`) em `main.py` e `server.ts`, `Strict-Transport-Security` em produção/HTTPS, e rejeição de upload/espelhamento `.svg` em `IMAGE_EXTENSIONS` (`admin/use_cases.py`).
   - *GREEN:* Aplicar middlewares de segurança em `main.py` e `server.ts`, remover `.svg` de `IMAGE_EXTENSIONS`.

**Gate R2:** `pytest`, `ruff`, `mypy`, `vitest --coverage`, `ng build`.

---

## 4. Onda R3 — UI/UX AAA, Refinamentos de Produto (Frente F) & DevOps/CI/E2E

**Objetivo:** Entregar o Hero novo, Footer desacoplado com botões sociais, `<lmd-select>` canônico em todo o app, `/sobre` fiel à produção, contraste dark/AAA e paridade total de CI/Docker/Playwright.

### Tarefas (TDD)
1. **R3.1 — `<lmd-select>` Canônico no UI Kit + Substituição Global**
   - *RED:* `select.component.spec.ts` cobrindo `ControlValueAccessor` (`formControlName`/`ngModel`) + `(valueChange): string` + `[ariaInvalid]`/`[ariaDescribedBy]`, `role="combobox"`/`listbox`/`option`, teclado (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`), clique fora, `min-h-[44px]` e tokens nos 3 temas.
   - *GREEN:* Criar `frontend/src/app/shared/ui/select/select.component.ts` (standalone leve) e substituir todos os 21 `<select>` nativos (atualizando handlers `(change)` que leem `$event.target.value`) em `article-list`, `bundle-list`, `videos-page`, `guia-de-estudos`, `abracos-page`, `contato` e `frontend/src/app/admin/{articles,bundles,videos,abracos,settings}`.
2. **R3.2 — Hero Copy (`home`), Footer Desacoplado + Botões Sociais (`app-shell`) & `/sobre` Produção**
   - *RED:* Atualizar specs de `home`, `app-shell` e `sobre` validando:
     - Hero com título *"Onde você estuda a Bíblia de um jeito diferenciado"* + subtítulo de materiais e estudos;
     - Footer com `rounded-3xl`, margens de desacoplamento, `var(--bg-footer)` e botões sociais com ícones SVG (`min-h-[44px]`);
     - `/sobre` com Nossa História (>11.700 pessoas/semana no Roteiro Teen, origem aos 15 anos, países), letra Lamed (`לָמַד / lamad`) e os 5 integrantes reais (Matheus Diniz, Neila Oliveira, Maria Izabela, Levi Gruber, Lucas Nóbrega) com fotos `/assets/team/*.jpg` (`loading="lazy"`, `width`/`height` explícitos), sem hex hardcoded e com suporte a `dark`/`high-contrast`.
   - *GREEN:* Implementar em `home.component.ts`, `app-shell.component.ts`, `social-links.ts` e `sobre.component.ts`.
3. **R3.3 — Contraste Dark/AAA (`brazil-map`, `/apoie`, `/siga-nos`), Touch Targets `44px` & Aviso LGPD**
   - *RED:* Specs cobrindo `:host-context([data-theme='dark'])` e seleção acessível de UFs no `brazil-map.component.ts`, contraste de `/apoie` e `/siga-nos`, `min-h-[44px]` nos chips de `article-detail.component.ts` e aviso LGPD na UI de `abracos-page.component.ts`.
   - *GREEN:* Aplicar correções nos componentes e tokens.
4. **R3.4 — CI/CD, Dockerfile, Playwright SSR & Makefile**
   - *GREEN:* Atualizar `.github/workflows/ci.yml` (`npm run test:ci`, diff `openapi.json`, job E2E SSR), `backend/Dockerfile` (remover fallback de lockfile), `backend/.dockerignore`, `frontend/playwright.config.ts` (`baseURL: http://localhost:4000` + `webServer` SSR), `frontend/e2e/smoke.spec.ts` (`status < 400`, zero `pageerror`) e `Makefile` (`lint`, `typecheck`, `e2e`, `verify`, `set -e`).

**Gate R3 (Final):**
- Backend: `uv run pytest && uv run ruff check . && uv run mypy app && PYTHONPATH=. uv run python scripts/export_openapi.py`
- Frontend: `npm run typecheck && npm run lint && npm run test:ci && CI=true HOME=/tmp npm run build`
- E2E SSR: `npx playwright test` contra `http://localhost:4000`
- Smoke visual: `make start` rodando sem `404` nem erros SSR no terminal.
