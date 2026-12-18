# Spec de Design v2 (Blindada) — Novo Home Lamed (`lamed148.com.br`)

- **Data:** 2026-12-09 (v2 — blindada pós `/impeccable`, `/plan-criticize` e Teste Goldfish)
- **Escopo:** Redesenho completo da rota `/` (`HomeComponent` + 5 subcomponentes em `sections/` + integração full-bleed no `AppShellComponent`)
- **Público-alvo:** Equilíbrio 50/50 entre **professores/líderes da Escola Sabatina Teen** (preparo rápido de aula) e **adolescentes/jovens** descobrindo o Lamed via YouTube/Instagram
- **Arquitetura escolhida:** **Alternativa C (Robusta / Produção Blindada)** — 5 subcomponentes focados + `HomeFormatters` + SSR HTTP Transfer Cache (`provideClientHydration` já ativo em `app.config.ts`) + `fetchpriority="high"` na imagem LCP do Hero
- **Referência visual aprovada:** Variante D (chassi vinho full-viewport com cabeçalho unificado e duas peças encaixadas por degrau diagonal paralelo) + **Abordagem 1 (Ritmo Editorial Variado)** abaixo da dobra

---

## 1. Direção Estética & Guardrails `/impeccable`

- **Estratégia de Cor (Committed — Preservação de Identidade Lamed):**
  - **Vinho Lamed (`--lamed-wine-800` `#7a020f` | Dark `#54010a` | AAA `#000000`):** carrega ~40% da presença visual (chassi full-viewport da Primeira Dobra + faixa full-bleed dos Vídeos `@Lamed148`).
  - **Superfícies de Leitura (`--bg-canvas` `#fffaf2` / `--bg-surface` `#ffffff` / `--bg-surface-warm` `#fff7ed`):** sustentam o conteúdo editorial com alto respiro.
  - **Âmbar (`--brand-action` `#f8941b`):** ação principal de destaque (CTA do Kit da Semana, Apoie e contadores sobre vinho).
  - **Marrom Terra (`--lamed-earth-900` `#2c1e10`):** **estritamente restrito a tipografia de alto contraste e micro-detalhes** — proibido como fundo de blocos/faixas grandes.
- **Contraste (WCAG 2.2 AA/AAA + APCA):**
  - Corpo `≥ 4.5:1` (`Lc ≥ 75`); texto grande/controles `≥ 3:1` (`Lc ≥ 60`).
  - Sobre o chassi vinho (`#7a020f`), usar exclusivamente `#fffaf2` (`100%` títulos, `88%` texto secundário — zero cinza lavado).
  - Suporte integral aos 3 temas em `frontend/src/styles/tokens.css` (`light`, `dark`, `high-contrast`) + `forced-colors: active`.

| Guardrail `/impeccable` | Regra Aplicada |
| :--- | :--- |
| **`no-image-hover` (Hard Ban)** | **Proibido** `scale`/`rotate`/`translate` em `<img>` no hover (`group-hover:scale-*` banido). Feedback de hover nos cards usa apenas borda/anel âmbar (`hover:ring-2 hover:ring-[var(--brand-action)]`). |
| **`ban-eyebrow-on-every-section`** | Apenas **1 kicker deliberado** (`Acervo Lamed`) na aba da Peça 2. Seções abaixo da dobra usam `<h2>` direto + hairline, sem kickers ALL-CAPS repetitivos. |
| **`ban-numbered-section-markers`** | Sem prefixos decorativos `01`/`02`/`03` em listas não sequenciais (Vídeos usam badge `Short`/`Episódio` + data). |
| **`ban-codex-ghost-card`** | Nunca combinar `border: 1px solid` + `box-shadow` difuso (`≥ 16px`) no mesmo card. Cards usam apenas `1px` hairline. |
| **`ban-codex-over-round`** | Cards abaixo da dobra limitados a `16px` (`rounded-2xl`). Raios de `22px` restritos às abas folder-tab da Primeira Dobra. |
| **Tipografia (`typeset`)** | `caecilia` em múltiplos pesos; `clamp()` max `≤ 3.4rem`; `letter-spacing` floor `≥ -0.02em`; `text-wrap: balance` em `h1–h3`; `text-wrap: pretty` e `max-width: 65ch` em prosa. |
| **Motion seguro** | Easing exponencial `cubic-bezier(0.22, 1, 0.36, 1)`, zero bounce, zero reveal invisível por padrão; `@media (prefers-reduced-motion: reduce)` paralisa o selo circular e reduz transições a `0.01ms`. |

