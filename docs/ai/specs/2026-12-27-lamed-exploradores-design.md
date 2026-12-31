# Spec de Design — Lamed Exploradores (`lamed148.com.br/exploradores`)

- **Data:** 2026-12-27
- **Status:** v5 — **PASS** no `@goldfish-critic` (Rodada 4: Gate 1/2/3 `PASS`), aguardando aprovação do usuário para gerar o plano de implementação
- **Relatórios anteriores:** `docs/ai/reports/2026-12-27-goldfish-critic-exploradores.md` (R1), `docs/ai/reports/2026-12-27-goldfish-critic-exploradores-r2.md` (R2) e `docs/ai/reports/2026-12-27-goldfish-critic-exploradores-r3.md` (R3)
- **ADR prevista:** `docs/adrs/0008-arquitetura-multi-vertical-exploradores.md` (seguindo `docs/adrs/TEMPLATE.md`, validada por `adr-lint.yml`; já existem `0001`–`0007`).
- **Escopo:** Nova vertical dentro do ecossistema Lamed voltada para **pré-adolescentes (10–12 anos, antigos juvenis)** e seus **pais, professores e líderes**.

---

## 1. Contexto, Fontes Reproduzíveis e Decisões

A partir de **2027**, o Ministério do Adolescente (DSA) atende duas classes integradas:

- **Adolescentes** (`Roteiro Teen`) — vertical já existente em `lamed148.com.br`.
- **Pré-adolescentes (10–12 anos)** (`Exploradores`, antigos Juvenis) — nova vertical em `lamed148.com.br/exploradores`.

### Fontes de Verdade (Google Drive — pasta `Exploradores`: ID `1KIJqkSHvHZZ75JKpPjqLT6DywGp7c5ax`)

- `Licao Juvenis completa.pdf` (ID `15WikQBhMzJNEGukokpMZXwoY78BEKEJw`, 13.9 MB, 84 págs., 1º Tri 2027 _"Graça que Salva"_, CPB): 13 lições semanais com **8 etapas recorrentes** (`Preparando o Equipamento` [Sáb], `Diário de Exploração` [Dom], `Mapa do Tesouro` [Seg], `Descobertas do Explorador` [Ter], `Na Sua Jornada` [Qua], `Missão do Explorador` [Qui], `Tesouro Encontrado` [Sex], `Sabedoria para Exploradores` + `Atividade da Semana` + `Joia do Tesouro` + `Verso para Decorar`).
- `Video-introdução.mp4` (ID `1zGcUy2AVfAWVYJm62IV1k70pHMOIJnSI`, 57.3 MB, 3m50s, Gláucia + Neila Oliveira/CPB): confirma **1 vídeo inédito/semana** no canal Lamed com linguagem própria (10–12 anos) e comunicação para pais/professores/líderes.
- `_Assets/` (ID `1iQPKx0-CHbbmKFdbKzU0lPeIybP5S46n`):
  - `banner-lamed-exploradores-2048x1152.jpg` (ID `1yzRC7gFl8LHn6yueAm4oJuSF9BTjx8e2`)
  - `Logo Lamed Exploradores com bússola ...` (ID `1G4T8eQIpeVDw3DYHEw2xqO98_WtidrRX`)

> **Ação de pré-implementação:** baixar e otimizar os dois assets para **`frontend/public/assets/exploradores/`** (dentro de `/assets/`, respeitando a política de cache de `frontend/src/server.ts:343-347`, que aplica `max-age=3600` sob `/assets/` e `maxAge: '1y'` fora dele).

### Decisões Consolidadas

1. **Topologia:** Sub-rotas lazy-loaded em `lamed148.com.br/exploradores` (mesmo app Angular SSR, mesmo deploy, auth e `/admin`).
2. **Direção Visual:** **Híbrido A + B** — _Expedição Cartográfica_ (banner/logo) + _Caderno de Campo / Bento_ (estrutura modular), com 3 temas (`light`, `dark`, `high-contrast`) e `@media` explícitos.
3. **Navegação Bidirecional:** Seletor compartilhado `Adolescentes | Exploradores` nos headers + shell próprio em `/exploradores` + cards cruzados em ambas as homes (`/` ↔ `/exploradores`).
4. **Backend & Admin:** Reaproveitamento das coleções e telas existentes com discriminador `vertical: 'adolescentes' | 'exploradores'` (default `'adolescentes'`).

