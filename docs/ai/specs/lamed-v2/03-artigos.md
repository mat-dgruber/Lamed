# Subspec 03 — Artigos Teológicos (`/artigos` e `/article/:id`)

> **Rotas:** `/artigos` (SSR/Cache) e `/article/:id` (SSR com cache CDN para OG tags e JSON-LD)  
> **Direção Visual:** **Variante A** (Hero escultural no catálogo + `<lmd-notched-card>`) e leitura editorial focada em `65ch` no detalhe.

---

## 1. Listagem de Artigos (`/artigos`)

- **Hero Escultural:** Título *Artigos Teológicos*, destaque opcional do artigo mais recente, barra de busca em tempo real sincronizada com query param `?q=` (debounce `250ms` + botão limpar) e filtros combináveis:
  - **4 Pilares Editoriais (`pillar`):** `Exegese & Hermenêutica`, `Escola Sabatina`, `Teologia & Doutrinas`, `Vida Cristã`.
  - **Autor** (`Maria Izabela`, `Lamed`) e **Livro Bíblico** (`books[]`) / **Série** (`series_id`).
- **Grid de Cards:** Grid responsivo (`3 colunas` desktop, `2` tablet, `1` mobile) usando `<lmd-notched-card>` com projeção leve (sem `content`), exibindo pilar, título, resumo, autor, tempo estimado de leitura e data (`tabular-nums`).
- **Paginação:** Paginação por cursor (`start_after_id`, botão *Carregar mais* preservando foco e sem CLS).

---

## 2. Leitura de Artigo (`/article/:id`)

- **Compatibilidade de URL:** Mantém `/article/:id` exato para os 28 artigos já indexados (com suporte a `slug` e redirect `301` se habilitado).
- **Experiência Editorial:**
  - Barra de progresso de leitura no topo (`transform: scaleX(...)` compositor-only).
  - Capa em alta resolução (`aspect-ratio: 16/9`, `priority` para LCP), título em Caecilia 800, subtítulo, metadados (autor, data, tempo de leitura), controle de tamanho de fonte (**`A- / A+`**) e botão **Modo Leitura**.
  - **Gaveta Bíblica Interativa (`<lmd-bible-drawer>`):** Referências bíblicas no texto (ex.: *Marcos 5:1-20*, *Daniel 6:10*) são detectadas automaticamente (`bible-reference.utils`) e abrem o versículo/capítulo na gaveta lateral (via `/bible/verse` e `/bible/chapter`) sem o leitor perder a posição do artigo.
  - Corpo em Rich Text com **sanitização dupla SSR-safe** (`nh3` com allowlist estrita no Backend ao salvar + `DomSanitizer` nativo no SSR + `DOMPurify` sob `isPlatformBrowser` no client; proibido `bypassSecurityTrustHtml`, com event delegation segura para referências bíblicas clicáveis), largura máxima `65ch`, `line-height: 1.7`, citações bíblicas (`<blockquote>` com borda `#f8941b`) e termos em hebraico/grego.
  - **Bloco Cross-Link (`lesson_key`):** Quando o artigo estiver vinculado a uma lição, exibe card direto para a **Aula em Vídeo** e o **Bundle de Slides/PDFs** correspondentes.
  - Bloco de **Destaques (`highlights`)**, **Compartilhamento** (Copiar link, WhatsApp, Telegram, Facebook) e **Artigos Relacionados** (até 3 por pilar/tags).

---

## 3. Backend (DDD Pragmático) & Schema Firestore

- **Coleção Firestore:** `articles` (compatível 100% com documentos atuais).
- **Campos Existentes:** `id`, `title`, `subtitle`, `summary`, `cover_image`, `content`, `highlights`, `tags[]`, `author`, `is_active`, `published_at`, `created_at`, `updated_at`.
- **Campos Novos (Expand & Contract — opcionais):** `slug`, `reading_time_minutes`, `pillar` (`exegese` | `escola-sabatina` | `teologia` | `vida-crista`), `books[]`, `series_id`, `lesson_key`.
- **Use Cases:** `ListPublishedArticles`, `GetArticleByIdOrSlug`, `SearchArticles`.
- **Endpoints & Busca:**
  - `GET /articles/?limit=12&start_after_id=&q=&pillar=&author=&book=&series_id=`
  - Quando `q` estiver presente, a busca roda em memória sobre o índice leve de metadados em cache Single-Flight (case-fold/NFKC, evitando combinação quebrada de cursor Firestore + filtro pós-query em acervo `< 500` docs).
  - `GET /articles/{id}` (retorna `404` RFC 9457 se inexistente ou inativo para público).

---

## 4. SEO, GEO & Testes

- **SSR Meta Tags:** `<title>`, `description`, `canonical`, `og:title`, `og:description`, `og:image`, `og:type=article`, `twitter:card=summary_large_image`.
- **JSON-LD:** `Article` + `BreadcrumbList`.
- **Testes:** Unit de sanitização HTML e cálculo de tempo de leitura; Integration de busca e `404`; E2E de busca `?q=`, abertura do artigo e alternância do Modo Leitura.
