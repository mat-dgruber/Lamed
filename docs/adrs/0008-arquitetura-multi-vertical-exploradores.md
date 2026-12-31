<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor         | Descrição
--------------------------------------------------------------------------------
2026-12-27 | @adr-governor | Criação da ADR 0008 definindo a arquitetura multi-vertical para Lamed Exploradores.
================================================================================
-->

# ADR 0008: Arquitetura Multi-Vertical para Lamed Exploradores (`lamed148.com.br/exploradores`)

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Proposta** (2026-12-27) |
| **Decisores** | Arquitetura Lamed v2, Tech Lead, Produto |
| **Consultados** | Frontend, Backend, SEO/GEO, Privacidade/LGPD |
| **Informados** | Equipe Editorial Lamed, Ministério do Adolescente (DSA) |
| **Tags** | `multi-vertical`, `angular-ssr`, `firestore`, `firebase-storage`, `lgpd`, `seo` |
| **Impacto Sistêmico** | Alto (`frontend/src/app/features/exploradores`, `AppShellComponent`, `tokens.css`, `backend/app/modules/*`, `admin`, `seo`, `AnalyticsService`) |
| **ADRs Relacionadas** | Extends ADR-0001, ADR-0002, ADR-0003; Complementa ADR-0004 |

## Contexto

A partir de 2027, o Ministério do Adolescente (DSA) passa a atender duas classes integradas dentro do ecossistema Lamed: **Adolescentes** (`Roteiro Teen`, já em operação em `lamed148.com.br`) e **Pré-adolescentes de 10–12 anos** (`Exploradores`, antigos Juvenis), além de seus pais, professores e líderes. A vertical Exploradores terá identidade visual própria (Direção Híbrida Cartográfica + Caderno de Campo/Bento), 1 vídeo inédito semanal e 13 lições trimestrais com 8 etapas recorrentes, reaproveitando a infraestrutura editorial (`/admin`, importação do Google Drive, sincronização do YouTube, bundles, vídeos, artigos e trilhas de estudo).

### Riscos Identificados e Problemas a Resolver:
1. **Fragmentação de plataforma e custo operacional**: criar um segundo aplicativo Angular SSR, novo projeto Firebase/Cloud Run ou subdomínio (`exploradores.lamed148.com.br`) no MVP duplicaria pipelines de deploy, autenticação, painel administrativo e autoridade de domínio em SEO.
2. **Colisão de chaves e sobrescrita no Storage**: ambas as verticais utilizam a mesma convenção semanal de `lesson_key` (`YYYY-Q#-L##`, ex.: `2027-Q1-L01..L13`). Sem escopo por vertical no backend e no Firebase Storage, importações de `exploradores` gerariam conflitos `409` ou sobrescreveriam capas e pacotes `.zip` de `adolescentes`.
3. **Conformidade com a LGPD (Art. 14) para menores de 10–12 anos**: rastreamento via Google Analytics 4 (`G-6XRD5FCRNY`) não pode ser disparado em `/exploradores/*`, nem no carregamento inicial SSR/HTML nem durante navegação SPA client-side (`/` → `/exploradores`) antes do `history.pushState`.
4. **Vazamento visual, FOUC e duplicação de chrome/SEO**: renderizar o shell global vinho em `/exploradores/*`, mutar `document.documentElement` no client ou permitir acesso cruzado de `article/:id`/`bundle/:id` sem redirect canônico `301` causaria regressões de UX, contraste WCAG e indexação duplicada.

---

## 1. Fundamentação Jurídica & Fontes Normativas Diretas

| Diploma Legal / Normativo | Artigos / Dispositivos Principais | Aplicação Prática no Sistema |
| :--- | :--- | :--- |
| **LGPD (Lei nº 13.709/2018)** | Art. 14 (tratamento de dados pessoais de crianças e adolescentes) | Bloqueio integral de GA4 (`G-6XRD5FCRNY`) em `/exploradores/*` no primeiro load (`index.html`) e antes do `history.pushState` em transições SPA (`NavigationStart`), mantendo apenas métricas agregadas server-side/YouTube sem PII de menores e atualizando `/politica-de-privacidade` |
| **Google Search Essentials & Schema.org** | Canonicalização estrita (`301` permanente), status `503` em falhas transitórias, `sitemap.xml` / `rss.xml` / `llms.txt` | Cross-vertical `article/:id` ou `bundle/:id` retorna `301` SSR para a URL canônica; falhas de backend retornam `503` + `Cache-Control: no-store` (sem Soft 404 ou `301` falso) |
| **WCAG 2.2 AA/AAA & APCA** | Contraste mínimo, `2.4.11 Focus Not Obscured`, `prefers-reduced-motion`, `forced-colors` | Wrapper declarativo `[data-vertical="exploradores"]` com 3 temas (`light`, `dark`, `high-contrast`), `@media` com especificidade segura e `scroll-margin-top: 5.5rem` |