---

## 2. Arquitetura Frontend, Shell & Rotas

### Feature & Rotas (`frontend/src/app/features/exploradores/`)

Registrada em `frontend/src/app/app.routes.ts` via `loadChildren`:

| Rota                               | Componente / Estratégia                                                                                                                                                                     | RenderMode (`app.routes.server.ts`)                               |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------ |
| `/exploradores`                  | `ExploradoresHomeComponent` (nova)                                                                                                                                                         | `Server` (coberto por `**`, explicitado em `exploradores/**`) |
| `/exploradores/videos`           | Reusa lista de vídeos com route data `{ vertical: 'exploradores' }`                                                                                                                       | `Server`                                                          |
| `/exploradores/guia-de-estudos`  | Trilha estática das 13 lições do trimestre (config versionada em `exploradores-quarter.data.ts`) + consumo de `/study-trails/?vertical=exploradores` quando houver trilhas publicadas | `Server`                                                          |
| `/exploradores/materiais-extras` | Reusa listagem de bundles com route data `{ vertical: 'exploradores' }`                                                                                                                    | `Server`                                                          |
| `/exploradores/bundle/:id`       | Reusa `BundleDetailComponent` validando `vertical === 'exploradores'`                                                                                                                    | `Server`                                                          |
| `/exploradores/artigos`          | Reusa listagem de artigos com route data `{ vertical: 'exploradores' }`                                                                                                                    | `Server`                                                          |
| `/exploradores/article/:id`      | Reusa `ArticleDetailComponent` validando `vertical === 'exploradores'`                                                                                                                   | `Server`                                                          |

- Ao clicar em um vídeo em `/exploradores/videos`, reproduz via `VideoFacadeComponent` (embed `youtube-nocookie.com`, compatível com a CSP em `frontend/src/server.ts:274`).

### Shell Próprio & Remoção de Duplo Header/Footer

- **Componente compartilhado do seletor:** criar `VerticalSwitcherComponent` em **`frontend/src/app/shared/ui/vertical-switcher/`** (respeita a regra `core-not-to-features` de `frontend/.dependency-cruiser.cjs`; não importa nada de `features/`).
  - Links semânticos `<a>` (`/` e `/exploradores`) com `aria-current="true"` na vertical ativa e altura mínima de `44px` (`--touch-target-min`).
- **Os 3 headers que recebem `VerticalSwitcherComponent`:**
  1. `AppShellComponent` (`frontend/src/app/core/layout/app-shell.component.ts`): adicionar `isExploradoresRoute()` ao lado de `isHomeRoute()` e `isAdminRoute()`, ocultando navbar global vinho (`:125`), container `max-w-7xl` (`:262`) e footer vinho (`:267`) nas rotas `/exploradores/*`. Atualizar `app-shell.component.spec.ts:50`.
  2. `HomeHeroComponent` (`frontend/src/app/features/home/sections/home-hero.component.ts:78,115,179`): incluir `VerticalSwitcherComponent` no header desktop (`:115`) **e** no `<lmd-drawer>` mobile (`:179`) da Home `/`.
  3. `ExploradoresShellComponent`: header + `<main>` full-bleed + footer próprios dentro de `<div class="exploradores-shell" data-vertical="exploradores">`.
- **Escopo CSS sem FOUC:** `data-vertical="exploradores"` é declarado **exclusivamente de forma declarativa no wrapper do shell** (nunca muta `document.documentElement`). Garante SSR idêntico à hidratação e zero vazamento de tema.
- **View Transitions:** coordenar em `frontend/src/app/core/layout/view-transitions.ts:35` e `frontend/src/styles.css:230-238` para que transições `/` ↔ `/exploradores` não dupliquem `view-transition-name` (`lmd-navbar`, `lmd-logo`, `lmd-theme-btn`).
- **Scroll de foco (WCAG 2.2 `2.4.11 Focus Not Obscured`):** manter o padrão do repo `scroll-margin-top: 5.5rem` em alvos focáveis/âncoras (`frontend/src/styles.css:69`) — **não** aplicar `scroll-padding-top` no `<header>` sticky.

