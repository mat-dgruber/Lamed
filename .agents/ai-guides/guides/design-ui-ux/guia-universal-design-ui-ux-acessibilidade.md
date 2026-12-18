---
title: Guia Universal de Design de Interface (UI), Experiência do Usuário (UX) e Acessibilidade Digital (a11y)
description: Manual e framework técnico definitivo de diretrizes visuais, usabilidade, acessibilidade WCAG 2.2, tipografia fluida, responsividade com Container Queries, animações modernas, gestão de Z-Index e stacking contexts, padrão anti-slop e zero hex hardcoded para projetos modernos de software.
version: 2.3.3
date: 2026-12-14
author: Matheus Diniz (Engenharia de Software & Design Systems)
---

<!--
=================================================================================
LOG DE MANUTENÇÃO E ALTERAÇÕES DO DOCUMENTO

| Data          | Autor                                                  | Descrição da Alteração                              |
| ------------- | ------------------------------------------------------ | --------------------------------------------------- |
| 2026-08-18    | Matheus Diniz                                          | Criação do Guia Universal de Design, UI/UX e        |
| (OpenClaude)  | Acessibilidade consolidando a skill /design-review     |
|               | e as 5 Lentes Fundamentais (Arquitetura, Micro-UX,     |
|               | Animação, Tipografia e Filtro Anti-Slop).              |
| 2026-08-18    | Matheus Diniz                                          | Inclusão de diretrizes mandatórias: componentes     |
| (OpenClaude)  | in-house próprios (Anti-Material/PrimeNG bloat),       |
|               | biblioteca padrão de ícones (Material Symbols/Icons)   |
|               | e definição da fonte padrão canônica (Inter).          |
| 2026-08-18    | Matheus Diniz                                          | Adição da política estrita de "Tailwind CSS First": |
| (OpenClaude)  | uso prioritário de classes utilitárias e restrição     |
|               | de CSS/SCSS personalizado apenas quando estritamente   |
|               | indispensável.                                         |
| 2026-08-18    | Matheus Diniz                                          | Inclusão do planejamento arquitetural mandatório    |
| (OpenClaude)  | para Tema Escuro (Dark Mode) e Tema de Alto            |
|               | Contraste (High Contrast / WCAG AAA).                  |
| 2026-09-01    | Matheus Diniz                                          | v2.0.0 — Expansão crítica: Z-Index e Stacking       |
| (Antigravity) | Contexts profundo (transform, filter, isolation,       |
|               | portais de overlay); proibição total de hex fora       |
|               | de tokens; tipografia 100% fluida com clamp();         |
|               | responsividade com Container Queries, svh/dvh,         |
|               | clamp() em espaçamentos; animações modernas            |
|               | (@starting-style, View Transitions, scroll-driven);    |
|               | glassmorphism com safety checks; nova seção de         |
|               | debugging e auditoria; scorecard expandido.            |
| 2026-09-07    | Matheus Diniz                                          | v2.1.0 — Integração canônica dos princípios de      |
| (Antigravity) | Apple Design & Fluid Interfaces (WWDC): física         |
|               | de molas (springs com damping/response), interrup-     |
|               | tibilidade em voo, tracking 1:1, projeção de momentum, |
|               | rubber-banding, materiais translúcidos com hierarquia  |
|               | de profundidade, tracking óptico e sensory feedback.   |
| 2026-10-14    | Eduardo Batista                                        | AGENTS.md como instrução única: referência UI-07 passa a ser verificada no AGENTS.md. Bloco na versão 2. |
| 2026-11-12    | Matheus Diniz                                          | Inclusão na §6.2, §10.4 e §12 dos padrões obrigatórios de formulários: máscaras e validadores semânticos (CPF, celular, e-mail etc.), indicador `*` em obrigatórios, estado vermelho + shake no envio inválido, Toast nominando o campo faltante e scroll/foco automático até o campo. |
| 2026-11-17    | Matheus Diniz (OpenClaude)                             | Inclusão na §3.4 e §12 da regra de imunidade a tradutores automáticos para ícones Material Symbols / Material Icons via `data-icon` + CSS `::before` (`content: attr(data-icon)`), nó de texto vazio, regra CSS em `templates/design/tokens.css` e trava estática AST. |
| 2026-12-07    | Matheus Diniz                                          | v2.3.2 — `text-secondary` escuro sobe de `#94a3b8` (4.04:1 sobre `surface-subtle`) para `#cbd5e1`; `text-muted` recalibrado: claro `#56647a` (5.48–6.00:1), escuro `#aab5c6` (5.00–8.62:1), mantendo muted abaixo de secondary na hierarquia. Razões na §4.2 (RISK-03 da revisão do PR #41). |
| 2026-12-14    | Matheus Diniz                                          | v2.3.3 — Heurística UI-08 (gate manual de a11y para UI gerada por IA: `accessibility_checker.py` e `ux_audit.py`, documentado no AGENTS.md). Bloco na versão 5. |

=================================================================================
-->

# 🎨 Guia Universal de Design de Interface (UI), Experiência do Usuário (UX) e Acessibilidade Digital (a11y)

> **Escopo do Documento:** Este guia é um manual **agnóstico a frameworks e tecnologias** (aplicável a Angular, React, Vue, Svelte, Next.js, Flutter, Tailwind CSS ou CSS Nativo). Ele estabelece os padrões institucionais de excelência visual, usabilidade ergonômica, conformidade estrita com acessibilidade (**WCAG 2.2 Níveis AA e AAA**), microinterações e qualidade estética contemporânea ("filtro anti-slop").

---

> 🔗 **Veja também:** [`guides/web-platform/guia-plataforma-web-moderna.md`](../web-platform/guia-plataforma-web-moderna.md) — `<dialog>`, `popover`, `inert` e `prefers-reduced-motion` nativos, com faixas de suporte e fallback.

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`). `do` é shell ou começa com `agent:`.

```yaml heuristics
guide: design-universal-acessibilidade
version: 5
requires: []
heuristics:
  - id: UI-01
    title: Scorecard de auditoria /design-review e passos de adoção (§12) em .agents/rules/design-universal-acessibilidade.md
    when: "! test -f .agents/rules/design-universal-acessibilidade.md"
    do: |
      mkdir -p .agents/rules
      awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/design-universal-acessibilidade.md" > .agents/rules/design-universal-acessibilidade.md
    update: |
      if test -f .agents/rules/design-universal-acessibilidade.md && grep -q '<!-- Fonte canônica:' .agents/rules/design-universal-acessibilidade.md && { grep -q '^\(paths\|globs\): \[' .agents/rules/design-universal-acessibilidade.md || ! grep -q '^paths:' .agents/rules/design-universal-acessibilidade.md; }; then
        awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/design-universal-acessibilidade.md" > .agents/rules/design-universal-acessibilidade.md
      fi
      if test -f .claude/rules/design-universal-acessibilidade.md && grep -q '<!-- Fonte canônica:' .claude/rules/design-universal-acessibilidade.md && ! grep -q '^paths:' .claude/rules/design-universal-acessibilidade.md; then
        cp "$AI_GUIDES_RUNTIME/templates/rules/design-universal-acessibilidade.md" .claude/rules/design-universal-acessibilidade.md
      fi
    verify: "grep -q 'Scorecard' .agents/rules/design-universal-acessibilidade.md && ! grep -q '^\\(paths\\|globs\\): \\[' .agents/rules/design-universal-acessibilidade.md"

  - id: UI-02
    title: Tokens semânticos dos 3 temas, escala --z-* e safety checks importados no CSS global (§2, §4, §7)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" frontend && ! git grep -q --untracked -e '--z-modal' -- '*.css' '*.scss' '*.pcss' ':!.agents'
    do: |
      agent: Copie "$AI_GUIDES_RUNTIME/templates/design/tokens.css" para o diretório de estilos globais do projeto
      (ex.: src/styles/tokens.css; Angular: ao lado de src/styles.css; Next: ao lado de app/globals.css) e importe-o no
      entrypoint de estilos antes de qualquer outro CSS (@import './tokens.css'; ou o mecanismo do framework). Se o projeto
      usa Tailwind v4, exponha os tokens em @theme inline { --color-surface: var(--surface-canvas); } (CSS-first,
      https://tailwindcss.com/docs/theme, acesso em 2026-12-07); theme.extend só em projetos Tailwind v3. Não duplique valores.
    verify: "git grep -q --untracked -e '--z-modal' -- '*.css' '*.scss' '*.pcss' ':!.agents'"

  - id: UI-03
    title: prefers-reduced-motion respeitado quando há animações (§7 safety checks)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" frontend && git grep -q --untracked -E -e '@keyframes|transition:|animation:' -- '*.css' '*.scss' '*.pcss' ':!.agents' && ! git grep -q --untracked -e 'prefers-reduced-motion' -- '*.css' '*.scss' '*.pcss' '*.tsx' '*.jsx' '*.vue' '*.svelte' '*.html' ':!.agents'
    do: |
      agent: Se o CSS global já contém prefers-reduced-motion (por exemplo, tokens.css instalado por UI-02), não faça nada.
      Caso contrário, acrescente ao CSS global o bloco @media (prefers-reduced-motion: reduce) da §7 do guia (cross-fades
      de opacidade em vez de translações/molas; animation-duration e transition-duration mínimas).
    verify: "git grep -q --untracked -e 'prefers-reduced-motion' -- '*.css' '*.scss' '*.pcss' '*.tsx' '*.jsx' '*.vue' '*.svelte' '*.html' ':!.agents'"

  - id: UI-04
    title: Plugin ESLint de acessibilidade do framework (§5 WCAG 2.2)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" frontend && ! sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --all node "python3 "$AI_GUIDES_RUNTIME/templates/testing/npm_dep.py" eslint-plugin-jsx-a11y eslint-plugin-vuejs-accessibility @angular-eslint/eslint-plugin-template eslint-plugin-svelte"
    do: |
      agent: Instale como devDependency e habilite na configuração do ESLint o plugin de acessibilidade do framework:
      React/Next → eslint-plugin-jsx-a11y (plugin:jsx-a11y/recommended); Vue/Nuxt → eslint-plugin-vuejs-accessibility;
      Angular → @angular-eslint/eslint-plugin-template (plugin:@angular-eslint/template/accessibility);
      Svelte → eslint-plugin-svelte (regras a11y). Rode o lint e corrija as violações.
    verify: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --all node "python3 "$AI_GUIDES_RUNTIME/templates/testing/npm_dep.py" eslint-plugin-jsx-a11y eslint-plugin-vuejs-accessibility @angular-eslint/eslint-plugin-template eslint-plugin-svelte"
    optional: true

  - id: UI-05
    title: Auditoria axe-core WCAG 2.2 AA nos testes E2E Playwright (§5, §11)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --any node "python3 "$AI_GUIDES_RUNTIME/templates/testing/npm_dep.py" @playwright/test" && ! sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --any node "python3 "$AI_GUIDES_RUNTIME/templates/testing/npm_dep.py" @axe-core/playwright"
    do: |
      agent: Instale @axe-core/playwright como devDependency e copie "$AI_GUIDES_RUNTIME/templates/design/a11y.spec.ts" para
      o testDir do playwright.config, ajustando ROUTES às telas críticas do produto. Rode a suíte e corrija as violações.
    verify: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --any node "python3 "$AI_GUIDES_RUNTIME/templates/testing/npm_dep.py" @axe-core/playwright" && git grep -q --untracked -e AxeBuilder -- '*.ts' '*.js' '*.mts' '*.mjs' ':!.agents'
    optional: true

  - id: UI-06
    title: Stylelint proibindo hex hardcoded, font-size em px e z-index literal (§2-4 tokens)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" frontend && sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --any node "! ls .stylelintrc .stylelintrc.json .stylelintrc.js .stylelintrc.cjs stylelint.config.js stylelint.config.mjs stylelint.config.cjs 2>/dev/null | grep -q ."
    do: |
      agent: Copie "$AI_GUIDES_RUNTIME/templates/design/stylelintrc.json" para .stylelintrc.json, instale stylelint e
      stylelint-config-standard como devDependencies e crie o script "lint:css": "stylelint \"**/*.{css,scss}\"".
      Rode-o; violações existentes viram tarefas de migração para tokens (não desabilite as regras).
    verify: |
      sh "$AI_GUIDES_RUNTIME/templates/in_each.sh" --all node "grep -qs color-no-hex .stylelintrc.json && python3 "$AI_GUIDES_RUNTIME/templates/testing/npm_dep.py" stylelint"
    optional: true

  - id: UI-07
    title: AGENTS.md referencia o guia
    when: "! grep -q 'guia-universal-design-ui-ux-acessibilidade' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md, na seção de guias normativos, a linha:
      "- **Design & UI/UX:** Siga os guias em `.agents/ai-guides/guides/design-ui-ux/` — `guia-universal-design-ui-ux-acessibilidade.md` (5 Lentes, WCAG 2.2, tokens dos 3 temas, `--z-*`, `prefers-reduced-motion`); checklists em `.agents/rules/`." Se a linha da categoria já existir, complete-a com este guia em vez de duplicá-la.
      Se AGENTS.md não existir, aplique antes o guia harness-commit-memoria.
    verify: "grep -q 'guia-universal-design-ui-ux-acessibilidade' AGENTS.md"

  - id: UI-08
    title: Gate manual de a11y para UI gerada por IA (accessibility_checker.py e ux_audit.py) documentado no AGENTS.md (rules/frontend-web/guidelines.md)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" frontend && ! grep -q 'accessibility_checker' AGENTS.md 2>/dev/null
    do: |
      agent: Acrescente ao AGENTS.md, na seção de regras de frontend, a linha:
      "- **Gate de UI gerada por IA:** antes de aceitar código de UI gerado por agente, rode `skills/design-ui-ux/design-review/scripts/accessibility_checker.py` e `ux_audit.py` sobre os arquivos alterados; achados de foco, semântica de botão, `alt` e label de inputs bloqueiam o merge. Contraste é revisado manualmente com `design-review`." A execução é manual (sem gate automático em CI). Se a linha já existir, complete-a em vez de duplicá-la.
    verify: "grep -q 'accessibility_checker' AGENTS.md"
    optional: true
```

---

## 📚 Fundamentos

### 🧭 Visão Geral & O Framework das 5 Lentes

Concebido e auditado através de **5 Lentes Complementares** originadas da competência `/design-review`:

```mermaid
graph TD
    UI[Interface do Usuário / Design System] --> L1[1. Arquitetura de UI/UX & Layout]
    UI --> L2[2. Polimento Fino & Micro-UX]
    UI --> L3[3. Animação, Fluidez & Feedback Físico]
    UI --> L4[4. Tipografia & Identidade Visual]
    UI --> L5[5. Estética & Filtro Anti-Slop]

    L1 --> A11Y[Acessibilidade WCAG 2.2 & Inclusão]
    L2 --> Edge[Tratamento de Edge Cases & Prevenção de Erros]
    L3 --> Perf[Performance Visual & Física Fluida Apple]
    L4 --> Clarity[Hierarquia, Optical Sizing & Escaneabilidade]
    L5 --> Elegance[Materiais Translúcidos, Profundidade & Autenticidade]

    A11Y & Edge & Perf & Clarity & Elegance --> Master[✨ Produto Digital de Alta Excelência]
```

---

### 🏛️ 1. Filosofia de Design & Princípios Norteadores

#### 1.1. Axiomas Institucionais de Engenharia de Interface

1. **Inclusão e Acessibilidade por Padrão (_Accessibility First_):** Uma interface não é bela se não puder ser operada por qualquer pessoa, em qualquer contexto, dispositivo ou condição sensorial/motora.
2. **Clareza sobre Decoração (_Function over Decoration_):** Cada cor, sombra, borda ou espaçamento deve ter uma função semântica e hierárquica clara. Se um elemento visual não comunica status, foco ou estrutura, elimine-o.
3. **Zero Fricção Cognitiva (_Don't Make Me Think_):** A jornada do usuário deve ser óbvia. Estados de espera, erros, ações primárias e caminhos de saída devem ser imediatamente reconhecíveis.
4. **Respeito ao Ritmo do Usuário (_Performance & Snappiness_):** Transições devem ser suaves e velozes (150ms a 300ms), nunca atrasando o fluxo de trabalho do usuário.
5. **Autenticidade e Fim do "AI Slop":** Interfaces corporativas modernas exigem sofisticação real — sombras em múltiplas camadas finas, tipografia com entrelinha precisa e contrastes calibrados, evitando clichês vazios como gradientes neon genéricos e cartões sem propósito.
6. **Componentes Próprios e Atômicos por Padrão (_In-House Design System First_):** Preferência mandatória por construir e manter nossos próprios componentes atômicos (UI in-house) em detrimento de bibliotecas pré-fabricadas e pesadas de terceiros (ex: Angular Material, PrimeNG, Bootstrap, Ant Design, MUI). Componentes próprios garantem controle total do DOM semântico, acessibilidade nativa sem hacks, ausência de CSS/JS bloating, bundle ultraleve e fidelidade visual absoluta à identidade do sistema.
7. **Tailwind CSS por Padrão (_Utility-First & Zero Arbitrary CSS_):** O desenvolvimento visual e estrutural deve ser realizado prioritariamente via classes utilitárias do Tailwind CSS. O uso de CSS/SCSS personalizado deve ser uma exceção rara, restrita apenas a casos estritamente indispensáveis (ex: animações `@keyframes` aceleradas por GPU, pseudo-elementos intrincados, variáveis CSS de temas globais ou regras de impressão).
8. **Planejamento Nativo Multi-Tema (Light, Dark e Alto Contraste):** Toda interface e componente deve ser concebido e validado desde o primeiro rascunho com suporte arquitetural aos 3 modos canônicos: **Tema Claro (Light)**, **Tema Escuro (Dark)** e **Tema de Alto Contraste (High Contrast / WCAG AAA)**. É expressamente vedado o uso de cores fixas ("hardcoded") que quebrem a inversão de luminosidade ou a distinção de bordas nos temas escuro e de alto contraste.
9. **Zero Valores Fixos em `px` para Tipo e Espaçamentos Significativos:** Tamanhos de fonte, alturas de linha e espaçamentos de layout devem sempre usar unidades relativas (`rem`, `em`, `ch`) ou valores fluidos (`clamp()`). O uso de `px` é permitido apenas para bordas (`1px`), sombras e offsets de foco — nunca para `font-size`.

#### 1.2. Os 8 Princípios Fundamentais de Design (Apple Design Foundations)

> _"When we align the interface to the way we think and move, something magical happens — it stops feeling like a computer and starts feeling like a seamless extension of us."_
> — Apple WWDC: Designing Fluid Interfaces & Principles of Great Design

Para construir interfaces que pareçam uma extensão viva do usuário, integramos os **8 princípios basilares da Apple** aos nossos axiomas técnicos:

1. **Propósito (Purpose):** Crie com intenção deliberada. Decida conscientemente o que **não** construir. Cada nova funcionalidade cobra uma taxa no orçamento de tempo, atenção e confiança do usuário; gaste esse orçamento apenas onde houver retorno expressivo.
2. **Autonomia (Agency):** Mantenha o usuário no comando irrestrito da experiência. Ofereça opções sem forçar caminhos únicos e garanta tolerância a falhas (_forgiveness_) — desfazer (`undo`) simples para enganos, reservando diálogos modais de confirmação exclusivamente para ações genuinamente destrutivas e irreversíveis.
3. **Responsabilidade (Responsibility):** Atue intransigentemente no melhor interesse do usuário. Solicite dados e permissões apenas no momento exato de uso e de forma transparente. Em produtos com IA, antecipe erros críticos e mitigue riscos com pré-visualizações (_previews_) e confirmações claras.
4. **Familiaridade (Familiarity):** Ancore a interface em metáforas intuitivas que honrem a física do mundo real. Mantenha consistência absoluta: elementos visualmente idênticos devem se comportar de forma idêntica e residir em locais previsíveis. Apenas quebre um padrão consagrado se você puder provar empiricamente que a nova solução é superior.
5. **Flexibilidade (Flexibility):** Projete para contextos e capacidades heterogêneos. Adapte a densidade ao dispositivo (mobile = toques rápidos e zonas de polegar; desktop = fluxos profundos com precisão de ponteiro). Permita personalização quando um único layout não atender a todos.
6. **Simplicidade — Não Minimalismo Vazio (Simplicity):** Elimine o supérfluo para que o propósito central resplandeça. Ocultar tudo em menus misteriosos parece minimalista, mas destrói a simplicidade. Seja conciso na linguagem, claro na hierarquia e apresente o caminho principal primeiro, reservando opções avançadas para níveis mais profundos.
7. **Artesanato & Primor Técnico (Craft):** Atenção intransigente aos detalhes gera confiança duradoura. Nada na interface é acidental: espaçamentos matemáticos, alinhamentos ópticos, estados de foco calibrados e transições fluidas devem ser escolhas deliberadas e defensáveis. Scroll trêmulo, ícones desalinhados e quebras de layout transmitem desleixo.
8. **Encanto & Deleite (Delight):** O deleite não é confete cosmético colado sobre o produto; é a consequência natural da execução perfeita dos sete princípios anteriores. Decida a sensação emocional que o usuário deve experimentar (calma, clareza, confiança) e reforce-a em cada microinteração.

---

### 📐 2. Arquitetura de Layout, Grid e Espaçamento

O alinhamento matemático e o ritmo espacial são a espinha dorsal da ordem visual.

#### 2.1. O Sistema de Grid Base de 4pt / 8pt

Todos os espaçamentos (`margin`, `padding`, `gap`), dimensões e alturas de linha devem ser múltiplos de **4px**, com preferência para saltos na escala de **8px**. Sempre expresse esses valores como `rem` ou `clamp()`, nunca como `px` em componentes:

| Token Semântico          | Valor (`rem`) | Valor fluido (`clamp`)      | Uso Recomendado                                                |
| :----------------------- | :------------ | :-------------------------- | :------------------------------------------------------------- |
| `space-1` / `space-xxs`  | `0.25rem`     | —                           | Micro-ajustes, gap entre ícone e texto curto                   |
| `space-2` / `space-xs`   | `0.5rem`      | —                           | Padding interno de botões compactos, gap de itens em dropdowns |
| `space-3` / `space-sm`   | `0.75rem`     | —                           | Padding de inputs, espaçamento entre campos compactos          |
| `space-4` / `space-md`   | `1rem`        | `clamp(0.75rem, 2vw, 1rem)` | Espaçamento padrão de cartões, padding de células de tabela    |
| `space-6` / `space-lg`   | `1.5rem`      | `clamp(1rem, 3vw, 1.5rem)`  | Gaps entre cartões, separação de blocos lógicos                |
| `space-8` / `space-xl`   | `2rem`        | `clamp(1.5rem, 4vw, 2rem)`  | Margens de seções, padding interno de modais e drawers         |
| `space-12` / `space-2xl` | `3rem`        | `clamp(2rem, 6vw, 3rem)`    | Separação entre grandes blocos de página, hero sections        |

```css
/* ✅ DO: Tokens semânticos com clamp() para espaçamentos fluidos */
:root {
  --space-md: clamp(0.75rem, 2vw, 1rem);
  --space-lg: clamp(1rem, 3vw, 1.5rem);
  --space-xl: clamp(1.5rem, 4vw, 2rem);
}

.card-container {
  padding: var(--space-lg);
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

/* ❌ DON'T: Valores em px arbitrários que quebram o ritmo visual e escala */
.card-container-bad {
  padding: 19px; /* ← proibido */
  gap: 13px; /* ← proibido */
}
```

---

#### 2.2. Camadas, Z-Index e Stacking Contexts

> **Esta é uma das áreas mais críticas de bugs visuais em sistemas complexos.** Dropdowns que ficam atrás de modais, tooltips cortados por `overflow: hidden` e menus que somem sob headers fixos são sintomas diretos de má gestão de stacking context.

##### 2.2.1. Escala Padronizada de Z-Index

Evite números mágicos como `z-index: 99999`. Utilize a escala semântica abaixo exclusivamente via tokens CSS:

```css
:root {
  --z-base: 0; /* Conteúdo plano padrão */
  --z-elevated: 10; /* Cards flutuantes, cabeçalhos de tabela fixos */
  --z-sticky: 100; /* Headers e sidebars coladas ao scroll */
  --z-drawer: 200; /* Painéis laterais deslizantes */
  --z-backdrop: 300; /* Máscara escura/translúcida de fundo de overlay */
  --z-modal: 400; /* Janelas de diálogo e modais centrais */
  --z-popover: 500; /* Dropdowns, selects, date pickers, popovers */
  --z-tooltip: 600; /* Tooltips — sempre acima de popovers */
  --z-toast: 1000; /* Notificações globais e alertas críticos */
}
```

> **Regra de ouro:** Nunca use um valor de `z-index` que não esteja mapeado nesta escala. Se um caso de uso não cabe na escala, discuta e expanda-a formalmente.

##### 2.2.2. Stacking Contexts Implícitos — A Armadilha Principal

**Um stacking context é criado automaticamente** por qualquer elemento que possua:

| Propriedade       | Valor que cria stacking context                                           |
| :---------------- | :------------------------------------------------------------------------ |
| `position`        | `relative`, `absolute`, `fixed`, `sticky` + qualquer `z-index` não `auto` |
| `opacity`         | Qualquer valor `< 1`                                                      |
| `transform`       | Qualquer valor diferente de `none`                                        |
| `filter`          | Qualquer valor diferente de `none`                                        |
| `backdrop-filter` | Qualquer valor diferente de `none`                                        |
| `will-change`     | `transform`, `opacity`, `filter`                                          |
| `isolation`       | `isolate`                                                                 |
| `mix-blend-mode`  | Qualquer valor diferente de `normal`                                      |
| `clip-path`       | Qualquer valor diferente de `none`                                        |

**Consequência prática:** Um dropdown com `z-index: var(--z-popover)` (500) que seja **filho de um container com `transform: translateZ(0)` ou `will-change: transform`** ficará preso dentro desse stacking context e **nunca** aparecerá acima de elementos de fora do grupo, mesmo com `z-index: 9999`.

> **Top layer:** `<dialog>` aberto com `showModal()` e elementos `popover` abertos são renderizados na *top layer*, acima de todo o documento, e ignoram `z-index` e stacking contexts dos ancestrais. Para eles, prefira os nativos ao portal manual (ver `guides/web-platform/guia-plataforma-web-moderna.md` §3.1; `popover` é Baseline Newly desde 2025-01-27, https://webstatus.dev/features/popover, acesso em 2026-12-07). A escala `--z-*` vale só para elementos fora da top layer.

```css
/* ❌ ARMADILHA COMUM: Animação no container prende z-index dos filhos */
.animated-card {
  transform: translateY(0); /* ← cria stacking context! */
  transition: transform 200ms;
}

/* Qualquer dropdown/tooltip filho de .animated-card fica confinado ao stacking context */
.animated-card .dropdown-menu {
  z-index: var(--z-popover); /* ← NÃO sobe acima de elementos externos! */
}
```

```css
/* ✅ SOLUÇÃO 1: Teleportar o overlay para o body (padrão obrigatório) */
/* Renderizar o dropdown fora do .animated-card via portal */

/* ✅ SOLUÇÃO 2: Usar isolation: auto para não criar contexto nesse elemento */
.animated-card {
  isolation: auto; /* Padrão — não cria stacking context isolado */
  transform: translateY(0);
  transition: transform 200ms;
}
```

##### 2.2.3. `isolation: isolate` — Isolamento Intencional de Grupos

Use `isolation: isolate` para criar um stacking context **explícito e intencional** que isola um grupo do resto da página, sem depender de `z-index` no contexto raiz:

```css
/* ✅ Isolar um card complexo com overlays internos */
.data-card {
  isolation: isolate; /* Cria stacking context controlado, sem transform */
  position: relative;
}

/* Os filhos usam z-index relativo ao .data-card, não ao documento */
.data-card__badge {
  position: absolute;
  z-index: 1; /* Relativo apenas ao contexto do .data-card */
}
```

**Quando usar `isolation: isolate`:**

- Em cards com badges ou ícones sobrepostos internos.
- Em seções de layout que não devem interferir nos overlays globais (modais, toasts).
- **Nunca use** em containers que são pais de dropdowns ou tooltips que precisam "escapar" para o DOM raiz.

##### 2.2.4. Portais e Teleport para Overlays — Padrão Obrigatório

Dropdowns, modais, tooltips e toasts **devem ser renderizados diretamente no `<body>` ou em um `#portal-root` dedicado**, nunca aninhados profundamente no DOM onde stacking contexts podem aprisioná-los.

```html
<!-- ✅ Estrutura recomendada do DOM -->
<body>
  <div id="app">
    <!-- Conteúdo da aplicação -->
  </div>

  <!-- Portal raiz: todos os overlays são renderizados aqui -->
  <div id="portal-root" aria-live="polite"></div>
</body>
```

| Framework | Mecanismo de Portal/Teleport                     |
| :-------- | :----------------------------------------------- |
| React     | `ReactDOM.createPortal(children, document.body)` |
| Vue 3     | `<Teleport to="body">...</Teleport>`             |
| Angular   | `Overlay` do CDK (`@angular/cdk/overlay`)        |
| Svelte    | `<svelte:body>` ou biblioteca `svelte-portal`    |
| JS puro   | `document.body.appendChild(overlayElement)`      |

> **Regra:** Nenhum componente de overlay (dropdown, modal, tooltip, select customizado, datepicker) deve ser filho de um elemento com `overflow: hidden`, `transform`, `filter` ou `will-change` sem ser teleportado para o body.

##### 2.2.5. Debugging de Z-Index & Stacking Contexts

**Fluxo de diagnóstico quando um overlay não aparece corretamente:**

```
Overlay não aparece / fica atrás de outros elementos?
  → 1. Abrir DevTools → aba "Layers": visualizar stacking contexts como camadas 3D
  → 2. Inspecionar ancestrais do overlay: procurar transform, filter, opacity < 1, will-change
  → 3. Verificar se o overlay está renderizado no portal root (#portal-root / body)
  → 4. Confirmar que z-index usa os tokens corretos da escala (--z-popover, --z-modal etc.)
  → 5. Verificar overflow: hidden em ancestrais — corta posicionados absolutos/fixos
```

```js
// ✅ Snippet de console para detectar todos stacking contexts na página
(function detectStackingContexts() {
  const all = document.querySelectorAll("*");
  const found = [];
  all.forEach((el) => {
    const s = getComputedStyle(el);
    const creates =
      s.transform !== "none" ||
      parseFloat(s.opacity) < 1 ||
      s.filter !== "none" ||
      s.isolation === "isolate" ||
      (s.willChange !== "auto" && s.willChange !== "");
    if (creates)
      found.push({ tag: el.tagName, class: el.className, id: el.id });
  });
  console.table(found);
})();
```

---

#### 2.3. Diretriz de Estilização: Tailwind CSS First & Uso Restrito de CSS/SCSS

Para assegurar consistência visual, ausência de código duplicado, zero _CSS dead code_ e bundles ultracompactos gerados via compilador JIT:

1. **Tailwind CSS como Padrão Obrigatório:** Todo o estilo de componentes e páginas deve ser construído diretamente no template com classes utilitárias do Tailwind CSS.
2. **Quando é Permitido Escrever CSS/SCSS Customizado (Exceções Estritas):**
   - Definição de **Tokens Globais e Variáveis CSS** (`:root`, `.theme-dark`, `.theme-high-contrast`).
   - Animações complexas de aceleração por hardware (`@keyframes`) com múltiplos estágios ou curvas de Bezier não padronizadas.
   - Pseudo-elementos complexos (`::before`, `::after`) com camadas e geometrias intrincadas.
   - Regras específicas de mídia de impressão (`@media print`).
   - Customização de barras de rolagem nativas via `scrollbar-color`/`scrollbar-width` (padrão; Baseline Newly desde 2025-12-12, https://webstatus.dev/features/scrollbar-color, acesso em 2026-12-07; ver `guides/web-platform/guia-plataforma-web-moderna.md` §3.2). `::-webkit-scrollbar` só como complemento legado.
3. **Proibição de Estilos Paralelos Redundantes:** É expressamente proibido criar blocos ou arquivos `.scss`/`.css` paralelos apenas para replicar regras triviais já atendidas pelo Tailwind (ex: criar classes personalizadas com apenas `display: flex`, `padding: 1rem` ou `border-radius: 0.5rem`).

---

### 🔤 3. Tipografia & Hierarquia de Leitura

A tipografia é responsável por mais de 80% da comunicação em uma interface web.

#### 3.1. Escala Tipográfica Fluida com `clamp()`

> **Regra absoluta: `font-size` nunca deve ser definido em `px` em componentes.** Use `rem` para valores fixos e `clamp()` para escalas fluidas que se adaptam ao viewport sem necessidade de breakpoints.

A função `clamp(mínimo, preferência, máximo)` garante que o texto cresça fluidamente entre os limites definidos:

```css
/* ✅ Escala Tipográfica Fluida — definida nos tokens globais (:root) */
:root {
  /* Display / H1 — de 1.75rem (28px base) a 2.5rem (40px) */
  --text-display: clamp(1.75rem, 4vw + 0.5rem, 2.5rem);

  /* Título 1 / H2 — de 1.375rem (22px) a 2rem (32px) */
  --text-h2: clamp(1.375rem, 3vw + 0.25rem, 2rem);

  /* Título 2 / H3 — de 1.125rem (18px) a 1.5rem (24px) */
  --text-h3: clamp(1.125rem, 2vw + 0.25rem, 1.5rem);

  /* Subtítulo / H4 — de 1rem (16px) a 1.25rem (20px) */
  --text-h4: clamp(1rem, 1.5vw + 0.1rem, 1.25rem);

  /* Corpo (Base) — fixo em 1rem — nunca abaixo de 16px em base 16 */
  --text-body: 1rem;

  /* Secundário / Small — de 0.8125rem a 0.875rem */
  --text-small: clamp(0.8125rem, 1vw + 0.1rem, 0.875rem);

  /* Legenda / Micro — de 0.6875rem a 0.75rem */
  --text-micro: clamp(0.6875rem, 0.8vw + 0.05rem, 0.75rem);
}
```

| Nível / Tag            | Token                 | Peso (Weight)    | Entrelinha (`line-height`) | Espaçamento (`letter-spacing`) |
| :--------------------- | :-------------------- | :--------------- | :------------------------- | :----------------------------- |
| **Display / H1**       | `var(--text-display)` | `700 (Bold)`     | `1.2`                      | `-0.025em`                     |
| **Título 1 / H2**      | `var(--text-h2)`      | `600 (Semibold)` | `1.25`                     | `-0.02em`                      |
| **Título 2 / H3**      | `var(--text-h3)`      | `600 (Semibold)` | `1.3`                      | `-0.015em`                     |
| **Subtítulo / H4**     | `var(--text-h4)`      | `600 (Semibold)` | `1.35`                     | `-0.01em`                      |
| **Corpo (Base)**       | `var(--text-body)`    | `400 (Regular)`  | `1.5`                      | `0em`                          |
| **Corpo Enfático**     | `var(--text-body)`    | `500 (Medium)`   | `1.5`                      | `0em`                          |
| **Secundário / Small** | `var(--text-small)`   | `400 (Regular)`  | `1.4`                      | `0em`                          |
| **Legenda / Micro**    | `var(--text-micro)`   | `500 (Medium)`   | `1.3`                      | `+0.01em`                      |

```css
/* ✅ DO: Tokens de tipo fluido nos componentes */
h1 {
  font-size: var(--text-display);
}
h2 {
  font-size: var(--text-h2);
}
.caption {
  font-size: var(--text-micro);
}

/* ❌ DON'T: Tamanhos fixos em px nos componentes */
h1 {
  font-size: 32px;
} /* ← proibido */
.caption {
  font-size: 12px;
} /* ← proibido */
```

#### 3.2. Regras de Ouro de Tipografia & Optical Sizing (Apple Typography Guidelines)

1. **Comprimento de Linha de Leitura (_Measure_):** Parágrafos devem conter entre **45 e 75 caracteres por linha** (idealmente `max-w-prose` ou `max-width: 65ch`). A unidade `ch` é a ferramenta correta — adapta-se ao tamanho da fonte.
2. **Entrelinha Inversa ao Tamanho (_Leading / Line Height_):** Títulos display gigantes exigem entrelinhas comprimidas (`1.05` a `1.15`). Textos médios de título usam `1.2` a `1.3`. Textos de leitura contínua exigem entrelinha confortável (`1.5` a `1.6`). A regra de ouro é: **quanto maior o tamanho da fonte, menor deve ser a entrelinha proporcional**.
3. **Tracking Calibrado por Tamanho (Letter-Spacing Específico):**
   - **Display / Títulos Grandes:** Exigem tracking **negativo** (`-0.02em` a `-0.025em`) para evitar que as letras pareçam visualmente dispersas conforme a escala aumenta.
   - **Corpo de Texto:** Tracking neutro (`0em`).
   - **Micro-Tipografia / Legendas / Rótulos em Alta Densidade:** Exigem tracking **positivo** (`+0.01em` a `+0.02em`) para garantir distinção de glifos em tamanhos reduzidos.
   - _Nunca utilize um valor fixo único de `letter-spacing` para toda a aplicação._
4. **Dimensionamento Óptico Automático (_Optical Sizing_):** Sempre declare `font-optical-sizing: auto;` em fontes variáveis (como _Inter_ e _SF Pro_), permitindo que os glifos ajustem espessuras de haste e contrastes automaticamente de acordo com o tamanho renderizado.
5. **Hierarquia por Peso e Dimensão Conjunta:** Construa hierarquia combinando **peso + tamanho + entrelinha** como um conjunto unificado, e não apenas alterando `font-size`. Destaque com peso tipográfico (`500` / `600`) para conferir presença sem roubar espaço vertical.
6. **Respeito a Tamanhos Dinâmicos (Dynamic Type):** Todo layout deve escalar solidariamente com o texto do usuário (`rem`/`em`, nunca `px` rígido). Componentes que quebram com fontes ampliadas violam acessibilidade e usabilidade básica.
7. **Font Pairing:** Use no máximo duas famílias tipográficas — uma fonte com personalidade para títulos (ex: _Inter_, _Outfit_, _Plus Jakarta Sans_) e uma altamente legível e neutra para dados (_Inter_, _Geist_, _Roboto_). Priorize a fonte de sistema (`system-ui`) como base nativa quando viável.

#### 3.3. Fonte Padrão Canônica do Sistema

Salvo especificação explícita em contrário, a família tipográfica padrão oficial é **Inter** (com `Roboto` como suporte auxiliar/fallback para dados):

```css
:root {
  --font-family-base:
    "Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
    "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-family-mono:
    ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

body {
  font-family: var(--font-family-base);
  font-size: 1rem; /* Herda o base-16px do navegador */
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  font-feature-settings:
    "kern" 1,
    "liga" 1,
    "tnum" 1; /* tnum para tabelas financeiras */
}
```

#### 3.4. Iconografia & Biblioteca Padrão de Ícones

A consistência iconográfica é indispensável para reconhecimento visual e harmonia estética:

1. **Biblioteca Padrão Mandatória:** Utilize sempre a biblioteca de ícones padronizada do sistema — por padrão, **Material Symbols Outlined** (ou **Material Icons**).
2. **Proibição Estrita de Mistura (_No Icon Slop_):** É expressamente proibido mesclar diferentes bibliotecas de ícones na mesma aplicação ou tela (ex: misturar FontAwesome, Lucide e Material Symbols).
3. **Escala Padronizada de Tamanhos de Ícones** (use `em` ou tokens — nunca `px` em componentes):
   - **Micro (`1em`):** Badges, micro-tags, sufixos compactos de inputs.
   - **Padrão de Interface (`1.25em`):** Botões, itens de menu lateral, alertas de campos.
   - **Destaque / Ação (`1.5em`):** Títulos de cartões, botões de ação flutuantes, headers de modais.
   - **Hero / Empty States (`2.5em` a `3em`):** Ilustrações de estado vazio e feedbacks centrais.
4. **Acessibilidade em Ícones:**
   - **Ícone Decorativo:** Quando acompanhado de texto visível, declare sempre `aria-hidden="true"`.
   - **Ícone como Ação Isolada (Icon-only Button):** Exija `aria-label="Descrição da ação"` no botão ou `<span class="sr-only">Texto</span>`.
5. **Imunidade a Tradutores Automáticos (`data-icon` + `::before`):**
   - **Problema:** Fontes com ligaduras (Material Symbols / Material Icons) renderizadas como *text node* (`<span class="material-symbols-outlined">search</span>`) são reescritas por tradutores de navegador/extensões (ex.: `search` → `pesquisar`), quebrando o glifo em texto literal visível na tela. Atributos `translate="no"` e `.notranslate` não bastam porque extensões de tradução ignoram esses hints.
   - **Regra Obrigatória:** Todo elemento `.material-symbols-outlined` ou `.material-icons` **DEVE** permanecer com o corpo/text node **vazio** e receber o nome da ligadura via atributo `data-icon`, injetado via pseudo-elemento CSS (`templates/design/tokens.css`):

```css
.material-symbols-outlined[data-icon]::before,
.material-icons[data-icon]::before {
  content: attr(data-icon);
}
```

```html
<!-- ❌ DON'T: Text node traduzível dentro da tag -->
<span class="material-symbols-outlined" aria-hidden="true">search</span>
<span class="material-symbols-outlined">{{ icone() }}</span>

<!-- ✅ DO: Nó de texto vazio + atributo data-icon (estático ou binding) -->
<span class="material-symbols-outlined" data-icon="search" aria-hidden="true"></span>
<!-- Angular: -->
<span class="material-symbols-outlined" [attr.data-icon]="icone()" aria-hidden="true"></span>
<!-- React / JSX / Svelte: -->
<span className="material-symbols-outlined" data-icon={icone} aria-hidden="true" />
```

   - **Prevenção em CI/SAST:** Adicione verificação estática AST nos templates do projeto para falhar o build/audit caso qualquer elemento `.material-symbols-outlined` ou `.material-icons` possua conteúdo textual interno não vazio.

---

### 🎨 4. Cores, Contraste e Tokens Semânticos

Cores constroem significado e direcionam a atenção para o que realmente importa.

> **⚠️ Regra Crítica — Zero Hex Hardcoded em Componentes:**
> Valores hexadecimais e rgba literais são **permitidos exclusivamente** na definição dos tokens CSS no bloco `:root` / tema. **Nunca** copie um hex diretamente em um seletor de componente, classe utilitária customizada ou arquivo de estilo de módulo. Todo acesso a cor deve ser via `var(--nome-do-token)`. Isso garante que todos os temas funcionem automaticamente.

```css
/* ❌ DON'T: Hex hardcoded em componente — quebra dark mode e alto contraste */
.card-title {
  color: #0f172a; /* ← proibido */
  background: #f8fafc; /* ← proibido */
}

/* ✅ DO: Sempre via tokens semânticos */
.card-title {
  color: var(--text-primary);
  background: var(--surface-canvas);
}
```

#### 4.1. A Regra 60-30-10 da Distribuição de Cor

- **60% Cor Dominante Neutra:** Fundos, telas, superfícies de cartões (`canvas`, `surface`, `card`).
- **30% Cor Estrutural / Secundária:** Tipografia principal, bordas, ícones neutros, tabelas (`ink`, `slate`, `border`).
- **10% Cor de Acento / Ação Principal:** Botões primários, links ativos, badges de status, indicadores de foco (`primary`, `brand`).

#### 4.2. Tokens Semânticos de Superfície e Conteúdo

```css
/* ==========================================================================
   TEMA 1: CLARO (Light Theme - Padrão Corporativo Arejado)
   ========================================================================== */
:root,
.theme-light {
  /* Superfícies & Fundos */
  --surface-canvas: #f8fafc;
  --surface-card: #ffffff;
  --surface-subtle: #f1f5f9;
  --surface-overlay: rgba(15, 23, 42, 0.4);

  /* Textos & Conteúdo */
  --text-primary: #0f172a; /* Contraste ≥ 12:1 */
  --text-secondary: #475569; /* Contraste ≥ 6.92:1 (AA) */
  --text-muted: #56647a; /* Contraste ≥ 5.48:1 (AA) */
  --text-inverse: #ffffff;
  --text-on-primary: #ffffff;

  /* Linhas & Divisores */
  --border-subtle: rgba(0, 0, 0, 0.06);
  --border-default: #e2e8f0;
  --border-strong: #cbd5e1;
  --border-focus: #3b82f6;

  /* Ações & Semântica */
  --color-primary: #1e6ef4;
  --color-primary-hover: #1557c0;
  --color-primary-subtle: rgba(30, 110, 244, 0.08);
  --status-success: #10b981;
  --status-success-subtle: #ecfdf5;
  --status-warning: #f59e0b;
  --status-warning-subtle: #fffbeb;
  --status-danger: #ef4444;
  --status-danger-text: #b91c1c; /* Contraste >= 5.91:1 sobre #ffffff e #fef2f2 (WCAG 2.2 AA) */
  --status-danger-subtle: #fef2f2;
  --status-info: #0284c7;
  --status-info-subtle: #f0f9ff;

  /* Efeito Glass */
  --glass-bg: rgba(255, 255, 255, 0.82);
  --glass-border: rgba(226, 232, 240, 0.8);
  --glass-blur: blur(12px) saturate(160%);
}

/* ==========================================================================
   TEMA 2: ESCURO (Dark Mode - Conforto Visual & Profundidade)
   ========================================================================== */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]):not(.theme-light):not([data-theme="high-contrast"]):not(.theme-high-contrast) {
    /* Superfícies em Camadas — Elevação por Luminosidade, não por sombra */
    --surface-canvas: #0f172a;
    --surface-card: #1e293b;
    --surface-subtle: #334155;
    --surface-overlay: rgba(0, 0, 0, 0.6);

    --text-primary: #f8fafc; /* Contraste ≥ 13:1 */
    --text-secondary: #cbd5e1; /* Contraste ≥ 6.97:1 (AA) */
    --text-muted: #aab5c6; /* Contraste ≥ 5.00:1 (AA) */
    --text-inverse: #0f172a;
    --text-on-primary: #ffffff;

    --border-subtle: rgba(255, 255, 255, 0.08);
    --border-default: #334155;
    --border-strong: #475569;
    --border-focus: #60a5fa;

    --color-primary: #3b82f6;
    --color-primary-hover: #2563eb;
    --color-primary-subtle: rgba(59, 130, 246, 0.12);
    --status-success: #34d399;
    --status-success-subtle: rgba(52, 211, 153, 0.12);
    --status-warning: #fbbf24;
    --status-warning-subtle: rgba(251, 191, 36, 0.12);
    --status-danger: #f87171;
    --status-danger-text: #fca5a5;
    --status-danger-subtle: rgba(248, 113, 113, 0.12);
    --status-info: #38bdf8;
    --status-info-subtle: rgba(56, 189, 248, 0.12);

    --glass-bg: rgba(15, 23, 42, 0.82);
    --glass-border: rgba(255, 255, 255, 0.08);
    --glass-blur: blur(12px) saturate(180%);
  }
}

:root[data-theme="dark"],
:root.theme-dark,
[data-theme="dark"],
.theme-dark {
  --surface-canvas: #0f172a;
  --surface-card: #1e293b;
  --surface-subtle: #334155;
  --surface-overlay: rgba(0, 0, 0, 0.6);

  --text-primary: #f8fafc;
  --text-secondary: #cbd5e1; /* Contraste ≥ 6.97:1 (AA) */
  --text-muted: #aab5c6; /* Contraste ≥ 5.00:1 (AA) */
  --text-inverse: #0f172a;
  --text-on-primary: #ffffff;

  --border-subtle: rgba(255, 255, 255, 0.08);
  --border-default: #334155;
  --border-strong: #475569;
  --border-focus: #60a5fa;

  --color-primary: #3b82f6;
  --color-primary-hover: #2563eb;
  --color-primary-subtle: rgba(59, 130, 246, 0.12);
  --status-success: #34d399;
  --status-success-subtle: rgba(52, 211, 153, 0.12);
  --status-warning: #fbbf24;
  --status-warning-subtle: rgba(251, 191, 36, 0.12);
  --status-danger: #f87171;
  --status-danger-text: #fca5a5;
  --status-danger-subtle: rgba(248, 113, 113, 0.12);
  --status-info: #38bdf8;
  --status-info-subtle: rgba(56, 189, 248, 0.12);

  --glass-bg: rgba(15, 23, 42, 0.82);
  --glass-border: rgba(255, 255, 255, 0.08);
  --glass-blur: blur(12px) saturate(180%);
}

/* ==========================================================================
   TEMA 3: ALTO CONTRASTE (High Contrast - WCAG AAA & Baixa Visão)
   ========================================================================== */
@media (prefers-contrast: more) {
  :root:not([data-theme="light"]):not(.theme-light) {
    --surface-canvas: #000000;
    --surface-card: #090d16;
    --surface-subtle: #172033;
    --surface-overlay: rgba(0, 0, 0, 0.85);

    --text-primary: #ffffff; /* Contraste ≥ 15:1 */
    --text-secondary: #facc15; /* Amarelo de altíssima legibilidade */
    --text-muted: #fef08a;
    --text-inverse: #000000;
    --text-on-primary: #000000;

    --border-subtle: #facc15;
    --border-default: #facc15;
    --border-strong: #ffffff;
    --border-focus: #ffffff;

    --color-primary: #facc15;
    --color-primary-hover: #eab308;
    --color-primary-subtle: rgba(250, 204, 21, 0.2);
    --status-success: #4ade80;
    --status-success-subtle: rgba(74, 222, 128, 0.2);
    --status-warning: #facc15;
    --status-warning-subtle: rgba(250, 204, 21, 0.2);
    --status-danger: #f87171;
    --status-danger-text: #fecaca;
    --status-danger-subtle: rgba(248, 113, 113, 0.2);
    --status-info: #38bdf8;
    --status-info-subtle: rgba(56, 189, 248, 0.2);

    /* Glass completamente desabilitado no alto contraste */
    --glass-bg: var(--surface-card);
    --glass-border: var(--border-default);
    --glass-blur: none;
  }
}

:root[data-theme="high-contrast"],
:root.theme-high-contrast,
[data-theme="high-contrast"],
.theme-high-contrast {
  --surface-canvas: #000000;
  --surface-card: #090d16;
  --surface-subtle: #172033;
  --surface-overlay: rgba(0, 0, 0, 0.85);

  --text-primary: #ffffff;
  --text-secondary: #facc15;
  --text-muted: #fef08a;
  --text-inverse: #000000;
  --text-on-primary: #000000;

  --border-subtle: #facc15;
  --border-default: #facc15;
  --border-strong: #ffffff;
  --border-focus: #ffffff;

  --color-primary: #facc15;
  --color-primary-hover: #eab308;
  --color-primary-subtle: rgba(250, 204, 21, 0.2);
  --status-success: #4ade80;
  --status-success-subtle: rgba(74, 222, 128, 0.2);
  --status-warning: #facc15;
  --status-warning-subtle: rgba(250, 204, 21, 0.2);
  --status-danger: #f87171;
  --status-danger-text: #fecaca;
  --status-danger-subtle: rgba(248, 113, 113, 0.2);
  --status-info: #38bdf8;
  --status-info-subtle: rgba(56, 189, 248, 0.2);

  --glass-bg: var(--surface-card);
  --glass-border: var(--border-default);
  --glass-blur: none;
}

/* ==========================================================================
   SUPORTE A CORES FORÇADAS DO SO (Windows High Contrast / macOS Increase Contrast)
   ========================================================================== */
@media (forced-colors: active) {
  :root {
    --color-primary: ButtonText;
    --border-focus: Highlight;
    --text-primary: CanvasText;
    --surface-canvas: Canvas;
    --glass-bg: Canvas;
    --glass-blur: none;
  }

  :focus-visible {
    outline: 2px solid Highlight !important;
  }
}
```

**Razões de contraste de `text-secondary` e `text-muted` (WCAG 2.2, luminância relativa, calculadas em 2026-12-07 sobre os tokens de `templates/design/tokens.json`):**

| Tema | Token | Cor do texto | Sobre `surface-canvas` | Sobre `surface-card` | Sobre `surface-subtle` | Conformidade |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Claro | `text-secondary` | `#475569` | 7.24:1 | 7.58:1 | 6.92:1 | AA em todas as superfícies |
| Claro | `text-muted` | `#56647a` | 5.74:1 | 6.00:1 | 5.48:1 | AA em todas as superfícies |
| Escuro | `text-secondary` | `#cbd5e1` | 12.02:1 | 9.85:1 | 6.97:1 | AA em todas as superfícies |
| Escuro | `text-muted` | `#aab5c6` | 8.62:1 | 7.06:1 | 5.00:1 | AA em todas as superfícies |

- No escuro, `text-secondary` sobe para `#cbd5e1` porque `#94a3b8` reprova sobre `surface-subtle` (4.04:1); `text-muted` (`#aab5c6`) fica abaixo dele na hierarquia e passa AA em todas as superfícies.
- **Uso permitido de `text-muted`:** apenas texto secundário (legendas, metadados, rótulos auxiliares). Como nenhuma combinação atinge 7:1 em `surface-subtle`, **não** use `text-muted` para corpo de texto nem para conteúdo que o usuário precisa ler para concluir uma tarefa; use `text-secondary` ou `text-primary` nesses casos.
#### 4.3. Diretrizes de Planejamento para Dark Mode e Alto Contraste

O suporte a múltiplos temas deve ser estrutural e não um ajuste cosmético tardio:

1. **Ergonomia do Dark Mode & Compensação Ótica (Anti-Halation):**
   - **Nunca use preto puro (`#000000`) para o fundo nem branco puro (`#ffffff`) para textos contínuos:** O contraste absoluto gera espalhamento de luz intraocular na retina (*halation effect*), desfocando as bordas dos caracteres e provocando fadiga visual severa. Adote como base um fundo grafite ou slate profundo (`--surface-canvas: #0f172a` ou `oklch(0.15 0.01 260)`) e tipografia em cinza claro suavizado (`--text-primary: #f1f5f9` ou `oklch(0.94 0.01 260)`).
   - **Espaço de Cores Perceptual OKLCH:** Recomenda-se a adoção de **OKLCH (`oklch(L C H)`)** para a parametrização de paletas do design system. Ao contrário do RGB/HEX ou HSL, o OKLCH é **perceptualmente uniforme**: manter o valor de Luminosidade ($L$) inalterado garante que cores de matizes diferentes (azul, verde, amarelo) tenham exatamente a mesma percepção de brilho e contraste na retina humana, eliminando aberrações visuais e saltos de contraste em trocas de tema.
   - **Elevação por Luminosidade:** No tema escuro, sombras tornam-se quase invisíveis. A hierarquia de modais, drawers e cartões deve ser comunicada clareando progressivamente a cor de fundo da superfície (`canvas → card → subtle`).
   - **Desaturação de Cores:** Os tokens de dark mode já refletem variações mais claras e suaves das cores primárias.
2. **Arquitetura do Tema de Alto Contraste (WCAG AAA):**
   - **Razões Extremas de Contraste:** Todos os textos devem cumprir ou exceder a razão de **7:1** (Nível AAA) contra o fundo.
   - **Bordas Obrigatórias:** Desative sombras difusas e substitua por bordas sólidas de contraste extremo.
   - **Eliminação de Transparências e Blurs:** Veja seção 4.4 abaixo.
   - **`@media (forced-colors: active)`:** Já incluído nos tokens acima para compatibilidade com Windows High Contrast e macOS Increase Contrast.

#### 4.4. Efeitos Especiais: Materiais Translúcidos, Profundidade & Backdrop Filters (Apple Materials & Depth)

O efeito de material translúcido (`backdrop-filter: blur()`) atua como uma **camada funcional flutuante** que organiza a estrutura da página sem roubar o foco do conteúdo principal que corre por baixo.

##### Diretrizes de Materiais e Profundidade:

1. **O Peso do Material Codifica a Hierarquia:**
   - **Materiais Escuros e Densos:** Delimitam regiões estruturais estáveis (sidebars, painéis de navegação de fundo).
   - **Materiais Claros e Leves:** Chamam a atenção para elementos interativos imediatos (botões, barras de ferramentas flutuantes, chips).
   - **Proibição Expressa de Empilhamento Translúcido:** _Nunca empilhe uma superfície translúcida clara sobre outra superfície translúcida clara._ A legibilidade tipográfica colapsa imediatamente e o ruído visual se torna inaceitável.
2. **Superfícies Maiores Devem Parecer Mais Espessas:**
   - Telas amplas e sheets modais exigem maior raio de blur e sombras mais profundas do que pequenos menus ou tooltips.
   - Adote sombras sensíveis ao contexto: sombras mais densas sobre conteúdos ruidosos/textuais para assegurar separação óptica; sombras sutis sobre fundos homogêneos.
3. **Escurecimento para Foco vs. Separação sem Quebra de Fluxo:**
   - **Tarefas Modais:** Emparelhe a superfície com um scrim escurecido (`backdrop: bg-slate-900/40`) e empurre ligeiramente o plano de fundo para trás/baixo. Para sheets empilhadas (_stacked sheets_), escureça e recue progressivamente cada camada pai.
   - **Painéis Paralelos Não-Bloqueantes:** Utilize translucidez e offset vertical **sem scrim escuro**, preservando o fluxo de leitura ininterrupto da aplicação.
4. **Vibrância e Tipografia sobre Superfícies Translúcidas:**
   - Sobre vidro ou fundos com blur, não use texto cinza plano e fraco. Aplique tipografia com contraste reforçado, peso ligeiramente mais firme (`500` em vez de `400`) e um toque de tracking. Aplique a cor principal em uma camada sólida de base, nunca no plano translúcido frontal.
5. **Scroll Edge Effects em Vez de Divisores Rígidos:**
   - Em vez de traçar uma borda dura de `1px` sob o header sticky fixo, aplique uma máscara suave de gradiente/blur onde o conteúdo em scroll encontra a barra flutuante — ativando a translucidez somente quando o conteúdo rolar fisicamente sob o chrome da interface.
6. **Materialização Dinâmica na Entrada/Saída:**
   - Ao exibir ou recolher superfícies de vidro, anime o raio de blur simultaneamente com a escala e opacidade. Isso faz com que a superfície seja percebida como um **material físico chegando ao espaço**, em vez de um simples fade-in plano de pixels.

**✅ Quando Usar Glass/Blur:**

- Headers, navbars e toolbars flutuando sobre conteúdo scrollável.
- Sidebars deslizantes e bottom sheets.
- O fundo **atrás** do elemento deve ter contraste suficiente **sem** o blur para o caso de fallback.

**❌ Quando Não Usar Glass/Blur:**

- Em qualquer elemento dentro do alto contraste (`prefers-contrast: more`).
- Quando `forced-colors: active` está ativo (Windows High Contrast).
- Quando `prefers-reduced-transparency: reduce` está ativo.
- Sobre textos densos — o blur nunca deve comprometer a leitura.

```css
/* ✅ Barra de ferramentas com material translúcido refinado */
.apple-translucent-toolbar {
  background: rgba(255, 255, 255, 0.65);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  border-top: 1px solid rgba(255, 255, 255, 0.4); /* Linha de luz capturada pela borda do material */
}

/* Materialização elegante: escala e blur animados juntos */
@keyframes materialize-surface {
  from {
    opacity: 0;
    transform: scale(0.96);
    backdrop-filter: blur(0px);
  }
  to {
    opacity: 1;
    transform: scale(1);
    backdrop-filter: blur(20px);
  }
}

/* Fallback mandatório para acessibilidade: prefers-reduced-transparency */
@media (prefers-reduced-transparency: reduce) {
  .apple-translucent-toolbar {
    background-color: var(--surface-card);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    border-top: 1px solid var(--border-default);
  }
}

/* Forced colors: ignorar efeitos visuais e respeitar sistema operacional */
@media (forced-colors: active) {
  .apple-translucent-toolbar {
    background-color: Canvas;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    border: 1px solid ButtonText;
  }
}
```

---

### ♿ 5. Acessibilidade Universal (WCAG 2.2 Níveis AA e AAA)

Acessibilidade não é opcional nem recurso para "depois". É um requisito básico de engenharia.

#### 5.1. Regras de Contraste Cromático & Algoritmo Perceptual (APCA)

##### 1. Métricas Canônicas WCAG 2.2:
- **Texto Normal (< 18pt / 24px regular):** Proporção de contraste mínima de **4.5:1** (Nível AA) ou **7.0:1** (Nível AAA) contra o fundo.
- **Texto Grande (≥ 18pt / 24px regular ou ≥ 14pt / 18.6px bold):** Proporção mínima de **3.0:1** (AA) ou **4.5:1** (AAA).
- **Componentes de Interface & Ícones Essenciais:** Proporção mínima de **3.0:1** contra elementos adjacentes.
- **Aviso:** Nunca transmita informação **apenas pela cor**. Sempre acompanhe com texto, ícone explicativo ou padrão gráfico.

##### 2. Contraste Perceptual Avançado (APCA - Advanced Perceptual Contrast Algorithm):
Enquanto a razão tradicional da WCAG 2.x calcula luminosidade relativa simples (ignorando a fisiologia ocular), o algoritmo **APCA ($L_c$)** modela como a retina humana e o córtex visual percebem contrastes sob diferentes polaridades e tamanhos tipográficos:
> ⚠️ O APCA é referência complementar e **não normativa**: a WCAG 3 ainda é Working Draft e não fixou o algoritmo de contraste; conformidade legal continua medida pela razão da WCAG 2.2 (4.5:1 texto, 3:1 texto grande e componentes).

- **Texto de Leitura Contínua (Corpo 16px regular):** Contraste mínimo de **$L_c \ge 75$**.
- **Títulos e Destaques (≥ 24px regular ou ≥ 18px bold):** Contraste mínimo de **$L_c \ge 60$**.
- **Textos Secundários, Placeholders e Legendas:** Contraste mínimo de **$L_c \ge 45$** (proibido qualquer texto abaixo de $L_c 45$).
- **Polaridade Inversa (Dark Mode):** Texto claro sobre fundo escuro sofre espalhamento óptico (*halation/irradiação*). O APCA compensa isso reduzindo a necessidade de brilho extremo para preservar a nitidez das bordas das fontes.

---

#### 5.2. Novos Critérios Mandatórios da WCAG 2.2

A versão **WCAG 2.2 (Recomendação W3C Oficial)** introduz critérios de conformidade mandatórios que devem ser validados em toda interface:

1. **Critério 2.5.8 — Tamanho do Alvo Interativo Mínimo (Target Size - Minimum, Nível AA):**
   - Todo elemento interativo clicável ou tocável (botões, links, checkboxes, ícones de ação) deve possuir uma área delimitada de pelo menos **$24 \times 24\text{px}$**, ou um espaçamento (*spacing clearance*) ao redor tal que uma circunferência imaginária de $24\text{px}$ centrada no elemento não intercepte nenhum outro elemento interativo.
   - *Nota Ergonômica:* Embora o padrão regulatório mínimo da WCAG 2.2 seja $24\text{px}$, para telas de toque móveis mantenha a recomendação ergonômica de **$44 \times 44\text{px}$** (WCAG 2.5.5, nível AAA / Apple HIG).
2. **Critérios 2.4.11 e 2.4.12 — Foco Não Obscurecido (Focus Not Obscured, Níveis AA e AAA):**
   - Quando um elemento de interface recebe foco via teclado, ele **não pode ser totalmente encoberto** (Nível AA) ou **parcialmente encoberto** (Nível AAA) por componentes fixos, flutuantes ou com `position: sticky` (como barras de navegação fixas, banners de consentimento de cookies, chats de suporte ou gavetas inferiores).
   - *Solução Arquitetural em CSS:* Configure `scroll-padding-top` no elemento raiz/container de scroll (`html { scroll-padding-top: var(--header-height, 4rem); }`) ou `scroll-margin-top` nos componentes interativos, assegurando que o scroll automático do navegador posicione o componente focado inteiramente dentro da área visível desobstruída.
3. **Critério 3.3.8 — Autenticação Acessível (Accessible Authentication - Minimum, Nível AA):**
   - O fluxo de autenticação e recuperação de credenciais **não deve depender exclusivamente de um teste cognitivo de memória** (memorizar senhas alfanuméricas complexas sem poder colar, resolver cálculos aritméticos, puzzles de arrastar ou captchas com distorção visual).
   - *Implementação Obrigatória:* Permitir colagem de texto em campos de senha (`paste` liberado), fornecer atributos HTML de preenchimento automático para gerenciadores de senhas (`autocomplete="username"`, `autocomplete="current-password"`), e disponibilizar suporte nativo a **Passkeys (FIDO2 / WebAuthn)**.
4. **Critério 2.5.7 — Movimentos de Arrasto (Dragging Movements, Nível AA):** toda função operada por arrasto (reordenar colunas ou cards, sliders, kanban) tem alternativa de ponteiro único sem arrastar (botões mover para cima/baixo, clique no trilho do slider).
5. **Critério 3.2.6 — Ajuda Consistente (Consistent Help, Nível A):** mecanismos de ajuda repetidos entre páginas (contato, chat, FAQ) aparecem na mesma ordem relativa em todas elas.
6. **Critério 3.3.7 — Entrada Redundante (Redundant Entry, Nível A):** dado já informado no mesmo processo (ex.: endereço de entrega → cobrança) vem preenchido ou selecionável, nunca redigitado.
7. **Critérios AAA 2.4.13 (Aparência do Foco) e 3.3.9 (Autenticação Acessível Aprimorada):** indicador de foco com área ≥ perímetro de 2 CSS px e contraste ≥ 3:1 entre estados focado e não focado; o 3.3.9 retira as exceções "reconhecer objetos" e "conteúdo pessoal" do 3.3.8 (restam só método alternativo ou mecanismo de assistência).
8. **Critério 4.1.1 (Parsing) foi removido (obsoleto) na WCAG 2.2:** não reprove auditoria por HTML malformado sob esse critério; os problemas reais de nome/papel/estado continuam cobertos pelo 4.1.2.

Fonte dos itens 4 a 8: https://www.w3.org/TR/WCAG22/ (acesso em 2026-12-07).

---

#### 5.3. Navegação Completa por Teclado & Gestão de Foco

1. **Foco Visível Obrigatório (`:focus-visible`):** Nunca use `outline: none` sem fornecer um anel de foco. Use `:focus-visible` (não `:focus`) para não mostrar o ring em cliques de mouse.

```html
<!-- ✅ Exemplo Canônico de Foco e Acessibilidade em Botão -->
<button
  type="button"
  class="btn-primary"
  aria-label="Exportar relatório de despesas em formato PDF"
  aria-busy="false"
>
  <svg aria-hidden="true" class="icon-md">...</svg>
  <span>Exportar PDF</span>
</button>
```

```css
/* ✅ Anel de Foco Acessível Universal */
:focus-visible {
  outline: 2px solid transparent;
  outline-offset: 2px;
  box-shadow:
    0 0 0 2px var(--surface-card),
    0 0 0 4px var(--border-focus);
}

:focus:not(:focus-visible) {
  outline: none;
  box-shadow: none;
}
```

2. **Ordem Lógica do DOM:** A navegação por tecla `Tab` deve seguir rigorosamente a ordem visual da tela.
3. **Trap de Foco em Modais com `inert`:** Use o atributo `inert` no conteúdo de fundo ao abrir modais — superior ao trap manual via JS.

```html
<!-- ✅ Gestão de foco com atributo inert (nativo, todos os browsers modernos) -->
<main id="app-content" inert>
  <!-- Conteúdo principal inacessível enquanto modal está aberto -->
</main>

<dialog id="confirm-modal" aria-labelledby="modal-title">
  <h2 id="modal-title">Confirmar exclusão</h2>
  <button autofocus>Cancelar</button>
  <button>Excluir</button>
</dialog>
```

4. **Prefira `<dialog>` nativo:** Gerencia trap de foco, `Esc` para fechar e `aria-modal` automaticamente.
5. **Skip Links:** Forneça atalho de pular para o conteúdo principal.

```html
<a href="#main-content" class="skip-link">Pular para o conteúdo principal</a>
```

```css
.skip-link {
  position: absolute;
  transform: translateY(-100%);
  transition: transform 150ms ease-out;
  padding: 0.5rem 1rem;
  background: var(--color-primary);
  color: var(--text-on-primary);
  border-radius: 0 0 0.5rem 0.5rem;
  z-index: var(--z-toast);
}

.skip-link:focus {
  transform: translateY(0);
}
```

6. **`aria-live` para Conteúdo Dinâmico:** Sempre que conteúdo mudar dinamicamente (toasts, resultados de busca, erros de validação), anuncie para leitores de tela:

```html
<!-- Anúncios polidos (não interrompem leitura atual) -->
<div
  aria-live="polite"
  aria-atomic="true"
  class="sr-only"
  id="status-announcer"
></div>

<!-- Alertas críticos (interrompem imediatamente) -->
<div
  role="alert"
  aria-live="assertive"
  class="sr-only"
  id="alert-announcer"
></div>
```

#### 5.4. Acessibilidade Motora & Alvos de Toque (_Touch Targets_)

- **Tamanho Mínimo de Alvo Interativo:** Todo elemento clicável ou tocável deve ter área de pelo menos **`2.75rem` × `2.75rem`** (equivalente a 44px em base 16) — WCAG 2.5.5 (AAA); o mínimo AA do critério 2.5.8 é 24px.
- **Espaçamento entre Alvos:** Pelo menos `0.5rem` (8px) entre elementos tocáveis adjacentes.
- **Para ícones pequenos:** Expanda a área de toque com padding, não o ícone em si:

```css
/* ✅ Área de toque 44px para ícone menor */
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.75rem; /* ~44px */
  min-height: 2.75rem; /* ~44px */
}
```

#### 5.5. Acessibilidade Sensorial, Movimento Reduzido & Transparência (Apple Sensory Standards)

Movimento reduzido e mitigação sensorial não significam eliminar o feedback — significam oferecer um equivalente calmo, suave e não-vestibular. O sistema deve responder a **três sinais independentes do usuário**:

1. **`prefers-reduced-motion: reduce`:**
   - Substitua animações de deslizamento amplo, rotações e molas oscilantes por **cross-fades suaves de opacidade** (`transition: opacity 200ms ease`).
   - Remova o overshoot e o bounce de qualquer mola ativa.
   - Mantenha mudanças de cor, contorno e opacidade que auxiliem na compreensão do estado.
   - **Prevenção Vestibular Crítica:** Evite planos de fundo animados que ocupem a tela inteira, oscilações cíclicas lentas (~0.2 Hz) e saltos abruptos de luminosidade na troca de tema. Torne elementos grandes semitranslúcidos durante grandes reposicionamentos e use fade-out/fade-in ao mover grandes superfícies.
2. **`prefers-reduced-transparency: reduce`:**
   - Torne superfícies translúcidas sólidas ou foscas: aumente a opacidade do fundo para 100% e remova o `backdrop-filter: blur()`.
3. **`prefers-contrast: more`:**
   - Utilize fundos praticamente sólidos com bordas explícitas, espessas e de alto contraste.

```css
/* ✅ 1. Respeito estrito a prefers-reduced-motion: cross-fades em vez de translações/molas */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }

  /* Transição de opacidade permitida: não afeta o sistema vestibular */
  .fade-transition,
  .sheet-surface,
  .modal-dialog {
    transition: opacity 200ms ease !important;
    transform: none !important;
  }
}

/* ✅ 2. Respeito a prefers-reduced-transparency: fundos sólidos e sem blur */
@media (prefers-reduced-transparency: reduce) {
  .translucent-chrome,
  .apple-translucent-toolbar {
    background-color: var(--surface-card) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
  }
}

/* ✅ 3. Respeito a prefers-contrast: borda de alto contraste e fundos semitransparentes desativados */
@media (prefers-contrast: more) {
  .sheet-surface,
  .modal-dialog,
  .apple-translucent-toolbar {
    background-color: var(--surface-card) !important;
    border: 2px solid var(--text-primary) !important;
  }
}
```

---

### 💎 6. Micro-UX, Estados de Interface e Prevenção de Fricção

Uma interface madura brilha nos detalhes e no tratamento gracioso de todos os estados possíveis.

#### 6.1. A Regra dos 5 Estados de Qualquer Componente/Tela

Todo componente de dados ou tela deve prever e desenhar explicitamente:

```mermaid
stateDiagram-v2
    [*] --> Loading: Inicialização / Busca
    Loading --> Empty: Sem registros
    Loading --> Error: Falha de rede / API
    Loading --> Success: Dados carregados
    Success --> Partial: Dados filtrados / Busca vazia
```

1. **Loading:** Use **Skeleton Screens** com as mesmas dimensões do conteúdo real. Previnem CLS e transmitem sensação de velocidade.
2. **Vazio (Empty State):** Nunca mostre uma tela em branco. Explique o que deveria estar ali e forneça um CTA claro.
3. **Erro (Error State):** Linguagem humana. Ofereça ação imediata de recuperação ("Tentar Novamente").
4. **Sucesso / Preenchido:** Dados organizados, tabelas com paginação limpa e cards bem delimitados.
5. **Desabilitado:** Explique **por que** via tooltip ou texto auxiliar. Use `aria-disabled="true"` para manter o elemento focável e anunciável por leitores de tela.

#### 6.2. Formulários, Inputs e Validação sem Fricção

- **Labels Visíveis & Indicador `*` em Obrigatórios:** Nunca substitua `<label>` por `placeholder`. O placeholder desaparece ao digitar. Todo campo obrigatório deve exibir `*` visível no `<label>` e declarar `required` / `aria-required="true"` (detalhamento completo na **§10.4**).
- **Máscaras & Validadores Semânticos de Domínio:** Campos estruturados (`CPF`, `CNPJ`, `Celular`, `CEP`, `E-mail`, datas) devem combinar máscara tolerante à colagem (`paste` sem pontuação) com validador semântico/algorítmico real (ex.: dígitos verificadores de CPF/CNPJ).
- **Validação Oportuna (_Inline Validation_):** Valide no evento `blur`, nunca enquanto o usuário digita os primeiros caracteres. Limpe erros imediatamente no evento `input` após correção e revalide todo o formulário no `submit`.
- **Resposta Completa a Envio Inválido:** Ao submeter sem preencher campos obrigatórios (ou com valores inválidos), aplique estado de erro vermelho (`var(--status-danger)` na borda e `var(--status-danger-text)` no texto/ícone + `aria-invalid="true"` + mensagem inline), animação curta horizontal de alerta (`shake` GPU-only respeitando `prefers-reduced-motion`), **Toast nominando exatamente o campo faltante** e **rolagem automática com foco** até o primeiro campo pendente (`scroll-margin-top` contra headers fixos).
- **Prevenção de Perda de Dados:** Confirme antes de fechar formulários com dados não salvos.
- **Teclados Virtuais Adequados:** Use `type="email"`, `type="tel"`, `inputmode="numeric"` e `autocomplete`.
- **Associar erros com `aria-describedby`:**

```html
<!-- ✅ Input acessível com obrigatoriedade (*) e estado de erro inline ativo -->
<div class="field">
  <label for="email-input">
    E-mail <span class="field-required" aria-hidden="true">*</span>
  </label>
  <input
    id="email-input"
    class="field-control"
    type="email"
    data-validate="email"
    required
    aria-required="true"
    aria-describedby="email-error"
    aria-invalid="true"
    autocomplete="email"
  />
  <p id="email-error" class="field-error">
    E-mail inválido. Use o formato usuario@dominio.com
  </p>
</div>
```

---

### ⚡ 7. Animação, Física de Molas & Fluidez Interativa (Apple Fluid Interfaces)

> _"When we align the interface to the way we think and move, something magical happens — it stops feeling like a computer and starts feeling like a seamless extension of us."_  
> — Apple Design Talk: _Designing Fluid Interfaces_ (WWDC)

Uma interface para a web moderna só parece verdadeiramente viva e orgânica quando **o movimento se origina no valor visual atual da tela, herda a velocidade do gesto do usuário, projeta o momentum para frente e pode ser agarrado e revertido a qualquer milissegundo.** As molas (_spring physics_) são a ferramenta canônica que torna isso físico e natural, porque são por natureza **sensíveis à velocidade e totalmente interruptíveis**.

#### 7.1. Os 10 Mandamentos da Física Fluida de Interface (The Fluid Through-Line)

1. **Resposta Imediata — Elimine a Latência no Pressionar (Kill Latency):**
   - No momento em que a latência surge, a sensação de controle direto cai em um abismo.
   - **Responda no `pointerdown`, nunca no `click` ou no release:** Destaque o botão ou card no exato instante do toque. Esperar o mouse subir (`click`/`pointerup`) para iniciar feedback transmite lentidão.
   - Elimine debounces desnecessários, timers artificiais e o atraso de 300ms do mobile. O feedback deve ser **contínuo ao longo de toda a interação**, e não disparado apenas no desfecho.
2. **Manipulação Direta — Rastreamento 1:1 (Direct Manipulation):**
   - Conteúdo e dedo devem se mover juntos, colados.
   - Ao arrastar um elemento (drawer, slider, card), **respeite o deslocamento inicial (_grab offset_)** onde o usuário tocou. Se o elemento saltar para centralizar no dedo, a ilusão quebra imediatamente.
   - Utilize Pointer Events com `setPointerCapture` para manter o tracking mesmo quando o cursor/dedo escapar da área do elemento.
3. **Interruptibilidade Absoluta — O Princípio Mais Importante (Interruptibility):**
   - _"O pensamento e o gesto acontecem em paralelo."_
   - O usuário nunca deve esperar uma animação terminar para poder agir de novo. Um modal que está fechando deve poder ser agarrado no ar e puxado de volta.
   - **Nunca bloqueie a entrada de dados (`pointer-events: none`) durante uma transição.**
   - **Anime a partir do valor de apresentação (_current on-screen value_), nunca do valor alvo:** Se interrompido, leia a coordenada `getComputedStyle(el).transform` em tempo real e inicie o novo movimento a partir dali, evitando saltos visuais.
   - **Misture velocidades na reversão — evite a "parede de tijolos":** Trocar uma animação bruscamente no ponto de inversão causa descontinuidade de aceleração. A física da mola deve herdar a velocidade instantânea residual e redirecioná-la suavemente.
   - **Decomponha movimentos 2D em molas X e Y independentes:** Uma mola única em distância 2D dessincroniza quando X e Y possuem velocidades e distâncias distintas.
4. **Comportamento em Vez de Animação Estática — Use Molas (Springs):**
   - Animações CSS com `@keyframes` e durações fixas em milissegundos não conseguem dialogar com novos inputs. Molas conseguem: cada novo toque apenas altera o alvo (`target`), mantendo a física contínua.
   - Abandone o trio clássico de física acadêmica (massa/rigidez/atrito) e adote os **dois parâmetros cognitivos canônicos da Apple**:
     - **Damping Ratio (Taxa de Amortecimento):** Controla o overshoot. `1.0` = criticamente amortecido (sem oscilação, parada elegante e suave). `< 1.0` = oscilatório com bounce elástico.
     - **Response (Tempo de Resposta em segundos):** Rapidez com que o valor busca o alvo. Menor = mais veloz e estalado. _Isto não é uma duração fixa_; o tempo total de repouso é emergente da física.
5. **Passagem de Velocidade no Desprendimento (Velocity Handoff):**
   - Quando o dedo solta o elemento, a animação de mola deve **herdar a velocidade exata do movimento do dedo no instante do release**. Não pode haver nenhuma emenda ou degrau visível entre o arrasto manual e o voo autônomo.
6. **Projeção de Momentum (Momentum Projection):**
   - Não tome decisões de snap ou repouso baseando-se apenas na posição onde o usuário soltou o dedo. Calcule o **ponto projetado de repouso** com base na velocidade de lançamento (decaimento exponencial).
   - Equação canônica da Apple para projeção:
     $$\text{distância} = \frac{\text{velocidade}}{1000} \times \frac{d}{1 - d} \quad (d \approx 0.998)$$
   - Selecione o snap point mais próximo desse destino projetado e, em seguida, anime com a mola transferindo a velocidade inicial.
7. **Consistência Espacial e Origens Ancoradas (Spatial Consistency):**
   - Entradas e saídas devem percorrer caminhos simétricos: se um painel entra pela direita, deve fechar deslizando para a direita.
   - Ancore menus, popovers e diálogos no elemento gatilho (`transform-origin` orientado à fonte). Espelhe as curvas de easing em transições reversíveis.
8. **Resistência Elástica nas Bordas (Rubber-Banding):**
   - Ao puxar um elemento além dos seus limites permitidos, nunca dê uma parada seca (_hard stop_), que soa como travamento de sistema.
   - Aplique resistência progressiva logarítmica: quanto mais longe do limite o usuário arrasta, menor é a resposta do elemento.
9. **Harmonia Multimodal (Causalidade, Sincronia e Sobriedade):**
   - Combine feedback visual, tátil (Vibration API) e sonoro disparados no **mesmo frame de execução**.
   - Reserve haptics/áudio estritamente para eventos causais de peso (sucesso, erro, snap de chave, commit destrutivo).
10. **Aceleração por GPU e Suavidade de Frames:**
    - Anime exclusivamente `transform` e `opacity`. Mantenha as variações por frame abaixo do limiar de percepção para prevenir strobing.

---

#### 7.2. Tabela Canônica de Parâmetros de Molas (Apple Spring Presets)

Para componentes web com bibliotecas de física modernas (ex: `motion`/`framer-motion` ou runners baseados em `requestAnimationFrame`):

| Interação / Componente                          | Damping Ratio |    Response     | Comportamento Físico                                    |
| :---------------------------------------------- | :-----------: | :-------------: | :------------------------------------------------------ |
| **Padrão de Sistema (Janelas, Menus, Modais)**  |     `1.0`     | `0.35s – 0.40s` | Criticamente amortecido, sem oscilação, resolução pura. |
| **Reposicionamento / Picture-in-Picture (PiP)** |     `1.0`     |     `0.40s`     | Firme, preciso, cola nas extremidades sem vibrar.       |
| **Rotação e Mudança de Orientação**             |     `0.8`     |     `0.40s`     | Leve overshoot elástico perceptível.                    |
| **Bottom Sheet / Drawer com Arrasto**           |     `0.8`     |     `0.30s`     | Reativo, acompanha o polegar e acomoda com energia.     |
| **Cards Lançados com Flick / Momentum**         | `0.75 – 0.80` |     `0.35s`     | Bounce controlado proporcional à força do arremesso.    |
| **Pressionar de Botão (Tap Feedback)**          |       —       |     `0.10s`     | Instantâneo no toque: `scale(0.97)` com transição ágil. |

```tsx
// ✅ Exemplo de implementação com Motion (Springs com física Apple)
import { animate } from "motion";

// 1. Movimento padrão criticamente amortecido (sem bounce)
animate(element, { y: 0 }, { type: "spring", bounce: 0, duration: 0.35 });

// 2. Movimento decorrente de arremesso (momentum com leve elasticidade)
animate(
  element,
  { y: targetPosition },
  {
    type: "spring",
    bounce: 0.18,
    duration: 0.35,
    velocity: pointerReleaseVelocity,
  },
);
```

---

#### 7.3. Funções Utilitárias Canônicas: Projeção e Rubber-Banding

Ao implementar gestos manuais via Pointer Events, integre as seguintes funções físicas universais:

```typescript
/**
 * Projeta a posição final de repouso com base no decaimento exponencial de velocidade (Apple standard)
 * @param velocity Velocidade instantânea de liberação em px/s
 * @param decelerationRate Coeficiente de desaceleração (0.998 padrão; 0.99 para mais seco)
 */
export function projectMomentum(
  velocity: number,
  decelerationRate: number = 0.998,
): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Aplica resistência elástica progressiva além dos limites (Rubber-band physics)
 * @param overshoot Distância arrastada além da borda física em px
 * @param dimension Dimensão da tela ou componente (altura ou largura)
 * @param constant Constante elástica (padrão iOS = 0.55)
 */
export function rubberband(
  overshoot: number,
  dimension: number,
  constant: number = 0.55,
): number {
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}
```

---

#### 7.4. Padrões de Animação para Overlays

##### Drawer / Painel Lateral

```css
/* ✅ Drawer com animação GPU-only e easing orgânico */
.drawer-panel {
  transform: translateX(100%);
  opacity: 0;
  transition:
    transform 280ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 200ms ease-out;
  will-change: transform, opacity;
}

.drawer-panel.is-open {
  transform: translateX(0);
  opacity: 1;
}

/* Animação de saída — mais rápida que a entrada */
.drawer-panel.is-closing {
  transform: translateX(100%);
  opacity: 0;
  transition:
    transform 200ms cubic-bezier(0.4, 0, 1, 1),
    opacity 150ms ease-in;
}
```

##### Dropdown / Popover com `@starting-style`

```css
/* ✅ Dropdown com popover nativo: vai para a top layer, dispensa z-index e portal */
/* <button popovertarget="acoes">Ações</button> <div id="acoes" popover>…</div> */
/* Ancorar ao botão: anchor positioning (🔴 C) como melhoria; sem ele, posicione via JS */
[popover] {
  transform-origin: top center;
  opacity: 0;
  transform: scaleY(0.92) translateY(-0.5rem);
  /* Saída: overlay + display allow-discrete mantêm o elemento na top layer até o fim */
  transition:
    opacity 120ms ease-in,
    transform 120ms ease-in,
    overlay 120ms allow-discrete,
    display 120ms allow-discrete;
}

[popover]:popover-open {
  opacity: 1;
  transform: scaleY(1) translateY(0);
  transition:
    opacity 150ms ease-out,
    transform 150ms cubic-bezier(0.16, 1, 0.3, 1),
    overlay 150ms allow-discrete,
    display 150ms allow-discrete;
}

/* Estado inicial da entrada */
@starting-style {
  [popover]:popover-open {
    opacity: 0;
    transform: scaleY(0.92) translateY(-0.5rem);
  }
}
```

##### Modal / Dialog Nativo

```css
/* ✅ Modal com elemento <dialog> nativo e @starting-style */
dialog {
  opacity: 0;
  transform: scale(0.95) translateY(0.5rem);
  transition:
    opacity 200ms ease-out,
    transform 200ms cubic-bezier(0.16, 1, 0.3, 1),
    overlay 200ms allow-discrete,
    display 200ms allow-discrete;
}

dialog[open] {
  opacity: 1;
  transform: scale(1) translateY(0);
}

@starting-style {
  dialog[open] {
    opacity: 0;
    transform: scale(0.95) translateY(0.5rem);
  }
}

dialog::backdrop {
  background: var(--surface-overlay);
  backdrop-filter: blur(4px);
  opacity: 1;
  transition:
    opacity 200ms ease-out,
    overlay 200ms allow-discrete,
    display 200ms allow-discrete;
}

@starting-style {
  dialog[open]::backdrop {
    opacity: 0;
  }
}
```

##### Toast / Notificação

```css
/* ✅ Toast com keyframes distintos de entrada e saída */
@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateY(0.75rem) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes toast-out {
  from {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  to {
    opacity: 0;
    transform: translateY(-0.25rem) scale(0.97);
  }
}

.toast {
  animation: toast-in 250ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.toast.is-leaving {
  animation: toast-out 200ms ease-in forwards;
}
```

#### 7.5. View Transitions API — Transições entre Páginas/Estados

A View Transitions API permite animações nativas de transição entre estados de UI sem bibliotecas externas:

```css
/* ✅ Transição suave entre páginas/rotas */
::view-transition-old(root) {
  animation: 200ms ease-in fade-out;
}

::view-transition-new(root) {
  animation: 250ms cubic-bezier(0.16, 1, 0.3, 1) fade-in;
}

/* Nomear elementos para transições coordenadas (hero animations) */
.product-card {
  view-transition-name: product-card; /* Deve ser único por página */
  view-transition-class: card; /* Agrupa vários nomes sob um mesmo estilo */
}

::view-transition-group(*.card) {
  animation-duration: 250ms;
}

/* Movimento reduzido: troca instantânea, sem animar o snapshot */
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none;
  }
}
```

> View Transitions na mesma página e `view-transition-class` são Baseline Newly (🟡 B, desde 2025-10-14); a transição entre documentos (`@view-transition { navigation: auto; }`) é Limited (🔴 C), use só como melhoria progressiva. Fonte: https://api.webstatus.dev/v1/features/view-transition-class e https://api.webstatus.dev/v1/features/cross-document-view-transitions (acesso em 2026-12-07).

```js
// ✅ Disparar View Transition via JS com fallback
if (document.startViewTransition) {
  document.startViewTransition(() => updateDOM());
} else {
  updateDOM();
}
```

#### 7.6. Scroll-Driven Animations

Animações ativadas pelo scroll sem JavaScript — puramente via CSS:

```css
/* ✅ Elemento que fadeia ao entrar no viewport via scroll */
@keyframes fade-slide-in {
  from {
    opacity: 0;
    transform: translateY(1.5rem);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.scroll-reveal {
  animation: fade-slide-in linear both;
  animation-timeline: view();
  animation-range: entry 0% entry 30%;
}

/* Desabilitar para prefers-reduced-motion */
@media (prefers-reduced-motion: reduce) {
  .scroll-reveal {
    animation: none;
    opacity: 1;
  }
}
```

---

### ✨ 8. Qualidade Estética & Filtro Anti-Slop

O design refinado é reconhecido pelo que elimina tanto quanto pelo que constrói.

```mermaid
graph LR
    subgraph AntiPattern[❌ Clichês Genéricos de IA (AI Slop)]
        A[Sombras Borradas Monolíticas]
        B[Gradientes Neon sem Contraste]
        C[Cartões Flutuantes sem Borda]
        D[Bordas Arredondadas Excessivas]
    end

    subgraph Craft[✅ Design Refinado & Profissional]
        E[Layered Shadows em Múltiplas Camadas]
        F[Cores Sólidas & Contrastes Acessíveis]
        G[Bordas Finas Translúcidas com RGBA]
        H[Escala de Raio Consistente em rem]
    end

    AntiPattern -.->|Refatoração & Elevação| Craft
```

#### 8.1. Sombras em Múltiplas Camadas (_Layered Shadows_)

```css
/* ✅ Sombras Refinadas em Camadas — tokens globais */
:root {
  --shadow-sm:
    0 1px 2px 0 rgba(0, 0, 0, 0.04), 0 1px 3px 1px rgba(0, 0, 0, 0.02);
  --shadow-md:
    0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.03),
    0 0 0 1px rgba(0, 0, 0, 0.04);
  --shadow-lg:
    0 10px 15px -3px rgba(0, 0, 0, 0.06), 0 4px 6px -4px rgba(0, 0, 0, 0.04),
    0 0 0 1px rgba(0, 0, 0, 0.05);
  --shadow-xl:
    0 20px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04),
    0 0 0 1px rgba(0, 0, 0, 0.06);
}

/* No dark mode, sombras ficam invisíveis — elevar via borda */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]):not(.theme-light) {
    --shadow-sm: none;
    --shadow-md: none;
    --shadow-lg: 0 0 0 1px var(--border-subtle);
    --shadow-xl: 0 0 0 1px var(--border-default);
  }
}

:root[data-theme="dark"],
:root.theme-dark,
[data-theme="dark"],
.theme-dark {
  --shadow-sm: none;
  --shadow-md: none;
  --shadow-lg: 0 0 0 1px var(--border-subtle);
  --shadow-xl: 0 0 0 1px var(--border-default);
}
```

#### 8.2. Escala Consistente de Arredondamento (`border-radius`)

Adote uma escala harmoniosa em `rem` (não `px` fixo em componentes):

- **Tags / Badges / Pílulas:** `border-radius: 9999px` (único uso convencional de `px` alto)
- **Inputs & Botões:** `border-radius: 0.5rem`
- **Cartões & Painéis:** `border-radius: 0.75rem` a `1rem`
- **Modais & Caixas Grandes:** `border-radius: 1rem` a `1.25rem`

#### 8.3. Catálogo de "LLM UI Smells" (Anti-Padrões de Interfaces Geradas por IA)

Em analogia direta aos *code smells* de engenharia de software, **LLM UI Smells** (catalogados por Taylor Finley e destacados por Simon Willison — fonte: https://simonwillison.net/2026/Dec/7/llm-ui-smells/, acesso em 2026-12-07) são tiques visuais e textuais que modelos repetem por padrão estatístico quando geram interfaces sem direção de design explícita. Todo PR ou tela gerada com IA **DEVE** ser auditado contra estes quatro smells e o combo estético associado:

| Smell | Sintoma Típico (❌ Reprovar) | Correção Canônica (✅ Aplicar) |
| :--- | :--- | :--- |
| **Monospace "Eyebrows" & Tactical Furniture** | Micro-subtítulos `ALL CAPS` em fonte monoespaçada e tracking largo no topo de toda seção (`01 // OVERVIEW`, `RELEASE PLANNING`), pulsing dots (`● Live`) e *status-chip soup* onde tudo parece urgente. | Elimine eyebrows decorativos e pontos pulsantes; construa hierarquia por escala tipográfica e peso, reservando cor de status apenas para desvios ou ações reais. |
| **"Fingernail" Cards & Card Inception** | Cards com barrinha colorida curva no topo/lateral (parecendo uma unha) e cards aninhados dentro de cards com bordas e fundos cinza/bege empilhados. | Separe blocos com espaço negativo, alinhamento e ritmo vertical (grid 4/8pt); limite contêineres a no máximo 1 nível de superfície (`--surface-card`). |
| **Context Leakage na Copy** | A interface vaza detalhes internos de implementação no texto (ex.: adicionar *"All files processed locally in your browser"* só porque há `<input type="file">`, ou exibir *"AI is thinking"* sem solicitação). | Remova explicações técnicas não solicitadas; descreva apenas o estado e a ação relevantes para o usuário final. |
| **Performative Marketing Copy** | Telas internas de operação (dashboard/admin/configurações) redigidas como landing page de startup insegura (*"Unlock your potential today"*, *"The operating system for modern teams"*, CTAs vagos *"Get started →"*). | Use microcopy objetiva orientada à tarefa real da tela (verbo + objeto: *"Criar fatura"*, *"Filtrar por período"*). |
| **Combo "AI Beige"** | Fundo creme/bege claro + título serifado itálico + ícones decorativos (`✦`, `⌁`, `↗`) + botões pílula sem vínculo com a marca. | Parta sempre dos tokens reais do produto (`.tokens.json` / `tokens.css`) e da identidade definida no `DESIGN.md` / especificação de design. |

**Quatro falhas técnicas reais por trás dos smells (além da estética genérica):**
1. **Hierarquia plana:** título de seção, CTA primário, métricas secundárias e badges disputam o mesmo peso visual.
2. **Desalinhamento de propósito da tela:** tela de operação rápida recebe estética e volume textual de página de persuasão.
3. **Falhas silenciosas de acessibilidade (P0/P1):** `<input>` sem `<label>` visível (apenas `placeholder`), pulo de níveis de heading (`h1` direto para `h3`), contraste insuficiente em avatares/badges sobre gradiente (`2.6:1`–`3.9:1`) e alvos clicáveis abaixo de `24px` (ex.: `20px`).
4. **Quebra em dados reais e i18n:** layout montado para 3 strings curtas em inglês quebra com nomes reais de **30+ caracteres**, expansão de texto de **1.6×** em português/alemão, listas vazias (*empty state*) ou estados semanticamente distintos com aparência idêntica (ex.: convite `Pending` igual a usuário `Active`).

#### 8.4. Vocabulário Estruturado de Refinamento & Verificação Determinística (Impeccable)

Em vez de instruções subjetivas (*"deixa mais bonito"*), adote um vocabulário preciso de direção de design e checagem determinística em código puro — padrão formalizado pelo **Impeccable** (Paul Bakaus — fonte: https://github.com/pbakaus/impeccable, acesso em 2026-12-07):

- **Memória de Produto e Design System:** manter contexto explícito de produto (`PRODUCT.md`) e do sistema visual extraído do código (`DESIGN.md` referenciando `.tokens.json` como SSOT; em projetos sob `doc_guard.py`, respeitar os destinos canônicos de documentação).
- **Vocabulário de Avaliação:** `critique` (fluxo e hierarquia por heurísticas de usabilidade) e `audit` (achados priorizados de **P0 bloqueante** a **P3 polimento** cobrindo acessibilidade, contraste, responsividade e tema).
- **Vocabulário de Refinamento:** `typeset` (escala tipográfica e largura de linha `45ch–75ch`), `distill` (cortar excesso de cards e ruído visual), `clarify` (trocar copy genérico/vazado por microcopy objetiva), `quieter` / `bolder` (calibrar peso visual), `polish` (acabamento final) e `harden` (blindar contra nomes de 30+ chars, expansão i18n 1.6×, estados vazios e falhas de rede).
- **Detector Determinístico (Sem LLM) & Hooks/CI:** o Impeccable oferece **62 regras determinísticas** em código puro (sem LLM/API key) executáveis via CLI (`npx impeccable detect src/`), hooks automáticos de agente (`/impeccable hooks on`) e CI para zerar achados de AI slop, card inception, contraste e headings pulados antes do merge.
- **Iteração Visual Local (`/impeccable live`):** overlay exclusivo para ambiente local (`localhost`) que permite selecionar elementos no navegador e comparar variantes ao vivo gravando direto no fonte (**nunca** injetar em ambiente publicado nem afrouxar CSP de produção).

---

### 📱 9. Responsividade, Adaptação e Mobile-First UX

Uma experiência web deve ser contínua em telas de 320px até 4K, sem nunca depender de tamanhos fixos.

#### 9.1. Breakpoints Padrão Universais

| Breakpoint           | Prefixo | Largura Mínima       | Dispositivo Alvo                                  |
| :------------------- | :------ | :------------------- | :------------------------------------------------ |
| **Mobile Pequeno**   | `xs`    | `23.4375rem` (375px) | Smartphones padrão                                |
| **Mobile / Tablet**  | `sm`    | `40rem` (640px)      | Telefones grandes em paisagem / tablets compactos |
| **Tablet Médio**     | `md`    | `48rem` (768px)      | iPads e tablets                                   |
| **Desktop / Laptop** | `lg`    | `64rem` (1024px)     | Laptops comuns e telas médias                     |
| **Desktop Grande**   | `xl`    | `80rem` (1280px)     | Monitores de alta definição                       |
| **Ultra-Wide**       | `2xl`   | `96rem` (1536px)     | Telas ultra-largas (aplicar `max-w-7xl`)          |

> **Regra:** Defina breakpoints em `rem` — eles respeitam o `font-size` base do sistema operacional do usuário.

#### 9.2. Tipografia Fluida e Espaçamentos com `clamp()`

Em vez de redefinir tamanhos em cada breakpoint, use `clamp()` para escala contínua (ver seção 3.1 para tokens completos):

```css
/* ✅ Espaçamentos de seção fluidos sem breakpoints */
:root {
  --section-gap: clamp(2rem, 6vw, 4rem);
  --card-padding: clamp(1rem, 3vw, 1.5rem);
}
```

**Fórmula para `clamp()` personalizado:**

```
clamp(MIN, slope * 100vw + intercept, MAX)

Para ir de MIN em 375px a MAX em 1280px:
  slope = (MAX_rem - MIN_rem) / (1280 - 375) × 100
  intercept = MIN_rem - slope * 3.75
```

#### 9.3. Unidades de Viewport Modernas

Use as unidades de viewport dinâmicas — as antigas (`vh`, `vw`) não consideram a barra de endereços mobile:

| Unidade | Significado                                        | Quando Usar                         |
| :------ | :------------------------------------------------- | :---------------------------------- |
| `svh`   | Small Viewport Height — barra de endereços visível | Conteúdo above-the-fold em mobile   |
| `dvh`   | Dynamic Viewport Height — atualiza ao rolar        | Layouts full-screen exatos          |
| `lvh`   | Large Viewport Height — barra de endereços oculta  | Fallback para desktop               |
| `cqi`   | Container Query Inline — % do container pai        | Componentes em containers variáveis |

```css
/* ✅ Hero section que preenche a tela visível no mobile */
.hero {
  min-height: 100svh;
}

@supports not (height: 1svh) {
  .hero {
    min-height: 100vh;
  }
}
```

#### 9.4. Container Queries — Responsividade por Componente

Container Queries permitem que um componente reaja ao **tamanho de seu container pai**, não do viewport. São superiores a media queries para componentes reutilizáveis:

```css
/* ✅ Container Query: card que adapta layout ao espaço disponível */
.card-wrapper {
  container-type: inline-size;
  container-name: card;
}

@container card (max-width: 30rem) {
  .card {
    flex-direction: column;
  }
  .card__image {
    width: 100%;
    aspect-ratio: 16 / 9;
  }
}

@container card (min-width: 30rem) {
  .card {
    flex-direction: row;
  }
  .card__image {
    width: 8rem;
    flex-shrink: 0;
  }
}
```

#### 9.5. Adaptação de Padrões Interativos (Desktop vs Mobile)

- **Tabelas Complexas:**
  - _Desktop:_ Tabela completa com paginação e ordenação por colunas.
  - _Mobile:_ Cada linha vira um **Card de Resumo Expansível**.
  - 📊 **Guia completo:** Consulte [`guia-componente-tabela-data-table-ui-ux.md`](./guia-componente-tabela-data-table-ui-ux.md) para as **6 Decisões Arquiteturais** canônicas de tabelas (alinhamento, densidade, sticky, truncamento, ações e seleção múltipla).
- **Modais e Diálogos:**
  - _Desktop:_ Janela centralizada com backdrop escurecido.
  - _Mobile:_ **Bottom Sheet** com gesto de arraste para fechar (_swipe-to-dismiss_).
- **Áreas Seguras de Tela (_Safe Areas_):**

```css
/* ✅ Bottom bar e Header com safe area insets para iOS e navegadores móveis */
.bottom-nav {
  padding-bottom: max(env(safe-area-inset-bottom), 0.75rem);
  padding-left: max(env(safe-area-inset-left), 1rem);
  padding-right: max(env(safe-area-inset-right), 1rem);
}

.top-header {
  padding-top: max(env(safe-area-inset-top), 0.75rem);
}
```

#### 9.6. Telas Médias, Tablets & Dispositivos Híbridos (iPads, Foldables e Telas Médicas)

Tablets (768px a 1024px+) representam o desafio mais crítico de responsividade: eles alternam dinamicamente entre toque direto, trackpad/mouse (Magic Keyboard), orientação retrato/paisagem e modos multitarefa (Split View do iPadOS, onde a largura pode cair para 320px):

1. **A Armadilha do Hover em Dispositivos de Toque:**
   - **NUNCA** esconda botões críticos (ações de deletar, editar, favoritar, menu de opções) dependendo de pseudo-classe `:hover`. Em telas de toque, o hover não existe ou requer um primeiro clique fantasma, gerando atrito grave.
   - Utilize Media Queries de Apontamento (`pointer` e `hover`):
   ```css
   /* Dispositivo primariamente com toque (iPads, Tablets Android, Smartphones) */
   @media (pointer: coarse) {
     .action-trigger {
       opacity: 1; /* Ações sempre expostas */
       min-width: 44px;
       min-height: 44px;
     }
   }

   /* Cursor preciso (Mouse ou Trackpad) */
   @media (pointer: fine) and (hover: hover) {
     .action-trigger {
       opacity: 0.7;
       transition: opacity 0.2s ease;
     }
     .action-trigger:hover {
       opacity: 1;
     }
   }
   ```
2. **Layouts de Coluna Adaptativa para Tablets:**
   - Evite forçar grids desktop de 3 ou 4 colunas em tablets. Telas entre 768px e 1024px devem operar em 2 colunas com espaço generoso para toque (`gap >= 1rem`), colapsando lateralmente para sidebars recolhíveis (_drawers_).
3. **Telas Médicas, Terminais e POS:**
   - Em aplicações hospitalares, laboratoriais ou industriais, o operador frequentemente usa luvas ou interage sob pressão de tempo. Alvos de toque devem ser elevados para no mínimo **56 × 56px**, com espaçamento de segurança $\ge 12$px e feedback tátil/visual imediato sem atrasos de 300ms de duplo-toque (`touch-action: manipulation`).

#### 9.7. Skill Obrigatória de Engenharia Responsiva: `/responsive-web-design`

Para auditoria automatizada e implementação de padrões responsivos avançados (Dynamic Viewports `dvh`/`svh`, Container Queries `@container`, tipografia fluida `clamp()`, scorecard de 0 a 100 e compatibilidade com navegadores móveis), acione a skill canônica:

```bash
/responsive-web-design
```

---

### 🛠️ 10. Formulários, Inputs e Design de Ações

Formulários são o ponto crítico de conversão e entrada de dados em qualquer sistema.

#### 10.1. Hierarquia de Ações (Botões e CTAs)

Nunca coloque dois botões de ação primária lado a lado no mesmo bloco visual:

```mermaid
graph LR
    A[Ação Primária / CTA Único] -->|Contraste Máximo| SolidBtn[Botão Sólido / Cor Principal]
    B[Ação Secundária] -->|Neutro / Suave| OutlineBtn[Botão com Borda ou Fundo Sutil]
    C[Ação Terciária / Cancelar] -->|Mínima Fricção| GhostBtn[Botão Texto / Ghost]
    D[Ação Destrutiva] -->|Alerta de Perigo| DangerBtn[Botão Vermelho / Confirmação Obrigatória]
```

#### 10.2. Ações Destrutivas & Confirmação em Duas Etapas

1. **Nunca execute exclusões permanentes com um único clique.**
2. Ações irreversíveis devem exigir:
   - Diálogo modal explícito com título claro da ação.
   - Resumo do impacto da exclusão.
   - Botão de confirmação em tom de perigo (`var(--status-danger)`).
   - Para altíssimo risco: solicitar que o usuário digite uma palavra de confirmação (ex: "EXCLUIR").

#### 10.3. Componentes Próprios (In-House) vs. Bibliotecas de Terceiros

Para garantir máxima performance, acessibilidade e alinhamento visual, adotamos política estrita de **componentes próprios atômicos** (botões, inputs, selects, modais, datepickers, toasts, tabelas):

1. **Zero Bloat & CSS Puro:** Bibliotecas de terceiros trazem centenas de kB desnecessários + hacks de especificidade.
2. **Controle Total do DOM e Acessibilidade:** HTML semântico limpo, atributos `aria-*` diretos, foco nativo e conformidade WCAG 2.2.
3. **Harmonia e Fidelidade Visual 100%:** Todos os componentes compartilham os mesmos tokens semânticos.
4. **Independência e Facilidade de Manutenção:** Sem quebras por atualização de dependências de terceiros.

#### 10.4. Máscaras, Validadores Semânticos, Campos Obrigatórios (`*`) & Protocolo de Erro no Envio (`shake`, Toast e Scroll-to-Field)

Todo formulário ou input com dados estruturados ou campos obrigatórios **DEVE** cumprir integralmente os 4 contratos abaixo:

1. **Máscaras de Digitação & Validadores Semânticos Obrigatórios:**
   - Sempre que houver campos como **CPF, CNPJ, Celular/Telefone, CEP, E-mail, Data ou Cartão/Moeda**, aplique em conjunto: **(a) máscara progressiva não destrutiva** (preservando posição de cursor, `Backspace` fluido e sanitização ao colar valor com ou sem pontuação) e **(b) validador algorítmico/sintático real** (client-side para UX imediata + server-side como fronteira de confiança).
   - Ao enviar para a API, normalize removendo os caracteres puramente visuais da máscara (exceto onde o contrato exigir formatação explícita).

| Campo | Máscara Canônica | Atributos HTML/Mobile | Validação Obrigatória |
| :--- | :--- | :--- | :--- |
| **CPF** | `000.000.000-00` | `inputmode="numeric"`, `maxlength="14"`, `autocomplete="off"` | 11 dígitos, rejeitar sequências repetidas (`000...`..`999...`) e conferir os 2 DVs (módulo 11). |
| **CNPJ** | `00.000.000/0000-00` | `inputmode="numeric"` (ou `text` se alfanumérico), `maxlength="18"` | 14 caracteres válidos + cálculo dos 2 DVs (módulo 11). |
| **Celular / Telefone** | `(00) 00000-0000` / `(00) 0000-0000` | `type="tel"`, `inputmode="tel"`, `autocomplete="tel-national"`, `maxlength="15"` | 10 ou 11 dígitos, DDD brasileiro válido (11–99) e prefixo `9` para celular de 11 dígitos. |
| **CEP** | `00000-000` | `inputmode="numeric"`, `autocomplete="postal-code"`, `maxlength="9"` | Exatamente 8 dígitos + autopreenchimento de endereço quando integrado. |
| **E-mail** | Normalização (`trim().toLowerCase()`) | `type="email"`, `inputmode="email"`, `autocomplete="email"` | Sintaxe válida (`local@dominio.tld`), sem espaços, com feedback humano claro. |
| **Data** | `DD/MM/AAAA` (ou `type="date"`) | `inputmode="numeric"`, `maxlength="10"` | Verificação real de calendário (mês `1..12`, dias por mês, ano bissexto e faixa válida). |

2. **Indicação Explícita de Campos Obrigatórios (`*`):**
   - Todo campo obrigatório **DEVE** apresentar o asterisco `*` imediatamente no `<label>` (`<span class="field-required" aria-hidden="true">*</span>` em tom `var(--status-danger-text)` com contraste $\ge 4.5:1$ — ex.: `#b91c1c` com `6.47:1` em fundo claro e `5.91:1` sobre `--status-danger-subtle`), acompanhado de legenda contextual (`* Campos obrigatórios`), `required` e `aria-required="true"` no controle.
   - Utilize `<form novalidate>` para substituir tooltips nativos inconsistentes do navegador pelo protocolo unificado de erro do Design System.

3. **Alerta Visual em Vermelho + Animação `shake` no `submit` Inválido:**
   - Ao tentar enviar sem os campos obrigatórios preenchidos (ou com valor inválido), marque todos os campos reprovados com borda/anel em vermelho (`var(--status-danger)` na borda e `var(--status-danger-subtle)` no fundo), `aria-invalid="true"`, mantendo anel de foco explícito em `:focus-visible`, ícone e mensagem inline preenchida via `aria-describedby` (nunca depender apenas da cor para WCAG).
   - Dispare uma micro-animação horizontal curta de alerta (**`shake`** via `transform: translateX(...)` — exclusivamente propriedade compositor GPU, duração `350ms`–`400ms`), reiniciável em lote via `requestAnimationFrame` em novas tentativas inválidas. Sob **`@media (prefers-reduced-motion: reduce)`**, desabilite a oscilação lateral (`transform: none`) mantendo o destaque visual de borda/foco.

4. **Toast Nominativo + Rolagem Automática e Foco até o Campo (`Scroll-to-Field`):**
   - Dispare uma notificação **Toast** no portal global (`#portal-root`, `z-index: var(--z-toast)`, `role="alert"` / `aria-live="assertive"`, renderizando sempre com `textContent` para prevenir XSS) **especificando nominalmente o rótulo do campo faltante ou inválido** (ex.: *"Preencha o campo obrigatório: CPF"* ou *"Preencha o campo obrigatório: CPF (+1 campo(s) pendente(s))"* — proibido toast genérico sem citar o campo).
   - Caso o primeiro campo obrigatório faltante/inválido esteja fora da área visível da tela (ou em formulário longo / dentro de accordion/aba), execute **rolagem automática até ele** (`scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "center" })` protegido por `scroll-margin-top` contra headers sticky para atender **WCAG 2.4.11 Focus Not Obscured**) e transfira o foco (`firstInvalid.focus({ preventScroll: true })`).

```css
/* ✅ Tokens de Erro, Scroll Seguro & Animação Shake Compositor-Only (§10.4) */
.field-required,
.field-error {
  color: var(--status-danger-text);
  font-weight: 600;
}

.field-required {
  margin-inline-start: 0.25rem;
}

.field-error {
  margin-block-start: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
}

.field-control {
  scroll-margin-top: 6rem; /* Evita corte sob header sticky (WCAG 2.4.11) */
  scroll-margin-bottom: 5rem; /* Evita corte sob barra/CTA fixa inferior */
  border: 1px solid var(--border-default);
}

.field-control[aria-invalid="true"] {
  border-color: var(--status-danger);
  background-color: var(--status-danger-subtle);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--status-danger) 20%, transparent);
}

.field-control[aria-invalid="true"]:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 2px;
  box-shadow:
    0 0 0 2px var(--surface-card),
    0 0 0 4px var(--border-focus);
}

@keyframes field-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-6px); }
  40% { transform: translateX(6px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(4px); }
}

.field-control.is-shaking {
  animation: field-shake 360ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

@media (prefers-reduced-motion: reduce) {
  .field-control.is-shaking {
    animation: none !important;
    transform: none !important;
  }
}
```

```ts
// ✅ Máscaras/Validadores + Handler Unificado de Submit (Agnóstico a Framework)
export const digitsOnly = (v: string): string => v.replace(/\D/g, "");

export function maskCPF(value: string): string {
  const d = digitsOnly(value).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}

export function isValidCPF(value: string): boolean {
  const cpf = digitsOnly(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calcDigit = (sliceLen: number): number => {
    const sum = cpf
      .slice(0, sliceLen)
      .split("")
      .reduce((acc, n, i) => acc + Number(n) * (sliceLen + 1 - i), 0);
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };
  return calcDigit(9) === Number(cpf[9]) && calcDigit(10) === Number(cpf[10]);
}

const VALID_BR_DDDS = new Set([
  "11", "12", "13", "14", "15", "16", "17", "18", "19",
  "21", "22", "24", "27", "28", "31", "32", "33", "34", "35", "37", "38",
  "41", "42", "43", "44", "45", "46", "47", "48", "49",
  "51", "53", "54", "55", "61", "62", "63", "64", "65", "66", "67", "68", "69",
  "71", "73", "74", "75", "77", "79", "81", "82", "83", "84", "85", "86", "87", "88", "89",
  "91", "92", "93", "94", "95", "96", "97", "98", "99",
]);

function normalizePhoneDigitsBR(value: string): string {
  let d = digitsOnly(value);
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d.slice(0, 11);
}

export function maskPhoneBR(value: string): string {
  const d = normalizePhoneDigitsBR(value);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidPhoneBR(value: string): boolean {
  const d = normalizePhoneDigitsBR(value);
  if (d.length !== 10 && d.length !== 11) return false;
  if (!VALID_BR_DDDS.has(d.slice(0, 2))) return false;
  const local = d.slice(2);
  if (/^(\d)\1+$/.test(local)) return false;
  return d.length === 11 ? local[0] === "9" : /^[2-5]/.test(local);
}

export function maskCEP(value: string): string {
  const d = digitsOnly(value).slice(0, 8);
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
}

export const isValidCEP = (value: string): boolean => digitsOnly(value).length === 8;

export const isValidEmail = (value: string): boolean =>
  /^[^\s@]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(value.trim());

type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function resolveFieldLabel(form: HTMLFormElement, el: FormControl): string {
  const byFor = el.id ? form.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent : null;
  const raw = byFor ?? el.closest("label")?.textContent ?? el.getAttribute("aria-label") ?? (el.name || "Campo");
  return raw.replace(/\*/g, "").trim();
}

function setInlineError(el: FormControl, message: string | null): void {
  const errorId = el.getAttribute("aria-describedby")?.split(/\s+/).find((id) => id.endsWith("-error"));
  const errorEl = errorId ? document.getElementById(errorId) : null;
  if (!errorEl) return;
  errorEl.textContent = message ?? "";
  errorEl.hidden = message === null;
}

// Requer que `showToast` renderize texto com `textContent` (nunca `innerHTML`) para evitar XSS.
export function triggerInvalidFieldFeedback(
  form: HTMLFormElement,
  showToast: (msg: string) => void,
): boolean {
  const controls = Array.from(
    form.querySelectorAll<FormControl>(
      "[required]:not(:disabled), [data-validate]:not(:disabled), [data-validator]:not(:disabled), [data-mask]:not(:disabled)",
    ),
  );
  const seenRadioNames = new Set<string>();
  const invalidEntries: { el: FormControl; reason: string }[] = [];

  for (const el of controls) {
    if (el instanceof HTMLInputElement && el.type === "hidden") continue;
    if (el instanceof HTMLInputElement && el.type === "radio") {
      if (el.name && seenRadioNames.has(el.name)) continue;
      if (el.name) seenRadioNames.add(el.name);
    }

    const labelText = resolveFieldLabel(form, el);
    const trimmed = el.value.trim();
    const isCheckable = el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio");
    const isEmpty = el.hasAttribute("required") && (el.validity.valueMissing || (!isCheckable && !trimmed));

    const kind = el.dataset.validator ?? el.dataset.validate ?? el.dataset.mask;
    const customInvalid = !isEmpty && (
      trimmed.length > 0 && kind === "cpf" ? !isValidCPF(trimmed)
      : trimmed.length > 0 && (kind === "phone" || kind === "phone-br") ? !isValidPhoneBR(trimmed)
      : trimmed.length > 0 && kind === "cep" ? !isValidCEP(trimmed)
      : trimmed.length > 0 && (kind === "email" || el.type === "email") ? !isValidEmail(trimmed)
      : !el.checkValidity()
    );

    if (isEmpty || customInvalid) {
      const reason = isEmpty ? `Preencha o campo obrigatório: ${labelText}` : `Corrija o campo: ${labelText}`;
      el.setAttribute("aria-invalid", "true");
      setInlineError(el, reason);
      invalidEntries.push({ el, reason });
    } else {
      el.removeAttribute("aria-invalid");
      el.classList.remove("is-shaking");
      setInlineError(el, null);
    }
  }

  if (invalidEntries.length === 0) return true;

  // Reinicia shake em lote fora do loop de leitura para evitar layout thrashing (N reflows)
  invalidEntries.forEach(({ el }) => el.classList.remove("is-shaking"));
  requestAnimationFrame(() => invalidEntries.forEach(({ el }) => el.classList.add("is-shaking")));

  const [first, ...rest] = invalidEntries;
  const suffix = rest.length > 0 ? ` (+${rest.length} campo(s) pendente(s))` : "";
  showToast(`${first.reason}${suffix}`);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  first.el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  first.el.focus({ preventScroll: true });
  return false;
}
```

---

### 🔬 11. Debugging & Ferramentas de Auditoria

#### 11.1. Debugging de Z-Index e Stacking Contexts

```
Overlay não aparece corretamente?
  → 1. DevTools → aba "Layers": visualizar stacking contexts como camadas 3D
  → 2. Inspecionar ancestrais: procurar transform, filter, opacity < 1, will-change
  → 3. Verificar se overlay está no portal root (#portal-root / body)
  → 4. Confirmar z-index via tokens da escala (--z-popover, --z-modal etc.)
  → 5. Verificar overflow: hidden em ancestrais — corta posicionados absolutos
```

Snippet de console para detectar stacking contexts:

```js
(function detectStackingContexts() {
  const found = [];
  document.querySelectorAll("*").forEach((el) => {
    const s = getComputedStyle(el);
    if (
      s.transform !== "none" ||
      parseFloat(s.opacity) < 1 ||
      s.filter !== "none" ||
      s.isolation === "isolate" ||
      (s.willChange !== "auto" && s.willChange !== "")
    ) {
      found.push({ tag: el.tagName, class: el.className, id: el.id });
    }
  });
  console.table(found);
})();
```

#### 11.2. Ferramentas de Contraste e Acessibilidade

| Ferramenta                          | Uso                                                         |
| :---------------------------------- | :---------------------------------------------------------- |
| **Chrome DevTools → CSS Overview**  | Auditoria de cores, contraste e fontes usadas na página     |
| **Chrome DevTools → Accessibility** | Inspecionar árvore de acessibilidade, roles e estados ARIA  |
| **Lighthouse** (DevTools ou CLI)    | Pontuação de acessibilidade, performance e boas práticas    |
| **axe DevTools** (extensão)         | Detecção de violações WCAG com links para correção          |
| **WebAIM Contrast Checker**         | Verificar rácio de contraste de qualquer par de cores       |
| **Polypane / Responsively**         | Pré-visualizar layouts em múltiplos breakpoints simultâneos |

#### 11.3. Simulações de Acessibilidade no Chrome DevTools

DevTools → **Rendering tab** → Emulate CSS media features:

1. `prefers-color-scheme` → Testar dark/light mode sem mudar o SO.
2. `prefers-reduced-motion` → Verificar se animações respeitam a preferência.
3. `prefers-contrast` → Testar alto contraste.
4. `forced-colors` → Simular Windows High Contrast Mode.
5. **Emulate vision deficiencies** → Simular daltonismo, visão borrada, etc.

#### 11.4. Ferramentas Avançadas de Auditoria Automatizada & Benchmarking de Mercado

| Ferramenta / Skill | Protocolo / Tipo | Uso Recomendado no Design System |
| :--- | :--- | :--- |
| **Chrome DevTools MCP (`chrome-devtools`)** | Servidor MCP | Auditoria de runtime direta pelo agente: `a11y-debugging` (checagem de contrastes, ARIA roles, tap targets < 24px), `memory-leak-debugging` e `cookie-debugging`. |
| **Mobbin (`mobbin`)** | Skill / Plugin | Pesquisa empírica de fluxos completos de UI e telas reais de mercado (`search_screens`, `search_flows`) para fundamentar decisões de UX com benchmarks líderes. |
| **Impeccable (`npx impeccable`)** | CLI / Hooks / Skill | 62 checagens determinísticas sem LLM contra *LLM UI Smells* (`npx impeccable detect`, `/impeccable hooks on`), vocabulário de refinamento (`critique`, `audit` P0–P3, `distill`, `clarify`, `typeset`, `quieter`/`bolder`, `harden`, `polish`) e `/impeccable live` local (fonte: https://github.com/pbakaus/impeccable, acesso em 2026-12-07). |
| **Genjutsu Suite (`genjutsu`, `cast`, `paint`)** | Creative Coding | Direção de arte anti-AI-slop, micro-interações fluidas e paletas perceptuais com suporte obrigatório a `prefers-reduced-motion`. |

---

### 📜 11.1. Componentes como Contratos de Estado & Padrão W3C DTCG (`tokens.json`)

- **Contrato Funcional de Estados (Pré-Handoff):** Todo componente de UI deve especificar explicitamente antes do handoff de engenharia os estados `empty`, `skeleton` (loading sem CLS), `validation error`, `read-only`, `disabled`, dados mínimos/máximos (overflow/truncamento) e foco por teclado (`:focus-visible`).
- **Tokens Semânticos ≠ Cor de Marca:** Nunca reutilize um token de cor de marca (ex.: vermelho primário) para estado de foco ou erro sem diferenciação visual e semântica clara (borda dedicada `--border-focus`/`--status-danger`, ícone explícito e `aria-invalid="true"`).
- **Desacoplamento Figma vs. Código:** Um card monolítico no Figma pode ser implementado como composição ergonômica (`Card`, `CardHeader`, `CardContent`) em código, desde que todas as variantes e estados contratuais sejam preservados.
- **Fonte Única W3C DTCG (`tokens.json`):** Mantenha o arquivo `templates/design/tokens.json` (formato W3C Design Tokens Community Group **2025.10** com `$type`, `$value`, `$description`; em tokens `color`, o `$value` é obrigatoriamente um objeto, ex.: `{"$type":"color","$value":{"colorSpace":"srgb","components":[0.7255,0.1098,0.1098],"hex":"#b91c1c"}}`, com transparência em `alpha` — fonte: https://www.designtokens.org/tr/2025.10/color/, acesso em 2026-12-06) em paridade com `tokens.css` como fonte única entre Figma, CSS/Tailwind/PrimeNG e agentes de IA.

---

### 📋 12. Scorecard e Checklist de Auditoria `/design-review`

Utilize esta matriz como roteiro compulsório de auditoria antes de lançar qualquer nova tela ou componente em produção:

#### 📊 Matriz de Avaliação (0 a 10 Pontos por Dimensão)

| Dimensão                                    | Critérios de Avaliação                                                                                                                                                                                                                                                                      | Nota (0-10) |  Status  |
| :------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------: | :------: |
| **1. Arquitetura & UX**                     | Grid 4/8pt via `rem`/`clamp()`, hierarquia visual, contraste WCAG 2.2 AA (≥ 4.5:1 / APCA $L_c \ge 75$), paletas OKLCH, Target Size 2.5.8 (≥ 24px/44px touch), Focus Not Obscured 2.4.11/12, Accessible Auth 3.3.8, Tailwind CSS First, componentes in-house sem libs pesadas |   `__/10`   | 🟢/🟡/🔴 |
| **2. Polimento & Micro-UX**                 | 5 estados (Loading, Empty, Error, Success, Disabled), resiliência a nomes longos (`30+` chars), expansão i18n (`1.6×`) e estados visualmente distintos (`Pending` vs `Active`), skeletons sem CLS, touch targets ≥ `2.75rem` (44px), `aria-live`, anti-halation no dark mode, máscaras/validadores (CPF/celular/e-mail), `*` em obrigatórios, erro vermelho + `shake` + Toast nominativo + scroll até o campo |   `__/10`   | 🟢/🟡/🔴 |
| **3. Animação & Interação (Física Fluida)** | Molas com damping/response adequados, resposta imediata a pointerdown, tracking 1:1 sem travamento, interruptibilidade em voo a partir do valor atual, projeção de momentum, rubber-banding, GPU only (transform/opacity), `@starting-style`, `prefers-reduced-motion` e harmonia sensorial |   `__/10`   | 🟢/🟡/🔴 |
| **4. Tipografia & Identidade**              | Escala fluida com `clamp()`, optical sizing (`font-optical-sizing: auto`), tracking específico por tamanho (negativo em display, positivo em legendas), zero `font-size` em `px`, measure de 45-75ch, Inter, Material Symbols via `data-icon` + `::before` (nó de texto vazio), zero hex hardcoded                                           |   `__/10`   | 🟢/🟡/🔴 |
| **5. Estética & Multi-Tema**                | 3 temas (Claro, Escuro, Alto Contraste AAA), elevação por luminosidade, materiais translúcidos com hierarquia de peso (proibido empilhar glass claro sobre claro), `forced-colors`, `prefers-reduced-transparency`, zero AI slop e zero **LLM UI Smells** (sem eyebrows `ALL CAPS` monospace / *status-chip soup*, sem *fingernail cards* / *card inception*, sem *context leakage* nem copy promocional em tela interna, sem combo *AI beige*) |   `__/10`   | 🟢/🟡/🔴 |
| **6. Z-Index & Overlays**                   | Escala de `--z-*` respeitada, overlays em portal root, sem stacking contexts inesperados, `isolation: isolate` onde necessário, `overflow:hidden` não corta                                                                                                                                 |   `__/10`   | 🟢/🟡/🔴 |
| **7. Responsividade Fluida**                | `clamp()` em tipo e espaçamento, Container Queries, `svh`/`dvh`, sem larguras/alturas fixas em `px`, safe areas mobile                                                                                                                                                                      |   `__/10`   | 🟢/🟡/🔴 |

> **Pontuação Geral do Componente/Tela:** `___ / 70 Pontos`
>
> - **63 a 70 Pontos:** 🟢 **Aprovado com Excelência (Pronto para Produção)**
> - **49 a 62 Pontos:** 🟡 **Aprovado com Ressalvas (Ajustes finos recomendados)**
> - **Abaixo de 49 Pontos:** 🔴 **Reprovado (Requer refatoração estrutural)**

---

### 🏁 Conclusão & Aplicação Inter-Projetos

Este guia deve ser adotado como a especificação de engenharia de frontend de referência para novos repositórios e produtos digitais.

Ao iniciar um novo projeto:

1. Copie os **Tokens Semânticos** dos **3 Temas** e a escala de **Espaçamentos 8pt em `rem`/`clamp()`**.
2. Configure a **escala tipográfica fluida** com `clamp()` e a fonte padrão **Inter**.
3. Configure a biblioteca unificada de ícones **Material Symbols Outlined** via `data-icon` + CSS `::before` (nó de texto vazio + trava AST anti-tradução).
4. Construa os componentes atômicos próprios (**In-House Design System**), evitando bibliotecas de terceiros.
5. Adote **Tailwind CSS** para toda estilização utilitária, restringindo CSS/SCSS a casos estritamente indispensáveis.
6. Valide cada tela nos 3 modos: **Light**, **Dark** e **Alto Contraste**; simule `forced-colors` e `prefers-reduced-motion`.
7. Configure a escala de **`--z-*`** e garanta que todos os overlays sejam renderizados em **portais** no `<body>`.
8. Configure `aria-live` para regiões dinâmicas e alvos de toque mínimos de **`2.75rem`**.
9. Aplique a skill `/design-review` em cada PR ou componente para garantir conformidade contínua.
