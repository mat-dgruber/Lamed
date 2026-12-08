---
title: Guia Canônico de Web Design Responsivo & Engenharia Cross-Device
description: Manual técnico definitivo para implementação e auditoria de Web Responsiva moderna para Mobile Web, Tablets/iPads e Desktops, com Container Queries (@container, cqw), viewport units dinâmicas (dvh, svh), tipografia fluida com clamp(), safe areas de entalhes e ergonomia touch.
version: 1.0.0
date: 2026-11-10
author: Matheus Diniz (Engenharia de Software & Design Systems)
---

<!--
=================================================================================
LOG DE MANUTENÇÃO E ALTERAÇÕES DO DOCUMENTO
=================================================================================
Data       | Autor          | Descrição da Alteração
-----------|----------------|--------------------------------------------------
2026-11-10 | Matheus Diniz  | Criação do Guia Canônico de Web Design Responsivo
           | (Antigravity)  | estabelecendo Container Queries, viewports dvh/svh,
           |                | safe areas de entalhes (viewport-fit=cover),
           |                | tipografia fluida com clamp(), ergonomia touch e
           |                | heurísticas executáveis de setup (RESP-01 a RESP-04).
=================================================================================
-->

# 📱 Guia Canônico de Web Design Responsivo & Engenharia Cross-Device

> _"Web Responsiva não é empilhar `divs` em telas pequenas nem encolher fontes até caberem. A verdadeira responsividade é arquitetural: componentes que reagem ao espaço que ocupam (Container Queries), respeitam o navegador real em movimento (viewports dinâmicas `dvh/svh`) e honram a ergonomia física das mãos humanas (alvos de toque 44px+)."_
> — Manifesto do Design de Interfaces Contemporâneas

<div align="center">

