# Plano Master de Execução em Ondas (`/maestro`) — Reestruturação Lamed v2

> **Status:** v2.0 — Blindado pós-auditoria `@goldfish-critic`  
> **For agentic workers:** Executar sob orquestração `/maestro` (Topologia **Swarm em Ondas Paralelas com Exclusive File Ownership** + Fan-In exclusivo do Conductor em `app.routes.ts`/`main.py` + `@verifier` obrigatório ao final de cada onda) seguindo TDD estrito (`RED → GREEN → REFACTOR`).

**Goal:** Construir, testar e colocar em produção a plataforma **Lamed v2** (`lamed148.com.br`) com paridade funcional completa, redesign orgânico híbrido, otimização Firestore/Cloud Run FinOps, Pasta Mágica do Google Drive, Mapa/Ranking de Abraços Teen (LGPD Art. 14) e Painel `/admin` com Session Cookie RBAC (`admin` + `editor`).

**Architecture:** Frontend em **Angular Standalone + Signals (SSR Híbrido + Proxy SEO no domínio principal)** com biblioteca própria de 18 componentes acessíveis (WCAG 2.2 AAA + APCA, 3 temas, 5 viewports) consumindo API **FastAPI** em **Google Cloud Run (`southamerica-east1`, `1Gi`, `concurrency=40`)** estruturada em **DDD pragmático enxuto** (ADR 0001), persistência compatível no **Cloud Firestore (`lamed-148`)** via Expand & Contract + **Firebase Storage/CDN** para capas WebP e `.zip` pré-gerados.

**Tech Stack:** Angular 19+ (Standalone, Signals, SSR), Tailwind CSS, Adobe Typekit (`caecilia`), FastAPI, Pydantic v2, `nh3`, `DOMPurify`, `httpx`, `firebase-admin`, Google Drive API (`drive.readonly`), YouTube Data API v3, Vitest, Playwright + `axe-core`, Pytest, Ruff, Mypy/Pyright, Scalar OpenAPI 3.1.

---

## Global Constraints (Invariantes Obrigatórias)

- **Exclusive File Ownership + Fan-In do Conductor:** Nenhum par de workers paralelos edita o mesmo arquivo. Somente o **Conductor (Maestro)** no fechamento de cada onda registra novos módulos em `frontend/src/app/app.routes.ts`, `app.routes.server.ts` e `backend/app/main.py`.
- **TDD Estrito:** `RED → GREEN → REFACTOR`; cobertura $\ge 80\%$ em `pytest` e `vitest`.
- **Tokens, A11y & SSR:** Zero hex hardcoded; 3 temas + mini-script anti-FOUC no `<head>`; contraste AAA (`#2c1e10` em `#f8941b` = `7.11:1`); alvos $\ge 44\text{px}$ (`48px` CTAs); `100dvh`/`svh`; zero overflow horizontal em 5 viewports (`360px`, `390px`, `768px`, `1024px`, `1440px`); HTTP `404` real vs `503` + `no-store` no SSR.
- **Dados, FinOps & Segurança:** Zero `StreamBundleZip`/`JSZip`; `.zip` pré-gerado no Storage (`<= 80MB`, sem `.mp4`/`.mov`); batches `<= 400 ops`; `firestore.rules` (`allow read, write: if false` no client SDK) + `storage.rules` + `firestore.indexes.json` (índices compostos, sem single-field); Session Cookie `__session` (`HttpOnly`, `SameSite=Strict`) via proxy same-origin `/api/*` + **CSRF (`Origin`/`Referer` + `X-CSRF-Token`)** + RBAC (`admin`/`editor`); `X-Frame-Options: DENY` + CSP completa (+ `sha256`/nonce anti-FOUC); sanitização dupla SSR-safe (`nh3` + `DomSanitizer` no SSR + `DOMPurify` em `isPlatformBrowser`, sem `bypassSecurityTrustHtml`); Rate Limit com `TRUSTED_PROXY_COUNT`; LGPD Art. 14 zero-collection em `hug_requests` + Firestore TTL Policy; zero PIX na v2.
- **Contratos & Schema por Onda:** Ao final de cada onda que alterar API ou schema (Ondas 1, 3 e 4), regenerar `docs/api/openapi.json` e executar `/db-documentar` (`docs/database/database-schema.md`).

---

## Onda 0 — Foundation, Regras Firebase, Contratos, CI/CD & ADRs (Sequencial)

