# Refinamento do Admin — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao admin listas funcionais (busca, ordenação, lote, paginação), ícones, respiro e formulários em 2 colunas, sem tocar backend nem contratos.

**Architecture:** Cinco peças novas em `frontend/src/app/shared/ui/` (`lmd-icon`, `lmd-status-pill`, `lmd-page-header`, `lmd-data-table`, `lmd-form-layout`) mais o helper `runBulk`. Depois cada tela do admin migra uma a uma, preservando a lógica de dados (signals + `AdminApiService`) e trocando só o template/estilo.

**Tech Stack:** Angular standalone + signals + `OnPush`, Tailwind + tokens CSS, Vitest (`npm test` em `frontend/`), ESLint (`npm run lint`).

**Spec:** `docs/ai/specs/2026-12-13-admin-refinamento-design.md` · Mockup (fonte dos paths SVG e do visual): `docs/design/2026-12-14-admin-artigos-lista-mockup.html`

## Global Constraints

- Sem mudança de backend, de `docs/api/openapi.json` ou de contratos do `AdminApiService`.
- Sem dependência nova (nada de `lucide-angular`, `@angular/material`).
- Só tokens existentes (`--bg-*`, `--brand-*`, `--border-*`, `--text-*`, `--card-radius`, `--status-*`); zero hex hardcoded.
- 3 temas (claro, escuro, alto contraste), WCAG 2.2 AA, `:focus-visible`, alvos de toque ≥ 44px.
- Motion só `transform`/`opacity` e a largura do menu já existente; todo CSS animado com `@media (prefers-reduced-motion: reduce)`.
- Tabela vira lista de cards abaixo de `md` (768px).
- Padrão de componente: standalone, `ChangeDetectionStrategy.OnPush`, `input()/output()/model()`, template inline, prefixo `lmd-`, exportado em `shared/ui/index.ts`.
- Testes AAA (Vitest + `TestBed`, como `kpi-card.component.spec.ts`); cobertura ≥ 80% nas peças novas.
- Conventional Commits em pt-BR, um commit por tarefa; rodapé `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Paginação: no cliente (20/50/100, padrão 20) em Artigos e Materiais; cursor existente (`lmd-pagination`) em Vídeos e Histórico.
- Ordem das fases: fundação → Artigos+Materiais → Vídeos+Abraços → Visão Geral, Arquivos & Cache, Equipe, Login.

## Review Focus

- Tabela com 0 linhas, 1 linha e exatamente `pageSize` linhas: sem página vazia, sem "1–0 de 0" (Task 4).
- Mudar filtro/busca estando na página 3: volta à página 1 (Task 4).
- Selecionar linhas, trocar de página ou filtro: seleção some das linhas invisíveis e o contador nunca mostra ids que não existem mais (Task 4).
- Lote com falha parcial: resultado agregado, falhados listados, repetir só os falhados; clique duplo não dispara duas execuções (Tasks 3 e 7).
- Títulos/slugs longos ou com emoji não quebram o layout da linha nem do card (Task 4).
- ⌘K: `Esc` fecha, foco volta ao gatilho, não abre dentro de campo de texto digitando (Task 6).
- Formulário com barra fixa: foco em campo não fica escondido atrás da barra (WCAG 2.4.11) (Task 5).
- Tema alto contraste e `prefers-reduced-motion` mantêm bordas, foco e estados legíveis (Task 13).

---

## Fase 0 — Congelar estado atual

### Task 0: Baseline

**Ação do usuário:** commitar ou guardar (`git stash`) as modificações atuais em `frontend/src/app/admin/**` antes de qualquer tarefa; sem isso as migrações viram merge manual.

- [ ] **Step 1:** Confirmar `git status --short frontend/src/app/admin` limpo (ou stash nomeado `admin-wip-pre-refinamento`).
- [ ] **Step 2:** Em `frontend/`, rodar `npm test` e `npm run lint`; gravar em `docs/ai/reports/2026-12-14-admin-baseline.md` a **lista de nomes dos testes que falham** e a contagem de erros de lint. "Falha nova" = nome de teste fora dessa lista (ou erro de lint acima da contagem).
- [ ] **Step 3:** Adicionar `.superpowers/` ao `.gitignore` e commitar (`chore: ignorar artefatos do brainstorm`). O mockup de referência já está versionado em `docs/design/`.

---

## Fase 1 — Fundação

### Task 1: `lmd-icon`

**Files:**
- Create: `frontend/src/app/shared/ui/icon/icon.component.ts`, `icon.component.spec.ts`
- Modify: `frontend/src/app/shared/ui/index.ts`

**Interfaces:**
- Produces: `export type LmdIconName`, união dos nomes: `'grid'|'box'|'doc'|'video'|'heart'|'database'|'shield'|'search'|'plus'|'edit'|'eye'|'eye-off'|'more'|'chevron-right'|'chevron-left'|'chevron-down'|'sort'|'sort-asc'|'sort-desc'|'check'|'bell'|'trash'|'archive'|'external'|'upload'|'download'|'refresh'|'close'|'menu'|'filter'|'copy'|'link'|'alert'|'info'|'logout'|'cloud'|'user'|'clock'`.
- Produces: `LmdIconComponent` (`lmd-icon`), `name = input.required<LmdIconName>()`, `size = input<number>(18)`, `label = input<string | null>(null)`.

- [ ] **Step 1: Teste (falha).** Casos: `renders an <svg> for each name in the union` (itera todos os nomes e exige `path|rect|circle|ellipse|polyline` filho); `is aria-hidden when no label` (`aria-hidden="true"`); `exposes role="img" and aria-label when label is set`; `applies size to width and height`; `renders an empty svg for an unknown name and never injects the name into markup`.
- [ ] **Step 2:** `npm test -- icon.component` → FAIL (componente inexistente).
- [ ] **Step 3: Implementar** `LmdIconComponent` com um `Record<LmdIconName, string>` de markup SVG interno (traço `currentColor`, `stroke-width 2`, `viewBox 0 0 24 24`, `linecap/linejoin round`), renderizado via `[innerHTML]` com `DomSanitizer.bypassSecurityTrustHtml` apenas sobre valores do mapa constante; o `name` só é usado como chave de lookup (chave ausente → string vazia). Fontes dos paths: os `<symbol>` do mockup `docs/design/2026-12-14-admin-artigos-lista-mockup.html` e os SVGs atuais do `admin-shell.component.ts`; os nomes que não existem lá (`eye-off`, `upload`, `download`, `refresh`, `close`, `menu`, `filter`, `copy`, `link`, `alert`, `info`, `logout`, `cloud`, `user`, `clock`, `sort-asc`, `sort-desc`) são desenhados no mesmo estilo (traço 2, 24×24).
- [ ] **Step 4:** `npm test -- icon.component` → PASS. Exportar em `index.ts`.
- [ ] **Step 5: Commit** `feat(ui): adicionar componente lmd-icon com mapa de ícones inline`.

### Task 2: `lmd-status-pill` e `lmd-page-header`

**Files:**
- Create: `shared/ui/status-pill/status-pill.component.ts` (+spec), `shared/ui/page-header/page-header.component.ts` (+spec)
- Modify: `shared/ui/index.ts`

**Interfaces:**
- Produces: `export type PillTone = 'success'|'warning'|'neutral'|'danger'`; `LmdStatusPillComponent` (`lmd-status-pill`) `tone = input<PillTone>('neutral')`, conteúdo projetado = texto; ponto + texto, nunca só cor; cores por `--status-*`/`--bg-surface-warm`.
- Produces: `LmdPageHeaderComponent` (`lmd-page-header`) `eyebrow = input<string>('')`, `title = input.required<string>()`, `subtitle = input<string>('')`; slot `[actions]` por `ng-content select="[actions]"`; renderiza `<h1>` único.

- [ ] **Step 1: Testes (falham).** Pill: `shows a dot and the projected text`; `maps tone to a data-tone attribute`. Header: `renders h1 with title`; `omits eyebrow and subtitle when empty`; `projects the actions slot`.
- [ ] **Step 2:** `npm test -- status-pill page-header` → FAIL.
- [ ] **Step 3:** Implementar os dois, espaçamento do mockup (título `text-2xl sm:text-3xl font-extrabold`, eyebrow `--brand-accent`).
- [ ] **Step 4:** testes → PASS. Exportar.
- [ ] **Step 5: Commit** `feat(ui): adicionar lmd-status-pill e lmd-page-header`.

### Task 3: `runBulk` (lote em série)

**Files:**
- Create: `shared/ui/utils/run-bulk.ts`, `run-bulk.spec.ts`

**Interfaces:**
- Produces: `export interface BulkResult { readonly ok: readonly string[]; readonly failed: readonly { readonly id: string; readonly error: unknown }[] }` e `export async function runBulk(ids: readonly string[], action: (id: string) => Promise<unknown>): Promise<BulkResult>` — executa **em série**, nunca lança, continua após falha, ignora ids duplicados.

- [ ] **Step 1: Testes (falham).** `runs actions in order, one at a time`; `continues after a failure and reports it in failed`; `dedupes repeated ids`; `returns empty ok/failed for empty input`.
- [ ] **Step 2:** `npm test -- run-bulk` → FAIL.
- [ ] **Step 3:** Implementar com `for…of` + `await` e `try/catch` por id.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(ui): adicionar runBulk para ações em lote em série`.

### Task 4: `lmd-data-table`

**Files:**
- Create: `shared/ui/data-table/data-table.component.ts`, `data-table.directives.ts`, `data-table.component.spec.ts`
- Modify: `shared/ui/index.ts`

**Interfaces:**
- Consumes: `LmdIconComponent`, `LmdStatusPillComponent` (opcional nas telas), `LmdStateViewComponent`, `ViewState`.
- Produces:
  - `export interface DataColumn<T> { readonly id: string; readonly header: string; readonly sortable?: boolean; readonly align?: 'start' | 'end'; readonly value: (row: T) => string | number | null; readonly hideInCards?: boolean }` (`hideInCards` = oculta a coluna na lista de cards abaixo de `md`).
  - Diretivas (em `data-table.directives.ts`, todas com `input.required<string>({ alias })` quando têm entrada): `LmdCellDirective` (`ng-template[lmdCell]`, alias `lmdCell` = id da coluna, contexto `{ $implicit: row }`); `LmdRowActionsDirective` (`ng-template[lmdRowActions]`, contexto `{ $implicit: row }`); `LmdBulkDirective` (`ng-template[lmdBulk]`, contexto `{ $implicit: readonly string[]; rows: readonly T[] }` — ids selecionados **e** os objetos das linhas selecionadas presentes em `rows`); `LmdCardTitleDirective` (`ng-template[lmdCardTitle]`, contexto `{ $implicit: row }`, usado no modo cards); `LmdGroupHeaderDirective` (`ng-template[lmdGroupHeader]`, contexto `{ $implicit: string }` = rótulo do grupo).
  - `LmdDataTableComponent<T>` (`lmd-data-table`): inputs `rows = input.required<readonly T[]>()`, `columns = input.required<readonly DataColumn<T>[]>()`, `rowId = input.required<(row: T) => string>()` (a tela passa **referência estável**, método/constante, nunca arrow inline), `state = input<ViewState>('success')`, `selectable = input<boolean>(false)`, `paginate = input<boolean>(true)` (`false` = a tela cuida do rodapé), `pageSizeOptions = input<readonly number[]>([20, 50, 100])`, `resetKey = input<unknown>(null)` (a tela passa uma string com filtro+busca; quando muda, a página volta a 1), `groupBy = input<((row: T) => string | null) | null>(null)`, `emptyTitle`, `emptyDescription`, `emptyActionLabel` (repassados ao `lmd-state-view`); `pageSize = model<number>(20)`; `sort = model<{ id: string; dir: 'asc' | 'desc' } | null>(null)`; `selectedIds = model<readonly string[]>([])`; outputs `retry`, `emptyAction`.
  - Comportamento: ordenação no cliente por `column.value` (numérica se ambos `number`, senão `localeCompare('pt-BR')`, nulos por último; com `groupBy`, a ordenação vale **dentro** de cada grupo e a ordem dos grupos é a de primeira aparição); paginação no cliente conta **só linhas de dados** (cabeçalho de grupo não conta; ao quebrar a página no meio de um grupo, o cabeçalho é repetido no topo da página seguinte); rodapé "início–fim de total", seletor de itens por página, páginas numeradas com reticências; página só volta a 1 quando `resetKey()` muda (refresh ou atualização otimista de `rows` **não** mexe na página; se a página atual deixar de existir, vai para a última); trocar de página **mantém** a seleção; quando `rows` muda, `selectedIds` perde só os ids que sumiram; "selecionar tudo" marca as linhas da página visível; barra de lote (projeta `lmdBulk`) visível só com seleção > 0, com contagem e "Limpar seleção"; cabeçalho `sticky` com `scroll-margin-top`/`scroll-padding-top` igual à sua altura (WCAG 2.4.11); `aria-sort` nos `th` ordenáveis (botão com `lmd-icon sort|sort-asc|sort-desc`); cada linha com checkbox rotulado quando `selectable`; abaixo de `md` renderiza `<ul>` de cards usando `lmdCardTitle` + as células das colunas sem `hideInCards`.

- [ ] **Step 1: Testes (falham).** Nomes e asserts:
  - `renders one row per item up to pageSize` (25 linhas, pageSize 20 → 20 `tr` de dados no corpo; rodapé contém `1–20 de 25`).
  - `shows empty state and no footer for zero rows` (rows `[]` → state `empty`, sem rodapé).
  - `shows exactly pageSize rows without an extra page` (20 linhas → `1–20 de 20`, próxima desabilitada).
  - `sorts ascending then descending on header click` (`aria-sort` muda `none → ascending → descending`; ordem das linhas confere; nulos por último).
  - `goes back to page 1 only when resetKey changes` (página 2; trocar `rows` com mesmo `resetKey` → continua na 2; trocar `resetKey` → 1).
  - `clamps to the last page when rows shrink` (página 3, rows cai para 25 → página 2).
  - `keeps selection across page changes` e `drops selected ids that are no longer in rows`.
  - `select all selects only the visible page` e `bulk bar appears only with selection, shows the count and exposes selected row objects in context`.
  - `groups rows with group headers that do not count toward pagination` (3 grupos, 25 linhas, pageSize 20 → rodapé `1–20 de 25`; cabeçalho repetido no topo da página 2).
  - `projects lmdCell and lmdRowActions templates into rows`.
  - `exposes aria-sort and labelled checkboxes`.
  - `renders cards below md with lmdCardTitle and hides hideInCards columns` (viewport simulado por classe `md:hidden`/`hidden md:table`; ambos presentes no DOM).
  - `keeps long titles with emoji inside the row` (título de 300 caracteres e emoji; célula tem `min-w-0 break-words`).
- [ ] **Step 2:** `npm test -- data-table` → FAIL.
- [ ] **Step 3: Implementar** com `computed` encadeado `grouped/sorted → pageSlice`; `effect` separado para `resetKey` (zera página) e para podar `selectedIds` pelos ids existentes. Estilo do mockup (cabeçalho `--bg-surface-warm`, linha hover `--bg-canvas`, borda `--border-subtle`, `tabular-nums` nas colunas `align="end"`, alvos ≥ 44px).
- [ ] **Step 4:** testes → PASS; `npm run lint`.
- [ ] **Step 5: Commit** `feat(ui): adicionar lmd-data-table com ordenação, lote e paginação`.

### Task 5: `lmd-form-layout`

**Files:**
- Create: `shared/ui/form-layout/form-layout.component.ts` (+spec)
- Modify: `shared/ui/index.ts`

**Interfaces:**
- Produces: `LmdFormLayoutComponent` (`lmd-form-layout`): `sections = input<readonly { id: string; label: string }[]>([])`; slots `ng-content` padrão (coluna principal), `[aside]` (painel lateral sticky em `lg`+, empilhado abaixo), `[actions]` (barra fixa inferior); `scroll-padding-bottom` na barra para foco nunca ficar escondido (WCAG 2.4.11); navegação por âncora entre seções (links `#id`, `aria-current` na ativa).

- [ ] **Step 1: Testes (falham).** `renders main, aside and actions slots`; `renders a nav link per section`; `actions bar is a landmark with an accessible name`.
- [ ] **Step 2:** `npm test -- form-layout` → FAIL.
- [ ] **Step 3:** Implementar; barra de ações `position: sticky; bottom: 0` com fundo `--bg-surface` e borda superior.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(ui): adicionar lmd-form-layout com painel lateral e barra fixa`.

### Task 6: Shell

**Files:**
- Modify: `frontend/src/app/admin/shell/admin-shell.component.ts` e `.spec.ts`
- Create: `frontend/src/app/admin/shell/admin-command-palette.component.ts` (+spec)

**Interfaces:**
- Consumes: `LmdIconComponent`, `AdminApiService.getAnalyticsOverview(): Observable<AdminAnalyticsOverview>` (`total_bundles`, `total_articles`).
- Produces: `AdminNavItem` ganha `readonly icon: LmdIconName`; `ADMIN_NAV_ITEMS` mapeia `overview→grid, bundles→box, articles→doc, videos→video, abracos→heart, storage→database, settings→shield`. `AdminCommandPaletteComponent` (`lmd-admin-command-palette`) `items = input.required<readonly AdminNavItem[]>()`, `open = model<boolean>(false)`.

- [ ] **Step 1: Testes (falham).** O spec atual do shell não mocka `AdminApiService`: adicionar no `setup()` um provider `{ provide: AdminApiService, useValue: { getAnalyticsOverview: vi.fn() , logout: vi.fn() } }` com retorno configurável por teste. Shell: `renders one icon per nav item`; `shows counts for bundles and articles from the overview`; `hides counts when the overview call fails or exceeds 5s` (fake timers); `hides admin-only items for non-admins` (mantém comportamento atual); `shows a breadcrumb from the active route title`. Palette: `opens with Cmd/Ctrl+K and closes with Escape`; `does not open when focus is inside an input, textarea or contenteditable`; `filters items by typed text and navigates on Enter`; `returns focus to the trigger on close`.
- [ ] **Step 2:** `npm test -- admin-shell command-palette` → FAIL.
- [ ] **Step 3:** Trocar os `@switch` de SVG por `<lmd-icon [name]="item.icon">`; contagens por `getAnalyticsOverview()` com `timeout(5000)` e `catchError → sem contagem` (sem retry; a contagem é decorativa); breadcrumb via título da rota; palette com `<dialog>` nativo e `focus-trap.ts` existente, **escopo: rotas do menu + atalhos "Novo artigo" (`/admin/articles?action=new`) e "Importar do Drive" (`/admin/bundles?importDrive=1`)** (itens carregados ficam fora: decisão desta tarefa, mais simples e sem acoplar telas; registrada na spec). Gatilho no topbar (campo falso "Buscar no painel ⌘K"); rodapé com usuário/função e "Ver site público".
- [ ] **Step 4:** testes → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): atualizar shell com ícones, contagens, breadcrumb e atalho ⌘K`.

---

## Fase 2 — Artigos e Materiais

### Task 7: Artigos — lista

**Files:**
- Modify: `admin/articles/admin-articles.component.ts` (bloco `mode() === 'list'`) e `.spec.ts`

**Interfaces:**
- Consumes: `LmdDataTableComponent`, `LmdPageHeaderComponent`, `LmdStatusPillComponent`, `runBulk`, `AdminApiService.updateArticle/deleteArticle`.
- Produces: filtros por status ganham contagem calculada de `articles()`. Estado novo no componente: `bulkRunning = signal(false)`, `bulkResult = signal<BulkResult | null>(null)`; método `runBulkAction(ids: readonly string[], action: (id: string) => Promise<unknown>): Promise<void>` que retorna sem fazer nada se `bulkRunning()` for `true`, liga/desliga `bulkRunning` e grava `bulkResult`.
- Colunas: `title` (título + autor/livros + slug), `pillar`, `lesson_key`, `status`, `updated_at` ("Atualizado", `ArticleListItem.updated_at`, nulo exibido como "—"). Ordenação padrão: `updated_at` desc.

- [ ] **Step 1: Testes (falham)** no spec existente: `shows status filters with counts`; `renders rows through lmd-data-table with an icon action per row`; `shows title, slug and updated date, default sorted by most recent`; `paginates 20 per page over the loaded articles`; `bulk publish updates all selected and toasts "X de N concluídos"`; `bulk failure shows a status banner listing failed titles with a "Repetir falhados" button that reruns only those ids`; `bulk buttons are disabled while running and two synchronous calls run the action once`.
- [ ] **Step 2:** `npm test -- admin-articles` → FAIL nos novos; manter os antigos verdes.
- [ ] **Step 3:** Substituir cabeçalho por `lmd-page-header`, tabela por `lmd-data-table` (`rowId` = método da classe, `resetKey` = `` `${statusFilter()}|${pillarFilter()}|${searchQuery()}` ``; ações editar/ver/mais via `lmdRowActions`), status por `lmd-status-pill`, aviso "Mostrando X de Y" mantido, ações em lote (publicar/arquivar/excluir com `lmd-modal` de confirmação) via `runBulk` dentro de `runBulkAction`, banner `role="status"` com falhados (resolvidos pelo contexto `rows` do `lmdBulk`/lista atual) e botão de repetição. Lógica de carga, busca e toggle permanece.
- [ ] **Step 4:** testes → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar lista de artigos com tabela, lote e paginação`.

### Task 8: Artigos — formulário

**Files:** Modify `admin/articles/admin-articles.component.ts` (bloco de formulário) e `.spec.ts`.

**Interfaces:** Consumes `LmdFormLayoutComponent`. Seções `{id,label}`: `dados` "Dados editoriais", `conteudo` "Conteúdo", `midia` "Capa e mídia", `destaques` "Destaques", `perigo` "Zona de perigo". Painel lateral: status, botão publicar/salvar, capa, resumo de validação.

- [ ] **Step 1: Testes (falham).** `renders form inside lmd-form-layout with section nav`; `save and publish live in the sticky actions bar`; `delete still requires typing the confirmation`; specs de validação existentes seguem passando.
- [ ] **Step 2:** `npm test -- admin-articles` → FAIL nos novos.
- [ ] **Step 3:** Reorganizar template (sem mudar `form()`/handlers): conteúdo principal nas seções, status/capa/ações no `[aside]`/`[actions]`, zona de perigo por último com `--status-*` de alerta.
- [ ] **Step 4:** → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar formulário de artigos em duas colunas`.

### Task 9: Materiais da Semana — lista e formulário

**Files:** Modify `admin/bundles/admin-bundles.component.ts` e `.spec.ts`.

**Interfaces:** Consumes `LmdDataTableComponent`, `LmdFormLayoutComponent`, `runBulk`, `AdminApiService.updateBundle/deleteBundle`. A tabela usa `groupBy` do `lmd-data-table` com o rótulo de `groupedBundles()` e o slot `lmdGroupHeader`; a paginação conta só linhas de dados. Coluna "Atualizado" por `BundleListItem.updated_at`, `resetKey` = status+busca, `bulkRunning`/`bulkResult`/`runBulkAction` iguais aos da Task 7.

- [ ] **Step 1: Testes (falham).** Lista: `keeps grouped rows with group headers not counted in the footer`, `shows status filters with counts`, `bulk archive reports partial failures and retry reruns only failed`; fluxo "Importar do Drive" (`?importDrive=1`) segue abrindo; formulário: `renders inside lmd-form-layout`, `drive warnings stay visible in the aside`.
- [ ] **Step 2:** `npm test -- admin-bundles` → FAIL nos novos.
- [ ] **Step 3:** Mesmo padrão das Tasks 7–8; recursos do material (`form().resources`) em seção própria `recursos`.
- [ ] **Step 4:** → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar lista e formulário de materiais da semana`.

---

## Fase 3 — Vídeos e Abraços

### Task 10: Vídeos

**Files:** Modify `admin/videos/admin-videos.component.ts` e `.spec.ts`.

**Interfaces:** Consumes `LmdDataTableComponent` com `paginate = false` e o `lmd-pagination` por cursor (`shared/ui/state-view/pagination.component.ts`; inputs `hasPrevious`, `hasNext`, `pageInfo`; outputs `previous`, `next`), já ligado a `cursorStack` e `PAGE_LIMIT` no componente atual; colunas não ordenáveis (ordem vem do servidor).

- [ ] **Step 1: Testes (falham).** `renders rows through lmd-data-table without client pagination`; `cursor pagination previous/next still call listVideos with the right cursor`; `row actions use icons`.
- [ ] **Step 2:** `npm test -- admin-videos` → FAIL nos novos.
- [ ] **Step 3:** Migrar template; manter `lmd-pagination` abaixo da tabela.
- [ ] **Step 4:** → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar lista de vídeos com tabela e ícones`.

### Task 11: Abraços & Bases Teen

**Files:** Modify `admin/abracos/admin-abracos.component.ts` e `.spec.ts`.

**Interfaces:** Consumes `LmdPageHeaderComponent`, `LmdDataTableComponent`, `LmdIconComponent`, `LmdStatusPillComponent` (pendente/usado/arquivado). Ação "+1 Abraço" vira botão primário com ícone `plus` no cabeçalho.

- [ ] **Step 1: Testes (falham).** `renders hug requests with status pills`; `register +1 hug still calls the existing handler`; `bases ranking renders in a data table`.
- [ ] **Step 2:** `npm test -- admin-abracos` → FAIL nos novos.
- [ ] **Step 3:** Migrar templates preservando handlers e `ViewState`.
- [ ] **Step 4:** → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar tela de abraços e bases teen`.

---

## Fase 4 — Demais telas

### Task 12a: Visão Geral

**Files:** Modify `admin/dashboard/admin-dashboard.component.ts` e `.spec.ts`.
**Interfaces:** Consumes `LmdIconComponent`, `LmdPageHeaderComponent`, `LmdStatusPillComponent`.

- [ ] **Step 1: Testes (falham).** `renders an icon in each weekly shortcut`; `integration status shows pill with text (Funcionando/Indisponível), not only color`; `keeps degraded GA4 notice and empty states` (existentes seguem verdes).
- [ ] **Step 2:** `npm test -- admin-dashboard` → FAIL nos novos.
- [ ] **Step 3:** Trocar cabeçalho, atalhos e status; layout 1+N mantido, sem tendência nos KPIs.
- [ ] **Step 4:** → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar visão geral`.

### Task 12b: Arquivos & Cache

**Files:** Modify `admin/storage/admin-storage.component.ts` e `.spec.ts` (criar o spec se não existir).
**Interfaces:** Consumes `LmdIconComponent`, `LmdPageHeaderComponent`.

- [ ] **Step 1: Testes (falham).** `renders page header and an icon on each cache/storage action`; `shows loading, error with retry, and loaded states` (pelo `ViewState` existente); `destructive cache actions still ask for confirmation`.
- [ ] **Step 2:** `npm test -- admin-storage` → FAIL.
- [ ] **Step 3:** Migrar template preservando chamadas ao `AdminApiService`.
- [ ] **Step 4:** → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar arquivos e cache`.

### Task 12c: Equipe & Histórico

**Files:** Modify `admin/settings/admin-settings.component.ts` e `.spec.ts` (criar se não existir).
**Interfaces:** Consumes `LmdDataTableComponent` (usuários: `paginate = true`; histórico: `paginate = false` + `lmd-pagination` por cursor já existente em `logsCursorStack`), `LmdStatusPillComponent` para função/status.

- [ ] **Step 1: Testes (falham).** `users table renders through lmd-data-table with role pill`; `audit log keeps cursor pagination (next/previous call listAuditLogs with the right cursor)`; `role changes still require confirmation`.
- [ ] **Step 2:** `npm test -- admin-settings` → FAIL.
- [ ] **Step 3:** Migrar as duas tabelas; manter handlers.
- [ ] **Step 4:** → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar equipe e histórico`.

### Task 12d: Login

**Files:** Modify `admin/login/admin-login.component.ts` e `.spec.ts`.
**Interfaces:** Consumes `LmdIconComponent`.

- [ ] **Step 1: Testes (falham).** `shows an icon on the submit button and field affordances`; `announces auth errors with role="alert"`. O teste de não bloquear paste já existe em `admin-login.component.spec.ts:81` e deve continuar verde.
- [ ] **Step 2:** `npm test -- admin-login` → FAIL nos novos.
- [ ] **Step 3:** Acabamento visual sem tocar no fluxo de auth.
- [ ] **Step 4:** → PASS; lint.
- [ ] **Step 5: Commit** `feat(admin): refinar login`.

### Task 13: Verificação final

- [ ] **Step 1:** `npm test`, `npm run lint`, `npm run build` em `frontend/` sem falhas novas frente à baseline.
- [ ] **Step 2:** Verificar manualmente no browser (`ng serve`, rota `/admin`) e anotar no relatório: 3 temas (inclusive alto contraste: bordas, foco e pílulas legíveis), 375/768/1280px, `prefers-reduced-motion` ligado (sem transições perceptíveis), foco por teclado sem ficar atrás do cabeçalho/barra fixos, ⌘K, lote com falha simulada.
- [ ] **Step 3:** Registrar relatório em `docs/ai/reports/2026-12-14-admin-refinamento-review.md`.
- [ ] **Step 4: Commit** `chore(admin): fechar verificação do refinamento do admin`.
