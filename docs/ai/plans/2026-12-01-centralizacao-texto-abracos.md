# Centralização textual da página Abraços — Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use `superpowers:executing-plans` para executar este plano.

**Objetivo:** Centralizar todos os textos da rota `/abracos` sem alterar sua estrutura ou comportamento.

**Arquitetura:** Aplicar uma única regra CSS herdável no elemento raiz da página e remover a exceção local do contador. Nenhuma alteração em HTML, TypeScript, dados ou componentes filhos.

**Stack:** Angular, SCSS, Karma/Jasmine.

## Objetivo e motivação

A página apresenta alinhamentos textuais inconsistentes. A implementação deve centralizar todos os textos com o menor diff possível, sem reposicionar componentes ou alterar comportamento.

Este plano segue o padrão canônico de artefatos em `docs/ai/plans/` e implementa a especificação aprovada em `docs/ai/specs/2026-12-01-centralizacao-texto-abracos-design.md`.

## Restrições globais

- Modificar somente `frontend/src/app/componentes/abracos/abracos.scss` na implementação.
- Preservar layout, dimensões, responsividade, design tokens, foco e navegação por teclado.
- Preservar visualmente os estados loading, empty, error, partial e success.
- Não alterar rota, API, autenticação, dados, concorrência, persistência, segredos ou contratos HTTP.
- Não criar dependências, abstrações ou ADR.

## Alternativas, risco e reversão

- **Escolhida — herança CSS:** uma regra na raiz e remoção de uma exceção; menor código e cobertura uniforme.
- **Descartada — seletores individuais:** repetição e risco de omitir textos dinâmicos.
- **Descartada — flex/grid:** mudaria o layout em vez de apenas o alinhamento textual.
- Falha plausível: exceção CSS residual ou perda de legibilidade em texto longo.
- Blast radius: somente apresentação da página `/abracos`; nenhum estado ou dado é modificado.
- Rollback: remover `text-align: center` de `.abracos-page` e restaurar `text-align: end` em `.char-count`.
- Sem implicações de resiliência, Zero-Trust ou RFC 9457 porque não há I/O, entrada externa nem API no diff.

---

### Tarefa 1: Centralizar os textos

**Arquivos:**
- Modificar: `frontend/src/app/componentes/abracos/abracos.scss:5-9,227-231`
- Validar: `frontend/src/app/componentes/abracos/abracos.spec.ts`

**Interfaces:**
- Consome: herança CSS de `text-align`.
- Produz: alinhamento central para todos os textos da página e estados dinâmicos.

- [ ] **Passo 1: Registrar o baseline**

Executar:

```bash
npm --prefix frontend test -- --watch=false --include='src/app/componentes/abracos/abracos.spec.ts'
```

Esperado: spec existente passa antes da mudança.

- [ ] **Passo 2: Aplicar a alteração mínima**

Em `.abracos-page`, adicionar:

```scss
text-align: center;
```

Em `.char-count`, remover:

```scss
text-align: end;
```

- [ ] **Passo 3: Validar o spec**

Executar novamente:

```bash
npm --prefix frontend test -- --watch=false --include='src/app/componentes/abracos/abracos.spec.ts'
```

Esperado: `SUCCESS`, sem regressões.

- [ ] **Passo 4: Validar o build**

```bash
npm --prefix frontend run build
```

Esperado: build concluído sem erros.

- [ ] **Passo 5: Atualizar o grafo e conferir o diff**

```bash
graphify update .
git diff --check
git diff -- frontend/src/app/componentes/abracos/abracos.scss
```

Esperado: diff CSS contém somente a adição de `text-align: center` e remoção de `text-align: end`; nenhum erro de whitespace.

Não criar commit sem solicitação explícita do usuário.