### Services Angular

Adicionar parâmetro opcional `vertical: Vertical = 'adolescentes'` (enviado como `?vertical=...`) nos métodos de listagem/detalhe em:

- `frontend/src/app/core/services/article.service.ts`
- `frontend/src/app/core/services/bundle.service.ts`
- `frontend/src/app/core/services/video.service.ts`
- `frontend/src/app/core/services/home.service.ts`
- `frontend/src/app/core/services/bible.service.ts:79` (apenas `listStudyTrails()` recebe `vertical`; `/bible/*` é cânon estático).

---

## 3. Identidade Visual & Design Tokens (WCAG Verificado)

Aditivo em `frontend/src/styles/tokens.css`, com **overrides explícitos para todos os temas e `@media`** (corrigindo especificidade CSS sobre o wrapper `[data-vertical='exploradores']`):

```css
/* Light (Editorial Cartográfico) */
[data-vertical="exploradores"] {
  --bg-canvas: #f4f1e8;
  --bg-surface: #ffffff;
  --bg-surface-warm: #e8ecef;
  --bg-sculpt: #0b4a57;
  --bg-footer: #0b4a57;
  --brand-action: #9a3412; /* #fffaf2 sobre #9a3412 = 7.03:1 */
  --brand-action-hover: #7c2d12; /* #fffaf2 sobre #7c2d12 = 9.02:1 */
  --brand-accent: #0b5c70; /* sobre #e8ecef = 6.36:1 */
  --border-focus: #0b4a57; /* sobre #f4f1e8 = 8.72:1 */
  --text-primary: #102a30; /* sobre #f4f1e8 = 13.32:1 */
  --text-body: #2c3e44; /* sobre #ffffff = 11.17:1 */
  --text-muted: #455961; /* sobre #f4f1e8 = 6.51:1 */
  --text-on-action: #fffaf2;
  --link-on-dark: #fde68a; /* sobre #0b4a57 = 7.91:1 */
  --apoie-pill-text: #0b4a57; /* sobre #ffffff = 9.85:1 */
  /* Decorativos APENAS (nunca texto ou ícone informativo sobre fundo claro): */
  --explorer-amber-decor: #f59e0b;
  --explorer-cyan-decor: #0e7490;
}

/* Dark */
:root[data-theme="dark"] [data-vertical="exploradores"] {
  --bg-canvas: #071c22;
  --bg-surface: #0f2e36;
  --bg-surface-warm: #123842;
  --bg-sculpt: #082f38;
  --bg-footer: #06181d;
  --brand-action: #fbbf24; /* #071c22 sobre #fbbf24 = 10.50:1 */
  --brand-action-hover: #f59e0b; /* #071c22 sobre #f59e0b = 8.16:1 */
  --brand-accent: #67e8f9; /* sobre #0f2e36 = 9.89:1 */
  --border-focus: #67e8f9; /* sobre #0f2e36 = 9.89:1 */
  --text-primary: #f4f1e8; /* sobre #0f2e36 = 12.70:1 */
  --text-body: #d3e1e5; /* sobre #0f2e36 = 10.70:1 */
  --text-muted: #a9c0c8; /* sobre #0f2e36 = 7.55:1 */
  --text-on-action: #071c22;
  --link-on-dark: #fcd34d; /* sobre #06181d = 12.60:1 */
  --apoie-pill-text: #fcd34d; /* sobre #0f2e36 = 9.95:1 */
}

/* High Contrast AAA */
:root[data-theme="high-contrast"] [data-vertical="exploradores"] {
  --bg-canvas: #000000;
  --bg-surface: #000000;
  --bg-surface-warm: #111111;
  --bg-sculpt: #000000;
  --bg-footer: #000000;
  --brand-action: #facc15;
  --brand-action-hover: #fde047;
  --brand-accent: #facc15;
  --border-focus: #facc15;
  --text-primary: #ffffff;
  --text-body: #ffffff;
  --text-muted: #facc15;
  --text-on-action: #000000;
  --link-on-dark: #facc15;
  --apoie-pill-text: #facc15;
}
```

