# Subspec 01 — Design System, Acessibilidade Completa (WCAG 2.2 AAA) e Catálogo de Componentes Reutilizáveis

> **Módulos:** `frontend/src/styles/tokens.css`, `frontend/src/app/core/layout/`, `frontend/src/app/shared/ui/`  
> **Referências:** [design.md](../../../design.md), [brand-guideline.md](../../../brand-guideline.md), [design-universal-acessibilidade.md](../../../../.agents/rules/design-universal-acessibilidade.md)

---

## 1. Arquitetura de Tokens (3-Tier) & 3 Temas Obrigatórios

1. **Tier 1 (Primitivos):** Paleta bruta Lamed (`--lamed-amber-500: #f8941b`, `--lamed-wine-700: #940312`, `--lamed-parchment-50: #fffaf2`, `--lamed-earth-900: #2c1e10`, `--lamed-earth-800: #41301f`). Zero hex hardcoded em componentes.
2. **Tier 2 (Semânticos — alternam por tema):** `--bg-canvas`, `--bg-surface`, `--bg-sculpt`, `--text-primary`, `--text-body`, `--text-muted`, `--border-subtle`, `--brand-action`, `--text-on-action`, `--border-focus`.
3. **Tier 3 (Componente & Z-Index):** `--notched-card-bg`, `--notched-btn-size: 3rem` (`48px`), `--pill-radius: 9999px`, `--z-base: 0` → `--z-elevated: 10` → `--z-sticky: 100` → `--z-drawer: 200` → `--z-backdrop: 300` → `--z-modal: 400` → `--z-popover: 500` → `--z-tooltip: 600` → `--z-toast: 1000`.

| Tema | Seletor | Canvas | Escultura / Contraste | Ação Primária | Texto sobre Ação |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Claro (Editorial)** | `:root` / `[data-theme="light"]` | `#fffaf2` | `#2c1e10` | `#f8941b` | `#2c1e10` (7.11:1 AAA) |
| **Escuro (Terra)** | `[data-theme="dark"]` | `#1c130a` | `#120c06` / `#2c1e10` | `#f8941b` | `#2c1e10` (7.11:1 AAA) |
| **Alto Contraste** | `[data-theme="high-contrast"]` | `#000000` | `#111111` | `#facc15` | `#000000` (13.4:1 AAA) |

---

## 2. Tipografia & Escala Fluida

- **Fonte Principal:** `"caecilia", Georgia, serif` (Adobe Typekit `wub6ikz.css`, pesos `300`, `400`, `700`, `800`, `normal` e `italic`), com `<link rel="preconnect">`.
- **Escala (sem `font-size` fixo em `px`):**
  - `Hero`: `clamp(2rem, 4.2vw, 3.5rem)` (`800`, `line-height: 1.12`)
  - `H2`: `clamp(1.5rem, 3vw, 2.35rem)` (`800`, `line-height: 1.2`)
  - `H3`: `clamp(1.125rem, 1.8vw, 1.4rem)` (`700`, `line-height: 1.25`)
  - `Body`: `1rem` (`400`, `line-height: 1.6`, largura de leitura `45ch–68ch`)
  - `Tabular`: `font-variant-numeric: tabular-nums` obrigatório em datas, contadores, ranking e números de lição.

---

## 3. Acessibilidade Completa do Sistema (WCAG 2.2 AA/AAA + APCA)

1. **Contraste Perceptual:** `Lc >= 75` em corpo de texto, `Lc >= 60` secundário, `Lc >= 45` títulos grandes; suporte nativo a `@media (forced-colors: active)`, `@media (prefers-contrast: more)`, `@media (prefers-reduced-motion: reduce)` e `@media (prefers-reduced-transparency: reduce)`.
2. **Focus Not Obscured (WCAG 2.4.11 / 2.4.12):** `scroll-margin-top: 5.5rem` em todos os alvos focáveis e âncoras para que a navbar sticky jamais cubra o foco de teclado; anel `:focus-visible` de alto contraste (`2px solid var(--border-focus)` + `outline-offset: 3px`).
3. **Target Size (WCAG 2.5.8):** Todos os elementos interativos (botões, links de ação, entalhe circular, back-to-top, fechar modal) com mínimo de **`2.75rem × 2.75rem` (`44px × 44px`)**.
4. **Navegação para Leitores de Tela:**
   - Landmarks semânticos obrigatórios (`<header>`, `<nav>`, `<main id="main-content">`, `<aside>`, `<footer>`) e hierarquia única de `<h1>` por rota.
   - `<lmd-skip-link>` como primeiro elemento focável da página (*"Pular para o conteúdo principal"*).
   - `<lmd-route-announcer>` (`aria-live="polite"`) anunciando o novo título a cada navegação SPA/SSR.
   - Formulários com `*` explícito em obrigatórios, `aria-invalid="true"`, `aria-describedby` e erro jamais comunicado apenas por cor (borda + ícone + texto).
