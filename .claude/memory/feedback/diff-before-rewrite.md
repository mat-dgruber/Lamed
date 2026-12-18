---
name: Diff vs. HEAD antes de reescrita completa de arquivo .ts
description: Antes de uma reescrita completa de arquivo, conferir `git show HEAD:<path>` para não perder imports/decorators existentes — sintoma aparece só em runtime NG0304
type: feedback
---

Antes de usar `Write` para reescrever por completo um arquivo `.ts`, rode `git show HEAD:<caminho-do-arquivo>` em paralelo e compare com o que vou escrever. Imports, decorators e metadata de `@Component`/`@NgModule` podem sumir silenciosamente no reescrita e o sintoma só aparece em runtime (`NG0304`, `NG0201`, etc.) — não em `tsc`.

**Why:** Em 2026-06-18, ao reescrever `frontend/src/app/componentes/apoie/apoie.ts` durante o sprint Antigravity sobre/apoie, perdi `import { DonationChartsComponent }` e o `imports: [DonationChartsComponent]` no decorator. `tsc --noEmit` passou clean. O bug só apareceu quando rodei `ng test` com `--include` isolando o escopo — 5 specs falharam com NG0304. Tive que fazer `git show HEAD:...` para descobrir o que tinha sido removido.

**How to apply:** Sempre que o escopo de uma reescrita for "reescrever para modernizar X" (não "corrigir bug conhecido"), liste mentalmente cada `import` e cada chave de `@Component`/`@Directive`/`@NgModule` que o arquivo original continha — diff mental vs. `git show HEAD:...`. Se a reescrita é grande (>50 linhas), faça do diff real para reduzir chance de regredir. Aplica tanto a Angular como a qualquer framework.

**Checklist de validação pós-rewrite (2026-06-18):**
- `npx tsc --noEmit -p tsconfig.spec.json` **não** detecta NG0304/NG0201/NG0203 — esses são erros runtime, não de tipos.
- Validação mínima: rodar `npx ng test --watch=false --browsers=ChromeHeadlessNoSandbox --no-progress --include="src/.../<my-scope>/**/*.spec.ts"` para escopar a suíte, ou `npx ng test --watch=false ... 2>&1 > /tmp/log` e `tr '\r' '\n' < /tmp/log | sed 's/\x1b\[[0-9;]*[mK]//g' | grep "FAILED$"` para suíte completa (Karma usa `\r` como separador de progresso, precisa normalizar).
- **NUNCA** confiar só em `tsc` para garantir que imports/decorators sobreviveram a uma Write-rewrite.