- **Media Queries obrigatórias (especificidade segura, sem clobber de `high-contrast`):**
  - `@media (prefers-color-scheme: dark)` e `@media (prefers-contrast: more)`: usar **`:root:not([data-theme]) [data-vertical='exploradores']`** (espelhando `tokens.css:274,304` — nunca `:not([data-theme='light'])`, que empataria em `(0,3,0)` e sobrescreveria `high-contrast`).
  - `@media (forced-colors: active)`: elevar especificidade para **`:root[data-theme] [data-vertical='exploradores'], [data-vertical='exploradores']`** e posicionar o bloco **depois** de `:root[data-theme='dark']` e `:root[data-theme='high-contrast']` em `tokens.css` para vencer o empate `(0,3,0)` (já que `index.html:35` sempre define `data-theme` em `<html>`).
- **Motion:** trilhas pontilhadas animadas apenas com CSS (`transform`/`opacity`) e desabilitadas sob `@media (prefers-reduced-motion: reduce)` — **sem** `<animate>` SVG nativo.
- **Teste automatizado de contraste:** estender `frontend/src/styles/tokens-contrast.spec.ts:34-49` para mesclar `[data-vertical='exploradores']` + `:root[data-theme='${theme}'] [data-vertical='exploradores']` nos 3 temas (hoje `declarations()` faz match exato e ignora `@media`).

---

## 4. Home `/exploradores` & Cross-Link Bidirecional

1. **Hero Cartográfico:** banner de `/assets/exploradores/`, título _"Exploradores da Palavra"_, subtítulo _"Pré-adolescentes (10–12 anos) • vídeo novo toda semana"_, 2 CTAs (**Ver vídeo da semana** e **Abrir lição da semana**).
2. **Vídeo da Semana (Destaque):** episódio mais recente (`vertical=exploradores`) + link para `/exploradores/videos`.
3. **Bento da Jornada Semanal (8 Etapas):** _Preparando o Equipamento_ (Sáb), _Diário de Exploração_ (Dom), _Mapa do Tesouro_ (Seg), _Descobertas do Explorador_ (Ter), _Na Sua Jornada_ (Qua), _Missão do Explorador_ (Qui), _Tesouro Encontrado_ (Sex), _Sabedoria & Atividade_ (Complemento).
4. **Seção "Para Pais, Professores e Líderes":** cards para Guia de Estudos, Materiais Extras/Dinâmicas e compartilhamento do canal.
5. **Banner de Transição Bidirecional:** _"Já fez 13 anos? Continue a jornada no Lamed Adolescentes"_ → `/`.
6. **Na Home de Adolescentes (`/`):** card/banner cruzado convidando pais, professores e irmãos mais novos para o **Lamed Exploradores** → `/exploradores`.

---

## 5. Backend, Dados, Cache, Admin & SEO

### Tipo Canônico & Validação HTTP

- `Vertical = Literal["adolescentes", "exploradores"]` (default `"adolescentes"`).
- **Status de erro alinhado ao contrato real:** query/body com `vertical` inválido retorna **`422 Unprocessable Content`** (`application/problem+json`, RFC 9457), seguindo `backend/app/main.py:123`, `backend/app/modules/admin/router.py:145`, `backend/app/modules/videos/router.py:70` e `backend/app/modules/bible/router.py:84,119`.
- **Falha transitória de backend:** na checagem de vertical em detalhes SSR, falhas/timeouts retornam **`503` + `Cache-Control: no-store`** (padrão de `article-detail.component.ts:910` e `bundle-detail.component.ts:670`), nunca `301` ou `404` falsos.

### Estratégia Expand & Contract + Índices Firestore

1. **Expand:** adicionar `vertical: Vertical = "adolescentes"` nos modelos/schemas Pydantic (leitura tolera campo ausente aplicando default em memória).
2. **Backfill idempotente:** novo script seguindo o padrão de `backend/scripts/backfill_v2.py` (`--dry-run`, chunks `<= 400 ops`) preenchendo `vertical: "adolescentes"` nos docs legados das coleções **`articles`, `bundles` e `videos`** (_não existe coleção `study_trails` no Firestore — `FirestoreStudyTrailsRepository` em `backend/app/modules/bible/repositories.py:148` lê `collection("articles")` e agrega em memória_).
   - Adicionar `vertical` em `StudySourceArticle` e filtrar por `vertical` em `FirestoreStudyTrailsRepository`, `InMemoryStudyTrailsRepository` e `ListStudyTrails` (`backend/app/modules/bible/use_cases.py:152,167-177`).