---

## 2. Arquitetura de Componentes (Alternativa C — Modular & Blindada)

```text
frontend/src/app/features/home/
├── home.component.ts                     # Orquestrador: HomeService.getSummary(), SEO/JSON-LD, lmd-state-view
├── home.component.spec.ts                # Testes unitários da página completa (estados, fallbacks, SEO, a11y)
├── home.routes.ts                        # Rota '' -> HomeComponent
├── home-formatters.utils.ts              # Helpers puros: bundleBadgeLabel, bundleResourceLabels, formatDate, articlePrimaryTag, resolveBundleCoverUrl
└── sections/
    ├── home-hero.component.ts            # Faixa 1: Chassi vinho 100dvh + Header unificado + Slogan/Kit Cover + 3 cards (Artigos, Vídeos, Abraços)
    ├── home-weekly-kit.component.ts      # Faixa 2: Kit da Semana (split 6/6 com vídeo facade, recursos, CTA âmbar e .ZIP)
    ├── home-articles.component.ts        # Faixa 3: Últimos Artigos (revista 1 destaque + 2 pautados; 12 cols se só 1 item)
    ├── home-videos.component.ts          # Faixa 4: Vídeos @Lamed148 (faixa vinho full-bleed 7/5; 12 cols se só 1 item)
    └── home-community-apoie.component.ts # Faixas 5 & 6: Mapa de Abraços (4 KPIs hairline) + Apoie & Equipe (5 avatares)
```

- **Integração `AppShellComponent` (`app-shell.component.ts`) & `ThemeSwitcherComponent`:**
  - Na rota `/` (`isHomeRoute() === true`), oculta `<header class="lmd-navbar">` e renderiza `<main>` full-bleed (`w-full flex-1`). Nas demais rotas, mantém o comportamento padrão intacto (também adotando `[iconOnly]="true"` no header desktop se desejado).
  - `ThemeSwitcherComponent` ganha `iconOnly = input<boolean>(false)` para renderizar um único botão circular de ícone (`44×44px`, ciclo `light → dark → high-contrast`) sem duplicar lógica de tema/storage.

---

## 3. Especificação das 6 Faixas (Desduplicadas pós-Goldfish)

### Faixa 1 — Primeira Dobra: Chassi Vinho Full-Viewport (`home-hero.component.ts`)
- **Container:** `min-h-[100dvh] w-full bg-[var(--chassis-bg)]` (`#7a020f`), espaçamento vertical calibrado para caber confortavelmente em notebooks `1366×768` (`lg:py-4`, `xl:py-6`) sem cortar os 3 cards da Peça 2.
- **Cabeçalho Unificado (`<header>`):**
  - Esquerda: aba folder-tab (`rounded-tl-[22px]`) com `/assets/brand/lamed-logo.png` + `Lamed` + ponte SVG diagonal (`54×54`).
  - Centro (`lg+`): `LAMED_NAV_LINKS` em **alta visibilidade** sobre o vinho (`text-sm font-extrabold text-[#fffaf2]` a 100% de opacidade, área clicável generosa `min-h-[40px] px-3 rounded-full`, hover com fundo translúcido `bg-white/15 text-[#fbbf24]` e destaque ativo forte em âmbar).
  - Direita: `<lmd-theme-switcher [iconOnly]="true" />` — **botão circular único com ícone** (`44×44px`, alternando Sol / Lua / Alto Contraste com `aria-label` e `title` claros, substituindo os 3 botões de texto no header; no drawer mobile permanece o seletor completo com rótulos), pill CTA clara **`Apoie`** (`/apoie`, com círculo vinho 9-dots) e botão menu mobile (`≥ 44×44px`) abrindo `<lmd-drawer>`.
