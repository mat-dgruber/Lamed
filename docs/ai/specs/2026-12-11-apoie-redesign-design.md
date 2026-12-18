# Redesign da tela /apoie — Spec de design

Data: 2026-12-11
Status: v2 aprovada pelo usuário em 2026-12-11. Decisões: raio = token `--card-radius` (24px); tabela do detalhamento visível. Artefato em `docs/ai/specs/` conforme `AGENTS.md`.
Escopo: `frontend/src/app/features/institucional/apoie.component.ts` e seu spec.

## 1. Contexto e problema

A tela `/apoie` concentra transparência financeira, o Clube de Membros no YouTube, os gestos gratuitos e o alcance das Bases Teen. Hoje os blocos competem entre si pela atenção. Problemas observados na tela atual:

- Cores hardcoded (`#940312`, `#f8941b`, `#41301f`, `#e8d9c7`, `#fffaf2`) fora dos tokens, contrariando a regra de design tokens do `CLAUDE.md`.
- Cinco eyebrows em caixa alta com tracking, um por seção.
- Texto "100% transparente" vaza do anel do donut SVG.
- O detalhamento dos 55% não existe; só há a linha "Projetos sociais e missionários 55%".
- Cards de Valeu e Apoio Gratuito com pesos visuais diferentes e imagem grande.

## 2. Objetivo

Hierarquia clara com equilíbrio: transparência primeiro (confiança), depois o convite ao Clube de Membros e aos gestos gratuitos. Cada dobra tem um protagonista.

Direção visual: manter a identidade atual (vinho e âmbar, tom acolhedor), com tokens centralizados e ruído reduzido.

## 3. Dados

Distribuição das doações (fonte: texto fornecido pelo usuário, conferido na página publicada):

| Destino | Percentual |
|---|---|
| Missão Global | 20% |
| Projetos Sociais (ADRA) | 20% |
| Dízimo | 10% |
| Oferta (IASD) | 5% |
| **Subtotal: Projetos sociais e missionários** | **55%** |
| Operação e produção (LAMED) | 45% |

Decisão do usuário: manter o Dízimo e a Oferta IASD dentro de "Ações sociais e missionárias", como no site publicado.

Nota de risco: classificar Dízimo como ação social/missionária pode ser contestado em uma página de transparência. A decisão foi tomada pelo usuário, mas fica registrada aqui para revisão futura.

## 4. Estrutura da página (quatro dobras)

### Dobra 1 — Transparência
- Eyebrow único "Prestação de contas" (único eyebrow da página).
- H1 "Transparência e Impacto", texto de apoio curto.
- Coluna esquerda: cards 55% e 45% com borda cheia, sem aninhamento.
- Coluna direita: donut 55/45 com o texto central cabendo no anel. Texto "100% transparente" sai do SVG e vai para legenda abaixo, para não vazar.

### Dobra 1b — Detalhamento dos 55%
- Barras horizontais, uma por destino, com escala pelo total de 55%.
- Itens: Missão Global 20%, ADRA 20%, Dízimo 10%, Oferta IASD 5%.
- Total "55%" explícito abaixo das barras.
- Tabela acessível (`<table>` com `<caption>`) com as mesmas linhas, visível ou em `sr-only`.
- Cada item tem descrição curta, reaproveitando os textos atuais do site.

### Dobra 2 — Clube de Membros no YouTube
- Bloco escuro com `--bg-sculpt`.
- Um único CTA principal "Tornar-se Membro no YouTube ↗" (âmbar, tamanho grande).
- Lista de benefícios e selo de confiança como apoio, sem card aninhado.

### Dobra 3 — Gestos gratuitos
- Dois cards com o mesmo peso visual: "Recurso Valeu" e "Apoio Gratuito".
- Lado a lado no desktop, empilhados no mobile.
- Imagem do Valeu com altura máxima reduzida.
- Apoio Gratuito mantém checklist e `lmd-share-bar`.

### Dobra 4 — Alerta e impacto
- Aviso anti-golpe com borda cheia de 2px em `--brand-accent`, sem barra lateral.
- Widget de Bases Teen (`lmd-kpi-abracos`) com título e comportamento atuais.

## 5. Sistema visual

- Todos os hex passam para tokens existentes: `--brand-accent`, `--bg-sculpt`, `--bg-surface-warm`, `--text-on-sculpt`, `--border-subtle`, `--text-body`, `--text-muted`. Novos tokens só se nenhum existente servir, verificado antes.
- Contraste mínimo 4,5:1 para texto corpo e 3:1 para texto grande.
- Título com `clamp` abaixo de 6rem e `text-wrap: balance`.
- Donut anima uma vez na entrada. Com `prefers-reduced-motion`, a animação é removida.

