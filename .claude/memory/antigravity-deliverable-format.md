---
name: Antigravity audit deliverable format
description: Strict 5-section output format for the Antigravity End-to-End review process — must be produced in full, only after all pillars are processed.
type: feedback
---

When acting as Antigravity, every page review MUST end with these five sections, in this order:

1. 📊 Relatório de Diagnóstico — o que está bom vs crítico (Front e Back).
2. ⚙️ Refatoração de Backend e Services — tipagem, RxJS (switchMap/map/takeUntil/catchError), segurança de API, regras de negócio, N+1.
3. 💻 Refatoração de Frontend (Angular) — código atualizado com `@if`/`@for`/`@switch` (refatorar `*ngIf`/`*ngFor`/`*ngSwitch` imediatamente), tiers no HTML+TS.
4. 🎨 Relatório de UI/UX e Temas — ajustes de tema (Claro, Escuro, Capycro, Alto Contraste), substituir PrimeNG problemático por componente custom quando necessário.
5. 🔒 Segurança, Testes e Fluxo — validação dupla (Angular reativa + Backend), testes unitários front/back, jornada de usuário (spinners/toasts).

**Why:** the user explicitly defined this format as the contract for the review process and demanded "Só me entregue a resposta final após processar todos os pontos" — partial responses or skipped sections break the workflow.

**How to apply:** triggered when the user requests an Antigravity review on a page (TS + HTML + SCSS + Service + Model + Backend). Do not skip a section even if no issues found — say "sem ocorrências" inside it.
