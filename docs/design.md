# Design System (`design.md`) — Lamed (`lamed148.com.br`)

> Especificação técnica soberana de UI do **Lamed v2 (`lamed148.com.br`)**, alinhada a `docs/ai/specs/lamed-v2/01-design-system-e-shell.md` (Tokens 3-Tier, 3 Temas WCAG 2.2 AAA + APCA e tipografia Caecilia).

---

## 1. Arquitetura de Temas e Superfícies

O sistema visual combina uma **camada semântica de UI** (Light, Dark, High-Contrast e `forced-colors`) com uma **camada de identidade editorial Lamed** (tons quentes de pergaminho, âmbar e vinho).

### 1.1. Tema Claro — Editorial (`:root` / `[data-theme="light"]`)
| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `--bg-canvas` / `--lamed-parchment-50` | `#fffaf2` | Canvas principal editorial (Creme Pergaminho) |
| `--bg-surface` | `#ffffff` | Superfície de cards e modais |
| `--bg-sculpt` / `--lamed-earth-900` | `#2c1e10` | Blocos esculturais (`<lmd-sculpt-hero>`), rodapé e texto de alto contraste |
| `--text-primary` / `--text-color` | `#2c1e10` / `#4a4a4a` | Títulos e corpo de texto editorial |
| `--text-muted` | `#64748b` | Legendas, timestamps e placeholders |
| `--border-subtle` | `rgba(44, 30, 16, .08)` | Divisórias sutis (*hairline borders*) |
| `--brand-action` / `--lamed-amber-500` | `#f8941b` | Ação primária (CTAs, destaques) |
| `--text-on-action` | `#2c1e10` | Texto sobre `#f8941b` (**contraste `7.11:1` WCAG 2.2 AAA**) |
| `--border-focus` | `#2c1e10` / `#940312` | Anel `:focus-visible` (`2px solid`, `outline-offset: 3px`) |

### 1.2. Tema Escuro — Terra (`[data-theme="dark"]` / `prefers-color-scheme: dark`)
| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `--bg-canvas` | **`#1c130a`** | **Dark Canvas canônico v2** (Terra profundo quente; substitui o legado `#0f172a`) |
| `--bg-sculpt` | `#120c06` / `#2c1e10` | Blocos esculturais e molduras de contraste |
| `--bg-surface` | `#2c1e10` / `#41301f` | Superfícies elevadas e cards no modo escuro editorial |
| `--text-primary` / `--text-body` | `#fffaf2` / `#e8d9c7` | Títulos e texto corrido claro quente (`Lc >= 75`) |
| `--brand-action` | `#f8941b` | Ação primária mantida no dark mode |
| `--text-on-action` | `#2c1e10` | Texto sobre `#f8941b` (**contraste `7.11:1` WCAG 2.2 AAA**) |
| `--dark-highlight-color` | `#fa8a94` | Destaque suavizado para legibilidade no escuro |

### 1.3. Alto Contraste (`[data-theme="high-contrast"]` / `prefers-contrast: more`)
| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `--bg-canvas` | `#000000` | Fundo preto absoluto |
| `--bg-sculpt` / `--bg-surface` | `#111111` | Superfície de cards e blocos |
| `--text-primary` | `#ffffff` | Texto branco puro |
| `--brand-action` | `#facc15` | Ações e bordas em amarelo vivo |
| `--text-on-action` | `#000000` | Texto sobre `#facc15` (**contraste `13.4:1` WCAG 2.2 AAA**) |
| `--border-focus` | `#ffffff` | Foco e bordas críticas |

---

## 2. Cores de Marca, Ação e Status

### 2.1. Paleta Lamed (Tokens de Marca)
| Token CSS | Hex | Papel |
| :--- | :--- | :--- |
| `--color-principal` / `--main-color` | `#f8941b` | Laranja Âmbar principal (CTAs, destaques, identidade) |
| `--color-paleta-5` / `--link-color-footer` | `#fa761f` | Laranja vibrante para links em fundo escuro |
| `--color-paleta-1` | `#a12e05` | Terracota / Âmbar queimado |
| `--color-paleta-2` | `#ab1805` | Vermelho tijolo |
| `--color-destaque` / `--highlight-color` | `#940312` | Vermelho Vinho (ênfase teológica, badges, gradientes) |
| Tailwind Orange (muito usado nos componentes) | `#ea580c` / `#c2410c` / `#fff7ed` / `#fed7aa` | Botões, hover states e cards de destaque |

