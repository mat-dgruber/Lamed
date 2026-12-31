# Registro de Sessão — Regenerate ZIP e Preservação no Import do Drive (`2026-12-31`)

- **Branch:** `reestruturacao`
- **Escopo:** Correção da sobrescrita de título/descrição/status ao importar pasta do Google Drive em bundle existente e implementação completa de `POST /admin/bundles/{bundle_id}/regenerate-zip` (backend + botão no formulário do admin + timeout SSR).

## Commits Atômicos Criados
1. `b581c8b` — `feat(admin): adicionar endpoint POST /admin/bundles/{id}/regenerate-zip`
2. `00e8ec7` — `fix(admin): preservar titulo/descricao no import Drive e botao regerar ZIP`
3. `docs(commits): registrar sessao de regenerate-zip e preservacao no import`

## Resumo Técnico
- **Backend (`backend/app/modules/admin/use_cases.py`, `router.py`, `tests/unit/test_admin_vertical.py`):**
  - Novo `RegenerateBundleZipUseCase` e endpoint `POST /admin/bundles/{bundle_id}/regenerate-zip`.
  - Baixa recursos do Google Drive/Slides e URLs HTTPS seguras (`firebasestorage.googleapis.com` / `storage.googleapis.com`), ignora vídeos/YouTube, respeita limite de 80 MB, sobe `.zip` versionado no Storage, atualiza `zip_url` e chama `_refresh_home_meta_and_cache`.
  - Coberto por `test_regenerate_bundle_zip_rebuilds_zip_and_handles_errors` (`200`, `422`, `404`).
- **Frontend (`frontend/src/app/admin/bundles/admin-bundles.component.ts`, `admin-bundles.component.spec.ts`):**
  - `onImportDriveFolder` agora preserva `title`, `description` e `is_active` quando já preenchidos / em edição de bundle existente.
  - Adicionado botão **"Regerar .ZIP dos recursos"** no card **Publicação** do formulário de edição, atualizando `zip_url` localmente após sucesso.
  - Coberto por teste unitário em `admin-bundles.component.spec.ts`.
- **Proxy SSR (`frontend/src/server.ts`, `server.spec.ts`):**
  - Timeout estendido de `15s` para `180s` em `/admin/bundles/*/regenerate-zip`.

## Validações Executadas
- `cd frontend && npx vitest run src/server.spec.ts src/app/admin/bundles/admin-bundles.component.spec.ts` → `22/22 passed`
- `cd backend && uv run pytest tests/unit/test_admin_vertical.py --no-cov` → `13/13 passed`
- `cd backend && uv run ruff check app/modules/admin/use_cases.py app/modules/admin/router.py tests/unit/test_admin_vertical.py` → `All checks passed!`

## Pendência Observada
- Em `/exploradores/materiais-extras` foram vistos dois rodapés empilhados (Exploradores + Adolescentes); anotado para correção separada.

## ADR
- Nenhum novo gatilho de ADR Tipo 1 acionado.