---

## 2. Decisão de Arquitetura

Adotar uma **arquitetura multi-vertical no mesmo monólito modular e no mesmo aplicativo Angular SSR** sob sub-rotas `lamed148.com.br/exploradores/*`, particionando conteúdo, Storage, agregados e cache através do discriminador canônico `vertical: 'adolescentes' | 'exploradores'` (default `'adolescentes'`).

### Direcionadores da Decisão
- **Reuso operacional total**: um único deploy SSR/FastAPI, um único `/admin`, mesma autenticação Zero-Trust (ADR-0004) e mesma autoridade do domínio `lamed148.com.br`.
- **Zero-downtime (Expand & Contract)**: convivência imediata com documentos legados sem o campo `vertical` (tratados em memória como `'adolescentes'`).
- **Isolamento estrito de mídia e privacidade**: nenhum arquivo de Storage, métrica agregada ou evento de analytics de `exploradores` pode vazar ou colidir com `adolescentes`.

### Opções Consideradas
- **Opção A: Subdomínio ou aplicativo separado (`exploradores.lamed148.com.br`)** — descartada para o MVP por duplicar Cloud Run/App Hosting, sessões de `/admin`, manutenção de design system e diluir SEO/GEO. Mantida apenas como evolução eventual de Fase 2.
- **Opção B: Sub-rotas `lamed148.com.br/exploradores/*` no mesmo app Angular SSR + discriminador `vertical` nas coleções existentes (Eleita)** — unifica infraestrutura e painel editorial preservando isolamento visual, de dados, Storage e LGPD.
- **Opção C: Coleções separadas no Firestore (`exploradores_articles`, `exploradores_bundles`, `exploradores_videos`)** — descartada por duplicar repositórios, casos de uso do `/admin`, pipeline de `import-drive-folder` e `sync_youtube`.

### Matriz de Avaliação de Alternativas (Trade-off Matrix)

| Critério de Avaliação | Opção A: App / Subdomínio Separado | Opção B: Sub-rotas + Discriminador `vertical` (Eleita) | Opção C: Coleções Separadas no Firestore |
| :--- | :--- | :--- | :--- |
| **Custo / Esforço** | Alto (2º deploy, infra e auth) | Baixo (reuso integral da stack) | Médio/Alto (duplicação de CRUDs e pipelines) |
| **Latência / Performance** | Média (cold starts independentes) | Baixa (instâncias e cache compartilhados) | Média |
| **Segurança & Privacidade** | Alta | Alta (bloqueio determinístico de GA4 por rota) | Alta |
| **Complexidade Operacional** | Alta | Baixa (1 `/admin`, 1 pipeline CI/CD) | Média |
| **Curva de Aprendizado** | Moderada | Rápida (extensão direta das ADRs 0001–0004) | Moderada |

```text
[Browser / Crawler] ──► lamed148.com.br
   ├── / ou /* (exceto /exploradores)
   │      ├── AppShell vinho + GA4 ativo (respeitando /admin)
   │      └── API ?vertical=adolescentes (default)
   │
   └── /exploradores/* (lazy-loaded, RenderMode.Server)
          ├── NavigationStart / index.html ──► window['ga-disable-G-6XRD5FCRNY'] = true (LGPD Art. 14)
          ├── ExploradoresShellComponent [data-vertical="exploradores"] (sem FOUC, sem navbar vinho)
          └── API ?vertical=exploradores ──► FastAPI + SingleFlightCache (key por vertical)
                                               ├── Firestore: articles, bundles, videos (vertical)
                                               ├── Agregados: meta/home_summary_{vertical}, meta/stats_{vertical}
                                               └── Storage: exploradores/{lesson_key}, bundles-zips/exploradores-{lesson_key}.zip
```

