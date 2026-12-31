# Lamed Exploradores — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) ou `executing-plans` para executar este plano tarefa por tarefa. Os passos usam checkboxes (`- [ ]`).

**Goal:** Implementar a vertical **Lamed Exploradores** (`lamed148.com.br/exploradores`) para pré-adolescentes (10–12 anos) e pais/professores/líderes dentro do mesmo app Angular SSR e backend FastAPI/Firestore, com identidade visual cartográfica/Bento própria, navegação bidirecional, LGPD Art. 14 e compatibilidade total com `Lamed Adolescentes`.

**Architecture:** Extensão multi-vertical aditiva (`vertical: 'adolescentes' | 'exploradores'`, default `'adolescentes'`). No backend, schemas/repositórios/caches/`meta/*`/SEO/admin são estendidos com segregação por `vertical` (mantendo `slug` de artigos globalmente único e `lesson_key` de bundles/vídeos escopado por `vertical`, com namespace no Storage). No frontend, feature lazy-loaded `features/exploradores/` com shell próprio declarativo (`data-vertical="exploradores"`, zero FOUC), `VerticalSwitcherComponent` em `shared/ui/` (respeitando `core-not-to-features`), bloqueio de GA4 anterior ao `history.pushState`, e tokens WCAG verificados para `light`, `dark`, `high-contrast` e `@media`.

**Tech Stack:** Angular 19+ SSR Híbrido (`@angular/ssr`), Tailwind/CSS Design Tokens, Vitest, Playwright, FastAPI (Pydantic v2, RFC 9457 `422`), Google Cloud Firestore & Firebase Storage, Python `pytest`.

**Spec aprovada:** `docs/ai/specs/2026-12-27-lamed-exploradores-design.md` (v5 — `@goldfish-critic` R4 `PASS` nos 3 Gates)

## Global Constraints

- **Vertical enum:** `Literal["adolescentes", "exploradores"]` (default `"adolescentes"`). Valor inválido → **`422 Unprocessable Content`** (`application/problem+json`, RFC 9457).
- **Artigos (`slug`):** permanece **globalmente único** em `AdminArticlesUseCase`.
- **Bundles e Vídeos (`lesson_key`):** escopado por `(effective_vertical, effective_lesson_key)`.
- **Firebase Storage (`ImportDriveFolderUseCase`):** namespace por `vertical` (`exploradores/{lesson_key}` / `bundles-zips/exploradores-{lesson_key}.zip`).
- **Assets locais:** sempre sob `frontend/public/assets/exploradores/` (respeita `max-age=3600` em `frontend/src/server.ts:343-347`).
- **CSS Scoping:** `data-vertical="exploradores"` declarativo no wrapper do shell (nunca mutar `document.documentElement`). `@media (prefers-color-scheme: dark)` / `(prefers-contrast: more)` com `:root:not([data-theme])`; `@media (forced-colors: active)` **após** `dark`/`high-contrast` com `:root[data-theme] [data-vertical='exploradores'], [data-vertical='exploradores']`.
- **LGPD Art. 14:** bloquear `GA4` (`G-6XRD5FCRNY`) em `p === '/exploradores' || p.startsWith('/exploradores/')` no primeiro load **e** em transição SPA (setar `window['ga-disable-G-6XRD5FCRNY'] = true` em `NavigationStart`/`canMatch` antes do `history.pushState`; restaurar apenas em `NavigationEnd` analisando `pathname` de `event.urlAfterRedirects`).
- **SEO & Redirect `301`:** guard de `vertical` no início de `next: (detail)` (antes de `set()`, `updateSeo()` e `loadCompanionContent()`); no SSR usa `RESPONSE_INIT` `status: 301` + `Cache-Control: public, max-age=300`; no client usa `inject(Router)` + `navigateByUrl(canonicalPath, { replaceUrl: true })` com path relativo; falha transitória retorna `503` + `Cache-Control: no-store`.
- **TDD & Verificação:** todo código de produção nasce de teste falhando (RED → GREEN → REFACTOR). Cobrir meta ≥ 80%.

