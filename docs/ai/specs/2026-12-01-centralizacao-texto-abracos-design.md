# Centralização textual da página Abraços — Bases Teen

## Objetivo

Centralizar todos os textos da página `/abracos`, preservando integralmente estrutura, dimensões, componentes, interações e responsividade atuais.

## Escopo aprovado

- Arquivo de implementação: `frontend/src/app/componentes/abracos/abracos.scss`.
- Adicionar `text-align: center` ao elemento raiz `.abracos-page`.
- Remover `text-align: end` de `.char-count`, permitindo que o alinhamento central herdado seja aplicado ao contador.
- Não alterar HTML, TypeScript, grid, mapa, formulários, botões, espaçamentos ou design tokens.

## Restrições e invariantes

- Mudança exclusivamente visual e reversível, sem API, persistência, concorrência, dados externos, dependências ou ADR.
- Preservar os estados existentes de loading, empty, error, success e filtro; apenas seu texto muda de alinhamento.
- Preservar tokens semânticos, contraste, foco visível, ordem de leitura e navegação por teclado.
- O alinhamento não pode alterar dimensões, fluxo, posições dos controles ou comportamento responsivo.

## Alternativas avaliadas

1. **Regra herdável na raiz — escolhida:** menor intervenção; cobre todos os textos e estados dinâmicos.
2. **Seletores individuais:** oferece granularidade desnecessária e aumenta o risco de omitir estados.
3. **Centralização estrutural com flex/grid:** altera layout e excede o pedido.

## Pre-mortem e rollback

- Falha plausível: uma exceção CSS mantém algum texto desalinhado ou a centralização reduz a legibilidade de rótulos longos.
- Detecção: inspeção visual nos estados normal, loading, empty, error, success e formulário, além de testes e build.
- Blast radius: somente a rota `/abracos`; nenhum dado ou contrato é afetado.
- Rollback imediato: remover `text-align: center` de `.abracos-page` e restaurar `text-align: end` em `.char-count`.

## Critérios de aceite

1. Títulos, subtítulos, estatísticas, mensagens, rótulos e conteúdo do formulário aparecem centralizados.
2. O contador de caracteres aparece centralizado.
3. Mapa, ranking, formulário e controles mantêm comportamento e posições atuais.
4. O frontend continua compilando sem erros.
5. Os testes existentes do componente continuam passando.

## Validação

- Executar o spec co-localizado de `abracos`.
- Executar o build do frontend.
- Verificar o diff para confirmar que somente `abracos.scss` mudou na implementação.