- [ ] **Task 0.1 — Scaffold Backend FastAPI (`backend/`):**
  - `pyproject.toml`, `app/main.py`, `app/core/{config,errors,cache,resilience,sanitizer}.py` (RFC 9457, Single-Flight + jitter, `nh3`, `httpx`), `app/modules/health/router.py` (`/livez`, `/readyz`), `tests/unit/test_foundation.py`.
  - Gerar `docs/api/openapi.json` inicial (baseline para `openapi-diff` no CI).
- [ ] **Task 0.2 — Scaffold Frontend Angular SSR Híbrido (`frontend/`):**
  - `angular.json`, `apphosting.yaml`, `src/environments/`, `src/app/app.config*.ts`, `server.ts` (normalização `?utm_*`/`?fbclid`/`?igshid` + proxy same-origin `/api/*` → Cloud Run + proxy `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt` + `/robots.txt` + redirect `301` `/bases-adolescentes` → `/abracos` + HTTP `404`/`503` real), `index.html` (`viewport-fit=cover`, anti-FOUC script de tema com hash `sha256` na CSP, Typekit `caecilia`, `<link rel="describedby" href="/llms.txt">`), `styles/tokens.css`, `public/assets/` (de `docs/assets/`), `site.webmanifest` corrigido, `playwright.config.ts`.
- [ ] **Task 0.3 — Firebase Rules/Indexes, CI/CD & ADRs 0002–0004:**
  - Criar `firestore.rules` (bloqueio total ao client SDK + testes com emulador), `storage.rules` (leitura pública em `bundles-zips/`, `covers/`, `about/`), `firestore.indexes.json` (13+ índices compostos).
  - Criar `.github/workflows/ci.yml` (`pytest`, `ruff`, `mypy`, `vitest`, `eslint`, `tsc`, `openapi-diff`, `gitleaks`).
  - Criar `docs/adrs/0002-angular-ssr-hibrido.md`, `0003-firestore-expand-contract-e-storage-zips.md`, `0004-seguranca-zero-trust-rbac-admin.md`, atualizar prevalências na `ADR 0001` e alinhar `docs/design.md`/`docs/brand-guideline.md`/`docs/architecture/system-design.md`.
- [ ] **Checkpoint Onda 0:** Commit atômico + push.

---

## Onda 1 — Core UI Kit (18 Componentes) + Backend Read-Only Core Completo (4 Workers Paralelos)

**Exclusive File Ownership:** `1A` (`backend/app/modules/{articles,bundles,home,teen_bases_read}/`), `1B` (`backend/app/modules/{videos,bible}/`), `1C` (`frontend/src/app/shared/ui/` + `frontend/src/app/core/layout/`), `1D` (`frontend/src/app/core/{services,interceptors,seo,constants}/` + `frontend/src/app/shared/{pipes,utils}/`).

- [ ] **Worker 1A (`@tdd-guide`) — Backend Read-Only Articles, Bundles, Home & Abraços KPIs:**
  - `articles` (projeção sem `content`, busca `?q=` em índice leve Single-Flight), `bundles` (filtros combinados em cache Single-Flight), `home/summary` (`meta/home_summary` + `meta/stats` + `meta/abracos_kpis`) e `teen-bases/kpis` + `teen-bases/ranking` (desbloqueando Home, `/sobre` e `/apoie` já na Onda 2!).
- [ ] **Worker 1B (`@tdd-guide`) — Backend Videos & Dataset Bíblico Estático:**
  - `videos` (`quarter_key`, `is_short`, cursor) e `bible` (dataset JSON estático domínio público BLIVRE/ACF embarcado + `ListStudyTrails()` agregado de `articles`).
- [ ] **Worker 1C (`@tdd-guide`) — Frontend Shared UI Kit (18 Componentes + `<lmd-kpi-abracos>` + `<lmd-bible-drawer>` + `AppShellComponent`):**
  - Implementar os 18 componentes Standalone/Signals em `frontend/src/app/shared/ui/` + `<lmd-kpi-abracos>` (client-only `afterNextRender` opcional para Prerender) + `<lmd-bible-drawer>` (Bottom Sheet em mobile) + `AppShellComponent` (Navbar sticky + Footer + VLibras opt-in), com `@container`, `48px` targets, Focus Trap, `<lmd-breadcrumbs>` sem JSON-LD em `/admin/*` e testes Vitest.
- [ ] **Worker 1D (`@tdd-guide`) — Frontend Core Services, SEO, Pipes & Utils (Zero dependência de `1C`):**
  - `SeoService` (Canonical, OG, JSON-LD, 404/503), `LAMED_SOCIAL_LINKS`, `GoogleDriveImagePipe`, `bible-reference.utils.ts`, serviços HTTP tipados (`ArticleService`, `BundleService`, `VideoService`, `BibleService`, `TeenBasesService`) e `csrf.interceptor.ts`.