---

## Mapa de Arquivos

### Governança & Assets
- Create: `docs/adrs/0008-arquitetura-multi-vertical-exploradores.md`
- Create: `frontend/public/assets/exploradores/banner-lamed-exploradores-2048x1152.jpg`
- Create: `frontend/public/assets/exploradores/logo-lamed-exploradores.webp`

### Backend
- Create: `backend/app/core/vertical.py` (`Vertical = Literal["adolescentes", "exploradores"]`, helper `normalize_vertical`)
- Create: `backend/scripts/backfill_vertical.py` (`--dry-run`, chunks `<= 400 ops`, coleções `articles`, `bundles`, `videos`)
- Modify: `backend/app/modules/articles/{schemas,repository,use_cases,router}.py`
- Modify: `backend/app/modules/bundles/{schemas,repository,use_cases,router}.py`
- Modify: `backend/app/modules/videos/{schemas,repositories,use_cases,router}.py`
- Modify: `backend/app/modules/bible/{schemas,repositories,use_cases,router}.py` (`StudySourceArticle` + `ListStudyTrails` + `GET /study-trails/`)
- Modify: `backend/app/modules/home/{repository,router}.py` (`GET /home/summary?vertical=...` + `meta/*_{vertical}`)
- Modify: `backend/app/modules/seo/{repository,router}.py` (`SeoArticleEntry`, `SeoBundleEntry`, `_STATIC_PATHS`, sitemap, rss, llms)
- Modify: `backend/app/modules/admin/{schemas,firestore_store,repositories,use_cases,router}.py`
- Update: `docs/api/openapi.json` (regenerado)

### Frontend
- Modify: `frontend/src/styles/tokens.css` & `frontend/src/styles/tokens-contrast.spec.ts`
- Modify: `frontend/src/styles.css` (`view-transition-name` coordenado, `scroll-margin-top: 5.5rem`)
- Modify: `frontend/src/index.html` (bloqueio GA4 para `/exploradores`)
- Modify: `frontend/src/app/core/analytics/analytics.service.ts` (match exato + `NavigationStart`/`NavigationEnd` com `urlAfterRedirects`)
- Modify: `frontend/src/app/core/seo/seo.service.ts` (`isExploradoresPath` **separado** de `isAdminPath` para não emitir `noindex, nofollow`)
- Create: `frontend/src/app/core/models/vertical.model.ts`
- Create: `frontend/src/app/shared/ui/vertical-switcher/vertical-switcher.component.ts` (+ `.spec.ts`)
- Modify: `frontend/src/app/core/services/{article,bundle,video,home,bible}.service.ts` (`bible.service.ts`: apenas `listStudyTrails()`)
- Modify: `frontend/src/app/core/layout/app-shell.component.ts` (`isExploradoresRoute()` em `:125,:262,:267`) & `app-shell.component.spec.ts`
- Modify: `frontend/src/app/core/layout/view-transitions.ts`
- Modify: `frontend/src/app/features/home/sections/home-hero.component.ts` (`VerticalSwitcherComponent` em `:115` e `:179`) & Home cross-link card
- Modify: `frontend/src/app/features/articles/article-detail.component.ts` (guard `301` no início de `next`, `inject(Router)`, `vertical: detail.vertical` em `loadCompanionContent`)
- Modify: `frontend/src/app/features/bundles/bundle-detail.component.ts` (guard `301` no início de `next`, `inject(Router)`)
- Create: `frontend/src/app/features/exploradores/exploradores.routes.ts`
- Create: `frontend/src/app/features/exploradores/exploradores-shell.component.ts`
- Create: `frontend/src/app/features/exploradores/exploradores-home.component.ts`
- Create: `frontend/src/app/features/exploradores/exploradores-quarter.data.ts` (13 lições do 1º Tri 2027 + 8 etapas semanais)
- Create: `frontend/src/app/features/exploradores/exploradores-guia.component.ts`
- Modify: `frontend/src/app/app.routes.ts` & `frontend/src/app/app.routes.server.ts`
- Modify: `frontend/src/app/admin/**` (filtro de vertical nas listagens + seletor nos formulários)
- Modify: `frontend/src/app/features/institucional/**` (`/politica-de-privacidade` citando Exploradores)
- Create: `frontend/e2e/exploradores.spec.ts`

