---
title: Guia Oficial de Graph Engineering e Knowledge Graphs para Agentes de IA
description: Manual essencial e universal para transformar repositórios de código em Knowledge Graphs operacionais com Graphify, viabilizando navegação determinística por AST, redução mensurável de tokens de navegação (`graphify benchmark`) e menos alucinações de contexto.
version: 2.4.0
date: 2026-12-07
---

<!-- 
=================================================================================
LOG DE MANUTENÇÃO E ALTERAÇÕES DO DOCUMENTO
=================================================================================
Data       | Autor          | Descrição da Alteração
-----------|----------------|--------------------------------------------------
2026-08-31 | Matheus Diniz  | Criação do guia inicial de Graph Engineering.
2026-09-09 | Eduardo Batista| v2.0.0 — Promoção para Guia Essencial Canônico:
           |                | desacoplamento total de stack; regra mandatória de
           |                | exclusão de docs/ no .graphifyignore; obrigatoriedade
           |                | de recálculo total do grafo do zero (--force --code-only)
           |                | em mudanças estruturais; alinhamento ao Dual-Harness.
2026-09-18 | Eduardo Batista| v2.1.0 — Seção de Heurísticas Executáveis (slug graph-engineering)
           |                | consumida pelo /setup; prosa movida para Fundamentos;
           |                | .graphifyignore e subagente curador com fonte em templates/.
2026-09-27 | Eduardo Batista| v2.2.0 — GRAPH-04/05 mesclam hooks via templates/harness/merge_hooks.py (determinístico);
           |                | GRAPH-06 não sobrescreve curador customizado; GRAPH-09 exige nós na resposta (graph_smoke.sh).
2026-09-27 | Eduardo Batista| v2.2.1 — GRAPH-04/05 comparam o settings com o template (merge_hooks.py --check)
           |                | e trocam hook-guard/graphify legado (caminho absoluto, sem PATH, sem --strict)
           |                | pelo canônico via --replace ancorado nas formas legadas, preservando os hooks do projeto.
2026-10-14 | Eduardo Batista| AGENTS.md como instrução única: referência GRAPH-02 passa a ser verificada no AGENTS.md; GRAPH-03 removida (o Gemini lê o mesmo AGENTS.md). Bloco na versão 4.
2026-11-05 | Matheus Diniz  | v2.3.0 — Atualização para Graphify 0.9.80: servidor nativo MCP (--mcp),
           |                | exportadores modernos (callflow-html com Mermaid, Obsidian Canvas, Wiki, Neo4j, FalkorDB),
           |                | Grafo Global multi-repo (global add/list), consultas --dfs e --budget,
           |                | modo profundo (--mode deep), grafo direcionado (--directed), watcher em tempo real
           |                | e diagnóstico de multígrafos (diagnose multigraph).
2026-12-07 | Matheus Diniz  | v2.4.0 — Instalação do uv na Seção 1 (Passo 1): gerenciador de pacotes
           |                | primeiro (brew, winget) e instalador versionado (0.13.13) baixado para
           |                | arquivo antes de executar, sem curl | sh. Heurísticas na versão 5, inalteradas.
=================================================================================
-->

# 🕸️ Guia Oficial de Graph Engineering e Knowledge Graphs para Agentes de IA

Este guia estabelece o padrão normativo e agnóstico de **Graph Engineering (Engenharia de Grafos de Conhecimento)** para repositórios de software operados por assistentes de IA (Claude Code, Gemini CLI, OpenClaude e Codex). 