[![Category](https://img.shields.io/badge/Category-Design%20Systems%20%26%20UI%2FUX-EC4899?style=for-the-badge)](../../README.md)
[![Accessibility](https://img.shields.io/badge/Accessibility-WCAG%202.2%20AAA-F59E0B?style=for-the-badge)](../../README.md)
[![Technique](https://img.shields.io/badge/Technique-Container%20Queries%20%2B%20Dynamic%20Viewports-3B82F6?style=for-the-badge)](../../README.md)

<p align="center">
  <b>Manual normativo e prescritivo para conceber, refatorar e auditar interfaces web fluidas para Mobile Web, Tablets, iPads e Desktops.</b>
</p>

</div>

---

> 🔗 **Veja também:** [`guides/web-platform/guia-plataforma-web-moderna.md`](../web-platform/guia-plataforma-web-moderna.md) — recursos CSS/HTML modernos com faixas Baseline A/B/C e política de Browser Support.

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`). `do` é shell ou começa com `agent:`.

```yaml heuristics
guide: responsive-web-design
version: 3
requires: []
heuristics:
  - id: RESP-01
    title: Matriz de auditoria de Web Responsiva (§Matriz) em .agents/rules/responsive-web-design.md
    when: "! test -f .agents/rules/responsive-web-design.md"
    do: |
      mkdir -p .agents/rules
      awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/responsive-web-design.md" > .agents/rules/responsive-web-design.md
    update: |
      if test -f .agents/rules/responsive-web-design.md && grep -q '<!-- Fonte canônica:' .agents/rules/responsive-web-design.md && { grep -q '^\(paths\|globs\): \[' .agents/rules/responsive-web-design.md || ! grep -q '^paths:' .agents/rules/responsive-web-design.md; }; then
        awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/responsive-web-design.md" > .agents/rules/responsive-web-design.md
      fi
      if test -f .claude/rules/responsive-web-design.md && grep -q '<!-- Fonte canônica:' .claude/rules/responsive-web-design.md && ! grep -q '^paths:' .claude/rules/responsive-web-design.md; then
        cp "$AI_GUIDES_RUNTIME/templates/rules/responsive-web-design.md" .claude/rules/responsive-web-design.md
      fi
    verify: "grep -q 'Container Queries' .agents/rules/responsive-web-design.md && ! grep -q '^\\(paths\\|globs\\): \\[' .agents/rules/responsive-web-design.md"

  - id: RESP-02
    title: Viewport dinâmico dvh/svh onde há altura fixa de viewport no frontend (§Pilar 1)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" frontend && git grep -q --untracked -E '(height:\s*100vh|min-height:\s*100vh|h-screen)' -- '*.css' '*.scss' '*.pcss' '*.tsx' '*.jsx' '*.vue' '*.svelte' '*.html' ':!.agents' && ! git grep -q --untracked -E '(dvh|svh|100dvh|min-h-dvh|h-dvh)' -- '*.css' '*.scss' '*.pcss' '*.tsx' '*.jsx' '*.vue' '*.svelte' '*.html' ':!.agents'
    do: |
      agent: Onde houver height ou min-height de 100vh fixo em telas cheias de navegação móvel, substitua ou complemente
      com unidades de viewport dinâmicas (100dvh ou fallback 100vh seguido de 100dvh) e respeite env(safe-area-inset-*),
      evitando que a barra de endereços do Safari/Chrome mobile sobreponha o rodapé ou botões de ação (§Pilar 1).
    verify: "git grep -q --untracked -E '(dvh|svh|100dvh|min-h-dvh|h-dvh)' -- '*.css' '*.scss' '*.pcss' '*.tsx' '*.jsx' '*.vue' '*.svelte' '*.html' ':!.agents'"

  - id: RESP-03
    title: Meta tag viewport com viewport-fit=cover no HTML principal (§Pilar 1)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" frontend && git grep -q --untracked -e 'name="viewport"' -- '*.html' '*.tsx' '*.jsx' ':!.agents' && ! git grep -q --untracked -e 'viewport-fit=cover' -- '*.html' '*.tsx' '*.jsx' ':!.agents'
    do: |
      agent: No arquivo HTML principal (index.html, layout.tsx, root.tsx ou app.html), adicione viewport-fit=cover
      à meta tag viewport existente (<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />),
      permitindo que o navegador mapeie as safe areas de entalhes (notches) e Dynamic Islands (§Pilar 1).
      Com cover o conteúdo pode ir para baixo do entalhe: aplique também env(safe-area-inset-*) no padding dos
      contêineres de topo, rodapé e barras fixas.
    verify: "git grep -q --untracked -e 'viewport-fit=cover' -- '*.html' '*.tsx' '*.jsx' ':!.agents' && git grep -q --untracked -e 'safe-area-inset' -- '*.css' '*.scss' '*.pcss' '*.tsx' '*.jsx' '*.vue' '*.svelte' '*.html' ':!.agents'"

  - id: RESP-04
    title: AGENTS.md referencia o guia
    when: "! grep -q 'guia-web-design-responsivo-cross-device' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md, na seção de guias normativos, a linha:
      "- **Web Responsiva & Cross-Device:** Siga os guias em `.agents/ai-guides/guides/design-ui-ux/` — `guia-web-design-responsivo-cross-device.md` (slug `responsive-web-design`: viewports dinâmicas dvh/svh, safe areas, Container Queries, tipografia fluida com clamp e alvos de toque 44px+); checklists em `.agents/rules/`." Se a linha da categoria já existir, complete-a com este guia em vez de duplicá-la.
      Se AGENTS.md não existir, aplique antes o guia harness-commit-memoria.
    verify: "grep -q 'guia-web-design-responsivo-cross-device' AGENTS.md"
```

---

## 📚 Fundamentos

### 🧭 Sumário Executivo

1. [O Diagnóstico: A Falência do Breakpoint Monolítico de Tela](#-1-o-diagnóstico-a-falência-do-breakpoint-monolítico-de-tela)
2. [Os 6 Pilares da Web Responsiva Moderna](#-2-os-6-pilares-da-web-responsiva-moderna)
   - [Pilar 1: Viewports Dinâmicas (`dvh`, `svh`, `lvh`) & Safe Areas de Entalhes](#pilar-1-viewports-dinâmicas-dvh-svh-lvh--safe-areas-de-entalhes)
   - [Pilar 2: Container Queries Modernas (`@container`, `cqw`, `cqh`)](#pilar-2-container-queries-modernas-container-cqw-cqh)
   - [Pilar 3: Tipografia & Espaçamento Fluido (`clamp`)](#pilar-3-tipografia--espaçamento-fluido-clamp)
   - [Pilar 4: Telas Médias, Híbridas & Tablets (iPads Split View & Foldables)](#pilar-4-telas-médias-híbridas--tablets-ipads-split-view--foldables)
   - [Pilar 5: Ergonomia Touch & Alvos de Toque Físicos (Fitts' Law)](#pilar-5-ergonomia-touch--alvos-de-toque-físicos-fitts-law)
   - [Pilar 6: Estabilidade Visual (Zero CLS) & Imagens Responsivas](#pilar-6-estabilidade-visual-zero-cls--imagens-responsivas)
3. [Matriz de Decisão: Quando Usar Cada Abordagem](#-3-matriz-de-decisão-quando-usar-cada-abordagem)
4. [Checklist de Homologação](#-4-checklist-de-homologação)

---

### 🚨 1. O Diagnóstico: A Falência do Breakpoint Monolítico de Tela

Durante anos, o desenvolvimento web sustentou-se na presunção simplista de que "a tela do usuário dita o tamanho do componente". Breakpoints rígidos (`@media (max-width: 768px)`) forçavam o mesmo componente a mudar de forma independentemente de onde ele estivesse inserido — seja ocupando a página inteira ou confinado em uma coluna lateral de 300px.

A Web Responsiva contemporânea supera esse modelo através da **Arquitetura de Resposta Intrínseca**:
- **O contêiner governa o layout do componente:** Um card em uma sidebar estreita no desktop deve se comportar exatamente como um card no mobile.
- **O viewport móvel é dinâmico:** As barras de navegação do Safari e Chrome no iOS e Android se expandem e retraem conforme a rolagem, quebrando qualquer layout amarrado a `100vh`.
- **A interação não é binária:** Usuários em tablets e notebooks com tela sensível ao toque alternam entre toques rápidos de polegar e cursores de precisão.

---

### 🏛️ 2. Os 6 Pilares da Web Responsiva Moderna

#### Pilar 1: Viewports Dinâmicas (`dvh`, `svh`, `lvh`) & Safe Areas de Entalhes

Navegadores móveis exibem barras de URL e controles dinâmicos que alteram a altura visível real da janela:
- **`100vh` (Legado):** Assume a altura máxima da tela, ignorando as barras do navegador. O botão de ação no rodapé fica coberto e inacessível.
- **`100dvh` (Dynamic Viewport Height):** Ajusta-se dinamicamente em tempo real conforme as barras do navegador entram ou saem da tela.
- **`100svh` (Smallest Viewport Height):** Considera a altura mínima visível (quando as barras estão totalmente expandidas). Ideal para telas de login ou modais críticos.
- **`100lvh` (Largest Viewport Height):** Considera a altura máxima visível (quando as barras estão ocultas).

```css
/* Padrão canônico de tela cheia móvel (dvh é Baseline Widely desde 2025-06-05: sem fallback) */
.hero-screen {
  min-height: 100dvh;     /* Padrão moderno dinâmico */
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
```

#### Pilar 2: Container Queries Modernas (`@container`, `cqw`, `cqh`)

Container Queries desacoplam os componentes da resolução global da janela:

```css
/* O elemento pai declara o contexto de contêiner */
.card-container {
  container-type: inline-size;
  container-name: card;
}

/* O card reage à sua própria largura disponível */
@container card (min-width: 480px) {
  .card-layout {
    display: flex;
    flex-direction: row;
    gap: 1.5rem;
  }
}
```

#### Pilar 3: Tipografia & Espaçamento Fluido (`clamp`)

Elimine dezenas de `@media queries` pontuais para fontes. Utilize fórmulas de interpolação linear:

```css
:root {
  /* Fonte escala suavemente de 16px (em 320px) até 24px (em 1200px):
     inclinação = 8px / 880px ≈ 0.909vw; intercepto = 16px − 320px × 0.909% ≈ 0.818rem */
  --font-fluid-body: clamp(1rem, 0.818rem + 0.909vw, 1.5rem);
  --font-fluid-title: clamp(1.75rem, 1.2rem + 2vw, 3rem);
}
```

> Mantenha um termo em `rem` no valor preferido do `clamp()`: só `vw` ignora o zoom de texto do navegador e quebra o critério 1.4.4 Resize Text (AA) da WCAG 2.2 (https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html, acesso em 2026-12-07).

#### Pilar 4: Telas Médias, Híbridas & Tablets (iPads Split View & Foldables)

Detecte a capacidade real do ponteiro do usuário:

```css
/* Para usuários operando com toque grosso (celulares, tablets com dedo) */
@media (pointer: coarse) {
  .interactive-target {
    min-height: 48px;
    min-width: 48px;
  }
}

/* Para usuários com mouse ou Apple Pencil / trackpad de precisão */
@media (hover: hover) and (pointer: fine) {
  .interactive-target:hover {
    background-color: var(--surface-subtle);
  }
}
```

#### Pilar 5: Ergonomia Touch & Alvos de Toque Físicos (Fitts' Law)

- **Área Mínima:** mínimo normativo de $24 \times 24$ CSS px ou espaçamento equivalente (WCAG 2.5.8, Nível AA, https://www.w3.org/TR/WCAG22/#target-size-minimum, acesso em 2026-12-07); recomendação CPB para toque de $44 \times 44\text{px}$ (Apple HIG) ou $48 \times 48\text{px}$ (Material Design), como no `pointer: coarse` do Pilar 4.
- **Margem de Segurança:** Espaço mínimo de $8\text{px}$ entre alvos adjacentes para evitar toques acidentais destrutivos.
- **Zona do Polegar:** Controles primários (checkout, submit, tabs) devem estar na metade inferior da tela em visualizações móveis.

#### Pilar 6: Estabilidade Visual (Zero CLS) & Imagens Responsivas

- Sempre declare `aspect-ratio` ou atributos `width` e `height` explícitos em elementos de mídia.
- Utilize `<picture>` com tags `<source>` apontando para formatos modernos (AVIF, WebP) e tamanhos adequados via `srcset` e `sizes`.

---

## 📊 3. Matriz de Decisão: Quando Usar Cada Abordagem

| Cenário de Layout | Técnica Recomendada | Por que adotar |
| :--- | :--- | :--- |
| **Componentes de Biblioteca / Design System** | Container Queries (`@container`) | Permite usar o mesmo componente na sidebar, modal ou tela principal sem alterar classes. |
| **Páginas e Telas Inteiras (Heroes, Modais)** | Viewport Units Dinâmicas (`dvh`/`svh`) | Garante que rodapés e CTAs fixos não sejam ocultados pelas barras móveis. |
| **Títulos e Escalas de Tipografia** | Funções Fluidas (`clamp`) | Elimina saltos de layout e textos quebrados em larguras intermediárias. |
| **Elementos de Ação / Botões** | Regras de Ponteiro (`pointer: coarse`) | Ajusta a área de toque para dedos em telas móveis e preserva densidade para mouse. |

---

## ✅ 4. Checklist de Homologação

Ao auditar ou refatorar layouts responsivos, certifique-se de validar:
- [ ] Viewport móvel utiliza `dvh` ou `svh` em elementos de altura total.
- [ ] O `index.html` ou layout raiz declara `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
- [ ] Nenhum alvo interativo abaixo de $24 \times 24$ CSS px sem espaçamento equivalente (WCAG 2.5.8 AA); áreas críticas de toque medem $\ge 44 \times 44\text{px}$ com espaçamento $\ge 8\text{px}$.
- [ ] Sem rolagem horizontal a 320 CSS px de largura, exceto tabelas, mapas e diagramas (WCAG 1.4.10 Reflow, AA) e sem travar orientação retrato/paisagem (WCAG 1.3.4, AA). Fonte: https://www.w3.org/TR/WCAG22/#reflow e https://www.w3.org/TR/WCAG22/#orientation (acesso em 2026-12-07).
- [ ] Se o teclado virtual cobrir CTAs fixos, a meta viewport usa `interactive-widget=resizes-content` para o layout encolher junto (https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport, acesso em 2026-12-07).
- [ ] Componentes modulares utilizam `container-type: inline-size` e `@container`.
- [ ] Imagens possuem `aspect-ratio` definido para prevenir *Cumulative Layout Shift* (CLS).
- [ ] Formulários responsivos declaram `inputmode` adequado ao teclado virtual (`numeric`/`tel`/`email`), `scroll-margin-top`/`scroll-margin-bottom` seguro para cabeçalhos fixos no *auto-scroll* até campos inválidos, e Toasts visíveis acima da dobra móvel sem cobrir o campo focado.
- [ ] O checklist `.agents/rules/responsive-web-design.md` foi aprovado sem pendências.