---

## Tarefas (Bite-Sized / TDD)

### Task 1: ADR `0008` e Assets Oficiais em `frontend/public/assets/exploradores/`

**Files:**
- Create: `docs/adrs/0008-arquitetura-multi-vertical-exploradores.md`
- Create: `frontend/public/assets/exploradores/banner-lamed-exploradores-2048x1152.jpg`
- Create: `frontend/public/assets/exploradores/logo-lamed-exploradores.webp`

**Steps:**
- [ ] **Step 1:** Copiar `banner-lamed-exploradores-2048x1152.jpg` (ID `1yzRC7gFl8LHn6yueAm4oJuSF9BTjx8e2`) e `Logo Lamed Exploradores...webp` (ID `1G4T8eQIpeVDw3DYHEw2xqO98_WtidrRX`) da pasta Drive `1iQPKx0-CHbbmKFdbKzU0lPeIybP5S46n` para `frontend/public/assets/exploradores/` usando `gdrive readonly download` (sem hotlink).
- [ ] **Step 2:** Criar `docs/adrs/0008-arquitetura-multi-vertical-exploradores.md` a partir de `docs/adrs/TEMPLATE.md` registrando: sub-rotas `/exploradores` no mesmo app Angular SSR, discriminador `vertical` com `slug` global em artigos e `lesson_key` escopado em bundles/vídeos, namespace de Storage, política LGPD Art. 14 e gatilho futuro para índices compostos em `firestore.indexes.json`.
- [ ] **Step 3:** Validar ADR (`adr-lint` / leitura de conformidade) e presença dos arquivos em `frontend/public/assets/exploradores/`.
- [ ] **Step 4:** Commit `docs: add ADR 0008 and Exploradores brand assets`.

---

### Task 2: Tipo Canônico `Vertical` & Script de Backfill Idempotente (Backend)

**Files:**
- Create: `backend/app/core/vertical.py`
- Create: `backend/scripts/backfill_vertical.py`
- Test: `backend/tests/unit/test_vertical.py`

**Interfaces:**
- Produces: `Vertical = Literal["adolescentes", "exploradores"]`, `DEFAULT_VERTICAL: Vertical = "adolescentes"`, `normalize_vertical(value: str | None) -> Vertical`.

- [ ] **Step 1:** Escrever testes falhando em `backend/tests/unit/test_vertical.py` cobrindo default (`None`/ausente → `"adolescentes"`), valores válidos e rejeição de valor inválido.
- [ ] **Step 2:** Rodar `cd backend && uv run pytest tests/unit/test_vertical.py -v` (esperado: FAIL).
- [ ] **Step 3:** Implementar `backend/app/core/vertical.py` e `backend/scripts/backfill_vertical.py` (espelhando `backend/scripts/backfill_v2.py`: `--dry-run`, chunks `<= 400 ops`, apenas coleções **`articles`, `bundles` e `videos`** — sem `study_trails`).
- [ ] **Step 4:** Rodar testes de `test_vertical.py` + `python3 scripts/backfill_vertical.py --dry-run` (esperado: PASS).
- [ ] **Step 5:** Commit `feat(backend): add Vertical type and idempotent backfill script`.

---

### Task 3: Filtros `?vertical=`, `SingleFlightCache` Particionado & `home/summary` (Backend Público)

