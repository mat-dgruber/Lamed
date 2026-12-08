# Subspec 02 — Página Inicial (`/` — Home Bento Hub)

> **Rota:** `/` (`RenderMode.Server` + `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`)  
> **Direção Visual:** **Variante C** (Bento Modular de Ecossistema com recortes côncavos)

---

## 1. Objetivo & Fluxo do Usuário

Entregar em menos de 3 segundos (LCP `< 2.0s`) acesso direto ao **estudo da semana (Bundle Ativo + Vídeo)**, aos **últimos artigos exegéticos** e aos **canais de apoio/comunidade**, atendendo tanto o adolescente/jovem quanto o professor da Escola Sabatina.

---

## 2. Anatomia da Página (Seções em Ordem)

1. **Topo Bento (Headline + 2 KPI/Shortcut Tiles):**
   - Esquerda: H1 em Caecilia ExtraBold + CTA principal (`Explorar Lição Atual ↗`).
   - Direita (2 tiles escuros `#2c1e10` com `tabular-nums`):
     - Tile 1: Total de Bundles & recursos (`44 Bundles · Slides, PDFs, Infográficos`) → `/materiais-extras`.
     - Tile 2: Acervo audiovisual (`386 Vídeos · @Lamed148`) → `/videos`.
2. **Hero Escultural da Semana (`<lmd-sculpt-hero>`):**
   - Fundo `#2c1e10` com textura sutil `Fundo_Lamed.png`, badge da lição/trimestre, título e resumo do **Bundle Ativo** (`GET /bundles/latest`).
   - **Card Vertical Aninhado à Direita:** Thumbnail do vídeo principal, lista resumida dos tipos de arquivos inclusos (PDF, Slides, Infográficos, Áudio) e botão direto `Baixar Tudo (.ZIP)` ou `Abrir Bundle`.
   - **Recorte Côncavo Inferior Esquerdo:** Micro-copy + link `Ver todos os bundles →`.
3. **Seção de Artigos Recentes (Intro + 3 Notched Cards):**
   - Esquerda: Título *Últimos Artigos*, breve descrição e botão `Ver todos os artigos →`.
   - Direita: Grid de 3 `<lmd-notched-card>` alimentados por `GET /articles/?limit=3`, exibindo tag principal, título (`line-clamp-2`), resumo curto, autor e data.
4. **Bloco de Vídeos/Shorts em Destaque (Faixa Compacta):**
   - 3 últimos vídeos longos ou pílulas Shorts (`GET /videos/?limit=3&only_active=true`) com link para `/videos`.
5. **Banner Inferior Escuro com Card Claro Interno (Apoie + Equipe):**
   - Moldura `#2c1e10` abrigando card `#fffaf2` com chamada de apoio comunitário (transparência 55% social / 45% operação), avatar stack real dos 5 integrantes (`docs/assets/team/*.jpg`) e 3 ações diretas: `Clube de Membros YouTube` (`/apoie`), `Veja Nosso Impacto` (`/abracos`) e `Instagram & TikTok (@lamed148)`.

---

## 3. Contratos de API & Estado (Angular Signals)

- **Endpoint Agregado (anti-waterfall):** `GET /home/summary` (lê `meta/home_summary` + `meta/abracos_kpis` (~2 KB, sem array `top_bases`) e retorna `{ latest_bundle, latest_articles[3], latest_videos[3], stats, abracos_kpis }`) com cache HTTP `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`.
- **Fallback resiliente:** Se um bloco falhar (ex.: vídeos), os demais blocos renderizam normalmente (degradação parcial sem derrubar a Home).

---

## 4. SEO, JSON-LD & Estados de Tela

- **JSON-LD:** `WebSite` (com `SearchAction` apontando para `/artigos?q={search_term_string}`) + `Organization` (`#organization` com `sameAs` para YouTube, Instagram e TikTok).
- **4 Estados:** Skeletons espelhando o Bento e os 3 Notched Cards; fallback gracioso se `latest_bundle` estiver vazio; banner de erro discreto com retry; renderização completa com hidratação sem CLS.