### 2.2. Cores Semânticas de UI e Status
| Categoria | Light | Dark | High Contrast |
| :--- | :--- | :--- | :--- |
| **Primary UI (`--color-primary`)** | `#1e6ef4` (hover `#1557c0`) | `#3b82f6` (hover `#2563eb`) | `#facc15` (hover `#eab308`) |
| **Success (`--status-success`)** | `#10b981` (bg `#ecfdf5`) | `#34d399` | `#4ade80` |
| **Warning (`--status-warning`)** | `#f59e0b` (bg `#fffbeb`) | `#fbbf24` | `#facc15` |
| **Danger (`--status-danger`)** | `#ef4444` (bg `#fef2f2`) | `#f87171` | `#f87171` |
| **Info (`--status-info`)** | `#0284c7` (bg `#f0f9ff`) | `#38bdf8` | `#38bdf8` |

---

## 3. Tipografia e Pesos

### 3.1. Famílias Tipográficas
- **Fonte Principal (Editorial e Corpo):** `"caecilia", Georgia, serif` (carregada via Adobe Typekit `https://use.typekit.net/wub6ikz.css` com `<link rel="preconnect">`).
- **Fonte Monospace (Código/Referências Técnicas):** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace`.

### 3.2. Pesos Carregados e Utilização Oficial (v2)
O kit Typekit da fonte **Caecilia** disponibiliza **4 pesos** oficiais (em estilos `normal` e `italic`):

| Peso | Nome | Uso Canônico na Plataforma |
| :--- | :--- | :--- |
| **`300`** | Light / Light Italic | Subtítulos leves e citações bíblicas |
| **`400`** | Regular / Regular Italic | Corpo de texto base (`1rem`, `line-height: 1.6`, largura `45ch–68ch`), parágrafos de artigos e descrições |
| **`700`** | **Bold / Bold Italic** | Títulos `H3` (`clamp(1.125rem, 1.8vw, 1.4rem)`), cards, botões e destaques |
| **`800`** | **ExtraBold / Heavy** | Títulos principais `Hero` (`clamp(2rem, 4.2vw, 3.5rem)`), `H2` (`clamp(1.5rem, 3vw, 2.35rem)`) e chamadas numéricas (`tabular-nums`) |

### 3.3. Escala Fluida, Target Size e Espaçamento
- **Sem `font-size` fixo em `px`:** escala fluida baseada em `clamp(...)` e `rem`, com `font-variant-numeric: tabular-nums` obrigatório em datas, contadores, ranking e números de lição.
- **Target Size (WCAG 2.5.8):** mínimo de `2.75rem × 2.75rem` (`44px × 44px`); botão circular do `<lmd-notched-card>` em `--notched-btn-size: 3rem` (`48px`).
- **Focus Not Obscured (WCAG 2.4.11):** `scroll-margin-top: 5.5rem` nos alvos focáveis e âncoras.

---

## 4. Forma, Elevação, Glassmorphism e Z-Index

### 4.1. Raios de Borda (`border-radius`)
A linguagem visual do Lamed privilegia **cantos generosamente arredondados e pílulas**:
- **Pílulas e Botões (`pill`):** `9999px`, `50px`, `25px` (muito usado em botões e tags).
- **Cards e Containers:** `24px` (`1.5rem`), `20px`, `16px` (`1rem`), `14px`, `12px`.
- **Inputs e Elementos Internos:** `8px` (`0.5rem`), `10px`, `4px`.
- **Avatares / Ícones circulares:** `50%`.

### 4.2. Sombras e Profundidade
- **Elevação sutil (cards):** `0 2px 8px #0000001a` / `0 4px 12px #00000014`
- **Elevação média (hover/botões):** `0 4px 12px #0000001a` / `0 6px 16px #00000026`
- **Elevação alta (modais/destaques):** `0 5px 15px #00000047` / `0 10px 32px #2c1e100f` (sombra quente baseada no marrom `#2c1e10`).

### 4.3. Glassmorphism (`--glass-*`)
- **Light:** `background: rgba(255, 255, 255, .82)`, `border: rgba(226, 232, 240, .8)`, `backdrop-filter: blur(12px) saturate(160%)`.
- **Dark:** `background: rgba(15, 23, 42, .82)`, `border: rgba(255, 255, 255, .08)`, `backdrop-filter: blur(12px) saturate(180%)`.
- **High Contrast / Forced Colors:** `backdrop-filter: none` (desativado para legibilidade máxima).

### 4.4. Escala de Z-Index
`--z-base: 0` → `--z-elevated: 10` → `--z-sticky: 100` → `--z-drawer: 200` → `--z-backdrop: 300` → `--z-modal: 400` → `--z-popover: 500` → `--z-tooltip: 600` → `--z-toast: 1000`.

### 4.5. Acessibilidade, Responsividade e Movimento
- Suporte nativo a `@media (prefers-reduced-motion: reduce)`, `@media (prefers-reduced-transparency: reduce)`, `@media (prefers-contrast: more)` e `@media (forced-colors: active)`.
- Viewports dinâmicas (`100dvh`/`100svh`, `viewport-fit=cover`, `env(safe-area-inset-*)`) e Container Queries (`@container`) para cards e tabelas responsivas.
