# Subspec 08 — Painel `/admin`, RBAC, Armazenamento, SEO Dinâmico e Observabilidade

> **Rotas Frontend (lazy-loaded, `noindex, nofollow`, bloqueadas em `robots.txt`):** `/admin/login`, `/admin`, `/admin/bundles`, `/admin/articles`, `/admin/videos`, `/admin/abracos`, `/admin/storage`, `/admin/settings`  
> **Rotas Backend:** `/admin/*`, `/scalar`, `/openapi.json`, `/sitemap.xml`, `/rss.xml`, `/llms.txt`, `/llms-full.txt`, `/livez`, `/readyz`

---

## 1. Autenticação, Login & RBAC Zero-Trust (2 Papéis)

- **Tela `/admin/login`:** Login via Firebase Auth (Google Sign-In ou E-mail/Senha), sem auto-cadastro público, mensagens de erro neutras (anti-enumeração de e-mail) e redirecionamento seguro apenas para rotas internas `/admin/*`.
- **Sessão Zero-Trust Same-Origin (`ADR 0004`):** Frontend comunica com `/api/*` em same-origin (`lamed148.com.br/api/*` via proxy SSR); após login no Firebase Auth client, troca o ID Token por um **Firebase Session Cookie chamado `__session`** (`HttpOnly`, `Secure`, `SameSite=Strict`) via `POST /api/admin/session` no FastAPI, com logout em `DELETE /api/admin/session`. Toda mutação (`POST`/`PUT`/`PATCH`/`DELETE`) valida estritamente `Origin`/`Referer` + **Double-Submit CSRF Token (`X-CSRF-Token`)**.
- **Verificação Server-Side no FastAPI (sempre `verify_session_cookie(cookie, check_revoked=True)`):**
  - **`require_editor` (`role in {"admin", "editor"}`):**
    - Criar/editar rascunhos e publicações de **Artigos**, **Bundles** (incluindo `POST /admin/bundles/import-drive-folder`), **Vídeos** (sync incremental e vínculos `lesson_key`) e **Abraços** (`+1` rápido e fila de pedidos).
    - Visualizar **Analytics** e **Visão Geral**.
  - **`require_admin` (`role == "admin"`):**
    - Exclusão permanente de registros, **Importação em lote CSV/JSON** e **Merge** de Abraços, importação histórica das 27 playlists, gestão de **Armazenamento/Órfãos/Cache** (`/admin/storage`), e gestão de **Equipe/Papéis/Auditoria** (`/admin/settings`).
- **Regras Firebase (Onda 0/4):** `firestore.rules` fecha 100% do acesso direto pelo client SDK (`allow read, write: if false`); `storage.rules` permite leitura pública apenas em `bundles-zips/`, `covers/` e `about/`, com escrita exclusiva via Admin SDK.
- **Bootstrap Seguro:** O primeiro `role=admin` é atribuído via script CLI local autenticado (ADC/1Password) — jamais por endpoint público.
- **Auditoria (`audit_logs`):** Toda escrita (`POST`/`PUT`/`PATCH`/`DELETE`) registra `{ actor_uid_hash, actor_role, action, resource_type, resource_id, timestamp }` sem expor PII.

---

## 2. Arquitetura de Telas do `/admin` (`AdminShellComponent`)

Layout unificado com **Sidebar colapsável** (menu responsivo em mobile), **Topbar** com busca rápida + seletor de tema + perfil/logout, seguindo `dashboard-anti-slop.md` e `data-table-ui-ux.md` (`tabular-nums`, hairline borders, 6 estados de controle, 4 estados de tela).

### 2.1. Visão Geral & Analytics (`/admin`)
- **Hierarquia 1+N:** 4 KPIs principais (`Visitantes 30d`, `Usuários em Tempo Real`, `Total de Bundles/Artigos`, `Bases Alcançadas`) + Top 5 conteúdos + Fontes de Tráfego (`GET /admin/analytics/*`, com fallback degradado se GA4 estiver fora/sem credencial).
- **Atalhos Rápidos da Semana:** *Importar Pasta do Drive (Novo Bundle)*, *Novo Artigo*, *Sincronizar YouTube*, *+1 Abraço*.
- **Saúde do Sistema:** Status de Firestore (`/readyz`), Drive API, último sync YouTube e último rebuild de cache.