---

## 3. Matriz de Implementação Técnica (*IN-CODE*)

### 3.1 Camada de Backend / API Gateway
- **Discriminador e Validação HTTP**: `Vertical = Literal["adolescentes", "exploradores"]` com default `"adolescentes"`. Qualquer valor inválido em query ou body retorna `422 Unprocessable Content` (`application/problem+json`, RFC 9457).
- **Endpoints Públicos e Meta Agregados**: `GET /articles`, `GET /bundles`, `GET /bundles/latest`, `GET /videos`, `GET /study-trails/` (filtrando `StudySourceArticle` em memória) e `GET /home/summary` aceitam `?vertical=`. `recalculate_all_meta` e fallbacks segregam `meta/home_summary_{vertical}` e `meta/stats_{vertical}`, mantendo `meta/home_summary` e `meta/stats` equivalentes a `adolescentes` por compatibilidade. `/bible/*` permanece cânon estático sem filtro.
- **Unicidade Assimétrica (`slug` vs. `lesson_key`)**:
  - **Artigos (`slug` globalmente único)**: `AdminArticlesUseCase.create/update` **não** escopa `_ensure_unique` por `vertical`, evitando colisão em `GET /articles/{id_or_slug}` (`.limit(1)` sem filtro de `vertical`) e preservando URLs canônicas sem ambiguidade.
  - **Bundles e Vídeos (`lesson_key` escopado)**: `_ensure_unique` em `ImportDriveFolderUseCase`, `AdminBundlesUseCase.create/update` e `AdminVideosUseCase.patch_video` é escopado pela tupla **`(effective_vertical, effective_lesson_key)`**, permitindo `2027-Q1-L01..L13` nas duas verticais sem `409 Conflict` (duplicatas dentro da mesma vertical continuam retornando `409`).
- **Vínculos Editoriais e YouTube**: `_video_for_lesson`, `_link_bundles` e `_create_draft_bundles_for_new_lessons` (copiando `vertical=video.vertical`) filtram por `vertical`. `sync_youtube` preserva `known[v.id].vertical` ao re-sincronizar o canal único (novos vídeos entram como `'adolescentes'` até alteração via `PATCH /admin/videos/{id}`).
- **Namespace no Firebase Storage (`ImportDriveFolderUseCase`)**: `has_bundle`, `cover_dir` e `zip_path` são escopados por `vertical` para impedir sobrescrita entre verticais com mesma `lesson_key` — na vertical `exploradores`, utiliza `exploradores/{lesson_key}` e `bundles-zips/exploradores-{lesson_key}.zip`.
- **SingleFlightCache**: `vertical` é validado pelo `Literal` **antes** da composição da chave de cache (evitando cache-key explosion), particionando `articles:index:{vertical}`, `bundles:index:{vertical}`, `bundles:latest:{vertical}`, `videos:{...}:{vertical}`, `study_trails:list:{...}:{vertical}`, `home:summary:{vertical}` e `seo:{...}`.
- **SEO/GEO Backend**: `SeoArticleEntry` e `SeoBundleEntry` incluem `vertical` (default `"adolescentes"`); `_STATIC_PATHS`, `_build_sitemap_xml`, `_build_rss_xml`, `_LLMS_TXT` e `_LLMS_FULL_TXT` emitem rotas canônicas sob `/exploradores/*` sem gerar loops de `301`.

