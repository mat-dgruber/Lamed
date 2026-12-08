# Subspec 05 — Galeria de Vídeos e Shorts (`/videos`)

> **Rota:** `/videos` (SSR + hidratação dinâmica)  
> **Direção Visual:** **Variante A** (Hero escultural + abas acessíveis + cards com entalhe circular `▶`).

---

## 1. Experiência & Interface

- **Hero Escultural:** Destaque para o canal oficial `@Lamed148` (`UC2PYvVmcJBLt9ymvBpnXO9A`), contagem real de aulas/playlists (`meta/stats`) e CTA para inscrição / Clube de Membros no YouTube.
- **Filtros & Abas Acessíveis (`role="tablist"` / `role="tab"`):**
  - **Aulas Completas (`is_short=false`):** Grid 3 colunas (`16:9`) com `<lmd-notched-card>` e botão circular `▶`.
  - **Shorts / Pílulas (`is_short=true`):** Grid vertical 4 colunas (`9:16`) adaptado para vídeos curtos.
  - **Filtro por Trimestre / Playlist (`quarter_key`):** Espelha as **27 playlists históricas do YouTube (`2020-Q2` até `2026-Q4`)** + busca por título.
- **Player Facade, Modal Acessível & Cross-Link com Bundles:**
  - Thumbnails em alta resolução (`https://i.ytimg.com/vi/{id}/maxresdefault.jpg` com fallback automático para `sddefault.jpg` para manter `og:image >= 1200px` no Discover, `loading="lazy"`).
  - O `<iframe>` (`https://www.youtube-nocookie.com/embed/{id}?autoplay=1&rel=0`) só é montado ao clicar no vídeo.
  - Modal de reprodução com foco preso, fechamento por `Esc`, botão fechar `>= 44x44px`, link *Assistir no YouTube* e — quando houver Bundle com o mesmo `lesson_key` — botão direto **`Baixar Slides & PDFs desta Lição ↗`** apontando para `/bundle/:id`.

---

## 2. Backend (DDD Pragmático) & Sincronização YouTube

- **Coleção Firestore:** `videos` (`id` = YouTube Video ID, `title`, `is_short`, `is_active`, `published_at`, `created_at`, além dos campos aditivos Expand & Contract: `quarter_key`, `playlist_title`, `lesson_key`).
- **Use Cases:** `ListVideos` (cursor `start_after_id`, filtros `only_active`, `is_short`, `limit`), `GetVideoById`, `SyncYouTubeChannelVideos` (acionado via `/admin/sync-youtube`).
- **Resiliência na Sync:**
  - Chamada à YouTube Data API v3 via `httpx` assíncrono (timeout `8s`, retry com backoff exponencial + jitter até 3 tentativas em `429`/`5xx`).
  - Upsert idempotente por `video_id` com **chunking de `<= 400 ops/batch`** (respeitando o limite de 500 ops do Firestore) e recálculo determinístico de `meta/stats` ao final (sem `increment` cego em re-sync).

---

## 3. SEO & Testes

- **JSON-LD:** `ItemList` de `VideoObject`.
- **Testes:** Unit de `SyncYouTubeChannelVideos` (detecção de Shorts vs Longos e upsert idempotente); Integration de filtros `is_short`; E2E de troca de aba e abertura/fechamento do modal de vídeo via teclado.