3. **Consultas & `firestore.indexes.json`:** manter a estratégia atual do repo (`is_active == True` stream + filtro/ordenação em Python sobre o volume pequeno em `articles/repository.py:71`, `bundles/repository.py:99`, `videos/repositories.py:112`), **sem** exigir novos índices compostos bloqueantes para o MVP. Documentar em ADR que, se o volume crescer, novos índices compostos em `firestore.indexes.json` deverão incluir `vertical`.
4. **Contrato OpenAPI:** regenerar e validar `docs/api/openapi.json` (`.github/workflows/openapi-diff.yml`).

### Endpoints Públicos Atualizados

- `GET /articles?vertical=...` e `GET /articles/{id}` (retorna `vertical` no payload).
- `GET /bundles?vertical=...`, **`GET /bundles/latest?vertical=...`** (`bundles/router.py:70`) e `GET /bundles/{id}` (retorna `vertical` no payload).
- `GET /videos?vertical=...`.
- **`GET /study-trails/?vertical=...`** (`backend/app/modules/bible/router.py:155`; `/bible/*` em `:63` permanece cânon estático sem filtro — substitui referência anterior a `study-guide`).
- **`GET /home/summary?vertical=...`** e **`meta/home_summary_{vertical}` / `meta/stats_{vertical}`**:
  - Atualizar `_recalc_all_meta_sync` (`backend/app/modules/admin/firestore_store.py:236-302`), `InMemoryAdminContentStore.recalculate_all_meta` (`backend/app/modules/admin/repositories.py:608`) e `_build_home_summary_fallback` / `_build_stats_fallback` (`backend/app/modules/home/repository.py:66-103`) para segregar agregações por `vertical` (mantendo `meta/home_summary` e `meta/stats` equivalentes a `adolescentes` por compatibilidade).

### Cache (`SingleFlightCache`)

- Validar `vertical` (`Literal`) **antes** de compor qualquer cache key (evita cache-key explosion).
- Particionar chaves por `vertical` em: `articles:index:{vertical}`, `bundles:index:{vertical}`, `bundles:latest:{vertical}`, `videos:{...}:{vertical}`, `study_trails:list:{...}:{vertical}`, `home:summary:{vertical}` e `seo:{...}`.
- **Caveat conhecido (pré-existente):** `admin/router.py:163` instancia `SingleFlightCache` separado dos routers públicos (`articles/router.py:27`, `bundles/router.py:27`, `home/router.py:21`, `videos/router.py:47`, `bible/router.py:149`, `seo/router.py:66`). Invalidação após escrita no `/admin` é eventual (TTL 60s/300s).

### Admin & Integridade de Negócio (`backend/app/modules/admin/`)

- **Escopo por `vertical` em unicidade e vínculos (`R3-01`):**
  - **Artigos (`slug` permanece GLOBALMENTE único):** `AdminArticlesUseCase.create/update` (`use_cases.py:648,709`) **não** escopa `_ensure_unique` por `vertical` — evita colisão em `GET /articles/{id_or_slug}` (`articles/repository.py:51-57,96`, `.limit(1)` sem filtro de `vertical`) e mantém URLs sem ambiguidade.
  - **Bundles e Vídeos (`lesson_key` escopado por `vertical`):** `_ensure_unique` (`use_cases.py:254-269`) escopado por `vertical` em `ImportDriveFolderUseCase` (`:385`), `AdminBundlesUseCase.create/update` (`:808,875`) e `AdminVideosUseCase.patch_video` (`:1165`) — permite `2027-Q1-L01..L13` nas duas verticais sem `409 Conflict`.
  - `_video_for_lesson` (`:296-305`), `_link_bundles` (`:1062`) e `_create_draft_bundles_for_new_lessons` (`:1075`, copiando **`vertical=video.vertical`** no rascunho de bundle) filtram também por `vertical`.