- [ ] **Fan-In (Conductor) & Gate Onda 1 (`@verifier`):** Registrar routers em `main.py`, regenerar `docs/api/openapi.json`, rodar `/db-documentar`, validar `pytest >= 80%`, `vitest >= 80%`, `ruff`, `eslint`, `axe-core` + commit atômico.

---

## Onda 2 — Vitrine Pública Principal (4 Workers Paralelos)

**Exclusive File Ownership:** `2A` (`features/home/`), `2B` (`features/articles/`), `2C` (`features/bundles/`), `2D` (`features/videos/`).

- [ ] **Worker 2A (`@tdd-guide`) — Home (`/` — SSR+CDN):** Variante C (Bento Hub, 2 KPI tiles, Hero do Bundle Ativo, 3 artigos, vídeos, `<lmd-kpi-abracos>`, banner Apoie sem PIX + Equipe) + JSON-LD `Organization` + `WebSite`.
- [ ] **Worker 2B (`@tdd-guide`) — Artigos (`/artigos` e `/article/:id`):** 4 pilares, busca `?q=`, autor/livro/série, Modo Leitura (`A-/A+`, barra GPU), `<lmd-bible-drawer>`, `DOMPurify` (zero `bypassSecurityTrustHtml`), cross-link `lesson_key` e JSON-LD `CollectionPage` + `Article`.
- [ ] **Worker 2C (`@tdd-guide`) — Materiais Extras (`/materiais-extras` e `/bundle/:id`):** Trimestres, `zip_url` Storage/CDN, Player Áudio/Podcast, Lightbox WebP (`preview_url`), `<lmd-bible-drawer>` e JSON-LD `CollectionPage` + `LearningResource` + `VideoObject`.
- [ ] **Worker 2D (`@tdd-guide`) — Vídeos (`/videos`):** Abas Aulas/Shorts, 27 playlists trimestrais (`quarter_key`), `<lmd-video-facade>` (`maxresdefault.jpg` + fallback `sddefault.jpg`), modal com cross-link para bundle.
- [ ] **Fan-In (Conductor) & Gate Onda 2 (`@verifier` + `@e2e-runner`):** Registrar rotas em `app.routes.ts`/`app.routes.server.ts`; Playwright E2E nos 5 viewports + 3 temas + `axe-core` + HTTP `404`/`503` real no SSR.

---

## Onda 3 — Comunidade & Institucional (3 Workers Paralelos)

**Exclusive File Ownership:** `3A` (`backend/app/modules/teen_bases_write/` + `frontend/src/app/features/abracos/`), `3B` (`frontend/src/app/features/guia-de-estudos/`), `3C` (`frontend/src/app/features/institucional/`).

- [ ] **Worker 3A (`@tdd-guide`) — Abraços & Ranking Teen (`/abracos`):**
  - Backend: `POST /api/teen-bases/requests` (App Check Replay Protection + Honeypot + Rate Limit via `TRUSTED_PROXY_COUNT` + `expire_at` TTL Policy, zero `requester_name`).
  - Frontend: Mapa SVG 27 UFs acessível por teclado + "Abraços pelo Mundo" + Pódio/Ranking pesquisável + formulário com aviso LGPD Art. 14.
- [ ] **Worker 3B (`@tdd-guide`) — Guia de Estudos (`/guia-de-estudos`):** Leitor bíblico (`/bible/chapter`, `/bible/verse`) + Trilhas de Estudo (`/study-trails/`).
- [ ] **Worker 3C (`@tdd-guide`) — Institucional:** `/sobre` (SSR+CDN, 5 blocos Variante B + fotos de bastidores + 5 integrantes + JSON-LD `Person`), `/apoie` (Prerender, 100% YouTube, 55/45 SVG nativo, `valeu.png`, aviso anti-golpe sem PIX, `<lmd-kpi-abracos>` em `afterNextRender`), `/contato` (Prerender, Formspree + reCAPTCHA/Turnstile + Honeypot + recuperação guiada + FAQ JSON-LD), `/siga-nos` (SSR+CDN Link-in-Bio com Bundle da Semana) e Legais *(redirect `301` `/bases-adolescentes` já configurado no `server.ts` na Task 0.2)*.
- [ ] **Fan-In (Conductor) & Gate Onda 3 (`@verifier`):** Registrar rotas/routers, atualizar `openapi.json` e `/db-documentar`, rodar `pytest`, `vitest`, Playwright a11y + verificação LGPD.

---

## Onda 4 — Painel `/admin`, Session Cookie RBAC, Pasta Mágica Drive & Storage (3 Workers Paralelos)

