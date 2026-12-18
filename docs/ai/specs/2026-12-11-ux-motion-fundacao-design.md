# UX Motion — Onda A (Fundação) — Design

- **Data:** 2026-12-11
- **Status:** proposta (aguardando aprovação)
- **Escopo:** frontend Angular 19.2 (SSR, `outputMode: server`) + 1 ajuste de SEO no backend
- **Ondas seguintes (fora desta spec):** B — assinaturas (popover de versículo, mapa, pódio, donut do Apoie, scrollspy do TOC); C — polimento por página e Admin.

## 1. Objetivo

Dar ao site uma camada de motion e micro-interação consistente sem tocar no visual já aprovado. Esta onda cria a fundação (tokens, transições de rota, tema, enter/exit, reveal, count-up), aplica padrões transversais de feedback, corrige 1 lacuna funcional e retira o Guia de Estudos da navegação.

## 2. Princípios e restrições

- **Zero dependência nova.** CSS nativo + View Transitions API (via `withViewTransitions`) + `IntersectionObserver`. Sem GSAP, sem `@angular/animations` (API em descontinuação a partir do v20.2).
- **Personalidade híbrida:** **calmo** em leitura (Artigos, Materiais, Vídeos, institucionais textuais) e **vivo** em comunidade (Home, Abraços, Apoie, Sobre). Mola só em **entradas** e **confirmações**, nunca em saídas.
- **Reduced motion:** o reset global em `frontend/src/styles/tokens.css:300-312` continua sendo a garantia; toda lógica JS (count-up, reveal, tema, view transition) também checa `matchMedia('(prefers-reduced-motion: reduce)')`.
- **SSR-safe:** nada de `window`/`document` fora de `afterNextRender`/`isPlatformBrowser`. HTML do servidor sai com conteúdo **visível**.
- **Progressive enhancement:** sem suporte a View Transitions / `@starting-style` → comportamento atual (troca instantânea).
- **Animar só `transform`/`opacity`/`clip-path`** em código novo.

## 3. Componentes do design

### F1 — Tokens de motion

Em `frontend/src/styles/tokens.css` (bloco novo, fora dos blocos de tema):

```css
:root {
  --dur-fast: 150ms;
  --dur-base: 220ms;
  --dur-slow: 340ms;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-spring: cubic-bezier(0.34, 1.4, 0.64, 1);
  --motion-shift: 6px;
  --motion-ease: var(--ease-out);
  --motion-dur: var(--dur-base);
}
[data-motion='lively'] {
  --motion-shift: 10px;
  --motion-ease: var(--ease-spring);
  --motion-dur: var(--dur-slow);
}
```

- Registro por página: `host: { 'data-motion': 'lively' }` nos componentes de página Home, Abraços, Apoie, Sobre. Demais herdam calmo.
- Confirmações (copiar, enviar) usam `--ease-spring` direto, independentemente da página.
- **Migração:** substituir durações/easings hardcoded já mapeados por tokens — `app-shell.component.ts:63-73` (320ms + cubic-bezier), `modal.component.ts:61` (240ms), `drawer.component.ts:56` (260ms), `notched-card.component.ts:87` (180ms), `accordion.component.ts:38` (200ms). Mapeamento: ≤180ms → `--dur-fast`; 200–260ms → `--dur-base`; ≥300ms → `--dur-slow`. Mudança perceptível ≤ 40ms, aceita.
- **Deduplicação:** keyframe `lmd-shake` (hoje em `contato.component.ts:86` e `abracos-page.component.ts:131`) sobe para `frontend/src/styles.css` como global, com bloco reduced-motion; componentes removem a cópia local.

### F2 — Transições de rota (View Transitions)

`app.config.ts`: `withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated })`.

`onViewTransitionCreated({ transition, from, to })`:
1. Se o **path** de `from` e `to` for igual (mudou só query/fragment) → `transition.skipTransition()`. Cobre filtros, busca, paginação.
2. Se `prefers-reduced-motion` → `skipTransition()`.
3. Senão, define `document.documentElement.dataset.vt` = `leave-home` (from `/` → outra), `enter-home` (outra → `/`) ou `page` (demais); remove o atributo em `transition.finished`.

