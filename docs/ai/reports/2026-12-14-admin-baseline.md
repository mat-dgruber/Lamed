# Baseline do refinamento do admin — 2026-12-14

Medida antes de qualquer alteração em `frontend/src/app/admin/**` (Fase 0 do plano `docs/ai/plans/2026-12-14-admin-refinamento.md`). Uma falha é "nova" se o nome do teste não estiver nesta lista ou se o lint passar de 1 erro.

## Testes (`npm test`): 4 falhas de 369 (365 passam)

Falhas pré-existentes, fora do escopo do admin:

- `src/app/features/articles/article-detail.component.spec.ts` › ArticleDetailComponent › navigates to a section fragment without leaving the current article route
- `src/app/features/articles/article-detail.component.spec.ts` › ArticleDetailComponent › retries failed Bible passage requests inside BibleDrawer and updates scroll progress
- `src/app/features/videos/videos-page.component.spec.ts` › VideosPageComponent › keeps the search and quarter filter in a sticky toolbar
- `src/app/features/videos/videos-page.component.spec.ts` › VideosPageComponent › loads Aulas Completas, populates available_quarters, renders 16:9 3-col grid and CollectionPage/ItemList JSON-LD

## Lint (`npm run lint`): 1 erro

- `src/app/features/articles/article-rich-text.component.ts` 5:3 — `extractNodePlainText` definido e não usado (`@typescript-eslint/no-unused-vars`).

Nenhuma das falhas está em `admin/**`.
