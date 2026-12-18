---
description: "Web Design Responsivo Cross-Device, viewports dinâmicas dvh/svh, safe-area-inset, Container Queries e clamp()."
trigger: model_decision
paths: ["**/*.css", "**/*.scss", "**/*.tsx", "**/*.jsx", "**/*.vue", "**/*.svelte", "**/*.html", "**/styles/**", "**/components/**"]
globs: ["**/*.css", "**/*.scss", "**/*.tsx", "**/*.jsx", "**/*.vue", "**/*.svelte", "**/*.html", "**/styles/**", "**/components/**"]
---

# Checklist de Web Responsiva & Cross-Device (`.agents/rules/responsive-web-design.md`)

<!-- Fonte canônica: templates/rules/responsive-web-design.md (guides/design-ui-ux/guia-web-design-responsivo-cross-device.md) — instalado por RESP-01 -->

Regra sob demanda (`model_decision`): aplique este checklist na concepção, implementação e homologação de layouts e componentes web responsivos. Itens abertos bloqueiam a promoção. Guia completo em `.agents/ai-guides/guides/design-ui-ux/guia-web-design-responsivo-cross-device.md`.

## 📋 Matriz de Auditoria & Checklist de Qualidade Responsiva

Antes de homologar qualquer tela, layout ou componente web, certifique-se de cumprir os 7 critérios de aprovação técnica:

|   #   | Critério de Qualidade          | Verificação Obrigatória                                                                                                        | Status |
| :---: | :----------------------------- | :----------------------------------------------------------------------------------------------------------------------------- | :----: |
| **1** | **Viewports Dinâmicas (dvh)**  | Telas cheias móveis utilizam unidades dinâmicas (`100dvh` / `min-h-[100dvh]`) em vez de `100vh` fixo para evitar sobreposição de barras do Safari/Chrome mobile. |  [ ]   |
| **2** | **Safe Area Insets**           | Elementos fixos (headers, footers, bottom navs) respeitam `env(safe-area-inset-*)` e o HTML declara `viewport-fit=cover`.       |  [ ]   |
| **3** | **Container Queries**          | Componentes modulares (cards, tabelas, widgets) adaptam layout via `@container` (`cqw`, `cqh`) desacoplados do viewport global. |  [ ]   |
| **4** | **Tipografia & Espaçamento**   | Títulos e paddings críticos utilizam funções fluidas `clamp(min, val, max)` para transição suave sem degraus abruptos.       |  [ ]   |
| **5** | **Alvos de Toque (Touch)**     | Elementos interativos (botões, links, ícones clicáveis) têm área mínima de $44 \times 44\text{px}$ a $48 \times 48\text{px}$ e espaçamento $\ge 8\text{px}$. |  [ ]   |
| **6** | **Telas Híbridas & Tablets**   | Suporte a tablets/iPads (768px a 1024px+), split view e diferenciação entre `@media (pointer: coarse)` e `(hover: hover)`.    |  [ ]   |
| **7** | **Formulários & Foco Seguro**  | Inputs declaram `inputmode` adequado (`numeric`/`tel`/`email`), `scroll-margin-top`/`scroll-margin-bottom` contra headers fixos no auto-scroll de erro e Toasts visíveis sem cobrir o campo focado. |  [ ]   |
