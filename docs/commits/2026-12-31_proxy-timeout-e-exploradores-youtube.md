# Registro de Sessão — Timeout do Proxy SSR e Exploradores YouTube (`2026-12-31`)

- **Branch:** `reestruturacao`
- **Escopo:** Correção do erro `503` em produção na importação de pastas do Google Drive (`POST /api/admin/bundles/import-drive-folder`), suporte multi-canal YouTube para a vertical **Lamed Exploradores** e atualização de marca/spec.

## Commits Atômicos Criados
1. `4e6c74c` — `fix(frontend): aumentar timeout do proxy SSR na importacao do Drive`
2. `17824b3` — `feat(admin): suportar sincronizacao multi-canal YouTube para Exploradores`
3. `96e4b45` — `style(exploradores): atualizar logo, banner e avatar circular no shell`
4. `797db7c` — `docs(exploradores): atualizar especificacao com ajustes de marca e YouTube`
5. `docs(commits): registrar sessao de desenvolvimento de 2026-12-31`

## Resumo Técnico
- **Diagnóstico em produção (Cloud Run `lamed-148`):**
  - `lamed-frontend` abortava `POST /admin/bundles/import-drive-folder` em `15.006s` (`[SSR Proxy Error] ... reason=The operation was aborted due to timeout`) devolvendo `503`, enquanto `lamed-backend` concluía com `200 OK` em `22.295s`.
- **Frontend (`frontend/src/server.ts`, `frontend/src/server.spec.ts`):**
  - Adicionados `DEFAULT_PROXY_TIMEOUT_MS` (`15_000`), `LONG_PROXY_TIMEOUT_MS` (`180_000`) e `resolveApiProxyTimeoutMs(targetPath)`.
  - Proxy `/api` passa a aplicar `180_000` ms para `/admin/bundles/import-drive-folder` mantendo `15_000` ms nas demais rotas.
  - Cobertura de teste adicionada em `server.spec.ts` (TDD RED → GREEN).
- **Backend (`backend/app/core/config.py`, `integrations.py`, `router.py`, `tests/unit/test_admin_vertical.py`):**
  - Adicionado `youtube_channel_exploradores` em `Settings`.
  - Adicionado `vertical` em `YouTubeApiSyncClient` e criado `MultiChannelYouTubeSyncClient` para agregar Adolescentes e Exploradores com tolerância a falha parcial e deduplicação por `id`.
  - Formatação ajustada com `ruff format` em `tests/unit/test_admin_vertical.py`.
- **Assets & Docs:**
  - Atualizados `banner-lamed-exploradores-2048x1152.jpg` e `logo-lamed-exploradores.webp`, ajustado avatar para `rounded-full` em `exploradores-shell.component.ts` e atualizada a spec `docs/ai/specs/2026-12-27-lamed-exploradores-design.md`.

## Validações Executadas
- `cd frontend && npx vitest run src/server.spec.ts src/app/features/exploradores/exploradores-shell.component.spec.ts` → `17/17 passed` (`8/8` + `9/9`)
- `cd backend && uv run pytest tests/unit/test_admin_vertical.py --no-cov` → `11 passed`
- `cd backend && uv run ruff check ... && uv run ruff format --check ...` → `PASS`

## ADR
- Nenhum novo gatilho de ADR Tipo 1 acionado nesta sessão (reaproveita ADR `0008` existente).
