# Design System (`design.md`) — Lamed (`lamed148.com.br`)

> Especificação técnica de UI extraída diretamente dos estilos compilados (`index.html`, `styles-LOTHGOLI.css`, chunks Angular e Adobe Typekit `wub6ikz.css`) da aplicação em produção.

---

## 1. Arquitetura de Temas e Superfícies

O sistema visual combina uma **camada semântica de UI** (Light, Dark, High-Contrast e `forced-colors`) com uma **camada de identidade editorial Lamed** (tons quentes de pergaminho, âmbar e vinho).

### 1.1. Tema Claro (Padrão)
| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `body background` / `--dark-text-headings` | `#fffaf2` | Canvas principal editorial (Creme Pergaminho) |
| `--surface-canvas` | `#f8fafc` | Canvas neutro de componentes UI |
| `--surface-card` | `#ffffff` | Superfície de cards e modais |
| `--surface-subtle` | `#f1f5f9` | Fundos sutis, badges e áreas secundárias |
| `--surface-overlay` | `rgba(15, 23, 42, .4)` | Backdrop de modais e drawers |
| `--text-color` | `#4a4a4a` | Texto corrido padrão da marca |
| `--text-color-headings` | `#333333` | Títulos e subtítulos editoriais |
| `--text-primary` | `#0f172a` | Texto de alto contraste em UI |
| `--text-secondary` | `#475569` | Texto secundário / metadados |
| `--text-muted` | `#64748b` | Legendas, timestamps e placeholders |
| `--border-default` | `#e2e8f0` | Bordas padrão de cards e inputs |
| `--border-subtle` | `rgba(0, 0, 0, .06)` | Divisórias sutis (*hairline borders*) |
| `--border-strong` | `#cbd5e1` | Bordas enfatizadas |

### 1.2. Tema Escuro (`prefers-color-scheme: dark`, `[data-theme="dark"]`, `.theme-dark`)
| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `--dark-bg` / `--footer-bg-color` | `#2c1e10` | Fundo escuro editorial (Marrom Terra) e rodapé |
| `--dark-surface` | `#41301f` | Superfícies elevadas no modo escuro editorial |
| `--dark-text` | `#e8d9c7` | Texto corrido claro quente |
| `--dark-text-headings` | `#fffaf2` | Títulos no modo escuro editorial |
| `--dark-main-color` | `#f8941b` | Primária mantida no dark mode |
| `--dark-highlight-color` | `#fa8a94` | Destaque suavizado para legibilidade no escuro |
| `--surface-canvas` | `#0f172a` | Canvas UI escuro (Slate 900) |
| `--surface-card` | `#1e293b` | Cards UI escuros (Slate 800) |
| `--surface-subtle` | `#334155` | Elementos sutis escuros (Slate 700) |
| `--text-primary` | `#f8fafc` | Texto primário UI escuro |
| `--text-secondary` | `#94a3b8` | Texto secundário UI escuro |

### 1.3. Alto Contraste (`prefers-contrast: more`, `[data-theme="high-contrast"]`, `.theme-high-contrast`)
| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `--surface-canvas` | `#000000` | Fundo preto absoluto |
| `--surface-card` | `#090d16` | Superfície de cards |
| `--text-primary` | `#ffffff` | Texto branco puro |
| `--text-secondary` | `#facc15` | Amarelo de alto contraste |
| `--color-primary` / `--border-default` | `#facc15` | Ações e bordas em amarelo vivo |
| `--border-strong` / `--border-focus` | `#ffffff` | Foco e bordas críticas |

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
- **Fonte Principal (Editorial e Corpo):** `"caecilia", sans-serif` (carregada via Adobe Typekit `https://use.typekit.net/wub6ikz.css`), com fallback para system UI (`-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif`).
- **Fonte Monospace (Código/Referências Técnicas):** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace`.

### 3.2. Pesos Carregados e Utilização Real
O kit Typekit da fonte **Caecilia** disponibiliza **4 pesos** (em estilos `normal` e `italic`):

| Peso | Nome | Frequência / Uso Observado na Aplicação |
| :--- | :--- | :--- |
| **`300`** | Light / Light Italic | Carregado no Typekit para subtítulos leves e citações |
| **`400`** | Regular / Regular Italic | Corpo de texto base (`16px`, `line-height: 1.6`), parágrafos de artigos e descrições |
| **`500`** | Medium | Labels de formulário, chips e metadados intermediários |
| **`600`** | SemiBold | Subtítulos de seção, itens de navegação e badges |
| **`700`** | **Bold / Bold Italic** | **Peso mais usado em UI (76 ocorrências)**: títulos de cards, botões, cabeçalhos e destaques |
| **`800`** | **ExtraBold / Heavy** | Títulos principais (*Hero*, H1) e chamadas numéricas/de impacto |
| **`900`** | Black | Ênfases pontuais de display |

### 3.3. Escala de Tamanhos e Espaçamento de Linha
- **Base `body`:** `16px` (`1rem`), `line-height: 1.6`.
- **Tamanhos recorrentes em componentes:** `.75rem` (12px - micro-labels), `.875rem` (14px - metadados/botões), `.95rem` (15.2px - corpo compacto/links), `1rem` (16px - leitura padrão), `1.25rem` (20px - subtítulos), `1.5rem` (24px - títulos de seção).
- **Line-heights recorrentes:** `1` (badges/ícones), `1.2`–`1.25` (headings), `1.5`–`1.6` (UI e corpo), `1.65`–`1.7` (leitura longa de artigos).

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

### 4.5. Acessibilidade e Movimento
- Suporte nativo a `@media (prefers-reduced-motion: reduce)` reduzindo `animation-duration` e `transition-duration` para `0.01ms` e `scroll-behavior: auto`.
- Suporte a `@media (forced-colors: active)` mapeando tokens para `ButtonText`, `Highlight`, `CanvasText` e `Canvas`.