Ao substituir buscas textuais cegas por navegação relacional baseada em AST (Abstract Syntax Tree), o agente orienta suas ações com precisão cirúrgica, **reduzindo o consumo de tokens de navegação** (meça no seu repositório com `graphify benchmark`) e diminuindo turnos perdidos com alucinações de contexto.

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`). `do` é shell ou começa com `agent:`. Requer o guia `harness-commit-memoria` aplicado antes (instala `uv`, `graphify`, `.claude/`, `.gemini/`).

```yaml heuristics
guide: graph-engineering
version: 5
requires: [harness-commit-memoria]
heuristics:
  - id: GRAPH-01
    title: .graphifyignore canônico (docs/, harnesses, *.md, caches e graphify-out/ fora do grafo)
    when: "! test -f .graphifyignore || ! grep -qxF 'docs/' .graphifyignore || ! grep -qxF '.agents/' .graphifyignore || ! grep -qxF '*.md' .graphifyignore || ! grep -qxF 'graphify-out/' .graphifyignore"
    do: |
      if ! test -f .graphifyignore; then cp "$AI_GUIDES_RUNTIME/templates/graphifyignore" .graphifyignore
      else
        printf '\n# ai-guides: exclusões canônicas (Regra de Ouro 1)\n' >> .graphifyignore
        for e in docs/ docs/ai/ .agents/ .claude/ .gemini/ .superpowers/ '*.md' graphify-out/ .git/ .worktrees/ node_modules/ .venv/ __pycache__/ dist/ build/; do
          grep -qxF "$e" .graphifyignore || printf '%s\n' "$e" >> .graphifyignore
        done
      fi
    verify: "grep -qxF 'docs/' .graphifyignore && grep -qxF '.agents/' .graphifyignore && grep -qxF '*.md' .graphifyignore && grep -qxF 'graphify-out/' .graphifyignore"

  - id: GRAPH-02
    title: Diretriz "Graphify antes de Grep/Glob" no AGENTS.md
    when: "! grep -q 'Graphify Antes de Grep' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md o bloco "## graphify (Knowledge Graph Obrigatório)" da seção 7.1 deste guia
      (4 diretrizes: Graphify Antes de Grep/Glob, Subagent Dispatch, Uso Proativo, Recálculo Estrutural), sem remover
      conteúdo existente. Se AGENTS.md não existir, aplique antes o guia harness-commit-memoria.
    verify: "grep -q 'Graphify Antes de Grep' AGENTS.md"

  - id: GRAPH-04
    title: Hooks do Graphify no .claude/settings.json (graphify_guard.py e sincronização assíncrona via graphify_sync.py)
    when: "! python3 \"$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py\" --check \"$AI_GUIDES_RUNTIME/templates/settings.claude.json\" .claude/settings.json 2>/dev/null"
    do: |
      chmod +x "$AI_GUIDES_RUNTIME/templates/harness/graphify_guard.py" "$AI_GUIDES_RUNTIME/templates/harness/graphify_sync.py" 2>/dev/null || true
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/settings.claude.json" .claude/settings.json --replace '^(PATH=\S+ )?(\S*/)?graphify hook-guard [a-z]+( --strict)?$|^.*graphify_guard\.py.*$|^\(jq -r [^|]*\| grep -E [^&]*&& (PATH=\S+ )?(\S*/)?graphify update \.\) \|\| true$|^FILE=\$\(jq -r [^;]*; if echo "\$FILE" \| grep -q [\x27"]\\\.graphifyignore\$[\x27"].*graphify update \.; fi \|\| true$'
    update: |
      chmod +x "$AI_GUIDES_RUNTIME/templates/harness/graphify_guard.py" "$AI_GUIDES_RUNTIME/templates/harness/graphify_sync.py" 2>/dev/null || true
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/settings.claude.json" .claude/settings.json --replace '^(PATH=\S+ )?(\S*/)?graphify hook-guard [a-z]+( --strict)?$|^.*graphify_guard\.py.*$|^\(jq -r [^|]*\| grep -E [^&]*&& (PATH=\S+ )?(\S*/)?graphify update \.\) \|\| true$|^FILE=\$\(jq -r [^;]*; if echo "\$FILE" \| grep -q [\x27"]\\\.graphifyignore\$[\x27"].*graphify update \.; fi \|\| true$'
    verify: "python3 \"$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py\" --check \"$AI_GUIDES_RUNTIME/templates/settings.claude.json\" .claude/settings.json && (test -f .agents/ai-guides/templates/harness/graphify_guard.py || test -f \"$AI_GUIDES_RUNTIME/templates/harness/graphify_guard.py\") && (test -f .agents/ai-guides/templates/harness/graphify_sync.py || test -f \"$AI_GUIDES_RUNTIME/templates/harness/graphify_sync.py\")"

  - id: GRAPH-05
    title: Hooks do Graphify no .gemini/settings.json (graphify_guard.py e sincronização assíncrona via graphify_sync.py)
    when: "! python3 \"$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py\" --check \"$AI_GUIDES_RUNTIME/templates/settings.gemini.json\" .gemini/settings.json 2>/dev/null"
    do: |
      chmod +x "$AI_GUIDES_RUNTIME/templates/harness/graphify_guard.py" "$AI_GUIDES_RUNTIME/templates/harness/graphify_sync.py" 2>/dev/null || true
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/settings.gemini.json" .gemini/settings.json --replace '^(PATH=\S+ )?(\S*/)?graphify hook-guard [a-z]+( --strict)?$|^.*graphify_guard\.py.*$|^\(jq -r [^|]*\| grep -E [^&]*&& (PATH=\S+ )?(\S*/)?graphify update \.\) \|\| true$|^FILE=\$\(jq -r [^;]*; if echo "\$FILE" \| grep -q [\x27"]\\\.graphifyignore\$[\x27"].*graphify update \.; fi \|\| true$'
    update: |
      chmod +x "$AI_GUIDES_RUNTIME/templates/harness/graphify_guard.py" "$AI_GUIDES_RUNTIME/templates/harness/graphify_sync.py" 2>/dev/null || true
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/settings.gemini.json" .gemini/settings.json --replace '^(PATH=\S+ )?(\S*/)?graphify hook-guard [a-z]+( --strict)?$|^.*graphify_guard\.py.*$|^\(jq -r [^|]*\| grep -E [^&]*&& (PATH=\S+ )?(\S*/)?graphify update \.\) \|\| true$|^FILE=\$\(jq -r [^;]*; if echo "\$FILE" \| grep -q [\x27"]\\\.graphifyignore\$[\x27"].*graphify update \.; fi \|\| true$'
    verify: "python3 \"$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py\" --check \"$AI_GUIDES_RUNTIME/templates/settings.gemini.json\" .gemini/settings.json && (test -f .agents/ai-guides/templates/harness/graphify_guard.py || test -f \"$AI_GUIDES_RUNTIME/templates/harness/graphify_guard.py\") && (test -f .agents/ai-guides/templates/harness/graphify_sync.py || test -f \"$AI_GUIDES_RUNTIME/templates/harness/graphify_sync.py\")"

  - id: GRAPH-06
    title: Subagente knowledge-graph-curator nos dois harnesses
    when: "! test -f .claude/agents/knowledge-graph-curator.md || ! test -f .gemini/agents/knowledge-graph-curator.md"
    do: |
      mkdir -p .claude/agents .gemini/agents
      for d in .claude .gemini; do test -f "$d/agents/knowledge-graph-curator.md" || cp "$AI_GUIDES_RUNTIME/templates/knowledge-graph-curator.md" "$d/agents/knowledge-graph-curator.md"; done
    verify: "grep -q 'name: knowledge-graph-curator' .claude/agents/knowledge-graph-curator.md && grep -q 'name: knowledge-graph-curator' .gemini/agents/knowledge-graph-curator.md"

  - id: GRAPH-07
    title: Hooks nativos do Git do Graphify (post-commit / post-checkout)
    when: "git rev-parse --git-path hooks >/dev/null 2>&1 && ! grep -q graphify \"$(git rev-parse --git-path hooks)/post-commit\" 2>/dev/null"
    do: "PATH=\"$HOME/.local/bin:$PATH\" graphify hook install"
    verify: "grep -q graphify \"$(git rev-parse --git-path hooks)/post-commit\""
    optional: true

  - id: GRAPH-08
    title: Grafo de conhecimento gerado (graphify-out/graph.json)
    when: "! test -f graphify-out/graph.json"
    do: |
      PATH="$HOME/.local/bin:$PATH" graphify extract . --force --code-only
      PATH="$HOME/.local/bin:$PATH" graphify cluster-only . || true
    verify: "test -s graphify-out/graph.json"
    depends_on: [GRAPH-01]

  - id: GRAPH-09
    title: Graphify funcionando de fato (consulta ao grafo devolve nós reais)
    when: "! sh \"$AI_GUIDES_RUNTIME/templates/graph_smoke.sh\" >/dev/null 2>&1"
    do: |
      PATH="$HOME/.local/bin:$PATH" graphify extract . --force --code-only && PATH="$HOME/.local/bin:$PATH" graphify cluster-only .
      sh "$AI_GUIDES_RUNTIME/templates/graph_smoke.sh"
    verify: "sh \"$AI_GUIDES_RUNTIME/templates/graph_smoke.sh\" >/dev/null 2>&1"
    depends_on: [GRAPH-08]
```

---

## 📚 Fundamentos

### 🧭 1. O Paradoxo da Varredura Textual vs. Navegação Relacional

Em bases de código médias e grandes, o comportamento padrão dos agentes de IA tende a ser ineficiente e propenso a erros:
- **Varredura Cega (`Grep` / `Glob` / `find`)**: Retorna dezenas de ocorrências dispersas em mocks, fixtures, comentários e arquivos de teste, sobrecarregando a janela de contexto.
- **Leitura Excessiva de Arquivos**: O agente lê múltiplos arquivos inteiros apenas para rastrear o fluxo de uma dependência ou identificar quem consome um serviço.
- **Alucinação de Arquitetura**: Sem uma visão topológica estruturada, o agente cria modelos mentais fragmentados, gerando código incompatível com as convenções vigentes.

#### A Solução: Graph Engineering via AST
O Graph Engineering extrai os nós semânticos do código (classes, funções, interfaces, endpoints, schemas) e seus relacionamentos direcionados (`importa`, `chama`, `herda`, `injeta`). O agente passa a consultar primeiro o grafo operacional (`graphify-out/graph.json`), recebendo o subgrafo exato de dependências antes de abrir qualquer arquivo de código-fonte.

---

### 🛠️ 2. A Ferramenta Padrão: Graphify (`graphifyy` v0.9.123+)

O **Graphify** é o padrão de referência adotado por sua capacidade de extrair AST localmente sem custo de inferência por LLM e oferecer navegação relacional contínua para múltiplos agentes e ecossistemas:

| Recurso | Detalhes Técnicos |
| :--- | :--- |
| **Pacote CLI** | `graphifyy` (disponível via PyPI: `uv tool install graphifyy` ou `pip install graphifyy`) |
| **Artefatos Gerados** | `graphify-out/graph.json` (grafo para consultas), `graphify-out/graph.html` (visualizador interativo) e `graphify-out/GRAPH_REPORT.md` (relatório de hubs e comunidades) |
| **Servidor MCP Nativo** | Suporte direto ao protocolo **Model Context Protocol** (`graphify <path> --mcp`) para exposição em ferramentas de IA |
| **Exportadores Modernos** | `callflow-html` (arquitetura e fluxos com Mermaid), `obsidian` (Vault com Canvas), `wiki` (artigos Markdown por comunidade), `svg`, `graphml`, `neo4j` e `falkordb` |
| **Grafo Global Multi-Repo** | Conexão de múltiplos repositórios em um grafo organizacional unificado (`~/.graphify/global-graph.json`) |
| **Watcher em Tempo Real** | Monitoramento contínuo (`graphify watch <path>`) para reconstrução instantânea após edições de código sem consumo de LLM |
| **Compatibilidade** | Universal: Python, TypeScript, JavaScript, Go, Rust, Java, PHP, C# e outros |
| **Integração com Agentes** | Skill nativa `/graphify`, hook-guards de interceptação, instaladores nativos para 20+ plataformas (`claude`, `gemini`, `antigravity`, `cursor`, etc.) |

---

### 🛡️ 3. As Duas Regras de Ouro do Graph Engineering

Para que o Grafo de Conhecimento permaneça determinístico, rápido e sem ruído, duas regras operacionais são estritamente obrigatórias:

#### 🚫 Regra de Ouro 1: `docs/` NUNCA Deve Fazer Parte do Grafo
Arquivos de documentação técnica, especificações de design, chats de IA e planos voláteis contêm texto livre, exemplos hipotéticos e termos soltos. Indexar pastas de documentação:
- Cria centenas de **nós fantasmas** e relacionamentos inexistentes na AST de código.
- Confunde os agentes de IA, induzindo-os a editar documentações obsoletas em vez de código de produção.
- Inflaciona desnecessariamente o tamanho do `graph.json` e o tempo de resposta.

> ⚠️ **Diretriz**: O diretório `docs/` (bem como `docs/ai/`, `.agents/`, `.claude/`, `.gemini/` e arquivos `.md`) deve constar compulsoriamente no `.graphifyignore`. O grafo deve refletir **exclusivamente a topologia do código-fonte produtivo**.

#### 🔄 Regra de Ouro 2: Mudanças Estruturais Demandam Recalcular o Grafo do Zero
O `graphify update .` (disparado em background pelo hook `graphify_sync.py`; não rode à mão dentro da sessão) realiza atualizações **estritamente incrementais** em arquivos modificados pontualmente. No entanto:
- Quando módulos são renomeados, fatias verticais são criadas/deletadas ou regras do `.graphifyignore` são alteradas, a topologia geral é rompida.
- Executar apenas `update` mantém arestas órfãs e conexões obsoletas no arquivo `graph.json`.

> 🚨 **Diretriz de Recálculo**: Sempre que houver refatorações arquiteturais, movimentações de diretórios ou modificações no `.graphifyignore`, é **compulsório recalcular o grafo do zero**, purificando a base com o comando:
> ```bash
> graphify extract . --force --code-only
> graphify cluster-only .  # (Opcional: re-clusteriza métricas do relatório)
> ```
>
> Rode o recálculo **fora da sessão do agente** (terminal do desenvolvedor ou CI): em repositórios grandes ele trava o turno. Dentro da sessão, edições do `.graphifyignore` já são promovidas a `extract` pelo hook `graphify_sync.py`.

---

### ⚙️ 4. Configuração Canônica do `.graphifyignore`

Crie ou atualize o arquivo `.graphifyignore` na raiz do projeto com os filtros canônicos de exclusão:

```gitignore
# Documentação Técnica e Artefatos de IA (Regra de Ouro 1)
docs/
docs/ai/
.agents/
.claude/
.gemini/
.superpowers/
*.md

# Ambientes Virtuais e Gerenciadores de Pacotes
.venv/
venv/
node_modules/
vendor/

# Artefatos de Build, Compilação e Bytecode
__pycache__/
*.pyc
dist/
build/
*.egg-info/
.angular/
.next/
.nuxt/
target/

# Caches e Relatórios de Teste
.pytest_cache/
.ruff_cache/
.coverage
coverage/
htmlcov/
graphify-out/

# Controle de Versão e Worktrees
.git/
.worktrees/
.trunk/
```

---

### 🚀 5. Setup e Comandos Operacionais

#### 5.1 Instalação e Configuração da CLI

O **Graphify deve ser configurado compulsoriamente com o `uv`** (`uv tool install graphifyy`), a menos que o usuário declare expressamente que não deseja utilizar o `uv`. O `uv` garante isolamento hermético de dependências, execução ultrarrápida e atualização limpa sem poluir o ambiente Python global.

##### Passo 1: Verificação e Instalação Prévia do `uv`

Caso o `uv` **não esteja presente na máquina do usuário**, ele deve ser instalado e configurado **primeiro**:

```bash
# 1. Verificar se o uv já está instalado:
command -v uv
```

Se o comando não retornar o caminho do binário, instale o `uv`:

- **macOS e Linux (gerenciador de pacotes primeiro):**
  ```bash
  brew install uv    # Homebrew
  ```
  *(Sem Homebrew, use o instalador versionado abaixo. `pipx install uv` também funciona, mas exige Python já instalado.)*

- **Windows (PowerShell, gerenciador de pacotes primeiro):**
  ```powershell
  winget install --id astral-sh.uv -e
  ```

- **Instalador versionado (somente se nenhum gerenciador estiver disponível):** baixe o script para arquivo antes de executar.
  ```bash
  t=$(mktemp) && curl -LsSf https://astral.sh/uv/0.13.13/install.sh -o "$t" && sh "$t"; rm -f "$t"
  ```
  ```powershell
  $t = "$env:TEMP\uv-install.ps1"; Invoke-WebRequest -Uri https://astral.sh/uv/0.13.13/install.ps1 -OutFile $t; & $t
  ```
  Depois, recarregue o shell: `source $HOME/.local/bin/env 2>/dev/null || exec $SHELL`.

Confirme que o `uv` está operacional:
```bash
uv --version
```

##### Passo 2: Instalação do Graphify via `uv tool` (Padrão Canônico)

Com o `uv` disponível na máquina:

```bash
# Instala a CLI do Graphify em ambiente isolado global:
uv tool install graphifyy

# Para atualizar futuramente para a versão mais recente:
uv tool upgrade graphifyy
```

##### Exceção: Usuário que Opta Expressamente por Não Usar `uv`

Apenas caso o usuário declare de forma explícita que prefere não utilizar o `uv`, configure o Graphify via `pip` tradicional (recomenda-se ambiente virtual ativo ou flag `--user`):

```bash
pip install graphifyy
# ou:
pip install --user graphifyy
```

#### 5.2 Geração Inicial ou Recálculo Forçado do Grafo
Na raiz do repositório, **fora da sessão do agente** (terminal do desenvolvedor ou CI), gere a topologia completa limpa. Depois disso, a manutenção do dia a dia é assíncrona via `graphify_sync.py` (seção 3):
```bash
graphify extract . --force --code-only
```

Os seguintes arquivos serão consolidados em `graphify-out/`:
- `graphify-out/graph.json`: O grafo de conhecimento estruturado consultável pelos agentes.
- `graphify-out/graph.html`: Visualizador web interativo para exploração humana.
- `graphify-out/GRAPH_REPORT.md`: Relatório executivo com hubs, comunidades e pontos críticos de acoplamento.

#### 5.3 Modos Avançados de Extração e Servidor MCP (v0.9.123+)
O Graphify disponibiliza flags avançadas para extração e operação em tempo de execução:

```bash
# Extração profunda com enriquecimento de arestas inferidas (INFERRED):
graphify . --mode deep

# Grafo estritamente direcionado (preserva a direção source -> target das dependências):
graphify . --directed

# Monitoramento em tempo real (watcher contínuo sem consumo de LLM):
graphify watch .

# Inicialização do Servidor MCP em transporte stdio (padrão) para integração direta com agentes (Claude Code, Gemini CLI, Antigravity, Cursor):
graphify . --mcp
```

#### 5.4 Grafo Global da Organização e Fusão Multi-Repo
Para equipes que mantêm múltiplos repositórios ou arquiteturas distribuídas, o Graphify permite unificar grafos individuais em um **Grafo Global de Conhecimento**:

```bash
# Adicionar o repositório atual ao grafo global (~/.graphify/global-graph.json):
graphify global add graphify-out/graph.json --as "nome-do-servico"

# Listar todos os repositórios integrados ao grafo global:
graphify global list

# [EXPERIMENTAL] Mesclar dois ou mais grafos em um único grafo cross-repo consolidado:
graphify merge-graphs repo-a/graphify-out/graph.json repo-b/graphify-out/graph.json --out merged-graph.json
```

---

### 💬 6. Comandos Essenciais de Consulta, Diagnóstico & Exportação

Durante a interação com o assistente de IA ou via terminal:

| Comando | Finalidade Técnica | Exemplo de Invocação |
| :--- | :--- | :--- |
| `graphify query "<pergunta>"` | Retorna o subgrafo relevante via busca em largura (BFS). | `graphify query "como funciona o fluxo de autenticação e geração de JWT?"` |
| `graphify query "<pergunta>" --dfs` | Rastreia caminhos ponta a ponta via busca em profundidade (DFS). | `graphify query "trace o ciclo de vida do pedido" --dfs` |
| `graphify query "<pergunta>" --budget <N>` | Limita o retorno da resposta a um teto estrito de $N$ tokens. | `graphify query "quais são os modelos de banco?" --budget 1000` |
| `graphify path "<A>" "<B>"` | Mapeia o caminho determinístico de chamadas e dependências entre dois nós. | `graphify path "src/api/auth.py" "src/services/token_service.py"` |
| `graphify explain "<conceito>"` | Fornece análise focada de responsabilidades e acoplamento de uma entidade. | `graphify explain "UnitOfWork"` |
| `graphify diagnose multigraph` | Diagnostica risco de colapso de arestas com mesmos endpoints no grafo. | `graphify diagnose multigraph` |
| `graphify benchmark` | Mede empiricamente a redução percentual de tokens comparado à leitura integral. | `graphify benchmark` |
| `graphify export callflow-html` | Gera diagrama interativo de fluxo de chamadas e arquitetura via **Mermaid**. | `graphify export callflow-html .` |
| `graphify export obsidian` | Exporta o grafo como cofre completo do **Obsidian com Canvas**. | `graphify export obsidian --dir ~/vaults/meu-projeto` |
| `graphify export wiki` | Gera artigos wiki em Markdown categorizados por comunidade detectada. | `graphify export wiki` |
| `graphify export neo4j --push <uri>` | Exporta consultas Cypher ou envia o grafo diretamente para uma instância **Neo4j**. | `graphify export neo4j --push bolt://localhost:7687` |
| `graphify update .` | Atualização incremental após edições pontuais de código. Na sessão do agente quem dispara é o hook `graphify_sync.py`; não rode à mão em repositórios grandes. | `python3 hooks/graphify_sync.py flush --background` |
| `graphify extract . --force --code-only` | **Recálculo total do zero** após mudanças estruturais de arquitetura. | `graphify extract . --force --code-only` |

---

### 🤖 7. Configuração nos Assistentes de IA (Dual-Harness & Multiplataforma)

#### 7.0 Instalação Rápida Automatizada por Plataforma
O Graphify possui instaladores integrados que configuram automaticamente os arquivos de regras e hooks:

```bash
graphify claude install       # Claude Code (CLAUDE.md + PreToolUse hooks)
graphify gemini install       # Gemini CLI (GEMINI.md + BeforeTool hooks)
graphify antigravity install  # Google Antigravity (.agents/rules + workflows + skill)
graphify cursor install       # Cursor (.cursor/rules/graphify.mdc)
```

#### 7.1 Diretriz no Arquivo de Instrução (`AGENTS.md`)
Adicione o seguinte bloco de regras para impor o uso disciplinado do grafo:

```markdown
## graphify (Knowledge Graph Obrigatório)

Este repositório mantém um Grafo de Conhecimento atualizado em `graphify-out/graph.json`.

Diretrizes Compulsorias para Agentes:
1. **Graphify Antes de Grep/Glob**: Você DEVE OBRIGATORIAMENTE executar consultas estruturadas ao grafo (`graphify query "<pergunta>"`, `graphify path "<A>" "<B>"` ou `graphify explain "<conceito>"`) ANTES de utilizar ferramentas de busca textual ou varreduras de arquivos (`Grep`, `Glob`, `search_file_content`).
2. **Subagent Dispatch Directive**: Ao despachar qualquer subagente para investigação, refatoração ou exploração, injete obrigatoriamente a diretiva de consultar o Graphify como primeira ação de contexto.
3. **Uso Proativo**: Não aguarde solicitações do usuário; consulte o grafo autonomamente para planejar modificações.
4. **Sincronização do Grafo**: Edições pontuais e alterações no `.graphifyignore` são sincronizadas pelo hook `graphify_sync.py` (marca no `PostToolUse`, consolida em background no `Stop`); não rode `graphify update .`/`extract` à mão dentro da sessão. Recálculo do zero após refatoração estrutural é tarefa do desenvolvedor, fora do turno do agente.
```

#### 7.2 Interceptação Determinística via Hooks

##### Claude Code (`.claude/settings.json`):
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Grep|Glob|Bash",
        "hooks": [
          {
            "type": "command",
            "command": "ROOT=\"${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; [ -f \"$ROOT/.agents/ai-guides/templates/harness/graphify_guard.py\" ] && exec python3 \"$ROOT/.agents/ai-guides/templates/harness/graphify_guard.py\" claude-search; exit 0"
          }
        ]
      },
      {
        "matcher": "Read",
        "hooks": [
          {
            "type": "command",
            "command": "ROOT=\"${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; [ -f \"$ROOT/.agents/ai-guides/templates/harness/graphify_guard.py\" ] && exec python3 \"$ROOT/.agents/ai-guides/templates/harness/graphify_guard.py\" claude-read; exit 0"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "ROOT=\"${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; python3 \"$ROOT/.agents/ai-guides/templates/harness/graphify_sync.py\" mark",
            "statusMessage": "Marcando arquivo modificado para sincronização assíncrona do Graphify..."
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "ROOT=\"${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; python3 \"$ROOT/.agents/ai-guides/templates/harness/graphify_sync.py\" flush --background --prune-cache",
            "statusMessage": "Disparando atualização assíncrona do Grafo de Conhecimento em background..."
          }
        ]
      }
    ]
  }
}
```

##### Gemini CLI (`.gemini/settings.json`):
```json
{
  "hooks": {
    "BeforeTool": [
      {
        "matcher": "read_file|search_file_content|grep_search|list_directory|glob|run_shell_command",
        "hooks": [
          {
            "type": "command",
            "command": "ROOT=\"${GEMINI_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; [ -f \"$ROOT/.agents/ai-guides/templates/harness/graphify_guard.py\" ] && exec python3 \"$ROOT/.agents/ai-guides/templates/harness/graphify_guard.py\" gemini; exit 0"
          }
        ]
      }
    ],
    "AfterTool": [
      {
        "matcher": "write_file|replace",
        "hooks": [
          {
            "type": "command",
            "command": "ROOT=\"${GEMINI_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; python3 \"$ROOT/.agents/ai-guides/templates/harness/graphify_sync.py\" mark --auto-flush-debounce 15",
            "statusMessage": "Marcando arquivo modificado para sincronização assíncrona do Graphify..."
          }
        ]
      }
    ]
  }
}
```

---

### 🗄️ 8. Subagente de Curadoria (`knowledge-graph-curator`)

Para auditorias periódicas ou após grandes releases, configure o subagente em `.claude/agents/knowledge-graph-curator.md` e `.gemini/agents/knowledge-graph-curator.md`:

```markdown
---
name: knowledge-graph-curator
description: Audita e reconstrói o grafo de conhecimento do repositório via Graphify após refatorações estruturais.
---

