---
title: Guia Canônico de Backlog Versionado (BACKLOG.md) e Relatório Executivo
description: Convenção do arquivo BACKLOG.md na raiz do projeto, arquivamento em BACKLOG-DONE.md, validação determinística com backlog_tool.py e instalação via heurísticas BACKLOG-01 a BACKLOG-03 do /setup.
version: 1.1.0
date: 2026-12-11
---

<!--
================================================================================
LOG DE MANUTENÇÃO E ALTERAÇÕES DO DOCUMENTO
--------------------------------------------------------------------------------
Data       | Autor          | Descrição da Alteração
--------------------------------------------------------------------------------
2026-12-10 | Matheus Diniz  | v1.0.0 — Criação do guia de backlog versionado com
           |                | heurísticas BACKLOG-01 (create-only de BACKLOG.md)
           |                | e BACKLOG-02 (instalação/atualização gerenciada de
           |                | backlog_tool.py em .agents/scripts/backlog/). Bloco v1.
2026-12-11 | Matheus Diniz  | v1.0.1 — `esforco` fora de P/M/G vira erro no check;
           |                | --base exige histórico da branch base no CI
           |                | (fetch-depth: 0); BACKLOG.md com BOM UTF-8 aceito.
2026-12-11 | Matheus Diniz  | v1.1.0 — Arquivamento em BACKLOG-DONE.md (archive),
           |                | heurística BACKLOG-03 (workflow backlog-check.yml),
           |                | `sev` mantido em item fechado e reparo pós-crash.
================================================================================
-->

# 📋 Guia Canônico de Backlog Versionado (`BACKLOG.md`)

Este guia define a convenção do arquivo `BACKLOG.md` na raiz do repositório e a distribuição do utilitário `backlog_tool.py` (Python 3 stdlib) em `.agents/scripts/backlog/backlog_tool.py` para projetos consumidores.

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`).

```yaml heuristics
guide: backlog-executivo
version: 1
requires: [harness-commit-memoria]
heuristics:
  - id: BACKLOG-01
    title: BACKLOG.md inicial criado na raiz do projeto (create-only, nunca sobrescreve)
    when: "test ! -f BACKLOG.md"
    do: 'cp "$AI_GUIDES_RUNTIME/templates/backlog/BACKLOG.md.template" BACKLOG.md'
    verify: "test -f BACKLOG.md"

  - id: BACKLOG-02
    title: Script backlog_tool.py instalado e sincronizado em .agents/scripts/backlog/
    when: '! test -f .agents/scripts/backlog/backlog_tool.py || ! cmp -s "$AI_GUIDES_RUNTIME/templates/backlog/backlog_tool.py" .agents/scripts/backlog/backlog_tool.py'
    do: |
      mkdir -p .agents/scripts/backlog
      cp "$AI_GUIDES_RUNTIME/templates/backlog/backlog_tool.py" .agents/scripts/backlog/backlog_tool.py
    verify: 'cmp -s "$AI_GUIDES_RUNTIME/templates/backlog/backlog_tool.py" .agents/scripts/backlog/backlog_tool.py && python3 -m py_compile .agents/scripts/backlog/backlog_tool.py'

  - id: BACKLOG-03
    title: Workflow backlog-check instalado em .github/workflows/ (create-only, nunca sobrescreve)
    when: "test -d .github/workflows && ! test -f .github/workflows/backlog-check.yml"
    do: 'cp "$AI_GUIDES_RUNTIME/templates/backlog/backlog-check.yml" .github/workflows/backlog-check.yml'
    verify: "test -f .github/workflows/backlog-check.yml"
```

---

## 📚 Fundamentos

### 1. Formato de `BACKLOG.md`

- Localização: `BACKLOG.md` na raiz do repositório.
- Seções fixas: `## Pendências`, `## Implementações futuras`, `## Problemas / Bugs`, `## Dívida técnica` e `## Concluído`. Seções desconhecidas são ignoradas pelo parser.
- Formato obrigatório de item:
  `- [ |~|x|-] BL-NNN · P0-P3 · AAAA-MM-DD · @dono · origem: <texto> — <título>`
- Sub-bullets opcionais conhecidos (`  - chave: valor`): `ref`, `sev` (`SEV1`–`SEV4`, somente em bugs abertos; itens fechados mantêm o `sev` ao mover para Concluído), `decisao`, `revisar` (ISO), `esforco` (`P`/`M`/`G`; outro valor é erro no `check`) e `concluido` (ISO, obrigatório em itens `[x]`/`[-]`).
- IDs são sequenciais e nunca reaproveitados; obtenha o próximo ID via:
  ```bash
  python3 .agents/scripts/backlog/backlog_tool.py next-id
  ```

### 2. Validação Local

```bash
python3 .agents/scripts/backlog/backlog_tool.py check
```

Para validar alterações contra uma branch base:

```bash
python3 .agents/scripts/backlog/backlog_tool.py check --base origin/main --format github
```

No CI, a ref da base precisa existir no clone: use `actions/checkout` com `fetch-depth: 0` (ou `git fetch origin main` antes do `check`). Sem a ref, o `check --base` sai com código 2.

### 3. Arquivamento (`BACKLOG-DONE.md`)

Itens `[x]`/`[-]` com `concluido:` há mais de 90 dias podem sair de `BACKLOG.md` e ir para `BACKLOG-DONE.md`, agrupados por trimestre (`## AAAA-Qn`, pela data de `concluido:`). O arquivo é append-only e não deve ser editado à mão.

```bash
python3 .agents/scripts/backlog/backlog_tool.py archive              # dry-run: lista o plano
python3 .agents/scripts/backlog/backlog_tool.py archive --apply      # aplica
```

- Itens abertos nunca são arquivados; a operação aborta sem escrever se a pós-condição (mesmos itens e metadados antes e depois) falhar.
- A idade é calculada com a data local da máquina (`date.today()`); no CI, fixe a data com `--today AAAA-MM-DD` se o fuso importar.
- Reparo após crash entre as duas escritas: rode `check` (o ID aparece nos dois arquivos) e depois `archive --apply` de novo, que remove de `BACKLOG.md` os itens já presentes em `BACKLOG-DONE.md`.
- `next-id` considera `BACKLOG-DONE.md`, então IDs arquivados nunca são reaproveitados.
- O `check` valida os dois arquivos; um ID presente nos dois é erro (rode `archive --apply` para reparar).
- O workflow `backlog-check.yml` (BACKLOG-03) roda o `check --base` em pull requests que tocam `BACKLOG.md` ou `BACKLOG-DONE.md`.
