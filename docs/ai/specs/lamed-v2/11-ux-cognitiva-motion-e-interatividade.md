# Subspec 11 — UX Cognitiva, Comportamental, Motion Design e Interatividade

> **Escopo:** Toda a experiência pública e `/admin` do Lamed v2  
> **Fundamentação:** [ux-cognicao-comportamental.md](../../../../.agents/rules/ux-cognicao-comportamental.md), `/ux-reviewer` (Fogg B=MAP, Funil CREATE, Leis de UX, Nielsen, Anti-Dark Patterns) e `/animacao` (Competitive Fan-Out de Motion, `deltaTime`, `prefers-reduced-motion`).

---

## 1. Arquitetura Cognitiva & Comportamental (Sistema 1 vs. Sistema 2)

### 1.1. Fluxos Sistema 1 (Intuitivos, Zero Atrito)
As 4 jornadas mais frequentes rodam sem login, sem popups bloqueantes e em no máximo **2 toques**:
1. **Professor baixando o Kit da Semana:** Home ou `/materiais-extras` → 1 clique em `Baixar Tudo (.ZIP)` (CDN direta).
2. **Jovem vindo do Instagram/TikTok (`/siga-nos`):** Card do Bundle da Semana no topo → 1 toque para vídeo ou PDF.
3. **Leitura Contínua com Gaveta Bíblica (`/article/:id`):** Clique no versículo → `<lmd-bible-drawer>` abre lateralmente preservando exatamente a posição de scroll do artigo.
4. **Descoberta da Base no Ranking (`/abracos`):** Clique direto no estado no Mapa SVG ou busca instantânea por nome/cidade.

### 1.2. Fricção Protetiva (Sistema 2 apenas em Ações Irreversíveis)
- **Proibido** `confirm("Tem certeza?")` ou botões genéricos `OK / Cancelar`.
- No `/admin`, exclusões permanentes (Artigo, Bundle, arquivo órfão no Storage) e **Merge de Bases Teen** exibem modal com **declaração explícita de impacto** (ex.: `[Mesclar 8 abraços de "Base A" em "Base B"]`, `[Excluir Permanentemente "Título do Artigo"]`).

### 1.3. Leis de UX & Recuperação Guiada em Formulários
- **Hick:** Máximo de 3 a 5 opções primárias visíveis por bloco; filtros avançados usam *progressive disclosure*.
- **Fitts:** Alvos de toque $\ge 48\times 48\text{ px}$ (`3rem`) nas ações principais (entalhe circular, `<lmd-back-to-top>`, CTAs de `/siga-nos`, controles de modal) posicionados ergonomicamente na *thumb zone* em mobile.
- **Miller:** Agrupamento em blocos de 3–5 itens (3 artigos na Home, 4 pilares editoriais, 5 integrantes da equipe).
- **Recuperação Guiada no Submit Inválido (`/contato`, `/abracos`, `/admin`):**
  1. Campos obrigatórios marcados com `*` explícito; validação inline no `blur`.
  2. Em submit inválido: borda + ícone de erro + `aria-invalid="true"` + *shake* horizontal sutil (`transform: translateX`, desativado em `prefers-reduced-motion`).
  3. Toast explícito (`<lmd-toast-region>`) nomeando o campo pendente/inválido.
  4. `scrollIntoView` + `focus()` automático no primeiro campo com erro.

### 1.4. Integridade Ética (Zero Dark Patterns) & Efeito Pico-Fim
- **Zero Dark Patterns:** Sem *confirmshaming* em `/apoie` (nunca *"Não quero ajudar o evangelho"*), sem contadores falsos de urgência, sem cookies intrusivos.
- **Efeito Pico-Fim:**
  - Fim de artigo (`>= 95%` de leitura): fechamento acolhedor com ponte natural (`lesson_key`) para a aula em vídeo e slides da mesma semana + barra de compartilhamento.
  - Fechamento de `/contato` (especialmente *Pedido de oração*): mensagem calorosa confirmando sigilo, registro e prazo real de até 48h úteis.

---

## 2. Competitive Fan-Out de Motion (`/animacao`)

