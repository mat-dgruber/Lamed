# Revisão Completa de UI/UX e Paridade das Telas de Admin — Design

Data: 2026-12-14 · Status: **aprovada para execução** · Escopo: `frontend/src/app/admin/**` + `frontend/src/app/shared/ui/{data-table,form-layout}`

## Contexto e objetivos

Após o refinamento inicial das telas de admin (`docs/ai/reports/2026-12-14-admin-refinamento-review.md`), uma revisão aprofundada de código, UI, UX e acessibilidade identificou bugs funcionais (P0), lacunas de paridade entre telas (P1) e inconsistências de vocabulário, copy e acabamento (P2).

Esta entrega corrige todos os achados de forma incremental, mantendo a suíte de testes verde, lint limpo e build passando sem alterar contratos de API do backend.

## Escopo de correções

### P0 — Bugs funcionais, layout e contraste
1. **Duplo submit em `admin-settings`:** remover `(clicked)` redundante do botão `type="submit"` em `onAssignRole`.
2. **Atalhos `⌘K` reativos na mesma rota:** `admin-articles` e `admin-bundles` reagem a `route.queryParamMap` (`takeUntilDestroyed`) para abrir criação (`action=new`) ou importação (`importDrive=1`) mesmo quando o usuário já está na rota.
3. **Contraste na barra de lote (`--bg-sculpt`):** usar `text-[var(--text-on-sculpt)]` na mensagem de falhas e `variant="amber"` / `variant="inverse"` nos botões da barra de lote em Artigos e Materiais.
4. **Sticky aside vs topbar (`lmd-form-layout`):** ajustar `.lmd-form-layout__aside` para `top: 5rem` (evitando sobreposição com a topbar sticky de 64px) e inicializar `activeId` com a primeira seção.
5. **Cards mobile no `lmd-data-table`:**
   - Evitar duplicação da 1ª coluna no `<dl>` dos cards mobile (omitir coluna 0 no `<dl>` quando não houver `lmdCardTitle` explícito ou respeitando `hideInCards`).
   - Adicionar checkbox de seleção por card quando `selectable="true"`.
   - Preservar cabeçalhos de agrupamento (`groupBy`) também na visão mobile.
6. **Scroll e corte de dropdowns (`lmd-data-table`):** evitar recorte de dropdowns/selects internos e melhorar o comportamento de scroll da tabela.

### P1 — Paridade entre telas e UX crítica
1. **Shell e `⌘K` (`admin-shell`, `admin-command-palette`):**
   - Exibir gatilho de busca no mobile (`sm` e `< sm`), incluir "Ver site público" e rodapé de usuário no drawer mobile.
   - Permitir expandir sidebar em tablet (`md`+) ou oferecer controle consistente; substituir SVGs manuais por `<lmd-icon>`.
   - Remover badge de papel duplicado na topbar (mantido no rodapé da sidebar) e limpar `quickQuery`/`onQuickSearch` mortos.
   - Breadcrumb com link clicável na seção pai e indicação de sub-rota (`Novo` / `Editar`).
   - Paleta `⌘K` com ícones por item, subtítulo de categoria ("Seção" / "Ação rápida") e legenda de teclado (`↑↓`, `↵`, `Esc`).
2. **Materiais da Semana (`admin-bundles`):**
   - Adicionar `hasUnsavedChanges`, confirmação ao sair com alterações não salvas, `blockImplicitSubmit` no Enter, `loadingBundle` com `aria-busy`, cancelamento de busca concorrente (`listSubscription?.unsubscribe()`) e "Zona de perigo" na edição.
   - Recolher o painel "Pasta Mágica do Google Drive" em `<details>` quando editando um material existente (`form().id !== null`), mantendo expandido ao criar novo.
3. **Artigos (`admin-articles`):**
   - Adicionar abas **Escrever / Pré-visualizar** na seção `#conteudo` para edição confortável sem precisar rolar o `aside`.
   - Ocultar "Zona de perigo" ao criar novo artigo (`!form().id`).
   - Adicionar coluna `Atualizado` na tabela e opção de exclusão em lote para administradores.
   - Tornar o botão inline de status acessível (`min-h-[44px]`, `aria-label` contextual, proteção contra duplo clique, indicador visual de ponto via `lmd-status-pill`).
4. **Vídeos (`admin-videos`):**
   - Habilitar ordenação (`sortable: true`) nas colunas da tabela e remover CSS morto (`.admin-table-wrap` / `.admin-cards-wrap`).
   - Limpar ação inline de edição de vínculo de lição com ícone `edit` + texto acessível.
5. **Abraços & Bases Teen (`admin-abracos`):**
   - Trocar o input com `role="combobox"` inválido por `<lmd-search-bar>` (filtro ao vivo da tabela).
   - Exibir aviso claro quando a lista de acesso rápido estiver truncada em 12 de N bases ("Mostrando 12 de N — digite para filtrar").
   - Exibir contagem na aba ativa de pedidos e feedback visual na cópia para roteiro.
6. **Arquivos & Cache (`admin-storage`):**
   - Migrar listagem para `lmd-data-table` com busca por caminho, ordenação por tamanho/pasta/vínculo, seleção de órfãos, paginação no cliente e `lmd-status-pill`.
   - Adicionar contadores nos filtros de pasta.
7. **Equipe & Histórico (`admin-settings`):**
   - Eliminar redundância `<lmd-status-pill>` + `<lmd-select>` na coluna Papel (manter controle limpo e bloquear auto-alteração/auto-revogação da própria conta logada).
   - Traduzir rótulos dos filtros de auditoria para português e remover CSS morto.

### P2 — Vocabulário, copy, acessibilidade e polimento
- Unificar vocabulário de "Bundles" para **Materiais da Semana** nos títulos de rota (`admin.routes.ts`), cabeçalhos, botões e KPIs do Dashboard.
- Remover jargão técnico/vazamento de implementação (`Opção A`, `books[]`, `series_id`, `highlights`, `AST sem bypassSecurityTrustHtml`, `quarter_key`, `is_short`, `400 ops/batch`, `normalized_key`, `is_active = false`, `HttpOnly SameSite=Strict`, `meta/*`) mantendo clareza editorial.
- Adicionar `gap-2` nos 4 atalhos rápidos do Dashboard e diferenciar `health() === null` de "Degradado".
- Garantir alvos de toque `>= 44px` ("Mostrar senha" no Login, toggles inline de status, toolbar Rich Text e botão remover destaque em Artigos).
- Padronizar `lmd-status-pill` em todas as telas de lista.

## Verificação
- `npm test -- admin data-table form-layout` (100% passando, com novos testes cobrindo os bugs P0/P1 corrigidos)
- `npx eslint src/app/admin src/app/shared/ui` (sem erros)
- `npx ng build` (build de produção limpo)