### 3.2 Camada de Frontend / Client
- **Rotas & Shell Isolado**: feature `exploradores` lazy-loaded em `app.routes.ts` com `RenderMode.Server` em `exploradores/**`. `AppShellComponent` adiciona `isExploradoresRoute()` para ocultar navbar/footer globais vinho. `ExploradoresShellComponent` aplica `<div class="exploradores-shell" data-vertical="exploradores">` declarativamente (nunca mutando `document.documentElement`, evitando FOUC na hidratação SSR).
- **Seletor Bidirecional**: `VerticalSwitcherComponent` em `frontend/src/app/shared/ui/vertical-switcher/` (respeitando a fronteira `core-not-to-features` do `dependency-cruiser`), exibido no header do `AppShellComponent`, no header/drawer da `HomeHeroComponent` e no header do `ExploradoresShellComponent`.
- **Tokens & Temas WCAG**: overrides em `frontend/src/styles/tokens.css` para `[data-vertical='exploradores']` nos 3 temas (`light`, `dark`, `high-contrast`), `@media (prefers-color-scheme: dark)` / `(prefers-contrast: more)` via `:root:not([data-theme]) [data-vertical='exploradores']`, e `@media (forced-colors: active)` posicionado ao final com especificidade suficiente para vencer `(0,3,0)`. Animações restritas a CSS (`transform`/`opacity`) e desligadas em `prefers-reduced-motion: reduce`.
- **Redirect Canônico Cruzado (`301` Real & `503`)**: `ArticleDetailComponent` e `BundleDetailComponent` validam `vertical` no início do callback antes de `set()`, `updateSeo()` e `loadCompanionContent()`. No SSR respondem via `RESPONSE_INIT` com `status: 301`, `Location` canônico e `Cache-Control: public, max-age=300`; no client redirecionam via `router.navigateByUrl(canonicalPath, { replaceUrl: true })`. Falhas transitórias retornam `503` + `Cache-Control: no-store`.
- **Bloqueio de GA4 (LGPD Art. 14)**:
  1. `frontend/src/index.html` não carrega `gtag.js` quando `p === '/exploradores' || p.startsWith('/exploradores/')`.
  2. `AnalyticsService` e `SeoService` ignoram rotas `/exploradores` (`p === '/exploradores' || p.startsWith('/exploradores/')`).
  3. Em transições SPA (`/` → `/exploradores`), o listener de `NavigationStart` (ou `canMatch` guard) define `window['ga-disable-G-6XRD5FCRNY'] = true` **antes** do `history.pushState` do Angular Router (impedindo disparo automático do Enhanced Measurement), restaurando `false` apenas em `NavigationEnd` quando a rota final não pertencer a `/exploradores`.

### 3.3 Camada de Persistência e Banco de Dados (Firestore — Modelo NoSQL)
*(Nota: persistência em Cloud Firestore, sem DDL SQL; abaixo o contrato Expand & Contract e a governança de índices em `firestore.indexes.json`.)*
- **Expand & Contract**: campos `vertical: Vertical = "adolescentes"` adicionados aos schemas Pydantic; leitura tolera campo ausente em documentos legados aplicando `'adolescentes'` em memória. Backfill idempotente (`--dry-run`, chunks `<= 400 ops/batch`) preenche `vertical: "adolescentes"` nas coleções `articles`, `bundles` e `videos` (`study_trails` é agregação em memória de `articles`).
- **Estratégia de Consultas no MVP e Gatilho Futuro para Índices Compostos**: no MVP, mantém-se o padrão atual (`is_active == True` stream + filtro/ordenação por `vertical` em Python sobre o volume reduzido do projeto), sem exigir novos índices compostos bloqueantes em `firestore.indexes.json`. **Gatilho de evolução**: caso o volume de documentos em `articles`, `bundles` ou `videos` cresça a ponto de elevar latência ou custo de leituras do stream completo, novos índices compostos deverão ser adicionados a `firestore.indexes.json` incluindo explicitamente o campo `vertical` (ex.: `vertical` + `is_active` + campo de ordenação).

---

## 4. Matriz de Governança & Ações Institucionais (*OFF-CODE*)

| Ref | Ação Institucional Mandatória | Área Responsável | Base Legal / Normativa | Entregável / Evidência |
| :--- | :--- | :--- | :--- | :--- |
| **OFF-01** | Atualizar `/politica-de-privacidade` declarando a ausência de rastreamento GA4 e o tratamento de dados na vertical Exploradores (10–12 anos) | Produto / Jurídico / DPO | LGPD Art. 14 | Texto atualizado publicado na rota `/politica-de-privacidade` |
| **OFF-02** | Provisionar ativos oficiais (`banner-lamed-exploradores-2048x1152.jpg` e logo) otimizados em `frontend/public/assets/exploradores/` e executar backfill idempotente de `vertical` | Editorial / Engenharia | Padrão SSR (`server.ts`) & Expand/Contract | Assets versionados em `/assets/exploradores/` e log do backfill `--dry-run` / apply |

---

## 5. Prazos Legais de Guarda e Políticas de Retenção