**Nomes de transição compartilhados** (cada nome existe em **um** elemento por vez — garantido porque `app-shell.component.ts:126` só renderiza a navbar fora da Home):

| Nome | Home (`home-hero.component.ts`) | Demais páginas (`app-shell.component.ts`) |
|---|---|---|
| `lmd-logo` | link do logo na aba-pasta (`:81`) | link do logo na navbar (`:136`) |
| `lmd-nav` | `<nav>` (`:108`) | `<nav>` (`:155`) |
| `lmd-actions` | div de ações (`:124`) | div de ações (`:168`) |
| `lmd-navbar` | — | `<header>` da navbar |

**CSS (global, `styles.css`):**
- `page`: só `::view-transition-old/new(root)` com crossfade `--dur-base`/`--ease-out`. `lmd-navbar`, `lmd-logo`, `lmd-nav`, `lmd-actions` ficam estáticos (mesmo snapshot).
- `leave-home`: root old → `scale(0.98)` + fade-out; root new → `translateY(12px)` → 0 + fade-in; `lmd-navbar` new → fade-in com delay de `--dur-fast` (sem old — a pílula não morfa da aba); `lmd-logo/nav/actions` morfam posição/tamanho (padrão do UA) com `--dur-slow`/`--ease-spring`.
- `enter-home`: inverso (root old sobe e some, root new escala de 0.98 → 1; `lmd-navbar` old → fade-out rápido).
- Mobile: `<nav>` está `hidden` < lg nos dois lados → sem snapshot, só logo e ações morfam. Aceito.
- **Shared element lista → detalhe** (Artigos e Materiais): `view-transition-name: lmd-item-title` aplicado **apenas** ao título do card clicado (signal `morphingId` setado no click, limpo em `transition.finished`) e sempre ao H1 do detalhe. Nome duplicado no mesmo DOM **aborta a transição inteira** — por isso nunca é estático na lista. Navegação por outro caminho (link direto, voltar do browser) → só crossfade.
- Durante a transição o documento não recebe cliques (comportamento da API) → durações de rota limitadas a `--dur-slow` (340ms).

### F3 — Diretiva `lmdReveal`

`frontend/src/app/shared/ui/reveal.directive.ts`, standalone.
- Input opcional `lmdRevealIndex` (number) → `--reveal-i` para stagger (`transition-delay: calc(var(--reveal-i, 0) * 60ms)`, teto 6 itens).
- Em `afterNextRender`: se `IntersectionObserver` não existe ou reduced-motion → não faz nada (conteúdo já visível). Senão adiciona `.lmd-reveal` (opacity 0, `translateY(var(--motion-shift))`) e observa; ao intersectar (`threshold: 0.15`, `rootMargin: '0px 0px -10% 0px'`) adiciona `.is-in` e desconecta. Elementos já no viewport no primeiro frame recebem `.is-in` no mesmo tick (sem flash).
- CSS em `styles.css`: `.lmd-reveal { transition: opacity var(--motion-dur) var(--motion-ease), transform var(--motion-dur) var(--motion-ease); }` + `@media print { .lmd-reveal { opacity: 1; transform: none; } }`.
- **Aplicação nesta onda:** blocos de seção da Home (kit, artigos, vídeos, comunidade) e de Sobre (9 blocos `sobre.component.ts:372-734`). Demais páginas → Onda C.

### F4 — Diretiva `lmdCountUp`