- **Peça 1 (Hero — Slogan + Capa do Kit em Destaque):**
  - Esquerda (`6 cols`):
    - `<h1>` (slogan oficial): **"Onde você estuda a Bíblia de um jeito diferenciado"**
    - Subtítulo concreto (clareza em 5 segundos): *"Estudos bíblicos gratuitos, kits semanais para Escola Sabatina Teen, artigos exegéticos e vídeos para jovens e professores."*
    - CTA principal vinho: **`Acessar Kit da Semana`** + círculo 9-dots separado → `['/bundle', latestBundle.id]` (fallback `/materiais-extras`).
    - **Selo circular giratório** (relevante e chamativo, clicável para o Kit, `prefers-reduced-motion` respeitado): **`100% GRATUITO • KIT NOVO TODA SEMANA • LAMED •`** com ícone de seta central.
  - Direita (`6 cols`, avança `-mb-[54px]` sobre o degrau inferior em `lg+`):
    - **Capa visual da Lição em Destaque da Semana** (inspirada na seção *Guia de Estudos — Lição em Destaque da Semana* em produção): link direto para o Kit contendo imagem `fetchpriority="high"` (`latestBundle.thumbnail_url` → fallback `https://i.ytimg.com/vi/${video_id}/hqdefault.jpg` → fallback `/assets/brand/Fundo_Lamed.png`), gradiente inferior vinho sutil e legenda editorial:
      - Etiqueta: **`Lição em Destaque da Semana`**
      - Título do bundle (ou fallback *"Acompanhe o conteúdo da lição bíblica atual, com materiais completos de apoio e exposição temática."*)
- **Canal Diagonal Paralelo (`lg+`):**
  - Extensão direita do Hero (`68px`, ponte SVG `56×68`) encaixada sobre a aba esquerda da Peça 2 (`width: calc(33% - 9px)`, `-mt-[54px]`, ponte SVG paralela `56×68`), canal vinho uniforme de `~14px`. Em `< 1024px`, empilhamento vertical limpo com `gap-4`.
- **Peça 2 (Faixa Encaixada — 3 Portais Sem Repetição):**
  - Esquerda (`4 cols`): único pill kicker da página (`Acervo Lamed`), `<h2>` em 2 linhas (*"Estude a Bíblia. Sem complicação."*), subtítulo curto e botão contornado (`Explorar Materiais` + círculo 9-dots → `/materiais-extras`).
  - Direita (`8 cols`): **3 cards proporcionais** (`aspect-[6/5]` desktop, `aspect-[4/3]` mobile, sem zoom na `<img>` no hover):
    1. **`Artigos`** → `/artigos` · contador tabular `stats.total_articles`
    2. **`Vídeos`** → `/videos` · contador tabular `stats.total_videos`
    3. **`Abraços`** → `/abracos` · contador tabular `abracos_kpis.total_hugs`

### Faixa 2 — Kit / Estudo da Semana (`home-weekly-kit.component.ts`)
- Card claro sobre `--bg-canvas` (`max-w-6xl`, `rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]`).
- Split `6/6`:
  - Esquerda: badge da lição (`Lição X · Yº Trim AAAA`), `<h2>` com título do bundle, descrição (`reading-measure`), chips de recursos (`PDF`, `Slides`, `Infográfico`, `Guia`, `Áudio`), CTA âmbar (`Abrir Kit Completo →`) e botão secundário `Baixar Tudo (.ZIP)` (quando `zip_url` existir).
  - Direita: `<lmd-video-facade>` interativo (se `video_id`, evitando duplicação com a imagem estática do Hero!) ou `thumbnail_url` / fallback + autor e data.