**Exclusive File Ownership:** `4A` (`backend/app/modules/**` + `backend/app/core/{auth,csrf}.py` + `scripts/bootstrap_admin.py` — único worker backend da Onda 4), `4B` (`frontend/src/app/admin/{shell,login,dashboard,bundles,articles}/`), `4C` (`frontend/src/app/admin/{videos,abracos,storage,settings}/`).

- [ ] **Worker 4A (`@tdd-guide`) — Backend Admin, Session Cookie `__session` + CSRF, RBAC, Drive Import & Storage:**
  - `POST /api/admin/session` (`__session` `HttpOnly`, `Secure`, `SameSite=Strict`), middleware CSRF (`Origin`/`Referer` + `X-CSRF-Token`), `require_editor` / `require_admin` (`verify_session_cookie(..., check_revoked=True)`), `audit_logs`.
  - `POST /admin/bundles/import-drive-folder` (`require_editor`, `drive.readonly`, validação regex `folder_id`/`lesson_key`/`basename`, sem `.mp4`/`.mov`, `<= 80MB` → `413`, `files.export` Slides, espelhamento WebP + `.zip` no Storage com `try/finally: unlink`).
  - `POST /admin/sync-youtube` + import 27 playlists (`<= 400 ops/batch`), `POST /admin/teen-bases/{id}/increment`, `import` (`<= 400 ops/batch`) e `merge`, `/admin/analytics/*` (lazy GA4), `/admin/storage/*`, `/admin/users/roles` e `scripts/bootstrap_admin.py` (com merge seguro de claims existentes).
- [ ] **Worker 4B (`@tdd-guide`) — Frontend Admin Core, Bundles & Artigos:** `AdminShellComponent` (rail `64px` em tablet), `/admin/login` (Accessible Auth 3.3.8), Dashboard GA4 Anti-Slop `1+N`, CRUD Bundles + Pasta Mágica do Drive, Editor Rich Text Artigos + conversão/resize WebP client-side via Canvas + preview OG.
- [ ] **Worker 4C (`@tdd-guide`) — Frontend Admin Vídeos, Abraços, Storage & Settings:** Vídeos/Playlists, Abraços (`+1`, fila *"Copiar para Roteiro"*, CSV/JSON, Merge com fricção protetiva), `/admin/storage` (órfãos + rebuild summaries) e `/admin/settings` (papéis + `audit_logs`).
- [ ] **Fan-In (Conductor) & Gate Onda 4 (`@security-reviewer` + `@verifier`):** Registrar rotas/routers, atualizar `openapi.json` e `/db-documentar`, auditar RBAC (`401`/`403`/`200`), `firestore.rules`/`storage.rules` no emulador e tabelas `< 700px`.

---

## Onda 5 — SEO/AEO/GEO, FinOps Cloud Run, Backfill & Cutover Seguro (2 Workers)

- [ ] **Worker 5A (`@tdd-guide` + `@devops-engineer`) — SEO Dinâmico (TDD `pytest >= 80%`), OpenAPI & Dockerfile FinOps:**
  - Endpoints `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt`, `robots.txt` (`Disallow: /` no Cloud Run da API) com suíte `pytest >= 80%` + export final `docs/api/openapi.json` (`/scalar` fechado em `ENV=production`).
  - `backend/Dockerfile` (`python:3.12-slim` + `uv`, non-root, `HEALTHCHECK /livez`), config Cloud Run (`--min-instances=0`, `--cpu-throttling`, `--memory=1Gi`, `--concurrency=40`), alerta de billing GCP.
- [ ] **Worker 5B (`@database-architect`) — Scripts One-Shot de Backfill & Validação em Staging:**
  - Backfill idempotente (`<= 400 ops/batch`): `resource_types[]` + `.zip`s no Storage para os 44 bundles legados, `meta/home_summary`, `meta/stats`, `meta/abracos_kpis`, importação dos 386 vídeos/27 playlists (somente após validar compatibilidade com a v1 ou via staging preview!).
- [ ] **Gate Final de Promoção (`/design-review` + `/seo-aeo-geo` + `/security-audit` + `/verification-before-completion`):**
  - Validar tudo em URL de preview/staging antes de apontar o DNS de `lamed148.com.br`; rodar `geo_checker.py`, `axe-core` nos 3 temas e 5 viewports, `pytest >= 80%`, `vitest >= 80%`, `openapi-diff`, `gitleaks`.
  - **Rollback:** Preservar revisão anterior no Firebase Hosting/Cloud Run; qualquer anomalia pós-cutover reverte para a revisão anterior (com Firestore 100% retrocompatível via Expand & Contract).
