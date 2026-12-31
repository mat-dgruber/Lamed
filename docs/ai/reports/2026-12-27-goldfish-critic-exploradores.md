# Relatório de Auditoria Red Team — Lamed Exploradores (`@goldfish-critic` — Rodada 1)

- **Data:** 2026-12-27
- **Agente:** `@goldfish-critic` (Contexto Zero / Read-Only / EGM)
- **Escopo:** `docs/ai/specs/2026-12-27-lamed-exploradores-design.md` (v2) confrontada com `frontend/`, `backend/`, `firestore.indexes.json`, `firestore.rules` e `.github/workflows/`
- **Veredito (Gate 3):** **`FAIL`** — **7 blockers** identificados (todos endereçados na v3 da spec).

## Resumo dos 7 Blockers Encontrados
1. **[BLOCKER-01]** High Contrast AAA e `@media` (`prefers-color-scheme: dark`, `prefers-contrast: more`, `forced-colors: active`) quebrados por especificidade CSS em `[data-vertical='exploradores']`.
2. **[BLOCKER-02]** Falhas de contraste WCAG medidas nos tokens de Exploradores (`--text-on-action`/`--brand-action` dark = `1.61:1`; `--border-focus` dark = `1.46:1`; `--link-on-dark` light = `3.60:1`; `--explorer-amber` = `1.90:1`/`2.15:1`; `--apoie-pill-text` herdava vinho).
3. **[BLOCKER-03]** Contaminação de `meta/home_summary` e `meta/stats` + `SingleFlightCache` sem chave por `vertical` (e caveat de instância separada em `admin/router.py:163`).
4. **[BLOCKER-04]** Colisão global de `lesson_key`/`slug` (`_ensure_unique`), vínculo cruzado `_video_for_lesson`/`_link_bundles`/`_create_draft_bundles_for_new_lessons`, perda de `vertical` em `sync_youtube`, `extra="forbid"` em schemas admin e falta de `?vertical=` nos `GET /admin/*`.
5. **[BLOCKER-05]** `AppShellComponent` renderizando duplo header/footer e `max-w-7xl`, `HomeHeroComponent` com header próprio, regra `core-not-to-features` (`.dependency-cruiser.cjs`), `view-transition-name` e cache `maxAge: '1y'` para assets fora de `/assets/`.
6. **[BLOCKER-06]** Omissão de `/exploradores/bundle/:id`, `GET /bundles/latest`, redirect `301` real no SSR/SPA + `503`/`no-store`, `seo/router.py` (`sitemap.xml`, `rss.xml`, `llms.txt`, `llms-full.txt`, `jsonLd`), endpoint inexistente `study-guide` vs `/study-trails/` + `/bible/*`, conflito `400` vs `422`, estratégia Expand & Contract + `backfill_v2.py` + `firestore.indexes.json`, `openapi.json` e services Angular.
7. **[BLOCKER-07]** Falta de IDs/origem reproduzível dos assets do Drive, `scroll-padding-top` incorreto no header (usar `scroll-margin-top`), e ausência de política LGPD Art. 14 para GA4/PostHog em `/exploradores/*` (público 10–12 anos).

## Observações Não-Bloqueantes
- Alinhar texto de §6 com wrapper declarativo (§2).
- Informar path/status de `accessibility_checker.py` e `ux_audit.py`.
- Numerar próxima ADR como `0008-...` (`docs/adrs/TEMPLATE.md`).
- Completar plano de rollback (recálculo de `meta/*`, invalidação de `sitemap.xml`/`rss.xml` e mitigação de colisão `lesson_key`).
- Registrar caveat pré-existente de `InMemoryArticleRepository.get_by_id_or_slug` (`articles/repository.py:51-57`).