`frontend/src/app/shared/ui/count-up.directive.ts`, standalone, aplicada a um `<span>`.
- Inputs: `lmdCountUp: number | null`, `prefix = ''`, `suffix = ''`.
- Renderiza com `Intl.NumberFormat('pt-BR')`. `null` → mantém o conteúdo atual (ex.: `—`).
- Animação: rAF, 900ms, ease-out cúbico, progresso derivado de `performance.now()` (independente de frame rate), inicia quando visível (IO). Reduced-motion ou sem IO → valor final direto.
- **SSR:** o servidor renderiza o valor final (SEO e no-JS). No browser **só anima** quando (a) o valor chega depois da hidratação (`null` → número, caso dos KPIs vindos da API) ou (b) o elemento estava **fora** do viewport na hidratação e entra depois. Elemento já visível com valor presente na hidratação → fica estático (evita flash final → 0 → final).
- A11y: o texto animado fica em `<span aria-hidden="true">`; um `<span class="sr-only">` irmão contém sempre o valor final formatado (com prefix/suffix) — `aria-label` em span genérico não é anunciado de forma confiável. Classe `tabular-nums`. Mudança de valor posterior anima do valor atual ao novo.
- **Aplicação nesta onda:** KPIs do hero da Home (`home-hero.component.ts:439,464,492`), KPIs da comunidade (`home-community-apoie.component.ts:65-91`), stats do Sobre (`sobre.component.ts:803-806` — trocar strings `'1.400+'` por `{ value: 1400, suffix: '+' }`), percentuais do Apoie (`apoie.component.ts:48,56`).

### F5 — Enter/exit nativos

- **Toast:** `toast.service.ts` ganha estado `leaving` por item; `dismiss` marca `leaving`, remove após `--dur-fast` (150ms via `setTimeout`, constante local). `toast-region.component.ts`: entrada com `@starting-style` (opacity 0, `translateY(8px)`), saída via classe `.is-leaving` (opacity 0, `translateY(4px)`). Reduced-motion → remoção imediata.
- **Entradas de `@if`** (só entrada; saída fica para Angular ≥ 20.2 `animate.leave`): utilitário global `.lmd-enter` com `@starting-style { opacity: 0; transform: translateY(var(--motion-shift)) }`. Aplicar em: botão "Limpar" de `article-list.component.ts:375`, painel de sucesso/erro de `contato.component.ts:209,234`, alerta de erro e sucesso de `abracos-page.component.ts:548,572`, ✓ de país `abracos-page.component.ts:264`.

### F6 — Troca de tema com reveal circular

`theme-switcher.component.ts:118`: envolver `applyTheme(next, true)` em `document.startViewTransition` quando (a) a API existe, (b) não é reduced-motion, (c) `next !== 'high-contrast'` e o tema atual também não é `high-contrast`. Coordenadas do clique → `--vt-x`/`--vt-y` no `<html>`.

CSS global: durante a transição de tema (`[data-vt='theme']`), `::view-transition-new(root)` anima `clip-path: circle(0 at var(--vt-x) var(--vt-y))` → `circle(150vmax …)` em `--dur-slow`/`--ease-out`; `::view-transition-old(root)` sem animação. `data-vt='theme'` setado antes e removido em `finished` — não colide com F2 porque usa o mesmo atributo com valor distinto.

### F7 — Focus e hover

- `*:focus-visible` global já existe (`styles.css:86-89`). Auditar e remover overrides que o anulam (`outline-none`/`focus:outline-none` sem substituto) em: CTAs do hero (`home-hero.component.ts:231-240`), selo (`:257`), capa (`:287`), "Abrir Kit" (`home-weekly-kit.component.ts:66-71`), "Explorar" (`home-videos.component.ts:51-53`), "Ler história" (`sobre.component.ts:553`), canais do Contato (`contato.component.ts:157-168`), botões de Siga-nos (`siga-nos.component.ts:178,196`).
- Hover só em ponteiro fino: trocar `hover:` por variante condicionada a `(hover: hover)` em accordion, tabs, share-bar, select, theme-switcher. Implementação: `tailwind.config.js` `future: { hoverOnlyWhenSupported: true }` (Tailwind 3.4) — uma linha, aplica ao projeto todo.
- **Pré-requisito do item acima:** auditar `group-hover:` / `hover:` que **revelam informação** (não só decoram), ex.: overlay de play `videos-page.component.ts:391`, `video-facade.component.ts:51`. Em touch eles deixam de aparecer no tap; se a informação for necessária, torná-la visível por padrão em `(hover: none)`.

### P — Padrões transversais

