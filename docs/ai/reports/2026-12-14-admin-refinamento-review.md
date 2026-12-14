# Relatório de revisão — Refinamento das telas de admin

**Data:** 2026-12-14
**Spec:** `docs/ai/specs/2026-12-13-admin-refinamento-design.md`
**Plano:** `docs/ai/plans/2026-12-14-admin-refinamento.md`
**Escopo:** `frontend/src/app/admin/**` e componentes compartilhados em `frontend/src/app/shared/ui/`

## Resumo executivo

Todas as telas do painel admin foram refinadas em direção A (backoffice denso: busca, filtros com contagem, ordenação, seleção em lote, paginação e ícones) combinada com B (respiro visual). Os formulários de Artigos e Materiais foram reorganizados em duas colunas com barra de ações fixa.

- Suíte completa: **456 passam, 4 falham** (460). As 4 falhas são as mesmas da baseline (`features/articles/article-detail.component.spec.ts` ×2 e `features/videos/videos-page.component.spec.ts` ×2), todas fora do admin.
- Ondas 1 a 4 (correções de revisão, registradas abaixo) foram aplicadas sobre as fases 1 a 4 do plano.
- Lint limpo em `src/app/admin` e `src/app/shared/ui`.
- `ng build` concluído após cada fase.

## Commits da entrega

| Fase | Commit | Conteúdo |
|---|---|---|
| 1 | `2395cc5`, `ed8e3bb`, `e5d5475` e anteriores | `lmd-data-table`, `lmd-form-layout`, `runBulk`, `lmd-icon`, `lmd-status-pill`, `lmd-page-header` |
| 1 | `cfe5b3a` | Shell com ícones, contagens, breadcrumb e atalho ⌘K (`admin-command-palette`) |
| 1 | `1128417` | Rótulos do menu alinhados à WIP de admin |
| 2 | `023853c` | Artigos: lista em `lmd-data-table` com ações em lote |
| 2 | `730c94d` | Artigos: formulário em duas colunas |
| 2 | `e922cf7` | Materiais da Semana: lista e formulário |
| 3 | `c9a88a1` | Vídeos: lista em tabela com ícones |
| 3 | `7ecfa7d`, `b459a36` | Abraços e bases teen: ranking em tabela e pílulas de status; correção do `aria-controls` do combobox |
| 4 | `712490c` | Visão Geral: cabeçalho, ícones nos atalhos e pílulas na saúde do sistema |
| 4 | `b6aa881` | Arquivos & Cache: cabeçalho com ícones nas ações |
| 4 | `b42892c` | Equipe & Histórico: usuários e auditoria em `lmd-data-table` |
| 4 | `48d3526` | Login: ícone no botão de envio |
| 13 | `b8a3a91` | `.superpowers/` no `.gitignore` (somente essa linha, a partir do HEAD) |
| Onda 1 | `a8796b5` | Formulários: Enter bloqueado em artigos, guarda de alterações não salvas, contraste dos controles (`--border-control`), cores dos switches de vídeo, barra de lote em `--bg-sculpt` |
| Onda 1 | `8b89a75` | Foco: drawer móvel devolve o foco ao gatilho e fica preso no container; paleta ⌘K com navegação por setas e Tab preso |
| Onda 2 | `9cc927d` | Erros de toast ficam até dispensar (`durationMs: 0`); Abraços mostra estado de erro; artigos e vídeos cancelam a busca anterior |
| Onda 3 | `462e62c` | Cabeçalho sticky da tabela (wrapper com `overflow-y` próprio); breakpoint de 700px para 768px; `lmd-page-header` em Artigos, Materiais, Vídeos, Equipe e Abraços |
| Onda 4 | (esta entrega) | Bordas de controles interativos (inputs, botões, chips de filtro) migram de `--border-strong` para `--border-control` em `admin/**`. Containers decorativos mantêm `--border-strong` |

## Verificação

- Admin e data-table (`npm test -- admin data-table`): **135 passam, 14 arquivos**.
- Suíte completa: `npm test` → `Tests 4 failed | 456 passed (460)`. As 4 falhas são da baseline, fora do admin.
- Lint: `npx eslint src/app/admin src/app/shared/ui src/app/core/layout` → sem erros.
- Build: `npx ng build` → concluído.
- **Não verificado no navegador:** o admin exige login. Sticky do cabeçalho, troca de breakpoint e contraste visual dependem de conferência manual nos três temas (claro, escuro e alto contraste), em 375, 768 e 1280px.

## Desvios do plano

1. **Paleta de comandos** usa `role="dialog"` em um `div`, não o elemento nativo `<dialog>`. O jsdom não implementa `HTMLDialogElement.showModal`, o que impede o teste do fluxo com o elemento nativo.
2. **Artigos:** a seção "Destaques" não foi separada; continua dentro de "Dados editoriais".
3. **Materiais:** o painel de importação do Drive continua acima do formulário, e não foi movido para a coluna lateral.
4. **Vídeos:** não foram escritos três testes novos antes da implementação; apenas a asserção do card mobile foi atualizada (de `video-mobile-card` para `[data-part="cards"] > li`).
5. **Abraços:** o cabeçalho foi migrado para `lmd-page-header` na onda 3 (`462e62c`). Login e o cabeçalho do shell continuam fora do componente, por layout próprio.
6. **Abraços (correção):** o commit `7ecfa7d` foi feito com um erro de lint (`role-has-required-aria` no combobox). Corrigido em `b459a36`, que restaura `aria-controls` apontando para um wrapper com id.

## Pendências fora do escopo

- **Stash `stash@{0}` (`admin-wip-pre-refinamento`):** mantido intacto. Contém a WIP anterior do admin (20 arquivos). Não foi reaplicado, conforme a decisão "Usar só o refinamento". Decidir entre manter, descartar ou reaplicar.
- **Alterações não relacionadas no working tree** (`backend/**`, `Makefile`, `.env.example`, `docs/api/openapi.json`, entre outras) não foram tocadas nem commitadas.
