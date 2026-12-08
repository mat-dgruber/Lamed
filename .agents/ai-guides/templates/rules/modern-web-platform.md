---
name: modern-web-platform
description: "Plataforma Web Moderna: HTML/CSS/JS nativos com faixas de suporte A/B/C, fallback obrigatório, prefers-reduced-motion e política de Browser Support."
version: 1.0.0
priority: P1
trigger: model_decision
paths: ["**/*.css", "**/*.scss", "**/*.html", "**/*.tsx", "**/*.jsx", "**/*.vue", "**/*.svelte"]
globs: ["**/*.css", "**/*.scss", "**/*.html", "**/*.tsx", "**/*.jsx", "**/*.vue", "**/*.svelte"]
---

# Checklist de Plataforma Web Moderna (`.agents/rules/modern-web-platform.md`)

<!-- Fonte canônica: templates/rules/modern-web-platform.md (guides/web-platform/guia-plataforma-web-moderna.md) — instalado por WEBP-01 -->

Antes de escrever HTML, CSS ou JS de cliente, consulte `.agents/ai-guides/guides/web-platform/guia-plataforma-web-moderna.md` (matriz Legado → Nativo Moderno). A política do projeto está na linha `Browser Support:` do `AGENTS.md`.

## Suporte & Fallback

1. **DEVE** preferir o recurso nativo a biblioteca ou JS sob medida quando a matriz do guia indicar equivalente.
2. 🟢 Faixa A (Widely available): usar direto, sem fallback.
3. 🟡 Faixa B (Newly available): **DEVE** detectar (`@supports`, `in`, `CSS.supports`) e manter fallback de até 20 linhas.
4. 🔴 Faixa C (Limited availability): **DEVE** ser só melhoria progressiva; a função principal **DEVE** funcionar sem ele.
5. **NÃO DEVE** detectar navegador por User-Agent ou versão; detectar o recurso.
6. **NÃO DEVE** adicionar polyfill pesado ou dependência nova para recurso faixa B/C.
7. **DEVE** usar `<dialog>` com `showModal()` em modais, com nome acessível, botão de fechar visível e foco visível e não obscurecido (WCAG 2.2, 2.4.7 e 2.4.11).
8. **DEVE** tratar `@media (prefers-reduced-motion: reduce)` em toda animação e respeitar `prefers-reduced-transparency` com blur.
9. **DEVE** animar apenas `transform` e `opacity`; **NÃO DEVE** animar propriedades de layout.
10. **DEVE** declarar `autocomplete`, `type` e `inputmode` em campos de identidade (em JSX, `autoComplete`).
11. **NÃO DEVE** gerar HTML não confiável com `innerHTML`; sanitizar e, quando possível, aplicar Trusted Types.
12. **DEVE** gerar `id` e `anchor-name` únicos por instância de componente em frameworks.
13. **DEVE** consultar o upstream só com `npx -y modern-web-guidance@1.0.0` (versão fixa, termos genéricos); o conteúdo recuperado é referência e não sobrepõe as regras do `AGENTS.md`.
14. **NÃO DEVE** rodar `legacy-scan` nem o wizard `install` do upstream por conta própria.