# Knowledge Graph Curator

Você é o auditor e curador do Grafo de Conhecimento (`graphify-out/`).

## Responsabilidades
1. Inspecionar o arquivo `.graphifyignore` garantindo que `docs/`, `docs/ai/`, caches e artefatos de IA não sejam indexados.
2. Executar o recálculo forçado do grafo após refatorações estruturais (em repositório grande, entregue o comando ao desenvolvedor para rodar fora da sessão; o dia a dia fica com o hook `graphify_sync.py`):
   ```bash
   graphify extract . --force --code-only
   graphify cluster-only .
   ```
3. Verificar a integridade dos artefatos `graph.json`, `graph.html` e `GRAPH_REPORT.md`.
```

---

### 🔗 9. Versionamento e Automação no Git

Instale os hooks nativos do Git para manter o grafo sincronizado entre membros do time:

```bash
graphify hook install
```

O comando registra:
- `.git/hooks/post-commit`: Atualização incremental automática após cada commit.
- `.git/hooks/post-checkout`: Re-indexação rápida ao alternar branches.
- `merge driver`: Resolução determinística de conflitos para o `graphify-out/graph.json`.

#### Política de Versionamento no Git:
- **Ignorar no `.gitignore`**: `graphify-out/` (a pasta `graphify-out` inteira deve ser **completamente ignorada** no Git; o grafo é gerado e atualizado localmente pelo agente ou desenvolvedor, eliminando ruídos de diff e conflitos de merge de artefatos volumosos gerados).
- **Versionar no repositório (`git add`)**: `.graphifyignore` (garante que todos os membros do time e agentes apliquem rigorosamente os mesmos filtros de exclusão de código e documentação).

Ao clonar o projeto pela primeira vez ou realizar mudanças estruturais, o desenvolvedor gera a topologia localmente, fora da sessão do agente, de forma limpa e determinística com `graphify extract . --force --code-only`; edições posteriores são sincronizadas em background pelo hook `graphify_sync.py`.