- **P1 Refresh não-destrutivo:** classe global `.lmd-refreshing` (`opacity: .55; pointer-events: none; transition: opacity var(--dur-fast)`), + `[attr.aria-busy]`. Aplicar quando há dados e `loading()` é true: `article-list.component.ts:718` (hoje mantém lista sem feedback), grade de `videos-page.component.ts:541-542` e `bundle-list.component.ts` (hoje trocam por skeleton → passar a manter itens). Skeleton fica só para a primeira carga. Referência: padrão existente em `abracos-page.component.ts:435-437`.
- **P2 Feedback de cópia no botão:** `bible-drawer.component.ts:133` — ícone troca para check por 2s com pop `--ease-spring`, `aria-live` "Copiado". Padrão de referência: `share-bar.component.ts:53,64`.
- **P3 Forms:** painéis de sucesso/erro com `.lmd-enter` + foco programático (`tabindex="-1"` + `focus()` em `afterNextRender`) em Contato e Abraços; campos inválidos do form de Abraços recebem `.lmd-field-shake` (hoje definido e não aplicado).
- **P4 Disclosure sem salto:** "Ler história completa" (`sobre.component.ts:551-563`) troca `[hidden]` por wrapper `grid` com `grid-template-rows: 0fr → 1fr` + `inert` quando fechado.
- **P5 Imagens de artigo:** `article-rich-text.component.ts:295-303` passa a emitir `width`/`height` quando o nó tiver dimensões (evitar CLS). **Sem fade-in on load:** com SSR, imagens em cache disparam `load` antes da hidratação e ficariam invisíveis — o fundo `--bg-surface-warm` já serve de placeholder.

### B1 — Links na descrição do kit

`bundle-detail.component.ts:407-413`: hoje usa `splitTextWithBibleReferences`; aplicar `splitTextWithLinks` (`bundle-ui.utils.ts:167-188`) aos segmentos de texto puro resultantes. Renderização: `<a [href]>` **somente** se o protocolo for `http:`/`https:` (validar com `new URL()`), `target="_blank" rel="noopener noreferrer"`, ícone ↗ `aria-hidden`. Qualquer outro esquema → texto puro.

### G — Retirar Guia de Estudos da navegação (soft-hide)

A página **continua existindo** na rota `/guia-de-estudos` (código intacto, reativável), mas deixa de ser descoberta:
- Remover a entrada de `LAMED_NAV_LINKS` (`core/layout/lamed-navigation.constants.ts:19`) → some da navbar, drawer mobile e header da Home.
- Remover o CTA de `abracos-page.component.ts:185-187`.
- Remover "Guia de Estudos" da descrição em `sobre.component.ts:224`.
- Backend SEO: remover `/guia-de-estudos` do sitemap e do `llms.txt` (`backend/app/modules/seo/router.py:24,41,62`) e ajustar `backend/tests/unit/test_wave5a_seo.py:38,55,60` (asserção vira "não contém").
- Ajustar `app-shell.component.spec.ts:54`. Manter `/guia-de-estudos` no smoke E2E (`e2e/smoke.spec.ts:9`) — rota ainda renderiza.
- Fora de escopo: mock de analytics em `backend/app/modules/admin/repositories.py:221` (dado fictício, sem impacto).

## 4. Fora de escopo (explícito)

- Itens do Guia de Estudos (URL sync, feedback de cópia no leitor, refresh não-destrutivo do leitor) — página despriorizada.
- Saída animada de blocos `@if` (aguardar Angular ≥ 20.2).
- Fade-in de imagens (ver P5).
- Assinaturas (Onda B) e polimento por página/Admin (Onda C).

## 5. Erros e degradação

| Situação | Comportamento |
|---|---|
| Navegador sem View Transitions | troca instantânea (rota e tema) |
| Navegador sem `@starting-style` | elementos aparecem sem animação |
| Sem `IntersectionObserver` / JS falhou | conteúdo visível, números finais |
| `prefers-reduced-motion` | todas as transições puladas; count-up mostra valor final |
| Tema alto contraste | troca de tema instantânea |
| Navegação dupla durante transição | Angular aborta a anterior (comportamento nativo do router) |

