# Refinamento das telas de Admin — Design

Data: 2026-12-13 · Status: **aguardando aprovação** · Escopo: `frontend/src/app/admin/**` + `shared/ui`

## Intenção e porquê

O admin atual funciona, mas o editor sente que ele é "pouco funcional, simples, tudo espremido, sem paginação, sem ícones". Ele publica conteúdo toda semana (Materiais, Artigos, Vídeos, Abraços), então o painel é ferramenta de trabalho repetitivo, não vitrine. O refinamento deve **reduzir cliques e erros** nesse ciclo semanal e dar **respiro visual** sem perder densidade útil.

Evidências no código (2026-12-13):
- Artigos e Materiais carregam `limit: 200` de uma vez, sem paginar (`admin-articles.component.ts:798`, `admin-bundles.component.ts:687`). Vídeos e Histórico já paginam por cursor.
- Listas são tabelas simples (5 colunas, só filtros por status/pilar), sem ordenação, sem seleção em lote, sem ícones nas ações.
- Só existem 7 SVGs soltos, escritos à mão dentro do template do shell (`admin-shell.component.ts`); Abraços usa o ícone `@default`.
- Formulários de edição (Artigos 1.043 linhas, Materiais 1.014) são uma coluna longa de seções empilhadas (Dados, Editor, Capa, Destaques, Zona de perigo).
- Todo `admin/` está modificado e sem commit (trabalho em andamento do usuário).

## Objetivos

1. Listas funcionais: busca, filtros com contagem, ordenação, seleção em lote, cabeçalho fixo, paginação com total e itens por página.
2. Ícones consistentes em navegação, ações de linha, botões e estados.
3. Respiro: ritmo de espaçamento único, cabeçalho de página padrão, hierarquia por tamanho/peso (direção B).
4. Formulários menos espremidos: layout em 2 colunas (conteúdo | painel lateral de publicação), barra de ações fixa, seções navegáveis.
5. Shell: menu com ícones e contagens, busca global ⌘K, breadcrumb.
6. Acessibilidade e temas: WCAG 2.2 AA, `:focus-visible`, 3 temas (claro, escuro, alto contraste) por tokens existentes, `prefers-reduced-motion`.

## Não-objetivos

- Backend, contratos de API e regras de negócio (sem mudar `docs/api/openapi.json`).
- Novo design system, novas cores ou nova tipografia: usar tokens `--bg-*`, `--brand-*`, `--border-*`, `--card-radius` existentes.
- Reescrever lógica de dados dos componentes (sinais, chamadas ao `AdminApiService`).

## Anti-objetivos (seria falha mesmo funcionando)

- Perder densidade: o editor precisa ver ≥15 linhas de lista por tela em desktop.
- Visual de "cards bonitos" que reduza itens por tela (direção C descartada).
- Dependência nova de ícones ou de tabela (ex.: `lucide-angular`, `@angular/material`).
- Regressão nos fluxos existentes (importar do Drive, toggle de status, +1 Abraço, exclusão com confirmação).

## Restrições

- Angular standalone, `OnPush`, signals, templates inline (padrão do repo); Tailwind + tokens CSS.
- Guias normativos: `.agents/ai-guides/guides/design-ui-ux/` (tabela, dashboard, responsivo, a11y), testes AAA, cobertura ≥ 80%.
- Mobile: tabela vira lista de cards abaixo de `md`; alvos de toque ≥ 44px.

## Abordagens consideradas

| Direção | Resumo | Decisão |
|---|---|---|
| **A. Backoffice denso** (`ui-ux-pro-max` + `grill-me-design-system`) | Tabela rica, ícones, lote, paginação | **Escolhida (base)** |
| **B. Minimalista com respiro** (`impeccable`) | Espaço, hierarquia, poucos adereços | **Escolhida (acabamento)** |
| C. Bento/cards | Listas em cards com capa | Descartada: menos itens por tela |
| D. Editorial autoral | Identidade do site público no admin | Descartada: ganho funcional pequeno |

Ícones: componente `lmd-icon` com SVG inline e mapa de ícones (sem dependência), em vez de `lucide-angular`. Escolhido pelo usuário (via recomendação).

Paginação: **no cliente** sobre os 200 itens para Artigos e Materiais (sem mudar backend); **cursor** existente mantido em Vídeos e Histórico.

## Decisões de design (como o usuário decidiu)

- Direção A+B, validada em mockup de Artigos + shell (`.superpowers/brainstorm/…/admin-artigos-lista.html`).
- Formulários de edição **entram** no escopo.
- Ordem: fundação → Artigos+Materiais → Vídeos+Abraços → Visão Geral, Arquivos & Cache, Equipe, Login.

## Peças novas (shared/ui)

| Peça | Responsabilidade |
|---|---|
| `lmd-icon` | `<lmd-icon name="edit" />`; mapa único de ~30 ícones; `aria-hidden` por padrão, `label` opcional |
| `lmd-data-table` | Colunas declarativas, ordenação, seleção, cabeçalho fixo, barra de lote (slot), rodapé com paginação, estado vazio/erro/carregando (reusa `lmd-state-view`); abaixo de `md` renderiza cards |
| `lmd-page-header` | Eyebrow, título, subtítulo útil, slot de ações |
| `lmd-status-pill` | Pílula com ponto + texto (nunca só cor) para publicado/rascunho/arquivado |
| `lmd-form-layout` | 2 colunas, painel lateral sticky, barra de ações fixa, navegação de seções |