| Categoria Documental / Dado | Prazo de Guarda | Fundamento Legal | Política no Storage / Banco |
| :--- | :--- | :--- | :--- |
| **Logs de acesso / telemetria em `/exploradores/*`** | Não coletados no client (GA4 desabilitado) | LGPD Art. 14 (minimização e proteção de menores) | Bloqueio por `index.html`, `AnalyticsService` e `ga-disable-G-6XRD5FCRNY` antes de `history.pushState` |
| **Conteúdo editorial (`articles`, `bundles`, `videos`, Storage)** | Enquanto ativo no acervo ou arquivado (`is_active=false`) | Continuidade editorial / histórico | Retenção controlada no Firestore e Storage sob prefixo `exploradores/` sem exclusão destrutiva em rollback |

---

## 6. Matriz de Conformidade e Mitigação de Riscos

| Risco Mapeado no Contexto | Impacto Potencial | Mitigação Arquitetural e Técnica Adotada |
| :--- | :--- | :--- |
| Disparo acidental de GA4 em navegação SPA `/` → `/exploradores` | Alto (LGPD Art. 14) | Setar `window['ga-disable-G-6XRD5FCRNY'] = true` em `NavigationStart` antes do `history.pushState`, além de guarda em `index.html`, `AnalyticsService` e `SeoService` |
| Sobrescrita de capas/ZIPs no Storage para `2027-Q1-L01..L13` | Alto | Escopo de unicidade `(effective_vertical, effective_lesson_key)` e namespace Storage `exploradores/{lesson_key}` / `bundles-zips/exploradores-{lesson_key}.zip` |
| Colisão de `slug` em `/article/:id` ou loop de `301` no SEO | Médio/Alto | `slug` permanece globalmente único; `sitemap.xml`/`rss.xml` emitem URL canônica por vertical; detalhe faz `301` SSR antes de `updateSeo()` |
| Vazamento de tema vinho ou FOUC na hidratação SSR | Médio | `data-vertical="exploradores"` declarativo no shell (sem mutar `<html>`) e `AppShellComponent.isExploradoresRoute()` |

---

## 7. Consequências e Resultados

### Positivas
- **Economia e coesão operacional**: uma única base de código, mesmo deploy Cloud Run / Firebase App Hosting, mesmo painel `/admin` e fortalecimento orgânico do domínio `lamed148.com.br`.
- **Conformidade nativa com LGPD Art. 14**: garantia técnica de não carregamento/execução do GA4 para o público de 10–12 anos em qualquer fluxo de entrada.
- **Isolamento seguro de mídia e calendário**: as 13 lições trimestrais (`2027-Q1-L01..L13`) coexistem entre `adolescentes` e `exploradores` sem conflitos de `lesson_key` ou sobrescrita no Storage.

### Mitigações e Desafios Gerenciados
- **Crescimento futuro das coleções Firestore**: mitigado pelo gatilho explícito de criação de índices compostos com `vertical` em `firestore.indexes.json` caso o stream por `is_active == True` degrade.
- **Canal único no `sync_youtube`**: mitigado pela preservação de `vertical` em re-syncs e classificação editorial via `PATCH /admin/videos/{id}`.
- **Procedimento de Rollback Seguro**:
  1. Remover as rotas `exploradores` de `app.routes.ts` e o `VerticalSwitcherComponent` dos headers.
  2. Recalcular `meta/home_summary` e `meta/stats` (apenas `adolescentes`) e invalidar/aguardar TTL de `sitemap.xml` e `rss.xml`.
  3. **Antes de reverter o código backend** para versão sem escopo de `vertical`, garantir que nenhum documento `exploradores` colida em `lesson_key` ou `slug` com `adolescentes` (arquivando/desativando documentos `exploradores` via `/admin`, sem deletá-los).

### Confirmação
- Validação automática no CI via `adr-lint.yml` (`python3 .agents/scripts/adr/validate_adrs.py`).
- Testes unitários/integração backend validando filtro `?vertical=`, `422` RFC 9457 para valor inválido, unicidade escopada `(effective_vertical, effective_lesson_key)`, namespace Storage e preservação de `vertical` em `sync_youtube` e `recalculate_all_meta`.
- Testes unitários e E2E frontend validando `ExploradoresShellComponent`, `AppShellComponent`, contraste dos 3 temas em `tokens-contrast.spec.ts`, redirect `301` SSR cross-vertical e ausência de disparo GA4 em `/exploradores/*`.
