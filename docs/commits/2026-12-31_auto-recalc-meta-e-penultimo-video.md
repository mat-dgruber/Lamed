# Registro de Sessão — Auto-Recálculo de Meta e Penúltimo Vídeo (`2026-12-31`)

- **Branch:** `reestruturacao`
- **Escopo:** Recálculo automático de `meta/home_summary`, `meta/stats` e `meta/abracos_kpis` após escritas administrativas, ajuste do card **Vídeos** na Home para exibir sempre o penúltimo vídeo, e migração dos segredos do `lamed-backend` para Secret Manager.

## Commits Atômicos Criados
1. `3c536e5` — `fix(admin): recalcular meta/home_summary automaticamente apos escritas`
2. `536d374` — `fix(home): exibir sempre o penultimo video no card Videos`
3. `docs(commits): registrar sessao de auto-recalc e penultimo video`

## Resumo Técnico
- **Backend (`backend/app/modules/admin/use_cases.py`, `backend/tests/unit/test_admin_vertical.py`):**
  - Criado `_refresh_home_meta_and_cache(store, cache, now)` que executa `store.recalculate_all_meta(now)` (logando exceções sem falhar a escrita já concluída) e invalida os caches em memória.
  - Aplicado em `ImportDriveFolderUseCase.execute` (`create_draft=True`), `AdminArticlesUseCase` (`create`, `update`, `set_active`, `delete`), `AdminBundlesUseCase` (`create`, `update`, `set_active`, `delete`) e `AdminVideosUseCase.patch_video`.
  - Coberto por `test_bundle_mutations_automatically_recalculate_home_meta` (TDD RED → GREEN).
- **Frontend (`frontend/src/app/features/home/home.component.ts`, `home.component.spec.ts`):**
  - `latestVideoId` atualizado para retornar sempre o penúltimo vídeo (`ids[1] ?? ids[0] ?? null`), eliminando dependência de `latestBundle.video_id`.
  - Coberto por 2 testes unitários em `home.component.spec.ts` (TDD RED → GREEN).
- **Infraestrutura / Produção (`lamed-148`, já aplicado):**
  - Backfill idempotente `scripts/backfill_vertical.py --apply` executado no Firestore (`articles`: 28, `bundles`: 69, `videos`: 74).
  - Deploy `lamed-backend` (`lamed-backend-03470-nns` → `lamed-backend-03471-xnj`).
  - Segredos `SYNC_TOKEN`, `SMTP_PASSWORD` e `YOUTUBE_API_KEY` migrados de env vars em texto puro para Google Cloud Secret Manager (`lamed-sync-token`, `lamed-smtp-password`, `lamed-youtube-api-key`) com `roles/secretmanager.secretAccessor` vinculado a `957958728332-compute@developer.gserviceaccount.com` (`/livez=200`, `/readyz=200`).

## Validações Executadas
- `cd frontend && npx vitest run src/app/features/home/home.component.spec.ts` → `11/11 passed`
- `cd backend && uv run pytest tests/unit/test_admin_vertical.py --no-cov` → `12/12 passed`
- `cd backend && uv run ruff check app/modules/admin/use_cases.py tests/unit/test_admin_vertical.py` → `All checks passed!`

## ADR
- Nenhum novo gatilho de ADR Tipo 1 acionado.