- **Fallback (`latest_bundle === null`):** convite limpo *"Próximo kit em preparação"* → `/materiais-extras`.

### Faixa 3 — Últimos Artigos (`home-articles.component.ts`)
- Sobre `--bg-canvas` (`max-w-6xl`). Cabeçalho `<h2>Últimos Artigos</h2>` + link `Ver todos os X artigos →` (`/artigos`).
- Layout revista assimétrico (`lg:grid-cols-12`):
  - Esquerda (`6 cols`, ou `12 cols` se houver apenas 1 artigo): **1º artigo em destaque** (tag primária, data, tempo de leitura opcional, `<h3>` grande, resumo completo, autor e `Ler artigo →`).
  - Direita (`6 cols`, `divide-y`, renderizada apenas se houver 2+ artigos): **2º e 3º artigos** em lista pautada limpa.
  - Links apontam para `/article/:slugOrId`.

### Faixa 4 — Vídeos & Shorts `@Lamed148` (`home-videos.component.ts`)
- **Faixa Vinho full-bleed** (`bg-[var(--lamed-wine-800)]`, Dark `#54010a`, AAA `#000`), texto `#fffaf2`.
- Container `max-w-6xl`: `<h2>Vídeos & Shorts @Lamed148</h2>` + link `Explorar vídeos →` (`/videos`).
- Grid `lg:grid-cols-12`:
  - Esquerda (`7 cols`, ou `12 cols` se houver apenas 1 vídeo): **1º vídeo principal** (`<lmd-video-facade>`, playlist/formato e título).
  - Direita (`5 cols`, `divide-y divide-white/15`, apenas se houver 2+ vídeos): **2º e 3º vídeos** com badge `Short`/`Episódio`, título e data.

### Faixa 5 — Mapa de Abraços / Bases Teen (`home-community-apoie.component.ts`)
- Sobre `--bg-canvas` (`max-w-6xl`): cabeçalho `<h2>Mapa de Abraços</h2>` + CTA vinho (`Abrir Mapa de Abraços →`, `/abracos`).
- `<dl>` com **4 indicadores tabulares** (`tabular-nums`) separados por hairlines verticais (`divide-x`): `Abraços enviados`, `Bases Teen`, `Estados (UF)` (`X / 27`) e `Países`.
- Se `abracos_kpis` vier nulo/indefinido: fallback *"Indicadores em atualização"* mantendo o CTA.

### Faixa 6 — Apoie o Ministério + Quem Faz o Lamed (`home-community-apoie.component.ts`)
- Bloco acolhedor `rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]` (`max-w-6xl`).
- Grid `lg:grid-cols-12`:
  - Esquerda (`7 cols`): `<h2>Apoie o Lamed</h2>`, transparência (`55%` produção / `45%` operação; zero chave PIX exposta), CTAs `Apoiar o Lamed` (âmbar → `/apoie`) e `Conhecer o Projeto` (contornado → `/sobre`).
  - Direita (`5 cols`): **5 avatares reais da equipe** (`/assets/team/*.jpg`, `loading="lazy"`) com nome e função.

---

## 4. Estratégia Mobile-First & Responsividade Cross-Device (`/mobile-design` + `responsive-web-design.md`)

- **Viewport & Safe Areas:** `min-h-[100dvh]` (nunca `100vh` fixo), `env(safe-area-inset-top/bottom)` no chassi e no drawer mobile, `viewport-fit=cover` já ativo em `index.html`.
- **Ergonomia Touch & Fitts' Law:**
  - Todos os alvos interativos `≥ 44×44px` (`48px` nos CTAs primários mobile) com espaçamento mínimo `≥ 8px` (`gap-2` / `gap-3`).
  - Zero interações exclusivas de hover: setas e indicadores visíveis por padrão em `@media (pointer: coarse)`; feedback de toque via `active:opacity-85` (mantendo `<img>` estática — sem `scale` em imagens).
  - CTAs primários (`Acessar Kit da Semana`, `Abrir Kit Completo`, `Pedir um Abraço`, `Apoiar o Lamed`) expandem para `w-full min-h-[48px]` em `< 640px` (alcance confortável do polegar em uso com uma mão).