**Files:**
- Modify: `backend/app/modules/articles/{schemas,repository,use_cases,router}.py`
- Modify: `backend/app/modules/bundles/{schemas,repository,use_cases,router}.py`
- Modify: `backend/app/modules/videos/{schemas,repositories,use_cases,router}.py`
- Modify: `backend/app/modules/bible/{schemas,repositories,use_cases,router}.py`
- Modify: `backend/app/modules/home/{repository,router}.py`
- Test: `backend/tests/unit/test_vertical_public_filters.py`

**Interfaces:**
- Consumes: `Vertical` e `DEFAULT_VERTICAL` (Task 2).
- Produces: query param `?vertical=adolescentes|exploradores` em `GET /articles`, `GET /bundles`, `GET /bundles/latest`, `GET /videos`, `GET /study-trails/` e `GET /home/summary`; campo `vertical` exposto nos payloads de detalhe/lista; chaves `SingleFlightCache` particionadas por `vertical` (validada **antes** da chave).

- [ ] **Step 1:** Escrever testes falhando cobrindo:
  - doc legado sem `vertical` retornado apenas em `adolescentes` (não vaza em `exploradores`);
  - `?vertical=invalido` → `422` (`application/problem+json`);
  - cache particionado por `vertical` (sem poisoning entre verticais);
  - `GET /study-trails/?vertical=exploradores` agregando só `articles` da vertical (`StudySourceArticle.vertical`);
  - `GET /home/summary?vertical=exploradores` isolado de `adolescentes`.
- [ ] **Step 2:** Rodar `cd backend && uv run pytest tests/unit/test_vertical_public_filters.py -v` (esperado: FAIL).
- [ ] **Step 3:** Implementar alterações nos 5 módulos públicos + default Pydantic em memória.
- [ ] **Step 4:** Rodar suíte do backend relevante (esperado: PASS).
- [ ] **Step 5:** Commit `feat(backend): scope public queries, caches, and home summary by vertical`.

---

### Task 4: Admin Multi-Vertical, Storage Namespace, `sync_youtube` & `meta/*` (Backend Admin)