Reuso obrigatório: `lmd-state-view`, `lmd-pill-button`, `lmd-search-bar`, `lmd-select`, `lmd-tabs`, `lmd-modal`, `lmd-pagination` (já usado em Vídeos/Histórico), `ToastService`.

## Telas (o que muda em cada uma)

1. **Shell**: ícones por item (Abraços ganha ícone próprio), contagem nos itens, ⌘K (busca global sobre rotas e itens carregados), breadcrumb, rodapé com usuário/função. Sidebar colapsável mantida.
2. **Artigos / Materiais**: `lmd-data-table` com busca, filtros com contagem, ordenação, lote (publicar/arquivar/excluir com confirmação), miniatura+slug no título, ações com ícone, paginação no cliente (20 por página; 20/50/100). Formulário em `lmd-form-layout`.
3. **Vídeos**: mesma tabela, paginação por cursor existente.
4. **Abraços & Bases Teen**: tabela/lista com ícones e respiro; ação "+1 Abraço" em destaque.
5. **Visão Geral**: mantém 1+N; troca blocos soltos por `lmd-icon`, adiciona tendência nos KPIs só se o dado existir (senão não).
6. **Arquivos & Cache, Equipe & Histórico**: mesma tabela; ações destrutivas com confirmação existente.
7. **Login**: acabamento (ícones, estados de erro), sem mudar o fluxo de auth.

## Estados por tela (8 estados do guia)

Carregando, vazio, erro, parcial (GA4 degradado), sucesso, carregando-mais, offline, sem permissão. Cada tela herda de `lmd-data-table`/`lmd-state-view`; sem permissão continua pelos guards existentes.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Tela de 1.000 linhas vira merge doloroso (trabalho em andamento não commitado) | Fase 0: commitar/stashar o estado atual com o usuário antes de tocar; um commit por tela |
| Paginação no cliente esconde itens > 200 | Manter o aviso "Mostrando X de Y" e a busca; limite de 200 documentado como teto conhecido |
| Seleção em lote chama N requisições | Executar em série com resultado agregado e toast; sem endpoint novo (YAGNI); revisar se N grande |
| Regressão nos specs existentes | Rodar `ng test` por tela; specs existentes são o contrato |
| ⌘K exige foco/teclado corretos | `dialog` nativo, `Esc` fecha, foco retorna ao gatilho |

## Fases (entrega incremental, cada uma mergeável)

0. Congelar estado atual (commit/stash combinado) e baseline de testes.
1. Fundação: `lmd-icon`, `lmd-page-header`, `lmd-status-pill`, `lmd-data-table`, `lmd-form-layout` + specs; shell.
2. Artigos + Materiais (lista e formulário).
3. Vídeos + Abraços.
4. Visão Geral, Arquivos & Cache, Equipe & Histórico, Login.

## Rollback e contingência (adicionado após `/plan-criticize`)

- Sem migração de dados e sem mudança de API: reverter = `git revert` do commit da tela. Um commit atômico por tela/peça (Conventional Commits), cada fase mergeável sozinha.
- Peças compartilhadas entram **antes** de qualquer tela e sem alterar telas existentes; telas migram uma a uma. Se uma tela regredir, só ela volta.
- Lote falha parcial (N requisições em série): resultado agregado ("X de N concluídos") com lista dos que falharam e botão para repetir só esses; nada é desfeito no servidor (cada ação é independente e idempotente por id).
- Contratos: nenhuma rota nova nem alteração de erro; RFC 9457 não se aplica a esta entrega (sem mudança de API).

## Motion (adicionado após `/plan-criticize`)

Só transições CSS em `transform`/`opacity` (hover, drawer, ⌘K, colapso do menu), sem loops `requestAnimationFrame`. Todas com fallback `@media (prefers-reduced-motion: reduce)` (≈0 ms), no padrão já usado no shell. Sem animação de `width`/`height` além da largura do menu, que já existe.

## Artefatos

Spec em `docs/ai/specs/` (este arquivo); plano virá em `docs/ai/plans/`; mockup de referência em `.superpowers/brainstorm/` (adicionar à `.gitignore`).

## Ajustes feitos no plano (2026-12-14)

- ⌘K busca apenas rotas do menu e dois atalhos ("Novo artigo", "Importar do Drive"); busca em itens carregados fica fora desta entrega.
- Tabela: seção de grupo (`groupBy`) para Materiais, paginação conta só linhas de dados; página só volta a 1 quando filtro/busca mudam.
- Coluna "Atualizado" usa `updated_at`, que existe nos tipos de Artigos e Materiais.

## Fica para o construtor (decisões menores)

- Nome exato dos ícones e do mapa; densidade confortável vs compacta (padrão: confortável, com toggle só se sobrar tempo).
- Largura das colunas e breakpoints finos da tabela→cards.
- Chaves de ordenação por tela (default: "mais recentes").

## Verificação

Testes AAA por componente novo e por tela migrada; `ng lint`; checklist de a11y (`.agents/rules/`); teste manual nos 3 temas e em 375px / 768px / 1280px.