- **Adaptação por Breakpoint (`360px` → `768px` → `1024px` → `1366px+`):**
  - **Header `< 640px`:** aba folder-tab compacta (`48px`) + apenas 2 alvos à direita com `gap-2` (ícone único do tema `44×44px` + botão menu `44×44px`). Pill `Apoie` vai em largura total dentro do `<lmd-drawer>` (zona do polegar); em `sm+` (`≥ 640px`), o pill `Apoie` volta ao topo direito.
  - **Hero `< 640px`:** bolinha 9-dots redundante e selo circular giratório ocultos para economizar altura vertical e GPU/bateria em celulares de entrada; CTA principal em `w-full`; capa da Lição em Destaque em `aspect-[16/10]` logo abaixo.
  - **Peça 2 (3 Portais) `< 640px`:** em vez de 3 quadrados gigantes (900px de scroll) ou carrossel escondido, renderiza **3 faixas horizontais compactas** (`min-h-[84px]`, todos os 3 portais visíveis sem gesto oculto, título à esquerda + contador âmbar à direita), virando os **3 cards quadrados (`grid-cols-3`)** em `sm+`.
  - **Degrau Diagonal:** ativo apenas em `lg+` (`≥ 1024px`); em `< 1024px` (phones e tablets portrait), Peça 1 e Peça 2 empilham com `gap-3.5` e cantos arredondados padrão.
  - **Mapa de Abraços `< 640px`:** grade `2×2` limpa (`grid-cols-2 gap-4`) sem `divide-x` quebrando na segunda linha; `divide-x` entra apenas em `sm:grid-cols-4`.
  - **Container Queries (`@container`):** wrappers de `HomeWeeklyKitComponent` e `HomeCommunityApoieComponent` usam `container-type: inline-size` para adaptação suave em tablets/split-view (`768px–1024px`).

---

## 5. Resiliência, SSR & Casos de Borda Blindados

- **SSR sem flash de skeleton:** `provideClientHydration(withEventReplay())` já ativo em `app.config.ts` habilita HTTP Transfer Cache para `GET /api/home/summary` no Angular 19.
- **LCP otimizado:** imagem da capa do Kit na Faixa 1 recebe `fetchpriority="high"` e `decoding="async"`; demais imagens abaixo da dobra usam `loading="lazy"`; vídeos do YouTube usam `<lmd-video-facade>` (0 KB de iframe no load inicial).
- **Renderização não-bloqueante:** Faixa 1 renderiza em `0ms` com fallbacks estáveis; Faixas 2–6 ficam em `<lmd-state-view>` (skeleton, alerta `role="alert"` com retry, fallbacks parciais).
- **Invariantes:** `formatDate()` preserva string bruta em ISO inválido; `bundleResourceLabels()` cai em `type.toUpperCase()`; `min-w-0` e `overflow-wrap: break-word` previnem overflow em telas `320px`.
- **SEO & JSON-LD:** `SeoService.update()` preservado (`Organization @Lamed148` + `WebSite` com `SearchAction`).

---

## 6. Rollback & Verificação

- **Rollback:** 100% isolado em `frontend/src/app/features/home/` e `app-shell.component.ts`, sem mudança de contrato de API ou schema — reversível com `git revert`.
- **Verificação:** `npm --prefix frontend run typecheck`, `npm --prefix frontend run test` (Vitest cobrindo todas as 6 faixas, estados e SEO), `npm --prefix frontend run lint` (ESLint + a11y) e inspeção visual em `375px`, `768px`, `1280px` e `1440px` nos 3 temas.
