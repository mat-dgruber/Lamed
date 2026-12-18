---
name: Lamed pages sem backend próprio
description: Páginas `sobre` e `apoie` são purely static (TS hardcoded + MetaTagsService) — não há endpoints Backend para auditar nestas rotas
type: project
---

As páginas públicas `frontend/src/app/componentes/sobre/` e `frontend/src/app/componentes/apoie/` **não consomem backend próprio**. Equipe, história e textos de apoio ficam hardcoded em `sobre.ts` (`teamMembers: TeamMember[]`) e `apoie.html`. Apenas `MetaTagsService` (compartilhado) é injetado para SEO.

**Why:** Confirmado em 2026-06-18 ao rodar Glob por `backend/**/sobre*`, `backend/**/apoie*`, `backend/**/donation*`, `team*.ts` em `services`/`models` — todos retornaram vazio.

**How to apply:** Em auditorias Antigravity dessas duas páginas, pular seções "Backend/Controllers/Endpoints" e "N+1 queries" (não há endpoints). Focar 100% em Frontend (HTML/TS/SCSS), acessibilidade (modal de equipe), testes unitários (`sobre.spec.ts`, `apoie.spec.ts`) e tokens de tema. Se a Lamed migrar equipe para CMS no futuro, auditar como `GET /api/team` (público) + `POST/PUT /api/admin/team` (Tier=Admin).

---

## Bug pré-fixado em 2026-06-18 (referência histórica)

**`sobre.html` continha `<body class="sobre-page">…</body>` envolvendo todo o template Angular.** Causa: authors confundiram root com body. Angular renderiza dentro de `<app-root>`, que já está dentro de `<body>` — resultava em HTML inválido com `<body>` aninhado, reflow imprevisível em alguns browsers e falha potencial de SSR/hidratação futura. Corrigido trocando por `<main class="site-main sobre-page">`. Já removido do código atual — manter aqui só como anti-pattern a vigiar em outras páginas estáticas do Lamed.

---

## Dependência de bootstrap: `MetaTagsService.init()`

A partir de 2026-06-18, `MetaTagsService` foi refatorado para:
- aceitar overload `(title, description, imageUrl, url)` e payload-objeto `MetaTagsInput`;
- rastrear a URL atual via `NavigationEnd` (`takeUntilDestroyed(DestroyRef)`), atualizando OG tags em navegações SPA.

**Requisito não-automático:** o consumidor (provavelmente `AppComponent` em `frontend/src/app/app.component.ts` ou `frontend/src/app/app.config.ts`) precisa chamar `metaTagService.init()` uma vez no bootstrap. Sem isso, `currentPath` cai no default `'/'` e as tags OG/canônico apontam sempre pra home.

**How to apply:** Em qualquer auditoria que toque em `MetaTagsService` ou em SEO/geração de OG tags, checar se `.init()` é invocado no bootstrap. Caso não, abrir um follow-up antes de concluir a auditoria. Outros call sites do service (preservados com a sobrecarga antiga em 2026-06-18): `contato`, `politica`, `termos`, `siga-nos`, `apoie`, `sobre`.