**Files:**
- Modify: `backend/app/modules/admin/schemas.py` (`extra="forbid"`: `DriveImportRequest`, `AdminArticleCreate/Update`, `AdminBundleCreate/Update`, `AdminVideoPatch`)
- Modify: `backend/app/modules/admin/firestore_store.py` (`_recalc_all_meta_sync` → `meta/home_summary_{vertical}` e `meta/stats_{vertical}`, preservando `meta/home_summary`/`meta/stats` para `adolescentes`)
- Modify: `backend/app/modules/admin/repositories.py` (`InMemoryAdminContentStore.recalculate_all_meta`)
- Modify: `backend/app/modules/admin/use_cases.py`:
  - `AdminArticlesUseCase`: **`slug` permanece globalmente único** (NÃO escopar `_ensure_unique` por `vertical`).
  - `ImportDriveFolderUseCase`, `AdminBundlesUseCase.create/update`, `AdminVideosUseCase.patch_video`: checar unicidade com **`(effective_vertical, effective_lesson_key)`** mesmo quando `vertical` mudar sem reenviar `lesson_key` *(nota R4 #1)*.
  - `ImportDriveFolderUseCase`: escopar `has_bundle`, `cover_dir` e `zip_path` por `vertical` (`exploradores/{lesson_key}` e `bundles-zips/exploradores-{lesson_key}.zip`).
  - `_video_for_lesson`, `_link_bundles`, `_create_draft_bundles_for_new_lessons`: filtrar por `vertical` e copiar `vertical=video.vertical` ao criar rascunho de bundle.
  - `sync_youtube`: preservar `known[v.id].vertical`.
- Modify: `backend/app/modules/admin/router.py` (`?vertical=` em `GET /admin/{articles,bundles,videos}`)
- Test: `backend/tests/unit/test_admin_vertical.py`

- [ ] **Step 1:** Escrever testes falhando cobrindo:
  - mesma `lesson_key` (`2027-Q1-L01`) permitida em verticais distintas e `409` na mesma vertical (inclusive ao trocar `vertical` sem reenviar `lesson_key`);
  - mesmo `slug` de artigo em verticais distintas retorna `409` (unicidade global);
  - `ImportDriveFolderUseCase` gera paths isolados no Storage para `exploradores`;
  - `sync_youtube` preserva `vertical: 'exploradores'`;
  - `_create_draft_bundles_for_new_lessons` copia `vertical=video.vertical`;
  - `recalculate_all_meta` não mistura `exploradores` em `meta/home_summary` / `meta/stats`.
- [ ] **Step 2:** Rodar `cd backend && uv run pytest tests/unit/test_admin_vertical.py -v` (esperado: FAIL).
- [ ] **Step 3:** Implementar todas as mudanças acima no módulo `admin`.
- [ ] **Step 4:** Rodar suíte `backend/tests/unit/test_admin_vertical.py` + testes admin existentes (esperado: PASS).
- [ ] **Step 5:** Commit `feat(admin): support vertical scoping, storage namespace, and meta segregation`.

---

### Task 5: SEO Backend (`sitemap.xml`, `rss.xml`, `llms.txt`) & `docs/api/openapi.json`

**Files:**
- Modify: `backend/app/modules/seo/repository.py` (`SeoArticleEntry`/`SeoBundleEntry` com `vertical = data.get("vertical") or "adolescentes"`)
- Modify: `backend/app/modules/seo/router.py` (`_STATIC_PATHS`, `_build_sitemap_xml`, `_build_rss_xml`, `_LLMS_TXT`, `_LLMS_FULL_TXT`)
- Modify: `docs/api/openapi.json`
- Test: `backend/tests/unit/test_seo_vertical.py`

- [ ] **Step 1:** Escrever testes falhando verificando que `sitemap.xml` e `rss.xml` emitem `/exploradores/article/:slug` e `/exploradores/bundle/:id` para itens `exploradores` (sem emitir `/article/:slug` conflitante) e incluem as 5 rotas estáticas de `/exploradores`.
- [ ] **Step 2:** Rodar `cd backend && uv run pytest tests/unit/test_seo_vertical.py -v` (esperado: FAIL).
- [ ] **Step 3:** Atualizar `seo/repository.py`, `seo/router.py` e regenerar `docs/api/openapi.json`.
- [ ] **Step 4:** Rodar testes SEO + verificar `openapi.json` válido (esperado: PASS).
- [ ] **Step 5:** Commit `feat(seo): emit canonical vertical URLs and update openapi spec`.

---

### Task 6: Design Tokens WCAG/AAA, `@media` & `tokens-contrast.spec.ts` (Frontend)

**Files:**
- Modify: `frontend/src/styles/tokens.css` (blocos `[data-vertical='exploradores']` light, dark, high-contrast, `:root:not([data-theme])` em `prefers-color-scheme`/`prefers-contrast`, e `@media (forced-colors: active)` **após** `dark`/`high-contrast` com `:root[data-theme] [data-vertical='exploradores'], [data-vertical='exploradores']`)
- Modify: `frontend/src/styles/tokens-contrast.spec.ts` (mesclar `[data-vertical='exploradores']` + `:root[data-theme='${theme}'] [data-vertical='exploradores']`)

- [ ] **Step 1:** Estender `tokens-contrast.spec.ts` para auditar os 3 temas de `[data-vertical='exploradores']`.
- [ ] **Step 2:** Rodar `cd frontend && npm test -- tokens-contrast.spec.ts` (esperado: FAIL).
- [ ] **Step 3:** Adicionar os tokens exatamente conforme Spec v5 §3 em `frontend/src/styles/tokens.css`.
- [ ] **Step 4:** Rodar `cd frontend && npm test -- tokens-contrast.spec.ts` (esperado: PASS — todos os pares ≥ 4.5:1 / foco ≥ 3:1; HC AAA).
- [ ] **Step 5:** Commit `feat(ui): add verified WCAG/AAA design tokens for Exploradores`.

---

### Task 7: Privacidade LGPD Art. 14 (`GA4`), `SeoService` & `Vertical` nos Services Angular

**Files:**
- Modify: `frontend/src/index.html:50-62` (não carregar `gtag.js` quando `p === '/exploradores' || p.startsWith('/exploradores/')`)
- Modify: `frontend/src/app/core/analytics/analytics.service.ts` (`NavigationStart` → `window['ga-disable-G-6XRD5FCRNY'] = true` antes do `history.pushState`; `NavigationEnd` analisando `pathname` de `event.urlAfterRedirects` *(nota R4 #4)*; ignorar hits em `/exploradores`)
- Modify: `frontend/src/app/core/seo/seo.service.ts` (manter **`isExploradoresPath` separado de `isAdminPath`** para não emitir `noindex, nofollow` em `/exploradores` *(nota R4 #3)*, bloqueando apenas tracking GA4)
- Create: `frontend/src/app/core/models/vertical.model.ts`
- Modify: `frontend/src/app/core/services/{article,bundle,video,home}.service.ts` + `bible.service.ts` (apenas `listStudyTrails()`)
- Test: `frontend/src/app/core/analytics/analytics.service.spec.ts` e `frontend/src/app/core/seo/seo.service.spec.ts`

- [ ] **Step 1:** Escrever testes falhando cobrindo: match exato `/exploradores` vs `/exploradores-foo`, `ga-disable` ativo em `NavigationStart` antes do commit, restauração apenas em `NavigationEnd` (`urlAfterRedirects` fora de `/exploradores`), e `SeoService` **indexável** (`index, follow`) em `/exploradores`.
- [ ] **Step 2:** Rodar testes com Vitest (esperado: FAIL).
- [ ] **Step 3:** Implementar alterações em `index.html`, `analytics.service.ts`, `seo.service.ts` e services Angular.
- [ ] **Step 4:** Rodar testes (esperado: PASS).
- [ ] **Step 5:** Commit `feat(privacy): enforce LGPD Art. 14 GA4 blocking on Exploradores routes`.

---

### Task 8: `VerticalSwitcherComponent`, `AppShellComponent`, `HomeHeroComponent` & Redirect `301`

**Files:**
- Create: `frontend/src/app/shared/ui/vertical-switcher/vertical-switcher.component.ts` (+ `.spec.ts`)
- Modify: `frontend/src/app/core/layout/app-shell.component.ts` (`isExploradoresRoute()` em `:125`, `:262`, `:267`) & `app-shell.component.spec.ts`
- Modify: `frontend/src/app/core/layout/view-transitions.ts` & `frontend/src/styles.css` (evitar `view-transition-name` duplicado; `scroll-margin-top: 5.5rem`)
- Modify: `frontend/src/app/features/home/sections/home-hero.component.ts` (`:115` desktop, `:179` `<lmd-drawer>` mobile) + card cruzado na Home `/` → `/exploradores`
- Modify: `frontend/src/app/features/articles/article-detail.component.ts` (guard `301` no início de `next: (detail)`, `inject(Router)`, path relativo em `navigateByUrl`, **`vertical: detail.vertical` em `loadCompanionContent`** *(nota R4 #2)*)
- Modify: `frontend/src/app/features/bundles/bundle-detail.component.ts` (guard `301` no início de `next: (detail)`, `inject(Router)`, path relativo)

- [ ] **Step 1:** Escrever testes falhando para `VerticalSwitcherComponent` (`aria-current="true"`, min touch target `44px`), `AppShellComponent` (oculta navbar/footer vinho em `/exploradores/*`), e guards `301` (SSR `RESPONSE_INIT` e SPA `replaceUrl`).
- [ ] **Step 2:** Rodar Vitest (esperado: FAIL).
- [ ] **Step 3:** Implementar componentes, ajustes de shell e guards `301`.
- [ ] **Step 4:** Rodar Vitest + checar `dependency-cruiser` (`core-not-to-features`) (esperado: PASS).
- [ ] **Step 5:** Commit `feat(ui): add VerticalSwitcher, AppShell scoping, and canonical 301 guards`.

---

### Task 9: Feature `features/exploradores/`, Rotas, Home Bento & Admin UI

**Files:**
- Create: `frontend/src/app/features/exploradores/exploradores-quarter.data.ts` (13 lições 1º Tri 2027 + 8 etapas semanais)
- Create: `frontend/src/app/features/exploradores/exploradores-shell.component.ts` (wrapper declarativo `<div class="exploradores-shell" data-vertical="exploradores">`, header + footer próprios)
- Create: `frontend/src/app/features/exploradores/exploradores-home.component.ts` (Hero Cartográfico, Vídeo da Semana, Bento 8 Etapas, Caixa Pais/Professores, Banner → Adolescentes; 4 estados: Skeleton/Empty/Error/Partial)
- Create: `frontend/src/app/features/exploradores/exploradores-guia.component.ts` (trilha trimestral + `/study-trails/?vertical=exploradores`)
- Create: `frontend/src/app/features/exploradores/exploradores.routes.ts` (`/exploradores`, `/videos`, `/guia-de-estudos`, `/materiais-extras`, `/bundle/:id`, `/artigos`, `/article/:id`)
- Modify: `frontend/src/app/app.routes.ts` & `frontend/src/app/app.routes.server.ts` (`exploradores/**` → `RenderMode.Server`)
- Modify: `frontend/src/app/admin/**` (filtro de vertical nas listagens e seletor obrigatório nos formulários)
- Modify: `frontend/src/app/features/institucional/**` (`/politica-de-privacidade` citando Exploradores)
- Create: `frontend/src/app/features/exploradores/exploradores-shell.component.spec.ts`

- [ ] **Step 1:** Escrever testes unitários falhando para `ExploradoresShellComponent` (`data-vertical="exploradores"` declarativo sem mutar `<html>`), `ExploradoresHomeComponent` (4 estados de UI) e rotas lazy-loaded.
- [ ] **Step 2:** Rodar Vitest (esperado: FAIL).
- [ ] **Step 3:** Implementar feature `exploradores`, registrar rotas, atualizar `/admin` e `/politica-de-privacidade`.
- [ ] **Step 4:** Rodar Vitest + build SSR (`npm run build`) (esperado: PASS).
- [ ] **Step 5:** Commit `feat(exploradores): add Exploradores vertical feature, routes, and admin filters`.

---

### Task 10: E2E Playwright, Auditoria A11y & Verificação Final

**Files:**
- Create: `frontend/e2e/exploradores.spec.ts`

- [ ] **Step 1:** Escrever E2E Playwright cobrindo:
  - navegação bidirecional `/` ↔ `/exploradores` (via `VerticalSwitcherComponent` e cards cruzados nas homes);
  - redirect `301` real no SSR ao cruzar vertical em `/article/:id` ou `/bundle/:id`;
  - ausência de disparos GA4 em `/exploradores/*`;
  - checagem dos 3 temas (`light`, `dark`, `high-contrast`) + `prefers-reduced-motion`.
- [ ] **Step 2:** Rodar `cd frontend && npm run test:e2e -- exploradores.spec.ts` + suíte backend completa (`cd backend && uv run pytest`) + auditoria manual WCAG 2.2 AA/AAA (scripts `accessibility_checker.py`/`ux_audit.py` ausentes neste checkout).
- [ ] **Step 3:** Atualizar `CHANGELOG.md` e validar com `verify_setup.py`.
- [ ] **Step 4:** Commit `test(e2e): verify Exploradores vertical, redirects, LGPD, and themes`.

---

## Self-Review Checklist
- Todas as seções da Spec v5 (§1–§8) mapeadas em Tasks 1–10.
- Todas as 4 notas não-bloqueantes do `@goldfish-critic` R4 incorporadas (Tasks 4, 7, 8).
- Zero placeholders (`TBD`/`TODO`).
- Nomes de tipos, rotas, coleções e paths 100% consistentes com o código real auditado.