- **Namespace no Firebase Storage (`ImportDriveFolderUseCase`):** em `backend/app/modules/admin/use_cases.py:395-404`, escopar `has_bundle`, `cover_dir` e `zip_path` por `vertical` (ex.: `exploradores/{lesson_key}` e `bundles-zips/exploradores-{lesson_key}.zip`), impedindo que a importação de `exploradores` sobrescreva capas/ZIPs de `adolescentes` com a mesma `lesson_key`.
- **Preservar `vertical` no `sync_youtube`:** `use_cases.py:1008-1021` deve preservar `known[v.id].vertical` ao lado de `lesson_key`, `quarter_key` e `is_active`.
  - _Nota operacional:_ `YouTubeApiSyncClient` (`backend/app/modules/admin/integrations.py:381-455`) lê um único canal; vídeos novos entram como `'adolescentes'` até marcação manual como `'exploradores'` via `PATCH /admin/videos/{id}`.
- **Schemas (`extra="forbid"`):** adicionar `vertical: Vertical = "adolescentes"` em `DriveImportRequest` (`admin/schemas.py:153`), `AdminArticleCreate/Update` (`:196,225`), `AdminBundleCreate/Update` (`:265,289`) e `AdminVideoPatch` (`:356`).
- **Listagens Admin:** adicionar query param opcional `?vertical=` em `GET /admin/articles` (`admin/router.py:481`), `GET /admin/bundles` (`:608`) e `GET /admin/videos` (`:737`).

### SEO, Redirect `301` Real & AEO/GEO

- **Redirect canônico cruzado (`article/:id` e `bundle/:id`):**
  - Validar `vertical` **no início do callback `next: (detail)`** em `article-detail.component.ts:838` e `bundle-detail.component.ts:646` — **retornando cedo antes** de `set()`, `updateSeo()` (que grava canonical e dispara `analytics.trackPageView` em `seo.service.ts:91`) e `loadCompanionContent()` (`forkJoin` em `:870`).
  - No **SSR**, responder via `RESPONSE_INIT` com `status: 301`, `Location: <rota canônica>` e `Cache-Control: public, max-age=300` (nota: `frontend/src/server.ts:367` já preserva `Cache-Control` definido em `RESPONSE_INIT`; **não** ampliar o default de cache para `4xx`).
  - No **client-side** (`RESPONSE_INIT === null`), injetar `Router` (`inject(Router)`, ausente hoje em `article-detail.component.ts:17,646-654` e `bundle-detail.component.ts:13,497-511`) e executar `router.navigateByUrl(canonicalPath, { replaceUrl: true })` usando o **path relativo** (ex.: `/article/:slug` ou `/exploradores/bundle/:id`, nunca URL com origem `https://lamed148.com.br`).
- **`backend/app/modules/seo/router.py` e `repository.py`:**
  - `SeoArticleEntry` e `SeoBundleEntry` (`seo/repository.py:9,19`) passam a incluir `vertical` (populado em `:57,74` com `data.get("vertical") or "adolescentes"`).
  - `_STATIC_PATHS` (`seo/router.py:19`) inclui `/exploradores`, `/exploradores/videos`, `/exploradores/guia-de-estudos`, `/exploradores/materiais-extras` e `/exploradores/artigos`.
  - `_build_sitemap_xml` (`:79`, loops em `:95,107`) e `_build_rss_xml` (`:133`) emitem URLs canônicas corretas por `vertical` (evitando loop de `301`).
  - Atualizar `_LLMS_TXT` (`:31,190`), `_LLMS_FULL_TXT` (`:50,199`) e `jsonLd` da Home (`home.component.ts:177`) para documentar `/exploradores`.

---

## 6. Privacidade & LGPD Art. 14 (Público 10–12 anos)

Como `/exploradores/*` é voltado a pré-adolescentes (10–12 anos):

