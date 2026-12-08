# Subspec 04 — Materiais Extras & Bundles (`/materiais-extras` e `/bundle/:id`)

> **Rotas:** `/materiais-extras` e `/bundle/:id` (SSR com cache CDN para OG tags e `VideoObject`)  
> **Direção Visual:** **Variante A** (Biblioteca escultural com cards com entalhe e filtros por trimestre/lição).

---

## 1. Biblioteca de Bundles (`/materiais-extras`)

- **Objetivo:** Permitir que professores e alunos da Escola Sabatina encontrem rapidamente o pacote da semana atual ou naveguem pelos **44+ bundles** organizados por trimestre.
- **Destaque Topo (Lição da Semana):** Card de largura total destacando o **Bundle Mais Recente** (`GET /bundles/latest`) com CTAs imediatos `Abrir Kit da Aula` e `Baixar Tudo (.ZIP)`.
- **Filtros:** Agrupamento/filtro por **Trimestre** (`2026 - 4º Tri`, `3º Tri`, etc.), busca por título/número da lição e filtro por tipo de recurso (`pdf`, `slides`, `infografico`, `audio`, `video`, `mapa_mental`, `guia`).
- **Grid:** `<lmd-notched-card>` com thumbnail da lição, `lesson_key` / número da semana, contagem de recursos anexos (`tabular-nums`) e data de publicação.

---

## 2. Detalhe do Bundle (`/bundle/:id` — Kit de Aula Completo)

- **Cabeçalho & Vídeo Integrado:**
  - Título da lição, `lesson_key`, autor, data e player de vídeo responsivo (`youtube-nocookie.com/embed/{video_id}` carregado sob demanda com facade/thumbnail para manter LCP rápido).
- **Preview Rico + Central de Downloads (Anexos no Google Drive):**
  - **Botão Principal "Baixar Tudo (.ZIP)":** Aponta diretamente para `zip_url` pré-gerado no **Firebase Storage / CDN** (custo zero de Cloud Run nos downloads, conforme Subspec 09; fallback para links individuais em bundles legados sem `zip_url`).
  - **Player de Áudio/Podcast Embutido:** Permite ouvir o áudio de estudo (NotebookLM) diretamente na página sem abrir nova aba, com controles acessíveis e botão de download.
  - **Galeria com Lightbox/Zoom (Infográficos & Mapas Mentais):** Renderiza preview a partir de cópias otimizadas em **WebP no Firebase Storage** (`preview_url`, geradas na importação; fallback seguro para links do Drive apenas em bundles legados sem `preview_url`), com modal de zoom acessível (`Esc` fecha, foco preso) + botão baixar imagem.
  - **Lista Estruturada de Documentos:** PDFs, Slides (PPTX) e Guias agrupados com ícone semântico e ação clara de abrir/baixar.
- **Conteúdo Complementar & Cross-Link:**
  - Exibição de `article_content` com **Gaveta Bíblica Interativa (`<lmd-bible-drawer>`)** para referências bíblicas clicáveis, link para o artigo relacionado (via `lesson_key` ou `article_url`) e `related_video_urls[]`.

---

## 3. Backend (DDD Pragmático) & Resiliência

- **Coleção Firestore:** `bundles` (compatível 100% com documentos atuais).
- **Campos:** `id`, `title`, `description`, `week_number`, `year`, `quarter`, `lesson_key`, `author`, `video_id`, `thumbnail_url`, `zip_url` (Firebase Storage/CDN), `resource_types[]` (array indexável para filtro por tipo, com backfill nos 44 legados), `article_content`, `article_url`, `resources[]` (`title`, `type`, `url`, `preview_url?`), `related_video_urls[]`, `is_active`, `published_at`, `created_at`, `updated_at`.
- **Use Cases:** `ListBundles`, `GetLatestBundle`, `GetBundleById` (**zero `StreamBundleZip` / zero proxy ZIP em tempo real no Cloud Run**; o `.zip` é pré-gerado 1 única vez no `import-drive-folder` da Subspec 09).
- **Testes:** Unit de `ListBundles` (filtro por trimestre e `resource_types[]`), `GetLatestBundle` e `GetBundleById`; E2E verificando player de áudio, lightbox, botão `zip_url` e fallback para links individuais em bundles legados.