5. **Overlays em Portal (`<body>`):** Modais, Drawers e Toasts renderizados fora de containers com `overflow: hidden`, com **Focus Trap**, bloqueio de scroll no `body`, fechamento por `Esc` e restauração automática do foco ao botão gatilho.
6. **Accessible Auth (WCAG 3.3.8):** `/admin/login` permite colar senha, gerenciadores de senha e Google Sign-In sem obstáculos cognitivos.
7. **VLibras Sob Demanda (Opt-In Leve):** Botão discreto *"Ativar Libras"* no rodapé/menu carrega o widget oficial VLibras dinamicamente apenas quando o usuário solicita (**0 KB no carregamento inicial / zero impacto no LCP**).

---

## 4. Catálogo de 18 Componentes Reutilizáveis In-House (`frontend/src/app/shared/ui/`)

Todos os componentes são **Angular Standalone com Signals** (`input()`, `output()`, `model()`), sem bibliotecas pesadas de terceiros e com testes unitários + auditoria `axe-core` próprios:

### 4.1. Utilitários Globais & Navegação (6 componentes)
| Componente | Contrato & Comportamento | Onde é Reutilizado |
| :--- | :--- | :--- |
| **`<lmd-skip-link>`** | Link oculto que surge no primeiro `Tab` e move foco para `#main-content`. | App Shell (todas as rotas) |
| **`<lmd-back-to-top>`** | Botão flutuante circular (`48px × 48px`, `--z-sticky`) que surge após `400px` de scroll (via `IntersectionObserver` num sentinela, sem listener pesado), `aria-label="Voltar ao topo"`, scroll suave (instantâneo em `prefers-reduced-motion`) e move foco para o topo. | Todas as páginas públicas e `/admin` |
| **`<lmd-route-announcer>`** | Região `sr-only` com `aria-live="polite"` anunciando mudanças de rota. | App Shell |
| **`<lmd-toast-region>`** | Stack de notificações (`--z-toast: 1000`, `role="status"`, dispensável por `Esc` e botão fechar `44px`). | Copiar link, Formspree, `/admin` |
| **`<lmd-theme-switcher>`** | Alternador Claro / Escuro / Alto Contraste AAA sincronizado com `prefers-color-scheme` e `localStorage`; mini-script inline síncrono no `<head>` aplica `data-theme` em `<html>` antes do primeiro paint (zero FOUC no SSR). | Navbar pública e Topbar `/admin` |
| **`<lmd-breadcrumbs>`** | Trilha `<nav aria-label="Breadcrumb">` + injeção de JSON-LD `BreadcrumbList` (desabilitada automaticamente em rotas `/admin/*`). | `/article/:id`, `/bundle/:id`, `/abracos`, `/admin/*` |

### 4.2. Primitivos Orgânicos & Interação (7 componentes)
| Componente | Contrato & Comportamento | Onde é Reutilizado |
| :--- | :--- | :--- |
| **`<lmd-notched-card>`** | Card vertical (`24px`) com entalhe côncavo superior direito (`64px`), botão circular `48px` e título com `pr-14` anti-colisão. | Home, Artigos, Bundles, Vídeos, Sobre (Equipe) |
| **`<lmd-sculpt-hero>`** | Container escultural (`28px`) com slots projetados para recortes côncavos em desktop (`>= 960px`) e degradação graciosa em mobile. | Home, Artigos, Bundles, Vídeos, Sobre, Abraços |
| **`<lmd-pill-button>`** | Variantes (`amber`, `wine`, `dark`, `ghost`), 6 estados (`default`, `hover` em `@media (hover: hover)`, `focus-visible`, `active`, `disabled`, `loading` com `aria-busy="true"` sem CLS). | Toda a aplicação |
| **`<lmd-modal>`** | Dialog em portal (`--z-modal: 400`), `role="dialog"`, `aria-modal="true"`, Focus Trap, `Esc` fecha e restaura foco. | Player de Vídeo, Lightbox Infográficos, Bio Equipe, Exclusão `/admin` |
| **`<lmd-drawer>`** | Gaveta lateral em portal (`--z-drawer: 200`), Focus Trap, `Esc` fecha e restaura foco. Base para `<lmd-bible-drawer>` e menu mobile. | Menu Mobile, Gaveta Bíblica (`/article/:id`, `/bundle/:id`) |
| **`<lmd-tabs>`** | Padrão ARIA APG (`tablist`/`tab`/`tabpanel`) com navegação por teclado (`←`, `→`, `Home`, `End`). | `/videos` (Aulas/Shorts), `/admin` |
| **`<lmd-accordion>`** | Expansível acessível (`aria-expanded`, `aria-controls`, animação GPU/height segura). | `/contato` (FAQ), filtros mobile |