### Divergência a decidir: raio dos cards
- O rascunho usava 16px. O token `--card-radius` do sistema vale `1.5rem` (24px).
- Proposta: manter o token do sistema, para consistência com o resto do site.
- Alternativa: sobrescrever localmente para 16px só nesta página.
- Decisão pendente do usuário.

## 6. Acessibilidade

- SVG do donut com `role="img"` e `aria-label` contendo "55%" e "45%".
- Tabela acessível para o detalhamento.
- Foco visível (`:focus-visible`) em todos os links e botões.
- Alvos de toque de 44px ou mais.
- Hierarquia de títulos: um `h1`, `h2` por dobra.

## 7. Testes

Arquivo: `frontend/src/app/features/institucional/apoie.component.spec.ts`.

- Manter os asserts atuais: texto "55%", SVG com `aria-label` contendo 55%, tabela com 55%.
- Novo teste: os quatro itens do detalhamento somam 55%.
- Novo teste: o aviso anti-golpe continua presente (`data-anti-scam-notice`).
- Novo teste: o CTA do Clube de Membros aponta para `socialLinks.youtubeJoin`.

Validação antes de concluir: `npm run test` (ou `vitest run` no arquivo), `npm run typecheck`, `npx eslint` no arquivo alterado e `ng build --configuration development`.

## 8. Fora de escopo

- Sem mudança de backend, rotas ou contratos de dados.
- Sem nova biblioteca de gráficos: SVG nativo e barras em HTML/CSS.
- Sem alteração no widget `lmd-kpi-abracos`.
- Meta tags de SEO só se precisarem de ajuste de copy.
- Página `apoie` continua estática, sem endpoint novo.

## 9. Riscos

- Classificação de Dízimo e Oferta dentro de "ações sociais" (ver seção 3).
- Divergência de raio (ver seção 5).
- Texto do aviso anti-golpe é conteúdo sensível e precisa de revisão do responsável pelo ministério antes de publicar.

## 10. Restrições

- Mudança apenas de frontend, em um único componente e seu spec.
- Sem alteração de API, contrato de dados, schema ou migração.
- Sem nova dependência de runtime.
- Página estática (`apoie`): não há endpoint próprio a tratar.
- Lighthouse e performance: sem imagens novas além da já existente (`valeu.png`), que mantém `loading="lazy"`.

## 11. Rollback

- Reversível por `git revert` do(s) commit(s) de feature, na ordem inversa dos commits atômicos.
- Sem dados, sem flag, sem migração: nada a desfazer além do código.
- Se o widget `lmd-kpi-abracos` falhar, o comportamento é o atual (não é alterado nesta spec).

## 12. Estados de interface

- Página estática: não há loading ou erro próprios nesta tela.
- Widget `lmd-kpi-abracos` (Dobra 4): os estados loading, vazio e erro são os já implementados no componente. Esta spec não os altera, e a verificação de regressão é visual, em desktop e mobile.
- Donut e barras são renderizados a partir de dados estáticos: sem estado de carregamento.

## 13. Pontos da sabatina (respostas)

1. **Trade-off:** a abordagem Lean (ajuste cirúrgico) foi comparada e descartada. Ela mantém a disputa de atenção entre blocos, que é o problema central. O custo extra é só o gráfico de detalhamento e a reordenação das dobras.
2. **Resiliência:** não há chamada de I/O nova. Não se aplicam timeout, retry ou circuit breaker nesta mudança. O único I/O da página (`lmd-kpi-abracos`) não é alterado.
3. **Rollback:** descrito na seção 11.
4. **RFC 9457:** não se aplica. Nenhuma rota ou contrato de erro é alterado.
5. **Estados e WCAG 2.2:** foco não obscurecido por header sticky exige `scroll-padding-top` em âncoras (2.4.11). Não há arrastar (2.5.7) nem formulário com senha (3.3.8). Contraste em APCA: Lc 75 ou mais para texto corpo e Lc 60 ou mais para textos grandes e controles, verificado na revisão visual.
6. **Motion:** o donut usa uma transição CSS única na entrada (`stroke-dasharray`). Não é loop imperativo, então não se aplica `deltaTime`. Com `prefers-reduced-motion: reduce`, a transição é removida.

## 14. Perguntas abertas

1. Raio dos cards: token do sistema (24px) ou 16px local?
2. Tabela do detalhamento: visível ou só `sr-only`?