## 6. Testes (vitest, AAA)

| Alvo | Caso |
|---|---|
| `lmdCountUp` | reduced-motion → texto = valor final formatado pt-BR com prefix/suffix; `aria-label` sempre = valor final; `null` mantém conteúdo |
| `lmdReveal` | sem `IntersectionObserver` → não adiciona `.lmd-reveal` |
| `onViewTransitionCreated` | mesmo path, query diferente → `skipTransition` chamado; `/`→`/artigos` → `data-vt="leave-home"` |
| `theme-switcher` | com `startViewTransition` mockado → chamado para dark; **não** chamado para high-contrast |
| `toast.service` | `dismiss` → item marcado `leaving` antes de sair da lista |
| `bundle-detail` / utils | URL `https://…` vira `<a rel="noopener noreferrer">`; `javascript:alert(1)` fica texto |
| `app-shell.spec` | nav não contém "Guia de Estudos" |
| backend `test_wave5a_seo` | sitemap e llms.txt não contêm `/guia-de-estudos` |

Gates: `npx vitest run`, `npx eslint`, `npx tsc -p tsconfig.app.json --noEmit`, `uv run pytest tests/unit/test_wave5a_seo.py`, `uv run ruff check`. Verificação manual: 3 temas × reduced-motion on/off × Home↔Artigos (mobile 390px e desktop 1440px) e axe no smoke Playwright.

## 7. Alternativas consideradas

| Abordagem | Prós | Contras | Decisão |
|---|---|---|---|
| **A — CSS nativo + View Transitions + 2 diretivas** (esta spec) | 0 deps, SSR-safe, degrada sozinho, reduced-motion já global | Saída de `@if` só no Angular ≥ 20.2; VT sem suporte em navegadores antigos (troca instantânea) | **Escolhida** |
| B — Lean: só tokens + `hover`/`focus` + `.lmd-refreshing` | Mínimo diff | Não entrega transição Home↔páginas nem count-up/reveal pedidos | Rejeitada (não atende o pedido) |
| C — `@angular/animations` / GSAP | Controle fino de timelines, saída de `@if` | API Angular em descontinuação; GSAP ≈ +70 KB para o que CSS cobre | Rejeitada; reavaliar GSAP só se a Onda B (pódio/mapa) exigir timeline complexa |

## 8. Riscos (pre-mortem) e mitigações

| Risco | Mitigação |
|---|---|
| `view-transition-name` duplicado aborta a transição | nomes do header só existem num layout por vez (`@if` em `app-shell:126`); `lmd-item-title` dinâmico (F2) |
| Count-up "pisca" final → 0 → final após hidratação | regra SSR de F4 (só anima valor tardio ou elemento abaixo da dobra) |
| Reveal esconde conteúdo sem JS / em impressão / para crawler | classe só aplicada no browser com IO; `@media print` reseta; SSR sai visível |
| `hoverOnlyWhenSupported` some com informação em touch | auditoria pré-requisito em F7 |
| VT bloqueia cliques durante a animação | teto de 340ms |
| Toast removido antes do fim da saída em reduced-motion | remoção imediata quando reduced-motion |

**Não aplicável nesta spec:** RFC 9457 (nenhuma rota de API nova/alterada; só conteúdo do sitemap/llms.txt), credenciais/1Password, autorização/IDOR (sem dado de usuário). **Zero-Trust aplicável:** B1 é a única fronteira com conteúdo externo (texto do admin) → allowlist de protocolo `http(s)` via `new URL()`, sem `innerHTML`, `rel="noopener noreferrer"`.

Artefatos: spec em `docs/ai/specs/`; plano de implementação irá para `docs/ai/plans/2026-12-11-ux-motion-fundacao.md`. Sem ADR: nenhuma dependência nova nem mudança estrutural (View Transitions é feature nativa do router Angular).

## 9. Rollback

Cada item é um commit atômico independente (F1…F7, P1…P5, B1, G). F2 e F6 são desligáveis removendo `withViewTransitions(...)` / o wrapper `startViewTransition` — o resto do site não depende deles.