### 4.3. Conteúdo, Dados & Estados (5 componentes)
| Componente | Contrato & Comportamento | Onde é Reutilizado |
| :--- | :--- | :--- |
| **`<lmd-search-bar>`** | `<form role="search">`, debounce `250ms`, sincronização com query param `?q=`, botão limpar `44px`. | `/artigos`, `/materiais-extras`, `/videos`, `/abracos`, `/admin` |
| **`<lmd-share-bar>`** | Web Share API nativa com fallback WhatsApp, Telegram, Facebook e Copiar Link (dispara `<lmd-toast-region>`). | `/article/:id`, `/bundle/:id`, `/apoie` |
| **`<lmd-video-facade>`** | Thumbnail `i.ytimg.com` (`loading="lazy"`) + botão Play acessível que monta `youtube-nocookie` somente no clique. | Home, `/videos`, `/bundle/:id` |
| **`<lmd-kpi-card>`** | Card numérico com `tabular-nums`, label descritiva e suporte a modo claro/escuro/AAA. | Home, `/apoie`, `/abracos`, `/admin` |
| **`<lmd-state-view>` & `<lmd-skeleton>`** | Gerencia os 4 estados de tela (*Loading* sem CLS no formato do card alvo, *Empty* acionável, *Error* RFC 9457 com retry e *Success*) + `<lmd-pagination>` por cursor preservando foco. | Todas as listagens e detalhes |

---

## 5. Application Shell (Navbar & Footer)

- **Navbar Sticky (`--z-sticky: 100`):** Logo `lamed-logo.png` (`/`), links (`Artigos`, `Materiais Extras`, `Vídeos`, `Guia de Estudos`, `Abraços`, `Sobre`), `<lmd-theme-switcher>` e CTA `Apoie` (`/apoie`). Mobile abre `<lmd-drawer>` acessível.
- **Footer (`#2c1e10`):** Links institucionais, sociais (`LAMED_SOCIAL_LINKS`), `/rss.xml`, botão *"Ativar Libras"* (VLibras sob demanda) e e-mail `lamedchanel@gmail.com`.

---

## 6. Responsividade Cross-Device (Mobile, Tablets & Desktop)

Aplicando rigorosamente [responsive-web-design.md](../../../../.agents/rules/responsive-web-design.md) e `/mobile-design`:

1. **Viewports Dinâmicas & Safe Areas:**
   - `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` obrigatório.
   - Telas cheias e overlays usam `100dvh` / `100svh` (proibido `100vh` fixo que quebra sob barras do Safari/Chrome mobile).
   - Navbar, Footer, `<lmd-back-to-top>` e Bottom Sheets respeitam `env(safe-area-inset-top/bottom/left/right)`.
2. **Container Queries (`@container`) & Data Tables Mobile:**
   - `<lmd-notched-card>`, `<lmd-kpi-card>`, `<lmd-sculpt-hero>` e tabelas do `/admin` adaptam-se ao próprio container (`@container` / `cqw`) — não apenas ao viewport global.
   - Tabelas do `/admin` e ranking `/abracos` transformam-se em **cards empilhados** abaixo de `700px` (zero scroll horizontal forçado).
3. **Ergonomia Mobile (`< 768px` — Touch-First & Thumb Zone):**
   - `<lmd-bible-drawer>` e filtros avançados abrem como **Bottom Sheet** na parte inferior da tela (zona natural do polegar), em vez de painel lateral estreito.
   - Recortes côncavos do `<lmd-sculpt-hero>` degradam graciosamente para containers arredondados (`24px`) com subcards em grid 1–2 colunas.
   - Alvos táteis $\ge 48\times 48\text{ px}$ com espaçamento $\ge 8\text{px}$; regras de hover isoladas em `@media (hover: hover)` e ajustes táteis em `@media (pointer: coarse)`.
   - Inputs declaram `inputmode` semântico (`email`, `search`, `numeric`) e `scroll-margin-top`/`scroll-margin-bottom` contra teclado virtual e navbar fixa.
4. **Suporte Dedicado a Tablets / iPads (`768px`–`1024px` + Split View):**
   - Catálogos (`Artigos`, `Bundles`, `Vídeos`, `Equipe`) em grid equilibrado de **2 colunas**.
   - `/abracos`: Mapa do Brasil empilhado limpo sobre o Pódio em portrait (`768px`) e lado a lado em landscape (`>= 960px`).
   - `/admin`: Sidebar colapsável em modo rail compacto (`64px`) no tablet, expandindo sob demanda sem comprimir o conteúdo principal.

---

## 7. Critérios de Aceite & Testes

- Zero violações `axe-core` (WCAG 2.2 AA/AAA) nos 3 temas em todas as rotas.
- Navegação 100% operável por teclado (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Esc`, setas em tabs/mapa).
- **Zero overflow horizontal** (`scrollWidth <= innerWidth`) validado no Playwright em **5 viewports obrigatórios**: `360×800` (Android), `390×844` (iPhone), `768×1024` (iPad Portrait), `1024×768` (iPad Landscape) e `1440×900` (Desktop).
