# Plano de implementação — Redesign da tela /apoie

Data: 2026-12-11
Spec de referência: `docs/ai/specs/2026-12-11-apoie-redesign-design.md` (v2, aprovada)
Status: v2 pós `/plan-criticize`, aguardando aprovação do usuário. Nada implementado, nenhum commit.

## Objetivo

Reorganizar a tela `/apoie` em quatro dobras com hierarquia clara (transparência, Clube de Membros, gestos gratuitos, alerta e impacto), com detalhamento dos 55% doados, tokens de design no lugar de hex e acessibilidade WCAG 2.2 AA. Escopo, decisões e critérios de aceite estão na spec.

## Restrições, alternativas e motion

- Restrições: ver spec, seção 10 (apenas frontend, sem API, sem migração, sem dependência nova).
- Alternativas consideradas: ver spec, seção 13.1. A abordagem Lean (ajuste cirúrgico) foi descartada por manter a disputa de atenção entre blocos.
- Motion: o donut usa uma transição CSS única na entrada, sem loop imperativo. Por isso não se aplica `deltaTime`. Animação restrita a `stroke-dasharray` e desligada sob `prefers-reduced-motion: reduce`.

## Arquivos

- `frontend/src/app/features/institucional/apoie.component.ts` (template e estilos inline do componente)
- `frontend/src/app/features/institucional/apoie.component.spec.ts` (testes)

Nenhum outro arquivo. Sem backend, sem rotas, sem tokens novos a não ser que a verificação do passo 1 mostre lacuna.

## Passo 0 — Verificar tokens antes de usar

Confirmar que existem no tema padrão e nos temas: `--brand-accent`, `--bg-sculpt`, `--text-on-sculpt`, `--bg-surface-warm`, `--bg-surface`, `--bg-canvas`, `--border-subtle`, `--border-strong`, `--text-primary`, `--text-body`, `--text-muted`, `--card-radius` (24px), `--hero-radius`, `--shadow-card`, `--shadow-elevated`.

Critério: se algum token não existir, parar e registrar a lacuna antes de criar token novo.

## Passo 1 — Testes primeiro (vermelho)

Em `apoie.component.spec.ts`, manter os asserts atuais e adicionar, seguindo AAA:

1. Detalhamento: os quatro itens (Missão Global 20, ADRA 20, Dízimo 10, Oferta IASD 5) somam 55.
2. Tabela visível do detalhamento com quatro linhas de destino e um total de 55%.
3. Aviso anti-golpe presente (`[data-anti-scam-notice]`) com `role="note"`.
4. CTA do Clube aponta para `socialLinks.youtubeJoin` e é o único link com `variant="amber"` `size="lg"` na dobra 2.
5. Apenas um eyebrow "Prestação de contas" na página (nenhum outro `uppercase tracking-wider` nas seções).
6. Nenhum hex no template (`#[0-9a-fA-F]{3,6}` ausente do HTML renderizado de estilos de classe).

Rodar `npx vitest run src/app/features/institucional/apoie.component.spec.ts`. Esperado: novos testes falham.

## Passo 2 — Dobra 1: transparência

- Manter H1 e texto de apoio.
- Cards 55% e 45%: borda cheia (`--border-subtle`), fundo `--bg-surface-warm`, sem hex, raio `--card-radius`.
- Donut: texto central "55 / 45" cabe no anel (fonte reduzida ou raio maior). Texto "100% transparente" sai do SVG e vai para legenda abaixo, em HTML.
- Manter `role="img"` e `aria-label` com 55% e 45% no SVG.
- Transição CSS única em `stroke-dasharray`, desligada sob `prefers-reduced-motion: reduce`.

## Passo 3 — Dobra 1b: detalhamento dos 55%

- Barras horizontais em HTML/CSS (sem biblioteca), largura proporcional ao total de 55%, com tokens de cor.
- Quatro itens com descrição curta, reaproveitando os textos do site.
- Total "55%" explícito.
- Tabela visível com `<caption>`, espelhando as mesmas linhas.

## Passo 4 — Dobra 2: Clube de Membros

- Substituir `#41301f`, `#f8941b`, `#e8d9c7`, `#fffaf2` por tokens (`--bg-sculpt`, `--brand-accent`, `--text-on-sculpt`).
- Um CTA principal, âmbar, tamanho lg.
- Selo de confiança como card interno sem aninhamento (ou sem card, se o token de superfície não contrastar).

## Passo 5 — Dobra 3: gestos gratuitos

- Dois cards com mesmo componente e mesmo peso visual (`lmd-notched-card`, variant igual).
- Grid `md:grid-cols-2`, empilhado no mobile.
- Imagem do Valeu com `max-height` reduzida, mantendo `loading="lazy"` e alt atual.

## Passo 6 — Dobra 4: alerta e impacto

- Aviso anti-golpe: `border-2` com `--brand-accent`, sem `border-left` isolada.
- Remover eyebrows de "Segurança Anti-Golpe" e "Impacto da Comunidade", ou manter apenas como label semântico sem caixa alta.
- Título do widget de impacto sem alteração de comportamento.

## Passo 7 — Acessibilidade e motion

- `scroll-padding-top` para âncoras, compensando o header sticky (WCAG 2.4.11).
- `:focus-visible` explícito nos links e botões da página.
- Alvos de toque com `min-height: 44px` nos controles.
- `@media (prefers-reduced-motion: reduce)` removendo a transição do donut.

## Passo 8 — Validação (verde)

Ordem:

1. `npx vitest run src/app/features/institucional/apoie.component.spec.ts` — todos verdes.
2. `npm run typecheck`.
3. `npx eslint src/app/features/institucional/apoie.component.ts src/app/features/institucional/apoie.component.spec.ts`.
4. `npx ng build --configuration development`.
5. Verificação visual em `localhost` nos viewports 1440px e 390px, incluindo o donut sem vazamento de texto e o contraste dos cards.

Se algum passo falhar, corrigir a causa e repetir do início do passo que falhou.

## Passo 9 — Verificação independente

Antes de reportar conclusão, acionar o agente `verification` (3+ arquivos editados), passando a tarefa original, os arquivos alterados e este plano. Só reportar conclusão após PASS.

## Riscos e rollback

- Risco: contraste de texto muted sobre `--bg-surface-warm`. Mitigação: checagem de contraste no passo 8.5.
- Risco: quebra do spec existente por mudança de texto. Mitigação: manter os asserts atuais no passo 1.
- Rollback: `git revert` do commit de feature. Sem migração, sem flag, sem dados.

## Commits

Atômicos, em Conventional Commits, somente quando o usuário pedir: sugestão `refactor(apoie): ...` e `test(apoie): ...`. Nenhum commit sem aprovação explícita.