- **Bloqueio completo de GA4 (`G-6XRD5FCRNY`) em primeiro load E navegação SPA (`/` → `/exploradores`):**
  1. `frontend/src/index.html:50-62`: não carregar `gtag.js` quando `p === '/exploradores' || p.startsWith('/exploradores/')` (evita capturar `/exploradores-foo`).
  2. `frontend/src/app/core/analytics/analytics.service.ts:18,48` e `frontend/src/app/core/seo/seo.service.ts:90-92`: ignorar rotas `/exploradores` (`p === '/exploradores' || p.startsWith('/exploradores/')`; hoje só ignoram `/admin`).
  3. **Timing anterior ao `history.pushState` (`R3-02`):** no `AnalyticsService`/bootstrap, escutar **`NavigationStart`** (ou `canMatch` guard na rota `exploradores`) e setar `window['ga-disable-G-6XRD5FCRNY'] = true` **antes** do commit da URL pelo Angular Router (impedindo evento automático do Enhanced Measurement); restaurar `false` apenas em **`NavigationEnd`** quando a rota final não for `/exploradores`.
- _Nota:_ PostHog aparece apenas na CSP (`server.ts:274`), sem SDK ativo em `frontend/src/`.
- Manter apenas métricas agregadas server-side/YouTube sem PII de menores.
- Atualizar `/politica-de-privacidade` mencionando explicitamente a vertical Exploradores.

---

## 7. Estados de UI, Rollback & Critérios de Aceite

### Estados Obrigatórios de UI em `/exploradores/*`

- _Loading (Skeleton)_, _Empty State_ (CTA útil), _Error State_ (mensagem clara + _Tentar novamente_) e _Partial_ (ex.: vídeo da semana publicado sem materiais extras).

### Procedimento de Rollback

1. Remover rota `exploradores` em `app.routes.ts` e `VerticalSwitcherComponent` dos headers.
2. Recalcular `meta/home_summary` e `meta/stats` (apenas `adolescentes`) e invalidar/aguardar TTL de `sitemap.xml`/`rss.xml`.
3. **Antes de reverter código backend** para versão sem escopo de `vertical`, garantir que nenhum doc `exploradores` colida em `lesson_key`/`slug` com `adolescentes` (arquivar/desativar docs `exploradores` via admin, sem deletar).

### Testes & Verificação

- **Unitários (Frontend):**
  - `ExploradoresShellComponent` renderiza `[data-vertical="exploradores"]` declarativamente no SSR sem mutar `<html>`.
  - `AppShellComponent` oculta navbar/footer vinho em `/exploradores/*` (`app-shell.component.spec.ts`).
  - `VerticalSwitcherComponent` exibe `aria-current="true"` correto em `/` e `/exploradores`.
  - `tokens-contrast.spec.ts` valida **os 3 temas** (`light`, `dark`, `high-contrast`) de `[data-vertical="exploradores"]`.
- **Unitários/Integração (Backend):**
  - Filtro `?vertical=` retorna apenas docs da vertical; docs sem `vertical` (default Pydantic em memória) caem em `'adolescentes'` e **não** vazam em `'exploradores'`.
  - `?vertical=invalido` retorna **`422` RFC 9457**.
  - Mesma `lesson_key` (`2027-Q1-L01`) permitida em verticais diferentes; duplicada na mesma vertical retorna `409`.
  - `sync_youtube` preserva `vertical: 'exploradores'`.
  - `recalculate_all_meta` e `home/summary` não misturam verticais.
  - Nota pré-existente (fora do escopo desta entrega): `InMemoryArticleRepository.get_by_id_or_slug` (`articles/repository.py:51-57`) não filtra `is_active`.
- **E2E (Playwright) & A11y:**
  - Navegação bidirecional `/` ↔ `/exploradores` pelo seletor do header e pelos cards cruzados.
  - Redirect `301` real no SSR ao cruzar `article/:id` ou `bundle/:id` de outra vertical.
  - Conferir `GA4` não disparado em `/exploradores/*`.
  - Verificação de acessibilidade com os scripts de `design-review` (se disponíveis no ambiente local) ou auditoria manual WCAG 2.2 AA/AAA + `prefers-reduced-motion`.

---

## 8. Fora de Escopo (MVP) & Fase 2

- Cadastro estruturado dia-a-dia das 8 etapas da lição (com checklist/oração salva localmente).
- Atividades/jogos interativos da semana no site.
- Extração para subdomínio próprio (`exploradores.lamed148.com.br`).