| Perspectiva | Impacto Visual | Impacto no Bundle | Uso no Lamed v2 | Decisão |
| :--- | :--- | :---: | :--- | :---: |
| **CSS Nativo + WAAPI + `IntersectionObserver`** | Limpo, tátil, fluido (60–120fps) | **0 KB** | **Base universal do sistema** (cards, botões, drawers, progresso de leitura, mapa SVG) | **Adotada (Core)** |
| **GSAP / ScrollTrigger (Lazy-loaded)** | Coreografia editorial de scroll | ~30 KB (só `/sobre`) | Opcional/futuro apenas para a Linha do Tempo de `/sobre` se desejado | **Opcional (Lazy)** |
| **Three.js / WebGL** | 3D imersivo | 200+ KB | Sem ganho funcional para leitura/estudo; penaliza celulares modestos | **Descartada** |

---

## 3. Coreografia de Micro-Interações & Invariantes de Motion

### 3.1. Curvas, Tempos e Propriedades Permitidas
- **Curva Padrão (Apple Fluid):** `cubic-bezier(0.22, 1, 0.36, 1)` (sem `linear` mecânico, exceto barra de progresso atrelada ao scroll).
- **Tempos:** Micro-interações de toque/hover `150ms–200ms`; abertura de modais/drawers `240ms–320ms`; reveal de seções `360ms–420ms` com stagger `<= 45ms` (máximo `< 300ms` total).
- **Compositor-Only:** Animar exclusivamente `transform` e `opacity` (zero animação de `width`, `height`, `top`, `left` ou `box-shadow` pesado).
- **Elapsed-Time (`deltaTime`):** Qualquer animação baseada em `requestAnimationFrame` (ex.: contadores animados opcionais) deve obrigatoriamente usar `deltaTime` (independente de 60Hz vs 120Hz ProMotion).

### 3.2. Mapa de Interações por Componente
| Componente / Área | Interação | Regra de Segurança / A11y |
| :--- | :--- | :--- |
| **`<lmd-notched-card>`** | Hover (`@media (hover: hover)`): card sobe `translateY(-4px)` e botão circular do entalhe escala `1.06` com leve giro na seta (`8deg`). | Inativo em touch puro; foco de teclado exibe anel nítido. |
| **`<lmd-pill-button>`** | Feedback imediato no `pointerdown` (`scale(0.98)`), transição suave para estado `loading` preservando largura (zero CLS). | `aria-busy="true"` durante ação assíncrona. |
| **Barra de Progresso (`/article/:id`)** | `transform: scaleX(progress)` com `transform-origin: left` no topo da viewport. | Apenas GPU, zero reflow. |
| **Mapa do Brasil (`/abracos`)** | Hover/Foco na UF destaca preenchimento e eleva sutilmente; clique filtra o ranking com transição suave da lista. | 100% navegável via `Tab` + `Enter`/`Space`. |
| **`<lmd-back-to-top>`** | Surge com `opacity + translateY` quando sentinela sai da viewport (`IntersectionObserver`). | Scroll instantâneo sob `prefers-reduced-motion: reduce`. |
| **Overlays (`<lmd-modal>`, `<lmd-drawer>`)** | Entrada via `@starting-style` + fallback CSS (`opacity` + `translate`). | Zero movimento sob `prefers-reduced-motion: reduce`. |

### 3.3. Acessibilidade Vestibular Obrigatória
- Sob `@media (prefers-reduced-motion: reduce)`: todas as animações de deslocamento (*translate*, *shake*, *stagger*, scroll suave) são desativadas ou reduzidas a transição instantânea de opacidade (`0.01ms`).

---

## 4. Telemetria Comportamental (GA4 — Sem PII)

Eventos estruturados para medir eficácia de UX (TSR / TTR) sem coletar dados pessoais:
- `bundle_zip_download` (`lesson_key`), `bundle_resource_open` (`type`), `article_read_complete` (`article_id`, `pillar`), `bible_drawer_open` (`book`), `video_modal_play` (`video_id`, `is_short`), `abracos_uf_filter` (`uf`), `form_validation_error` (`form_name`, `field_name`).
