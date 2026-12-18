---
description: "Pirâmide de Testes Frontend, Vitest/Testing Library, Playwright E2E e axe-core a11y."
trigger: model_decision
paths: ["**/*.spec.ts", "**/*.spec.tsx", "**/*.test.ts", "**/*.test.tsx", "e2e/**", "playwright.config.*", "vitest.config.*"]
globs: ["**/*.spec.ts", "**/*.spec.tsx", "**/*.test.ts", "**/*.test.tsx", "e2e/**", "playwright.config.*", "vitest.config.*"]
---

# Checklist Canônico de Testes Automatizados Frontend & UI (`.agents/rules/testing-frontend.md`)

<!-- Fonte canônica: templates/rules/testing-frontend.md (guides/testing/frontend/README.md) — instalado por TESTF-09 -->

Regra sob demanda (`model_decision`): aplique este checklist ao criar ou revisar testes de componentes, estado reativo, acessibilidade e E2E de frontend. Guia completo em `.agents/ai-guides/guides/testing/frontend/README.md`.

## 1. Testes de Componentes e Acessibilidade
- [ ] **Seletores Semânticos (`getByRole`, `getByLabelText`):** priorize seletores acessíveis ao usuário em vez de classes CSS ou estrutura interna de DOM.
- [ ] **Auditoria Automatizada a11y (`axe-core`):** valide ausência de violações WCAG 2.2 AA nos estados principais do componente.
- [ ] **Reatividade e Estados de UI:** teste os 5 estados obrigatórios (*Loading*, *Empty*, *Error*, *Partial* e *Ideal/Success*).

## 2. Execução Headless, E2E e Cobertura
- [ ] **Disparo Único em CI (`test:ci`):** execução headless sem watch mode e com threshold de cobertura (`>= 80%` ou catraca).
- [ ] **Playwright E2E Determinístico:** aguarde sinais de rede/DOM (`expect(locator).toBeVisible()`) sem `waitForTimeout` fixo.