### 2.2. Gestão de Bundles (`/admin/bundles`, `/admin/bundles/new`, `/admin/bundles/:id`)
- **Pasta Mágica do Drive (`POST /admin/bundles/import-drive-folder`):** Cola URL/ID da pasta semanal do NotebookLM → classifica arquivos automaticamente → gera `.zip` único no Firebase Storage (`bundles-zips/{lesson_key}.zip`) → preenche o formulário em `draft`.
- **Listagem:** Busca, filtro `Ativo / Rascunho`, badge de status do `.zip`, toggle rápido de publicação, botão **Regenerar `.ZIP`** e modal seguro de exclusão (`admin`).

### 2.3. Gestão de Artigos (`/admin/articles`, `/admin/articles/new`, `/admin/articles/:id`)
- **Editor:** Rich Text com sanitização dupla (`nh3` no backend + preview sem `bypassSecurityTrustHtml`), destaque automático de referências bíblicas, **conversão/resize WebP client-side via Canvas** antes do upload (evitando Decompression Bomb no backend; backend valida magic bytes e limite de tamanho antes de gravar no Storage), campos `pillar`, `books[]`, `series_id`, `lesson_key`, `highlights` e preview em tempo real do card Open Graph.

### 2.4. Gestão de Vídeos (`/admin/videos`)
- Botão **Sincronizar YouTube (Incremental)** (`POST /admin/sync-youtube`) + ação `admin` para **Importar Histórico / 27 Playlists**.
- Tabela com filtro por `quarter_key` (trimestre) e `Aulas / Shorts`, edição inline do vínculo `lesson_key` e toggle `is_active`.

### 2.5. Gestão de Abraços (`/admin/abracos`)
- **Incremento Rápido (`+1`):** Autocomplete por nome/cidade/igreja.
- **Fila de Pedidos do Site:** Botão *"Copiar para Roteiro"*, `Marcar como Usado` e `Arquivar`.
- **Ferramentas `admin`:** Importador CSV/JSON em lote (com preview de conflitos) e **Merge Anti-Duplicata** (`source → target`).

### 2.6. Central de Armazenamento & Cache (`/admin/storage` — `admin`)
- **Inventário Firebase Storage:** Mostra espaço ocupado e arquivos agrupados por pasta (`covers/`, `bundles-zips/`, `about/`).
- **Detecção de Órfãos:** Lista arquivos no Storage não referenciados por nenhum Artigo ou Bundle ativo, permitindo exclusão segura em lote para manter o Storage no Free Tier.
- **Controle de Cache & Summaries:** Botões explícitos para invalidar o cache in-memory do FastAPI e recalcular `meta/home_summary`, `meta/stats` e `meta/abracos_kpis`.

### 2.7. Equipe, Papéis & Auditoria (`/admin/settings` — `admin`)
- Lista de usuários autorizados com atribuição/revogação de `role` (`admin` / `editor`) via Firebase Admin SDK.
- Tabela paginada dos últimos eventos de `audit_logs` filtráveis por ação ou recurso.

---

## 3. SEO Dinâmico, GEO/AEO, OpenAPI 3.1 / Scalar & Observabilidade

- **`GET /sitemap.xml` & `GET /rss.xml`:** Gerados dinamicamente com cache in-memory invalidado ao publicar no `/admin` (CDN respeita `s-maxage=300`, até 5 min de propagação).
- **`/llms.txt` & `/llms-full.txt`:** Atualizados com todas as rotas v2 (incluindo `/abracos` e `/guia-de-estudos`).
- **`site.webmanifest`:** Corrigido para `"Lamed — Estudos Bíblicos"` / `"Lamed"` com ícones válidos.
- **Scalar & OpenAPI 3.1:** `/scalar` e `/openapi.json` habilitados apenas em dev/staging (desabilitados ou restritos a `require_admin` em `ENV=production`); `docs/api/openapi.json` exportado ao final de cada onda e validado via `openapi-diff` no CI; erros em RFC 9457 (`application/problem+json`).
- **Probes Cloud Run:** `GET /livez` (`200 OK` sem dependências) e `GET /readyz` (leitura leve Firestore com timeout `2s`).
- **Logs Estruturados & CI:** JSON sem PII (`request_id`, `status_code`, `duration_ms`); CI com `ruff`, `mypy/pyright`, `eslint`, `stylelint`, `pytest >= 80%`, `vitest >= 80%`, Playwright a11y e `gitleaks`.
