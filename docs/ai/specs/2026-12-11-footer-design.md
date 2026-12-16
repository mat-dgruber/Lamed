# Refinamento do footer — design

**Data:** 2026-12-11
**Status:** aprovada pelo usuário em 2026-12-11 (versão pós `/plan-criticize`)
**Arquivo afetado:** `frontend/src/app/core/layout/app-shell.component.ts` (footer em `:263-382`) e `app-shell.component.spec.ts`

## Contexto

O footer é renderizado pelo `AppShellComponent` em todas as rotas. Na revisão visual, identificamos:

- O botão "Ativar Libras" está na coluna de redes sociais, mas é ação de acessibilidade, não rede.
- O chip RSS fica sozinho na segunda linha da faixa de redes.
- A coluna Institucional é uma lista vertical longa, com `min-h-[44px]` por item.
- O copyright tem `opacity-80`, com contraste baixo sobre o fundo vinho.
- O botão Libras (`--lamed-earth-800`) sobre o vinho tem contraste baixo.

## Objetivo

Reorganizar o footer para que cada grupo tenha um papel claro: navegação e redes em destaque, Libras como ação própria e copyright legível. Sem mudar conteúdo, rotas ou comportamento de Libras.

## Decisões

1. **Estrutura escolhida: opção B** (faixa de ações no topo, corpo em duas colunas, base).
2. **Faixa superior:** apenas chips de redes (YouTube, Instagram, TikTok) à esquerda; botão "Ativar Libras" à direita.
3. **RSS removido do footer.** O feed `/rss.xml` continua existindo (`backend/app/modules/seo/router.py:173`), mas sem link visível aqui. Decisão do usuário.
4. **Corpo:** marca, descrição e contato à esquerda; Institucional em grade de 2 colunas à direita.
5. **Base:** copyright com opacidade total, separado por borda.
6. **Hierarquia de leitura:** marca > redes e Institucional > Libras > copyright.

## Comportamento por breakpoint

- **≥ 768px:** faixa de redes e Libras lado a lado; corpo em duas colunas.
- **< 768px:**
  - Chips de redes quebram em linha.
  - Botão Libras ocupa a largura total, abaixo das redes, com altura de 44px.
  - Institucional mantém 2 colunas; se um rótulo quebrar, o item cai para uma coluna.
  - Marca e contato empilhados acima do Institucional.
  - Copyright centralizado.
- Preservados: padding de `.lmd-footer-shell` e `env(safe-area-inset-bottom)`.

## Acessibilidade e contraste

- Alvos de toque com `min-h-[44px]` em links e botões.
- Texto normal em AA (razão ≥ 4,5:1) sobre o fundo do footer. Isso vale para o botão Libras, para os rótulos de seção em laranja e para o copyright.
- `:focus-visible` explícito nos links e no botão Libras.
- Chips de redes mantêm `aria-label` com nome e handle.
- Cores via tokens existentes (`--bg-footer`, `--text-on-sculpt`, `--brand-action`, `--lamed-parchment-50`). Sem cores arbitrárias.

## Fora de escopo

- Botão Libras no menu mobile do drawer (`app-shell.component.ts:245-251`), que continua como está.
- Conteúdo textual, rotas e links institucionais.
- Lógica de carregamento do VLibras.
- Tema do site. Validação contra os 3 temas existentes (`light`, `dark`, `high-contrast`) entra na verificação.

## Verificação

- Testes em `app-shell.component.spec.ts`: presença do botão Libras fora da coluna de redes; ausência do chip RSS no footer; links institucionais renderizados.
- Razão de contraste calculada com os tokens reais para Libras, rótulos e copyright.
- `npx vitest run` no arquivo de spec, `npx eslint` nos arquivos alterados, `npm run typecheck` e `npx ng build --configuration development`.
- Revisão visual em 360px e 1440px, nos três temas.

## Restrições

- Mudança restrita a um componente de layout e seu spec. Sem backend, sem migração, sem dados.
- Sem dependências novas; bundle não cresce além de marcação e classes Tailwind existentes.
- Footer é estático: não há estados de loading, vazio ou erro de dados. O único estado dinâmico é o do botão Libras (`librasLoaded()`: `Ativar Libras` / `VLibras Ativado`), que já existe e será mantido.

## Rollback

- Revert do commit que altera `app-shell.component.ts` e `app-shell.component.spec.ts`. Não há estado persistido nem migração a desfazer.

## Conformidade

- Artefato em `docs/ai/specs/` (padrão `docs/ai/`).
- ADR não exigido: não há mudança estrutural, de dependência ou de contrato. A remoção do RSS do footer é decisão de UI, e o feed `/rss.xml` segue inalterado no backend.
- Contraste verificado em AA (WCAG 2.x) e também em APCA para controles (`Lc >= 60`) e texto de corpo (`Lc >= 75`), usando os tokens reais.
- WCAG 2.2: o footer não é sticky, então `2.4.11 Focus Not Obscured` não se aplica. Não há arrasto (`2.5.7`) nem autenticação (`3.3.8`).

## Riscos

- **RSS sem link visível:** assinantes perdem o acesso fácil ao feed. Mitigação possível em etapa futura: `<link rel="alternate">` no `<head>`, fora deste escopo.
- **Contraste dos tokens:** se nenhum token atender AA sobre o vinho, a cor do botão precisa de novo token. Isso amplia o escopo.

## Critérios de aceite

- Faixa de redes sem o chip RSS e sem item órfão em nenhum breakpoint.
- Botão Libras fora da coluna de redes, com contraste AA e alvo de 44px.
- Institucional em 2 colunas em ≥ 360px.
- Copyright com opacidade total.
- Testes, lint, typecheck e build passando.
