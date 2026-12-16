# 🚀 Guia Prático de Construção e Operação de Harness de Alta Maturidade para Agentes de IA

**Data**: 28 de Setembro de 2026
**Versão**: 1.6.2 — Instalação do `uv` na §0.1: gerenciador de pacotes primeiro (`brew`, `winget`) e instalador versionado (0.13.13) baixado para arquivo antes de executar, sem `curl | sh`. Heurísticas na versão 8, inalteradas. 1.6.1 — Correção F1 (pós-verificação): `protect-secrets.sh` bloqueia caso trocado (`.ENV`), `.envrc`, chaves com sufixo (`id_ed25519_github`, exceto `*.pub`), operadores de shell (`<`, `>`, `` ` ``, `*`) e campos `Grep.glob`/`Glob.pattern`, e falha fechado com JSON inválido; `rw_maps` tem lista exata (sem `~/.claude.json`/`~/.openclaude.json`). 1.6.0 — SEC-01/SEC-02 da revisão do PR #41: `protect-secrets.sh` deixa de usar `grep -v protect-secrets` (bypass com `../`), cobre `id_ed25519`, `*.key`, `.npmrc`/`.netrc`, libera `.env.example`/`.sample`/`.template`, falha fechado sem `jq`, passa a inspecionar `Bash` (`tool_input.command`), e o matcher cobre `MultiEdit|NotebookEdit|Glob|Bash`; HN3-03/HN3-04 reinstalam o script e o matcher quando diferem do template (`cmp -s`). 1.5.0 — HN3-15 registra o hook `subagent_dev_redirect.py` (`UserPromptSubmit → /sdd → /maestro`) via `sdd-hooks.json` e bump de heurísticas para version 7. 1.4.0 — HN3-13/HN3-14 (opt-in) instalam o runtime de Token Economy e seus hooks via `/setup`. 1.3.4 — `AGENTS.md` como instrução única (Pilar 1, §6.2, §6.2.1, checklist); HN3-12 verifica a referência do guia no `AGENTS.md`. 1.3.3 — scripts de sincronização de memória copiam os `.md` sem `rsync`, que o Git Bash (Windows) não tem. 1.3.2 — HN3-08 confere os servidores `sequential_thinking` e `context7` em `mcpServers` (antes bastava a chave, mesmo vazia). 1.3.1 — hooks de governança resolvem a raiz do projeto (funcionam a partir de subdiretórios) e HN3-04/HN3-05 atualizam qualquer hook de governança que não resolva a raiz em projetos já configurados; verify-semver.sh sai sem rodar git em comandos que não são push/merge; exemplos de hook sem `.md` no regex do Graphify. 1.3.0 — Heurísticas Executáveis (slug `construcao-harness`) com tabela de cobertura pelos guias `harness-commit-memoria`, `graph-engineering`, `semver-versioning` e `testing-backend`
**Status**: Aprovado / Guia Operacional
**Escopo**: Dual-Harness (OpenClaude / Claude Code & Gemini CLI)
**Autor**: Equipe de Engenharia de IA & Arquitetura de Sistemas

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`). `do` é shell ou começa com `agent:`.

### Cobertura por outros guias (não repetida aqui)

Este guia é o **mapa do harness Nível 3**; boa parte do que descreve já é instalada e provada por heurísticas de guias mais específicos, que ele exige via `requires`:

| Seção deste guia | Atendida por |
| :-- | :-- |
| §0.1 `uv`, `graphify` · §0.3 passo 5 (grafo inicial) | `HARNESS-12`, `HARNESS-13`, `GRAPH-08` (`harness-commit-memoria`, `graph-engineering`) |
| §1.1 / §6.2 `AGENTS.md` como instrução única (+ `CLAUDE.md` `@AGENTS.md`) | `HARNESS-05`, `HARNESS-06` |
| §1.3 / §3 Graphify Before Grep, hook-guards, `.graphifyignore` (§6.6.2) | `GRAPH-01` … `GRAPH-05` |
| §1.4 / §5.3 skills SSOT em `.agents/skills/` + symlinks | `HARNESS-01`, `HARNESS-04` |
| §1.6 / §5 / §6.5 memória privada vs equipe, scripts de sync, pre-commit | `HARNESS-02`, `HARNESS-03`, `HARNESS-09`, `HARNESS-10` |
| §6.1 hooks base do Graphify em `.claude/settings.json` / §6.2.1 Gemini e `context.fileName` | `HARNESS-07`, `HARNESS-08` |
| §6.3 fixtures `conftest.py` | `TESTB-03` (`testing-backend`) |
| §6.6.1 `.ai-jail` | guia `guia-ai-jail-sandbox.md` (`JAIL-*`) |
| §7 verificação de versão antes de promover (`verify-semver.sh`) depende de versão SemVer válida | `SEMVER-02` |

O que resta — ferramentas auxiliares, scripts de governança e hooks de bloqueio, regras always-on, MCPs e higiene de `.env` — está abaixo.

```yaml heuristics
guide: construcao-harness
version: 9
requires: [harness-commit-memoria, graph-engineering, semver-versioning, seguranca-zero-trust]
heuristics:
  - id: HN3-01
    title: jq instalado (parsing de JSON nos hooks de ciclo de vida — macOS, Linux e Windows)
    when: "! command -v jq >/dev/null 2>&1"
    do: 'sh "$AI_GUIDES_RUNTIME/templates/install_dep.sh" jq winget:jqlang.jq choco:jq scoop:jq'
    verify: "command -v jq >/dev/null 2>&1"

  - id: HN3-02
    title: GNU Make instalado (atalhos operacionais do harness — macOS, Linux e Windows)
    when: "! command -v make >/dev/null 2>&1"
    do: 'sh "$AI_GUIDES_RUNTIME/templates/install_dep.sh" make winget:GnuWin32.Make choco:make scoop:make'
    verify: "command -v make >/dev/null 2>&1"
    optional: true

  - id: HN3-03
    title: Scripts de governança em .claude/ (protect-secrets, verify-semver, verify-docs, verify-security, security_scan)
    when: "! test -x .claude/protect-secrets.sh || ! cmp -s \"$AI_GUIDES_RUNTIME/templates/harness/protect-secrets.sh\" .claude/protect-secrets.sh || ! test -x .claude/verify-semver.sh || ! test -x .claude/verify-docs.sh || ! test -x .claude/verify-security.sh || ! cmp -s \"$AI_GUIDES_RUNTIME/templates/harness/verify-security.sh\" .claude/verify-security.sh || ! cmp -s \"$AI_GUIDES_RUNTIME/templates/harness/security_scan.py\" .claude/security_scan.py"
    do: |
      mkdir -p .claude
      cp "$AI_GUIDES_RUNTIME/templates/harness/protect-secrets.sh" "$AI_GUIDES_RUNTIME/templates/harness/verify-semver.sh" "$AI_GUIDES_RUNTIME/templates/harness/verify-docs.sh" "$AI_GUIDES_RUNTIME/templates/harness/verify-security.sh" "$AI_GUIDES_RUNTIME/templates/harness/security_scan.py" .claude/
      chmod +x .claude/protect-secrets.sh .claude/verify-semver.sh .claude/verify-docs.sh .claude/verify-security.sh .claude/security_scan.py
    update: |
      mkdir -p .claude
      cp "$AI_GUIDES_RUNTIME/templates/harness/protect-secrets.sh" "$AI_GUIDES_RUNTIME/templates/harness/verify-semver.sh" "$AI_GUIDES_RUNTIME/templates/harness/verify-docs.sh" "$AI_GUIDES_RUNTIME/templates/harness/verify-security.sh" "$AI_GUIDES_RUNTIME/templates/harness/security_scan.py" .claude/
      chmod +x .claude/protect-secrets.sh .claude/verify-semver.sh .claude/verify-docs.sh .claude/verify-security.sh .claude/security_scan.py
    verify: "test -x .claude/protect-secrets.sh && test -x .claude/verify-semver.sh && test -x .claude/verify-docs.sh && test -x .claude/verify-security.sh && test -f .claude/security_scan.py && bash -n .claude/protect-secrets.sh && bash -n .claude/verify-security.sh"

  - id: HN3-04
    title: Hook de bloqueio de segredos registrado (PreToolUse Read|Write|Edit|MultiEdit|NotebookEdit|Grep|Glob|Bash → protect-secrets.sh)
    when: "! grep -q 'protect-secrets' .claude/settings.json 2>/dev/null || grep 'protect-secrets' .claude/settings.json 2>/dev/null | grep -qv 'CLAUDE_PROJECT_DIR'"
    do: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/governance-hooks.json" .claude/settings.json --event PreToolUse --matcher 'Read|Write|Edit|MultiEdit|NotebookEdit|Grep|Glob|Bash' --replace 'protect-secrets'
    update: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/governance-hooks.json" .claude/settings.json --event PreToolUse --matcher 'Read|Write|Edit|MultiEdit|NotebookEdit|Grep|Glob|Bash' --replace 'protect-secrets'
    verify: "grep -q 'protect-secrets' .claude/settings.json && ! grep 'protect-secrets' .claude/settings.json | grep -qv 'CLAUDE_PROJECT_DIR' && python3 -c \"import json; json.load(open('.claude/settings.json'))\""
    depends_on: [HN3-01, HN3-03]

  - id: HN3-05
    title: Hooks de promoção segura registrados (PreToolUse Bash → verify-semver.sh e verify-docs.sh)
    when: "! grep -q 'verify-semver' .claude/settings.json 2>/dev/null || ! grep -q 'verify-docs' .claude/settings.json 2>/dev/null || grep -e 'verify-semver' -e 'verify-docs' .claude/settings.json 2>/dev/null | grep -qv 'CLAUDE_PROJECT_DIR'"
    do: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/governance-hooks.json" .claude/settings.json --event PreToolUse --matcher Bash --replace 'verify-(semver|docs)'
    update: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/governance-hooks.json" .claude/settings.json --event PreToolUse --matcher Bash --replace 'verify-(semver|docs)'
    verify: "grep -q 'verify-semver' .claude/settings.json && grep -q 'verify-docs' .claude/settings.json && ! grep -e 'verify-semver' -e 'verify-docs' .claude/settings.json | grep -qv 'CLAUDE_PROJECT_DIR' && python3 -c \"import json; json.load(open('.claude/settings.json'))\""
    depends_on: [HN3-01, HN3-03]

  - id: HN3-06
    title: Formatação rápida em .py (PostToolUse Write|Edit → make format)
    when: "grep -qs '^format:' Makefile && ! grep -q 'make format' .claude/settings.json 2>/dev/null"
    do: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/governance-hooks.json" .claude/settings.json --event PostToolUse --matcher 'Write|Edit'
    update: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/governance-hooks.json" .claude/settings.json --event PostToolUse --matcher 'Write|Edit' --replace 'make format && make lint'
    verify: "grep -q 'make format' .claude/settings.json"
    depends_on: [HN3-01]
    optional: true

  - id: HN3-07
    title: Regras always-on compartilhadas em .agents/rules/core-skills.md
    when: "! test -f .agents/rules/core-skills.md"
    do: |
      mkdir -p .agents/rules
      cp "$AI_GUIDES_RUNTIME/templates/harness/core-skills.md" .agents/rules/core-skills.md
    update: |
      for dst in .agents/rules/core-skills.md .claude/rules/core-skills.md; do
        if test -f "$dst" && grep -q 'Graphify antes de Grep' "$dst"; then
          cp "$AI_GUIDES_RUNTIME/templates/harness/core-skills.md" "$dst"
          if test -d docs/adr && ! test -d docs/adrs; then
            sed 's#docs/adrs/#docs/adr/#g' "$dst" > "$dst.tmp" && mv "$dst.tmp" "$dst"
          fi
        fi
      done
    verify: "grep -q 'Graphify antes de Grep' .agents/rules/core-skills.md"

  - id: HN3-13
    title: Runtime de Token Economy copiado para .claude/ (opt-in; grava estado em ~/.config/stoneage e ~/.config/ponytail)
    when: "! cmp -s \"$AI_GUIDES_RUNTIME/templates/harness/token_economy_runtime.py\" .claude/token_economy_runtime.py 2>/dev/null"
    do: |
      mkdir -p .claude
      cp "$AI_GUIDES_RUNTIME/templates/harness/token_economy_runtime.py" .claude/token_economy_runtime.py
    update: |
      mkdir -p .claude
      cp "$AI_GUIDES_RUNTIME/templates/harness/token_economy_runtime.py" .claude/token_economy_runtime.py
    verify: "cmp -s \"$AI_GUIDES_RUNTIME/templates/harness/token_economy_runtime.py\" .claude/token_economy_runtime.py"
    optional: true

  - id: HN3-14
    title: Hooks SessionStart/SubagentStart/UserPromptSubmit do Token Economy registrados (opt-in)
    when: "! python3 \"$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py\" \"$AI_GUIDES_RUNTIME/templates/harness/token-economy-hooks.json\" .claude/settings.json --check 2>/dev/null"
    do: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/token-economy-hooks.json" .claude/settings.json
    update: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/token-economy-hooks.json" .claude/settings.json
    verify: "python3 \"$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py\" \"$AI_GUIDES_RUNTIME/templates/harness/token-economy-hooks.json\" .claude/settings.json --check"
    depends_on: [HN3-13]
    optional: true

  - id: HN3-08
    title: Gemini CLI com MCP context7 (.gemini/settings.json)
    when: "! python3 -c \"import json,sys; m=json.load(open('.gemini/settings.json')).get('mcpServers') or {}; sys.exit(not {'context7'} <= set(m))\" 2>/dev/null"
    do: |
      agent: Faça merge em .gemini/settings.json (crie se não existir) das chaves "general", "experimental" e "mcpServers"
      de "$AI_GUIDES_RUNTIME/templates/harness/gemini-mcp.json", preservando "hooks" e demais chaves existentes.
      Valide com: python3 -c "import json; json.load(open('.gemini/settings.json'))".
    update: |
      python3 -c "import json,pathlib; p=pathlib.Path('.gemini/settings.json'); d=json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}; m=d.setdefault('mcpServers',{}); m.pop('sequential_thinking',None); m.pop('sequential-thinking',None); m.setdefault('context7',{'command':'npx','args':['-y','@upstash/context7-mcp@latest']}); p.parent.mkdir(parents=True,exist_ok=True); p.write_text(json.dumps(d,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')"
    verify: "python3 -c \"import json,sys; m=json.load(open('.gemini/settings.json')).get('mcpServers') or {}; sys.exit(not {'context7'} <= set(m))\""
    optional: true

  - id: HN3-09
    title: Alvos de Makefile para memória e hook (pull-memory, push-memory, setup-gemini-hook)
    when: "test -f Makefile && { ! grep -qs '^pull-memory:' Makefile || grep -qsF '$(AI_GUIDES_RUNTIME)/templates/pre-commit-memory.sh' Makefile; }"
    do: |
      if grep -qs '^pull-memory:' Makefile; then
        sed 's#$(AI_GUIDES_RUNTIME)/templates/pre-commit-memory.sh#.agents/ai-guides/templates/pre-commit-memory.sh#' Makefile > Makefile.ai-guides.tmp && mv Makefile.ai-guides.tmp Makefile
      else
        printf '\n# ai-guides: memória dos agentes (guia-construcao-harness §5)\npull-memory: ## Sincronizar memória global para o repositório local\n\t@./.claude/sync-claude-memory.sh pull; ./.gemini/sync-memory.sh pull\n\npush-memory: ## Sincronizar memória local para o sistema global\n\t@./.claude/sync-claude-memory.sh push; ./.gemini/sync-memory.sh push\n\nsetup-gemini-hook: ## Instalar pre-commit de auto-staging de memórias\n\t@cp ".agents/ai-guides/templates/pre-commit-memory.sh" "$$(git rev-parse --git-path hooks)/pre-commit" && chmod +x "$$(git rev-parse --git-path hooks)/pre-commit"\n' >> Makefile
      fi
    verify: "grep -qs '^pull-memory:' Makefile && grep -qs '^push-memory:' Makefile && ! grep -qsF '$(AI_GUIDES_RUNTIME)/templates/pre-commit-memory.sh' Makefile"
    optional: true

  - id: HN3-10
    title: .env fora do controle de versão
    when: "! grep -qxF '.env' .gitignore 2>/dev/null"
    do: "printf '\\n# ai-guides: segredos nunca versionados\\n.env\\n.env.*\\n!.env.example\\n' >> .gitignore"
    verify: "grep -qxF '.env' .gitignore"

  - id: HN3-11
    title: .env.example documenta as variáveis esperadas (sem valores sensíveis)
    when: "! test -f .env.example"
    do: |
      agent: Crie .env.example listando todas as variáveis que a aplicação lê (nomes reais do projeto), com valores públicos
      em texto puro e segredos como referências op://<Cofre>/<Item>/<campo>; use "$AI_GUIDES_RUNTIME/templates/harness/env.example"
      como base. Nunca copie valores reais de .env.
    verify: "test -f .env.example"
    depends_on: [HN3-10]
    optional: true

  - id: HN3-12
    title: AGENTS.md referencia o guia de construção do harness
    when: "! grep -q 'guia-construcao-harness' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md, na seção de guias normativos, a linha:
      "- **Harness Nível 3:** Siga `.agents/ai-guides/guides/ai-engineering/guia-construcao-harness.md` (7 pilares, hooks
      de governança, subagentes de verificação e ciclo de vida do agente)." Se AGENTS.md não existir, aplique antes o guia
      harness-commit-memoria.
    verify: "grep -q 'guia-construcao-harness' AGENTS.md"

  - id: HN3-15
    title: Hook UserPromptSubmit → subagent_dev_redirect.py (/sdd → /maestro) registrado em .claude/settings.json
    when: "! grep -q 'subagent_dev_redirect' .claude/settings.json 2>/dev/null || ! test -f .claude/subagent_dev_redirect.py"
    do: |
      mkdir -p .claude
      test -f "$AI_GUIDES_RUNTIME/templates/harness/subagent_dev_redirect.py" && cp "$AI_GUIDES_RUNTIME/templates/harness/subagent_dev_redirect.py" .claude/subagent_dev_redirect.py && chmod +x .claude/subagent_dev_redirect.py || true
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" \
        "$AI_GUIDES_RUNTIME/templates/harness/sdd-hooks.json" .claude/settings.json
    update: |
      mkdir -p .claude
      test -f "$AI_GUIDES_RUNTIME/templates/harness/subagent_dev_redirect.py" && cp "$AI_GUIDES_RUNTIME/templates/harness/subagent_dev_redirect.py" .claude/subagent_dev_redirect.py && chmod +x .claude/subagent_dev_redirect.py || true
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" \
        "$AI_GUIDES_RUNTIME/templates/harness/sdd-hooks.json" .claude/settings.json \
        --replace 'subagent_dev_redirect'
    verify: "grep -q 'subagent_dev_redirect' .claude/settings.json && python3 -c \"import json; json.load(open('.claude/settings.json'))\""
    depends_on: [HN3-01]
    optional: true

  - id: HN3-16
    title: Hook de verificação obrigatória de segurança registrado (PreToolUse Bash → verify-security.sh)
    when: "! grep -q 'verify-security' .claude/settings.json 2>/dev/null || grep 'verify-security' .claude/settings.json 2>/dev/null | grep -qv 'CLAUDE_PROJECT_DIR'"
    do: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/security-hooks.json" .claude/settings.json --event PreToolUse --matcher Bash --replace 'verify-security'
    update: |
      python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/harness/security-hooks.json" .claude/settings.json --event PreToolUse --matcher Bash --replace 'verify-security'
    verify: "grep -q 'verify-security' .claude/settings.json && ! grep 'verify-security' .claude/settings.json | grep -qv 'CLAUDE_PROJECT_DIR' && python3 -c \"import json; json.load(open('.claude/settings.json'))\""
    depends_on: [HN3-01, HN3-03]
```

---

## 📚 Fundamentos

### ⚙️ Seção 0: Pré-Requisitos e Setup Inicial

> 💡 **Leia antes de começar.** Esta seção deve ser executada uma única vez em cada máquina de desenvolvimento. Ela garante que todas as ferramentas do Harness estejam instaladas e configuradas antes de qualquer interação com agentes de IA.

---

#### 0.1 Ferramentas Obrigatórias

| Ferramenta                      | Propósito no Harness                                         | Instalação                                                     |
| :------------------------------ | :------------------------------------------------------------ | :--------------------------------------------------------------- |
| `make` (GNU Make)             | Automação de atalhos operacionais, setup de hooks e sandbox | Pré-instalado ou`brew install make` / `apt install make`    |
| `uv`                          | Gerenciador de pacotes Python (substitui pip/poetry)          | `brew install uv` (macOS/Linux) ou `winget install --id astral-sh.uv` (Windows); instalador versionado `https://astral.sh/uv/0.13.13/install.sh` baixado para arquivo só como último recurso              |
| `ruff`                        | Linter e formatter Python (zero-turn via hooks)               | Instalado via`uv` no `pyproject.toml`                        |
| `graphify`                    | Navegação por Knowledge Graph (compulsória)                | `uv tool install graphifyy` (configurar `uv` previamente caso ausente; fallback para `pip install graphifyy` apenas se o usuário optar expressamente por não usar `uv`) |
| `docker` + `docker-compose` | Ambiente de dev isolado (SQL Server + API)                    | [docs.docker.com/get-docker](https://docs.docker.com/get-docker/) |
| `jq`                          | Parsing de JSON nos hooks de ciclo de vida                    | `brew install jq` (macOS) / `apt install jq` (Linux)         |
| `ai-jail` *(opcional)*      | Sandbox de segurança para isolar os agentes                  | `make jail-setup` (ver seção 0.4)                            |
| OpenClaude / Claude Code CLI    | Agente de IA principal (harness Claude)                       | [claude.ai/code](https://claude.ai/code)                          |
| Gemini CLI                      | Agente de IA auxiliar (harness Gemini)                        | `npm install -g @google/gemini-cli`                            |

---

#### 0.2 Variáveis de Ambiente

O ecossistema de agentes (MCPs, Stitch, GitHub) requer tokens de acesso carregados no shell. O repositório possui um script dedicado para isso:

```bash
# 1. Copiar e preencher o arquivo de ambiente
make env

# 2. Carregar as variáveis no shell atual
source scripts/load-env.sh

# 3. Verificar se as variáveis estão disponíveis
make export-env
```

**Variáveis críticas que devem estar presentes no `.env`:**

| Variável                                       | Uso                                                        |
| :---------------------------------------------- | :--------------------------------------------------------- |
| `GITHUB_PERSONAL_ACCESS_TOKEN`                | MCP GitHub (criação de PRs, issues)                      |
| `STITCH_API_KEY`                              | MCP Stitch (Google UI design)                              |
| `FIGMA_TOKEN`                                 | MCP Figma (design assets)                                  |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Autenticação OAuth2 da API                               |
| `DATABASE_URL` / `DB_*`                     | Configuração de conexão com SQL Server (ODBC Driver 18) |

---

#### 0.3 Quick Start: Setup do Harness em 10 Passos (Novo Repositório)

Execute os comandos abaixo em sequência ao clonar o repositório pela primeira vez ou ao configurar um novo projeto para garantir que todo o ecossistema do agente esteja funcional:

```bash
# 1. Instalar dependências Python
uv sync

# 2. Carregar variáveis de ambiente (Tokens MCPs e BD)
make env
source scripts/load-env.sh

# 3. Subir o ambiente de desenvolvimento (Docker)
make dev
# A API estará disponível em http://localhost:8000

# 4. Verificar infraestrutura de testes em memória
make test

# 5. Gerar o Knowledge Graph inicial (OBRIGATÓRIO antes de usar agentes)
# Repositório pequeno: extract síncrono direto.
graphify extract . --force --code-only
# Repositório grande (ver AGENTS.md): não rode extract síncrono; dispare em background pelo hook.
python3 hooks/graphify_sync.py mark --file .graphifyignore && python3 hooks/graphify_sync.py flush --background
# O grafo base será gerado em graphify-out/graph.json

# 6. Instalar o Git pre-commit hook (auto-staging de memória e validações)
make setup-gemini-hook

# 7. Sincronizar memória global do agente para o repositório local
make pull-memory

# 8. (Opcional) Instalar o sandbox de segurança AI Jail
make jail-setup

# 9. Testar conexão do Agente e MCPs no Sandbox
make jail-gemini
# No prompt do Gemini, digite: /mcp-status para verificar se o GitHub e Stitch MCP estão online

# 10. Realizar o commit inicial de setup
git add .
git commit -m "chore(harness): setup inicial do dual-harness, graphify e hooks"
# O pre-commit hook (Passo 6) validará Ruff, testes rápidos e sincronizará a memória
```

---

#### 0.4 Setup do AI Jail (Sandbox — Opcional)

O `ai-jail` isola os agentes de IA em um sandbox controlado, prevenindo acesso acidental a diretórios sensíveis fora do repositório:

```bash
# Instalar e configurar o ai-jail
make jail-setup

# Rodar OpenClaude isolado no sandbox
make jail-openclaude

# Rodar Gemini CLI isolado no sandbox
make jail-gemini
```

A configuração de isolamento do projeto segue o modelo detalhado no [Guia AI Jail Sandbox](guia-ai-jail-sandbox.md).

---

#### 0.5 Sincronização de Memória entre Máquinas

Quando um desenvolvedor inicia em uma nova máquina ou após um clone fresh, o repositório local não possui as memórias acumuladas dos agentes. Para sincronizar:

```bash
# Puxar memórias do repositório para o sistema local (~/.gemini e ~/.claude)
make pull-memory

# Enviar memórias locais de volta ao repositório (após o agente criar novas)
make push-memory
```

O hook de pre-commit (`make setup-gemini-hook`) executa `pull-memory` automaticamente a cada commit, garantindo que o repositório sempre reflita o estado mais atual das memórias.

---

### 📖 Introdução e Visão Geral

À medida que o desenvolvimento orientado a agentes de IA evolui da geração simples de trechos de código para a engenharia autônoma de sistemas inteiros, a infraestrutura que envolve e apoia o agente torna-se tão crítica quanto o próprio modelo de linguagem. Essa infraestrutura de suporte, governança, validação e execução é chamada de **Harness de Desenvolvimento para Agentes de IA**.

Sem um Harness estruturado, o agente opera em um ambiente sem balizas: sofre de desvio de contexto (context drift), comete erros de estilo recorrentes que consomem múltiplos turnos de correção, gera alucinações arquiteturais, entra em loops de lint e invalida o histórico da janela de contexto com buscas brutas ineficientes.

#### 📊 Níveis de Maturidade do Harness

A capacidade e confiabilidade do Harness de um repositório são classificadas em 3 níveis de maturidade:

1. **Nível 1 (Incipiente)**: Operação reativa do agente sem guardrails automatizados. Prompts manuais repetitivos, sem hooks de formatação zero-turn, buscas brutas via `Grep`/`Glob`, sem gestão de memória persistente e testes executados contra banco de dados físico local ou ausentes.
2. **Nível 2 (Intermediário)**: Convenções de projeto alinhadas (`AGENTS.md`), hooks básicos de lint e scripts isolados de teste. Contudo, ainda padece de perda de contexto entre sessões, falta de orquestração de skills e buscas textuais custosas em bases de código grandes.
3. **Nível 3 (Maduro / Robusto - Target deste Guia)**: Estado da arte em engenharia de agentes. Apresenta instrução única (`AGENTS.md`, importada pelo `CLAUDE.md` e apontada no Gemini) e harnesses `.claude/`/`.gemini/` paralelos (**Dual-Harness**), automação zero-turn de formatação (`Ruff`), navegação relacional compulsória por grafo de conhecimento (`Graphify`), orquestração encadeada de skills, subagentes auditores isolados, memória persistente com auto-staging no Git e suíte de testes em memória determinística (`SQLite async` + `conftest.py`).

Com uma estrutura de **Nível 3 (Maduro / Robusto)**, o Harness transforma o agente em um engenheiro de software de alta precisão. Ele fornece:

- **Execuções Determinísticas**: Regras arquiteturais injetadas e aplicadas compulsoriamente sem necessidade de repetição manual nos prompts.
- **Automação Zero-Turn**: Hooks de ciclo de vida que formatam e validam o código silenciosamente em tempo real antes e depois do uso das ferramentas.
- **Eficiência Extrema de Tokens**: Redução de consumo de tokens observada em benchmark interno (~42.7%, sem metodologia publicada; meça no seu projeto com `/stoneage-stats` e `/session-budget`), obtida substituindo buscas textuais cegas por navegação estruturada via grafo de conhecimento (`Graphify`) e eliminando turnos de correção de formatação.
- **Isolamento e Segurança**: Subagentes auditores com janela de contexto limpa e testes executados inteiramente em memória sem poluir o banco de dados de desenvolvimento.

---

### ☯️ Filosofia Dual-Harness (OpenClaude / Claude Code + Gemini CLI)

Projetos modernos de grande porte frequentemente utilizam múltiplos assistentes e CLIs de IA em um ecossistema multiplataforma. Este guia adota a **Filosofia Dual-Harness (Três Eixos)**, garantindo paridade funcional e simetria absoluta entre o **OpenClaude / Claude Code CLI** e o **Gemini CLI / Antigravity** no mesmo repositório de código, através de um diretório compartilhado (`.agents/`).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                 REPOSITÓRIO DE CÓDIGO                                  │
├──────────────────────────┬─────────────────────────────┬───────────────────────────────┤
│         CLAUDE           │        COMPARTILHADO        │            GEMINI             │
├──────────────────────────┼─────────────────────────────┼───────────────────────────────┤
│ • .claude/               │ • .agents/                  │ • .gemini/                    │
│   ├── settings.json      │   ├── rules/core-skills.md  │   ├── settings.json           │
│   ├── skills/            │   ├── skills/               │   ├── skills/                 │
│   ├── agents/            │   ├── workflows/            │   ├── agents/                 │
│   ├── memory/            │   └── plugins/              │   └── memory/                 │
│   └── *.sh (Hooks)       │                             │   └── sync-memory.sh          │
│                          │ • Makefile (targets)        │                               │
│ • CLAUDE.md (@AGENTS.md) │ • AGENTS.md                 │ • .gemini/settings.json       │
│                          │ • .ai-jail / .graphifyignore│   (context.fileName)          │
└──────────────────────────┴─────────────────────────────┴───────────────────────────────┘
```

A coexistência harmoniosa entre ambos os assistentes é garantida por:

1. **Instrução Única**: `AGENTS.md` é a única fonte das regras de arquitetura (DDD, Vertical Slice), diretrizes de linguagem (documentação em pt-BR, commits em EN-US) e convenções de código; não há texto paralelo a manter.
2. **Camada Compartilhada (`.agents/`)**: Regras always-on (`core-skills.md`), workflows operacionais e a biblioteca principal de skills (marketplace/genéricas) vivem no `.agents/` para não serem duplicadas.
3. **Sincronização Cruzada de Memória**: O diretório `.gemini/memory/` e a estrutura `.claude/memory/team/` contêm decisões de equipe e padrões, protegidos de serem esquecidos por auto-staging no pre-commit hook.
4. **Respeito aos Guardrails**: Ambos os assistentes obedecem à mesma filosofia de exploração compulsória por grafo (`graphify`), isolamento em sandbox (`ai-jail`) e execução de scripts de validação (`Makefile` e hooks).

---

### 🏛️ Seção 1: Os 7 Pilares do Harness de Alta Maturidade

Um Harness de Nível 3 é sustentado por sete pilares fundamentais de engenharia, cada um responsável por resolver um gargalo específico na interação entre o agente e a codebase.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          OS 7 PILARES DO HARNESS DE NÍVEL 3                            │
├────────────────────────────────────────────────────────────────────────────────────────┤
│  [Pilar 1] Instrução Única ────────► AGENTS.md com convenções vivas                   │
│  [Pilar 2] Formatação Zero-Turn ───► Hooks Pre/Post Tool Use (Ruff format & lint)      │
│  [Pilar 3] Partida Compulsória  ───► Diretriz "Graphify Before Grep/Glob"              │
│  [Pilar 4] Taxonomia de Skills  ───► Superpowers + Matt Pocock + Skills de Domínio     │
│  [Pilar 5] Subagentes Isolados  ───► Auditores dedicados (migration-verifier)         │
│  [Pilar 6] Memória & Git Hooks  ───► Auto-staging de memórias via pre-commit           │
│  [Pilar 7] Testes em Memória    ───► conftest.py async + SQLite in-memory determinístico │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

#### 1.1 Pilar 1: Instrução Única (`AGENTS.md`)

O primeiro pilar consiste em centralizar a inteligência e o contexto arquitetural da codebase em arquivos de configuração que são carregados automaticamente no início de cada sessão.

- **Eliminação de Poluição de Prompt**: Em vez de repetir comandos de build, regras de commit ou padrões de pasta em cada requisição do usuário, o Harness injeta essas regras na raiz do projeto (`AGENTS.md`).
- **Arquitetura Vertical Slice & DDD**: Define explicitamente que cada módulo do projeto (ex: `src/app/{modulo}/`) é uma fatia vertical contendo seus próprios `models.py`, `schemas.py`, `repository.py`, `service.py`, `use_cases.py` e `router.py`.
- **Política Rígida de Idioma**:
  - **Português do Brasil (pt-BR)**: Toda a documentação técnica, planos de execução (`specs`/`plans`), relatórios, ADRs e comentários explicativos.
  - **Inglês (EN-US)**: Todo o código fonte, identificadores, nomes de variáveis e mensagens de commit no padrão **Conventional Commits** (`<type>(<scope>): <subject>`).
- **Fonte Única**: alterações de regra são feitas só no `AGENTS.md`; o `CLAUDE.md` contém `@AGENTS.md` (com `CLAUDE.md` presente, o Claude Code ≥ v2.1.277 lê só os `CLAUDE.md` no padrão; a alternativa é `/config` → **Project instructions** = `claude-md-and-agents-md`, e versões < v2.1.281 em Bedrock ou com telemetria desligada não leem `AGENTS.md` direto; fonte: https://code.claude.com/docs/en/memory, acesso em 2026-12-07) e o Gemini CLI o lê via `context.fileName` em `.gemini/settings.json`.

---

#### 1.2 Pilar 2: Automações e Formatação Zero-Turn (Hooks)

O segundo pilar aborda a eliminação de turnos desnecessários de conversação (token waste) através da interceptação silenciosa no ciclo de vida das ferramentas.

- **O Problema da Correção Reativa**: Sem hooks automatizados, quando o agente edita um arquivo Python e viola uma regra de estilo (ex: PEP 8, ordenação de imports), o linter falha no pipeline de CI ou o usuário precisa solicitar manualmente "Rode o linter e corrija". Isso consome de 2 a 4 turnos de conversa e dezenas de milhares de tokens.
- **A Solução Zero-Turn**: O Harness utiliza hooks registrados no `.claude/settings.json` (ou scripts de interceptação equivalente):
  - **Hook `PreToolUse` / `PostToolUse`**: Sempre que a ferramenta `Edit` ou `Write` modifica um arquivo `.py`, o Harness executa automaticamente o comando `make format && make lint` (`Ruff`).
  - **Interceptação Transparente**: O código é ajustado, formatado e higienizado antes mesmo de retornar o controle ao agente ou ao usuário, garantindo 0 turnos gastos com ajustes superficiais de sintaxe.

---

#### 1.3 Pilar 3: Ponto de Partida Compulsório (Graphify & Knowledge Graph)

O terceiro pilar transforma a forma como o agente navega pela codebase, substituindo a busca cega por palavras-chave por exploração relacional contextualizada.

- **Diretriz "Graphify Before Grep/Glob"**: O Harness estabelece uma regra mandatória: antes de executar qualquer busca por texto bruto via `Grep` ou varredura via `Glob`, o agente é obrigado a consultar o Grafo de Conhecimento (`graphify-out/graph.json`) através do comando `graphify query "<pergunta>"`, `graphify explain "<conceito>"` ou `graphify path "<A>" "<B>"`.
- **Economia de Tokens e Visão Holística**: O grafo abstrai nós de comunidade, dependências entre módulos, fluxos de chamadas e entidades críticas. Em vez de ler dezenas de arquivos inteiros para entender como um módulo funciona, o agente recebe o subgrafo exato com suas conexões.
- **Injeção Compulsória em Subagentes**: Qualquer subagente disparado pelo agente principal herda compulsoriamente a diretiva de consultar o Graphify como primeira ação de exploração.

---

#### 1.4 Pilar 4: Orquestração e Taxonomia de Skills

O quarto pilar organiza as habilidades estendidas (Skills) do agente em uma taxonomia clara por origem e responsabilidade, permitindo seu encadeamento fluido durante o desenvolvimento.

1. **Skills do Framework Superpowers (`superpowers:*`)**:
   - *Proveniência*: Plugin da comunidade Superpowers (`obra/superpowers`, distribuído via marketplace de plugins; fonte: https://github.com/obra/superpowers, acesso em 2026-12-07).
   - *Foco*: Governança e execução do ciclo de vida da tarefa.
   - *Exemplos*: `/brainstorming`, `/writing-plans`, `/subagent-driven-development`, `/executing-plans`, `/verification-before-completion`.
2. **Skills de Matt Pocock (`mattpocock-skills:*`)**:
   - *Proveniência*: Padrões de engenharia de agentes de Matt Pocock.
   - *Foco*: Desafio técnico e validação adversária de design.
   - *Exemplos*: `/grill-me`/`/grilling`, `/tdd`, `/codebase-design` (fonte: https://github.com/mattpocock/skills, acesso em 2026-12-07). Para sabatina arquitetural local, use `/grill-me-architecture`.
3. **Skills Compartilhadas de Domínio & Single Source of Truth (`.agents/skills/`)**:
   - *Proveniência*: Criadas sob medida para o projeto ou instaladas via marketplace/bibliotecas.
   - *Regra Canônica*: **Todas as skills do projeto são sempre criadas no diretório compartilhado `.agents/skills/<skill>/`**, que atua como a única fonte da verdade (Single Source of Truth).
   - *Acesso nos Harnesses via Symlinks*: Para que Claude Code e Gemini CLI acessem as skills sem duplicação de arquivos, os diretórios `.claude/skills/` e `.gemini/skills/` apontam para as skills em `.agents/skills/` via links simbólicos (`symlinks`).
   - *Exemplos*: `create-migration`, `gen-route-test`, `graphify`, `security-audit`, `api-endpoint-builder`, `bug-hunter`.

---

#### 1.5 Pilar 5: Subagentes de Verificação com Contexto Isolado

O quinto pilar desacopla tarefas de auditoria complexas do processo principal, prevenindo a poluição do histórico de conversação (context bloat).

- **Janela de Contexto Limpa**: Quando o agente principal realiza uma alteração estrutural profunda (como criar uma migração de banco de dados ou refatorar um repositório), disparar auditorias dentro da mesma conversa sobrecarrega o histórico e induz alucinações.
- **Subagentes Especializados do Projeto**: O catálogo pronto do `ai-guides` são os 43 subagentes de [`agents/*.md`](../../agents/) (ver [`guia-orquestracao-ciclo-de-vida-agentes.md`](guia-orquestracao-ciclo-de-vida-agentes.md)). Os dois abaixo são **exemplos de agentes de projeto** (não existem em `agents/`), a criar em `.claude/agents/` e `.gemini/agents/` do repositório alvo:
  - **`migration-verifier`**: Audita arquivos de migração Alembic, verificando idempotência, DDL defensivo (`has_table`/`has_column`), funções `upgrade()`/`downgrade()` simétricas e import no `models_registry`. Retorna `[APROVADO / REJEITADO]` com pontos de atenção.
  - **`knowledge-graph-curator`**: Responsável por inspecionar e reorganizar o grafo de conhecimento (`graphify-out/`) após refatorações estruturais grandes. Garante que nós órfãos sejam removidos e que a wiki do grafo (`graphify-out/wiki/`) esteja atualizada.
- **Frontmatter de Subagente (Claude Code)**: além de `name`/`description` (obrigatórios), `tools`, `model` e `skills`, o runtime aceita `disallowedTools` (remove ferramentas herdadas), `permissionMode`, `maxTurns`, `effort`, `isolation: worktree` (worktree git temporária), `memory` (`user`/`project`/`local`), `hooks` e `mcpServers` (fonte: https://code.claude.com/docs/en/sub-agents, acesso em 2026-12-07). Para auditores, prefira `tools` mínimas + `disallowedTools` a confiar só no prompt.

---

#### 1.6 Pilar 6: Memória Persistente e Estratégia de Git Hooks

O sexto pilar garante que os aprendizados, decisões arquiteturais e incidentes superados pelo agente sejam salvos permanentemente e compartilhados entre toda a equipe de desenvolvimento.

- **Escopo Duplo de Memória**:
  - **Memória Privada**: Armazena preferências locais do desenvolvedor, configurações de ambiente e histórico pessoal. Localizada em `.claude/memory/` (arquivos não prefixados com `team`) e apenas local.
  - **Memória de Equipe**: Armazena decisões arquiteturais (ADRs), registros de bugs históricos, padrões de teste de rotas, convenções de schema e políticas de migração. Localizada em `.claude/memory/team/` (mais de 56 arquivos no projeto atual) e `.gemini/memory/`.
- **Automação via Git Pre-Commit Hooks**:
  - O comando `make setup-gemini-hook` instala o hook em `.git/hooks/pre-commit`.
  - **Auto-Staging Transparente**: O hook executa `.claude/sync-claude-memory.sh pull`, que copia os `.md` para atualizar `.claude/memory/` a partir do diretório global do assistente e faz `git add` automaticamente.

---

#### 1.7 Pilar 7: Infraestrutura de Testes & Isolation em Memória

> 💡 **Nota de Referência**: Para as diretrizes e convenções detalhadas de escrita de testes (padrão AAA, nomenclatura e estratégias de mock), consulte os guias em [Padrões de Testes Backend](../testing/backend/test-writing-standards.md) e [Padrões de Testes Frontend](../testing/frontend/test-writing-standards.md).

O sétimo pilar fornece um ambiente de execução de testes rápido, determinístico e isolado de efeitos colaterais.

- **Isolamento de Banco e Fixtures de Teste**: As suítes de teste de integração e serviços utilizam banco em memória isolado (SQLite in-memory / transações atômicas `RefreshDatabase`) ou clientes mockados, permitindo testes determinísticos e rápidos sem poluir bancos de dados persistentes.
- **Isolamento de Dependências com Dependency Overrides / Service Container**: O Harness impõe a substituição de dependências externas (autenticação, gateways de terceiros, drivers de persistência) por fakes/mocks controlados.
- **Limpeza Obrigatória em Blocos de Teardown**: Todos os testes limpam explicitamente seu estado de mock e injeção de dependências após a execução para prevenir contaminação de estado entre casos de teste distintos.

---

### 🔄 2. O Ciclo de Vida do Agente & Workflow Cruzado

O desenvolvimento autônomo e assistido por IA opera através de um fluxo estruturado em **5 Fases Interconectadas**. Cada fase aciona artefatos específicos do Harness, garantindo que o agente navegue do entendimento do problema à persistência do resultado sem desvio de contexto, sem regressões de estilo e sem desperdício de tokens.

#### 2.1 Visão Geral do Ciclo de Vida em 5 Fases

O diagrama abaixo ilustra a transição contínua entre as fases e o mapeamento com os componentes do Harness:

##### Diagrama Mermaid

```mermaid
flowchart TD
    subgraph F1["Fase 1: Bootstrapping & Context Loading"]
        A1["Carregamento Passivo<br/>(AGENTS.md)"] --> A2["Leitura de Memórias<br/>(MEMORY.md & team/)"]
        A2 --> A3["Exploração Compulsória<br/>(graphify query)"]
    end

    subgraph F2["Fase 2: Análise, Design & Sabatina"]
        B1["Brainstorming & Specs<br/>(/brainstorming)"] --> B2["Sabatina Adversária<br/>(/grill-me)"]
        B2 --> B3["Plano Cirúrgico<br/>(/writing-plans)"]
    end

    subgraph F3["Fase 3: Execução & Edit Zero-Turn"]
        C1["Leitura Direcionada via Grafo"] --> C2["Edição de Código<br/>(Edit / Write)"]
        C2 --> C3["Hooks Pre/Post Tool Use<br/>(Ruff format & lint)"]
    end

    subgraph F4["Fase 4: Auditoria & Verificação Independente"]
        D1["Subagente com Contexto Zerado<br/>(migration-verifier / verification)"] --> D2["Suíte de Testes em Memória<br/>(conftest.py + SQLite in-memory)"]
    end

    subgraph F5["Fase 5: Persistência & Manutenção do Harness"]
        E1["Atualização Silenciosa do Grafo<br/>(graphify_sync.py mark/flush)"] --> E2["Persistência de Aprendizados<br/>(Private & Team Memories)"]
        E2 --> E3["Auto-Staging de Memória no Git<br/>(make setup-gemini-hook / /memory-sync-setup)"]
    end

    F1 --> F2
    F2 --> F3
    F3 --> F4
    F4 --> F5
```

##### Fluxo ASCII Estruturado

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ FASE 1: BOOTSTRAPPING & CONTEXT LOADING                                          │
│ ├─► Leitura passiva compulsória de AGENTS.md                                     │
│ ├─► Carregamento automático de MEMORY.md e memórias de equipe (.gemini/memory/)   │
│ └─► Execução OBRIGATÓRIA do Graphify Query (graphify query) antes de Grep/Glob   │
├──────────────────────────────────────────────────────────────────────────────────┤
│ FASE 2: ANÁLISE, DESIGN & SABATINA                                               │
│ ├─► Invocação da skill /brainstorming para especificação iterativa               │
│ ├─► Execução proativa e encadeada do /grill-me (sabatina adversária de design)   │
│ └─► Transição para /writing-plans (decomposição cirúrgica de tarefas)           │
├──────────────────────────────────────────────────────────────────────────────────┤
│ FASE 3: EXECUÇÃO & EDIT ZERO-TURN                                                │
│ ├─► Leitura direcionada de arquivos identificados no Grafo de Conhecimento       │
│ ├─► Chamada da ferramenta Edit / Write                                           │
│ └─► Interceptação Hooks PreToolUse/PostToolUse: make format && make lint (Ruff)  │
├──────────────────────────────────────────────────────────────────────────────────┤
│ FASE 4: AUDITORIA & VERIFICAÇÃO INDEPENDENTE                                     │
│ ├─► Disparo de subagente secundário com contexto zerado (migration-verifier)     │
│ └─► Execução de testes em memória (conftest.py + SQLite assíncrono in-memory)   │
├──────────────────────────────────────────────────────────────────────────────────┤
│ FASE 5: PERSISTÊNCIA & MANUTENÇÃO DO HARNESS                                     │
│ ├─► Atualização silenciosa incremental do grafo (graphify_sync.py)                │
│ ├─► Registro de memórias aprendidas na sessão (Privadas e de Equipe)             │
│ └─► Git Pre-Commit Hook (make setup-gemini-hook): auto-staging de memórias       │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

#### 2.2 Mapeamento Cruzado Detalhado das 5 Fases

##### 1. Fase 1: Bootstrapping & Context Loading

No início de qualquer sessão, o Harness força o alinhamento arquitetural do agente antes do envio da primeira mensagem do usuário ou do primeiro comando.

- **Leitura Passiva e Compulsória de Instruções**: O agente consome o `AGENTS.md` (via `@AGENTS.md` no `CLAUDE.md` e `context.fileName` no Gemini), incorporando as regras do projeto (DDD Vertical Slice, política de linguagem pt-BR/EN-US, padrões de commit e linter).
- **Ativação Determinística de Eficiência (`token_economy_runtime.py`)**: O hook `SessionStart` inicializa automaticamente `/token-economy on`, `/stoneage ultra` e `/ponytail ultra` (persistindo estado em `~/.config/stoneage/` e `~/.config/ponytail/` e propagando aos subagentes via `SubagentStart`), garantindo ~75% de economia de saída e YAGNI estrito desde o primeiro turno.
- **Carregamento Automático de Memórias**: O histórico acumulado no `MEMORY.md` e em `.gemini/memory/team/` é injetado no contexto, garantindo que incidentes anteriores, decisões de design (ADRs) e convenções vigentes sejam imediatamente conhecidos.
- **Partida Compulsória por Grafo (`graphify query`)**: Antes de realizar qualquer busca genérica por arquivos ou strings brutas, o agente obrigatoriamente consulta o Grafo de Conhecimento (`graphify query "<pergunta>"`). Isso orienta a navegação reduzindo a varredura desnecessária de diretórios (ganho varia por repositório; meça com `/stoneage-stats`).

##### 2. Fase 2: Análise, Design & Sabatina

Antes de escrever qualquer linha de código produtivo, a demanda passa pelo pipeline de validação de design.

- **Refinamento Iterativo via `/brainstorming`**: A skill de especificação orienta a criação do spec técnico em `docs/ai/specs/`, definindo requisitos, arquitetura afetada e critérios de aceite.
- **Sabatina Adversária com `/grill-me`**: O agente dispara proativamente o `/grill-me` para estressar o design proposto. A sabatina questiona premissas, riscos de segurança, gargalos de performance, falhas em schemas Pydantic/SQLAlchemy e compatibilidade de migrações.
- **Decomposição em Plano Cirúrgico via `/writing-plans`**: Com o spec aprovado e sabatinado, o plano de execução é gerado em `docs/ai/plans/`, dividindo a tarefa em etapas granulares e testáveis sob a perspectiva de TDD.
- **Teste de Estresse Obrigatório com `/plan-criticize` (`plan_critic.py`)**: Antes de solicitar o "sim" explícito do usuário para qualquer spec ou plano, o agente executa obrigatoriamente por padrão a auditoria `/plan-criticize`, validando alternativas consideradas, pré-mortem de falhas, invariantes, plano de rollback e governança de ADRs (meta: Risk Score $\le 15$; o limiar 🟢 e o EGM `lite` do `plan_critic.py` aceitam até $\le 25$).

##### 3. Fase 3: Execução & Edit Zero-Turn

A fase de modificação de código é protegida por automações que impedem a contaminação do histórico de conversação com erros superficiais de estilo.

- **Leitura Direcionada de Código**: O agente lê exclusivamente os arquivos apontados pelas consultas ao grafo e pelo plano de execução.
- **Modificação via Ferramentas Rígidas (`Edit` / `Write`)**: O agente altera os arquivos necessários aplicando o mínimo de código viável e reutilizando abstrações já existentes na codebase.
- **Interceptação Zero-Turn via Hooks (`PreToolUse` / `PostToolUse`)**: Assim que a ferramenta de edição é executada, os hooks configurados em `.claude/settings.json` disparam silenciosamente `make format && make lint` (`Ruff`). Qualquer desvio de formatação, import não utilizado ou violação de estilo é corrigido automaticamente pelo ambiente sem gastar turnos do modelo de linguagem ou tokens de feedback.

##### 4. Fase 4: Auditoria & Verificação Independente

A validação das alterações é isolada do contexto principal para garantir imparcialidade e prevenir alucinações.

- **Disparo de Subagentes com Contexto Zerado**: Para alterações críticas (como migrações Alembic ou refatorações de segurança), um subagente especializado (ex: `migration-verifier`) é spawnado com uma janela de contexto limpa. O subagente inspeciona o diff de forma autônoma e emite um parecer sintético.
- **Execução de Testes Determinísticos em Memória**: A suíte de testes de integração é executada utilizando as fixtures de `tests/conftest.py`, rodando sobre SQLite assíncrono em memória. Os testes validam as rotas FastAPI e contratos Pydantic sem afetar o banco de dados de desenvolvimento.

##### 5. Fase 5: Persistência & Manutenção do Harness

Após a conclusão da tarefa, o estado do repositório e a memória do agente são sincronizados para sessões futuras.

- **Atualização Incremental do Grafo de Conhecimento**: O hook `PostToolUse` roda `graphify_sync.py mark` (O(1), < 20 ms) e o `Stop` roda `graphify_sync.py flush --background`, que consolida os arquivos pendentes num único `graphify update` assíncrono.
- **Persistência de Aprendizados (`MEMORY.md`)**: Novos padrões arquiteturais ou soluções de bugs descobertos na sessão são documentados no diretório de memórias (divididos entre escopo privado e de equipe).
- **Auto-Staging de Memória no Git**: O script Git pre-commit hook (configurado via `make setup-gemini-hook` e `/memory-sync-setup`) intercepta o comando de commit e adiciona automaticamente os arquivos de memória atualizados (`.gemini/memory/team/` e `.claude/memory/team/`) ao staging do Git, garantindo que o conhecimento permaneça versionado e sincronizado com o time.

---

### 🕸️ 3. Ponto de Partida Compulsório: Graphify & Knowledge Graph

> 💡 **Nota de Referência**: Para o detalhamento completo de arquitetura, instalação, comandos e integração avançada do Graphify, consulte o [Guia Oficial de Graph Engineering](../essentials/guia-graph-engineering.md).

Em repositórios de médio e grande porte, a forma como o agente de IA navega pela estrutura de arquivos determina diretamente a eficiência de tokens, o tempo de resposta e a taxa de acerto nas implementações. O **Graphify** atua como o motor de navegação estruturada do Harness, substituindo a busca cega por texto bruto por consultas relacionais em um Grafo de Conhecimento (Knowledge Graph).

---

#### 3.1 A Diretriz "Graphify Before Grep/Glob"

##### 1. Fundamentação Técnica e Ineficiência da Busca Textual Pura

Quando um agente utiliza ferramentas de busca por texto bruto (`Grep`) ou varredura de arquivos (`Glob`) no início de uma investigação, dois problemas graves ocorrem:

- **Alucinação de Escopo & Falsos Positivos**: A busca textual retorna ocorrências em arquivos de teste, fixtures, documentação obsoleta, variáveis locais ou logs, levando o agente a concluir incorretamente como o código opera ou a editar o arquivo errado.
- **Desperdício de Janela de Contexto (Token Waste)**: O agente lê múltiplos arquivos inteiros para mapear mentalmente dependências que poderiam ser compreendidas em uma única estrutura hierárquica. Em projetos reais, isso consome dezenas de milhares de tokens por turno.

##### 2. Extração de Topologia via AST (Abstract Syntax Tree)

O `graphify` resolve essa limitação analisando a árvore de sintaxe abstrata (AST) do código fonte e gerando um mapa relacional detalhado mantido em `graphify-out/graph.json`. Ele identifica automaticamente:

- **God Nodes**: Módulos ou classes centrais com alto grau de acoplamento e múltiplas dependências de entrada/saída (ex: `UnitOfWorkImpl`, `AbstractBaseRepository`).
- **Hierarquia de Comunidades**: Agrupamentos lógicos de componentes que colaboram estreitamente dentro de cada fatia vertical do domínio.
- **Relacionamentos Cross-File**: Mapeamento preciso de chamadas de funções, heranças de classes, importações de schemas DTO e injeções de dependência entre camadas.

##### 3. Comandos Fundamentais e Invocação Prática

| Comando                           | Escopo e Objetivo                                                                                         | Exemplo de Invocação                                                |
| :-------------------------------- | :-------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------- |
| `graphify query "<pergunta>"`   | Busca contextual que retorna o subgrafo relevante focado na pergunta solicitada.                          | `graphify query "como funciona a autenticação OTP e JWT?"`        |
| `graphify path "<A>" "<B>"`     | Mapeia o caminho completo de dependências e chamadas entre dois nós ou componentes.                     | `graphify path "src/app/auth/router.py" "src/core/unit_of_work.py"` |
| `graphify explain "<conceito>"` | Fornece uma explicação focada nas abstrações, entidades de domínio e fluxos de dados de um conceito. | `graphify explain "politica de autorizacao abac"`                   |

---

#### 3.2 Mecanismo de Hook-Guards de Interceptação

Para garantir que a diretriz de busca relacional seja respeitada deterministicamente pelo agente (e não apenas uma sugestão ignorada), o Harness utiliza um mecanismo de **Hook-Guards de Interceptação**.

1. **Interceptação no `PreToolUse`**:
   Sempre que o agente tenta disparar as ferramentas `Read`, `Grep` ou `Glob` para exploração de código, o evento `PreToolUse` intercepta a requisição e valida a existência do grafo em `graphify-out/graph.json`.
2. **Bloqueio Educativo via `system-reminder`**:
   Caso o agente tente realizar buscas puras sem ter consultado o Grafo de Conhecimento previamente, o sistema injeta um alerta contextual mandatório:

   ```
   PreToolUse:Read hook additional context: MANDATORY: graphify-out/graph.json exists. 
   You MUST run graphify before reading source files. Use: `graphify query "<question>"`, 
   `graphify explain "<concept>"`, or `graphify path "<A>" "<B>"`. 
   Only read raw files after graphify has oriented you, or to modify/debug specific lines.
   ```

   Este bloqueio força o agente a recuar, executar o `graphify query` e orientar sua busca apenas nos arquivos realmente relevantes identificados pelo subgrafo.

---

#### 3.3 Diretiva Obrigatoriamente Injetada em Subagentes (Subagent Dispatch Directive)

Uma das maiores causas de desvio em arquiteturas multi-agente ocorre quando o agente principal é disciplinado, mas os subagentes que ele dispara voltam a usar `Grep`/`Glob` descontroladamente.

##### A Regra de Ouro da Injeção de Prompts

Sempre que o agente principal instanciar ou despachar qualquer subagente (via ferramenta `Agent` ou criação de prompts de subagentes), é **estritamente obrigatório** incluir a **Subagent Dispatch Directive** no prompt de inicialização do subagente.

##### Cláusula de Injeção Pronta para Uso em Prompts de Orquestração:

```markdown
### 🚨 MANDATORY DIRECTIVE FOR CODE EXPLORATION
You MUST run graphify (`graphify query "<question>"`, `graphify path "<A>" "<B>"`, 
or `graphify explain "<concept>"`) to orient yourself within the codebase architecture 
BEFORE invoking any `Grep` or `Glob` tool calls. Only use `Grep` or `Glob` after `graphify` 
has oriented you or when searching for exact literal code strings during edits.
```

Esta cláusula garante que o isolamento do subagente mantenha os mesmos padrões de eficiência de tokens e precisão do agente principal.

---

#### 3.4 Sincronização Incremental Silenciosa & Manutenção do Grafo

O Grafo de Conhecimento só é útil se refletir o estado real e atualizado da codebase. O Harness automatiza a manutenção do grafo sem interromper o fluxo de trabalho do desenvolvedor ou do agente.

##### 1. Automação Incremental no `PostToolUse`

Após qualquer edição de código realizada pelas ferramentas `Edit` ou `Write`, o hook de `PostToolUse` apenas marca o arquivo como pendente (O(1)); o `Stop` consolida tudo em background:

```bash
python3 "$CLAUDE_PROJECT_DIR/hooks/graphify_sync.py" mark                       # PostToolUse (Write|Edit)
python3 "$CLAUDE_PROJECT_DIR/hooks/graphify_sync.py" flush --background --prune-cache  # Stop
```

O flush roda um único `graphify update` incremental para os arquivos marcados, sem bloquear o turno. Rodar `graphify update .` síncrono a cada edição trava a sessão em repositórios grandes (ver AGENTS.md).

##### 2. Reindexação Limpa em Mudanças no `.graphifyignore`

Quando novas regras de exclusão ou padrões de ignore são adicionados ao arquivo `.graphifyignore` (ex: ignorar pastas de relatórios temporários, diretórios de logs ou builds), o grafo local deve ser purificado para remover nós obsoletos. O `graphify_sync.py mark` detecta a edição do `.graphifyignore` e promove o pendente para o modo `extract`, que o flush executa em background como:

```bash
graphify extract . --force --code-only
```

Este comando força um escaneamento limpo e reconstrução integral do grafo focando exclusivamente no código-fonte, garantindo que arquivos descartados não poluam a visualização da arquitetura.

---

### ⚡ 4. Taxonomia e Orquestração Encadeada de Skills

As extensões de capacidade (Skills) expandem as habilidades nativas do agente de IA, fornecendo procedimentos padronizados, atalhos operacionais e fluxos metodológicos. Para evitar superposição de responsabilidades e garantir a máxima qualidade no código gerado, o Harness organiza as skills em uma **taxonomia de três origens lógicas**, permitindo seu encadeamento orquestrado durante todas as fases do ciclo de desenvolvimento.

---

#### 4.1 Taxonomia de Origens e Responsabilidades

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          TAXONOMIA DE SKILLS NO HARNESS                                │
├────────────────────────────┬────────────────────────────┬──────────────────────────────┤
│ 1. FRAMEWORK SUPERPOWERS   │ 2. MATT POCOCK SKILLS      │ 3. SKILLS DE DOMÍNIO         │
│    (superpowers:*)         │    (mattpocock-skills:*)   │    (.claude/skills/)         │
├────────────────────────────┼────────────────────────────┼──────────────────────────────┤
│ • Processo & Rigor         │ • Validação Adversária     │ • Automação Local & DDLs     │
│ • /brainstorming           │ • /grill-me                │ • /create-migration          │
│ • /writing-plans           │ • /tdd                     │ • /gen-route-test            │
│ • /subagent-driven-dev     │ • /codebase-design         │ • /graphify                  │
│ • /systematic-debugging    │                            │ • /fullstack-cost-git-report │
│ • /executing-plans         │                            │                              │
│ • /verification-before-c…  │                            │                              │
└────────────────────────────┴────────────────────────────┴──────────────────────────────┘
```

##### 1. Framework Superpowers (`superpowers:*`)

- **Origem e Propósito**: Plugin da comunidade (`obra/superpowers`, não é oficial da Anthropic) projetado para impor rigor metodológico, orquestração de subagentes isolados e controle estrito sobre o fluxo de desenvolvimento.
- **Principais Skills**: `/brainstorming`, `/writing-plans`, `/subagent-driven-development`, `/systematic-debugging`, `/executing-plans`, `/verification-before-completion`.
- **Papel no Harness**: Atuar como a espinha dorsal de governança e execução. Garante que nenhuma linha de código seja produzida sem especificação e plano, e que a execução ocorra tarefa a tarefa por subagentes com contexto isolado (`/subagent-driven-development`).

##### 2. Matt Pocock (`mattpocock-skills:*`)

- **Origem e Propósito**: Padrões táticos e técnicas avançadas de engenharia de agentes desenvolvidos por Matt Pocock para estressar soluções, sabatinar premissas e aumentar a precisão técnica.
- **Principais Skills**: `/grill-me`/`/grilling`, `/tdd`, `/codebase-design` (o TDD de processo também existe como `superpowers:test-driven-development`).
- **Papel no Harness**: Prover validação adversária intensiva do design. Destaca-se o uso do `/grill-me` para sabatinar o agente, identificando falhas de premissa, vulnerabilidades de segurança e riscos arquiteturais antes da fase de implementação.

##### 3. Skills Customizadas de Domínio / Projeto (`.claude/skills/` / `.agents/skills/` / `.gemini/skills/`)

- **Origem e Propósito**: Skills desenvolvidas sob medida e versionadas no próprio repositório para automatizar tarefas específicas da arquitetura do projeto.
- **Principais Skills**: `/commit-e-documentar`, `/code-documentar`, `/graphify`, `/design-review`, `/security-audit`.
- **Papel no Harness**: Encodar regras de negócio e padrões de engenharia. Automatiza documentação de código e banco de dados, auditoria de segurança, extração do grafo de conhecimento e governança contínua.

---

#### 4.2 Grafo de Encadeamento de Skills e Transições-Chave

O verdadeiro poder do Harness reside na capacidade de encadear skills de origens distintas em um pipeline contínuo, onde o output de uma skill alimenta compulsoriamente a entrada da próxima.

##### Diagrama Mermaid de Encadeamento Inter-Skills

```mermaid
flowchart TD
    subgraph S1["Fase de Design & Especificação"]
        A["/brainstorming<br/>(Superpowers)"] -->|"Sabatina Obrigatória"| B["/grill-me<br/>(Matt Pocock)"]
        B -->|"Aprovação do Spec"| C["/writing-plans<br/>(Superpowers)"]
    end

    subgraph S2["Fase de Execução & Arquitetura"]
        C -->|"Plano Decomposto"| D["/subagent-driven-development<br/>(Superpowers)"]
        D -->|"Demanda DDL Banco"| E["/create-migration<br/>(Domínio)"]
        D -->|"Demanda Nova Rota"| F["/gen-route-test<br/>(Domínio)"]
    end

    subgraph S3["Fase de Verificação & Testes"]
        E -->|"DDL Gerada"| G["migration-verifier<br/>(Subagente)"]
        F -->|"Teste Gerado"| H["conftest.py / SQLite async<br/>(Suíte de Testes)"]
        G & H --> I["/verification-before-completion<br/>(Superpowers)"]
    end

    subgraph S4["Fase de Fechamento & Grafo"]
        I -->|"Sucesso"| J["/graphify<br/>(Domínio)"]
        J --> K["Commit & Auto-Staging<br/>(Git Hooks)"]
    end
```

##### Tabela de Transições-Chave entre Skills

| Origem ➔ Destino                                                                | Transição de Contexto           | Descrição do Fluxo e Benefício                                                                                                                                                                                          |
| :------------------------------------------------------------------------------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`/brainstorming` (Superpowers) ➔ `/grill-me` (Matt Pocock)**        | Design ➔ Sabatina Adversária    | A skill de brainstorming aciona obrigatoriamente a sabatina do`/grill-me` para encontrar falhas no design, riscos de segurança e gargalos de performance antes de consolidar o documento de especificação (`spec`). |
| **`/brainstorming` ➔ `/writing-plans` (Superpowers)**                 | Spec Aprovado ➔ Plano Cirúrgico | Transição direta após a aprovação do spec, onde o problema é decomposto em passos granulares e sequenciais de implementação em `docs/ai/plans/`.                                                                 |
| **`/writing-plans` ➔ `/subagent-driven-development` (Superpowers)**   | Plano ➔ Delegação Paralela     | O plano cirúrgico é executado através de subagentes isolados para cada tarefa, mantendo a janela de contexto limpa e isolada para cada modificação.                                                                   |
| **`/create-migration` (Domínio) ➔ `migration-verifier` (Subagente)** | DDL ➔ Auditoria em Background    | A skill de domínio gera a migração Alembic defensiva (checando`has_table`/`has_column`) e dispara o subagente auditor em background com contexto zerado para validação.                                           |
| **`/gen-route-test` (Domínio) ➔ `conftest.py` (Suíte de Testes)**   | Rota FastAPI ➔ Isolamento SQLite | A skill gera os testes de rotas acoplados às fixtures assíncronas do`conftest.py`, aplicando `dependency_overrides` no `get_uow` com SQLite in-memory determinístico.                                             |

---

#### 4.3 Ecossistema de Extensões Externas & Servidores MCP Especializados

Além das skills nativas e processuais, o Harness se integra ao ecossistema de ferramentas externas, servidores MCP (*Model Context Protocol*) e CLIs de alta especialização para elevar a precisão técnica e eliminar alucinações:

| Extensão / Ferramenta | Protocolo / Tipo | Gatilhos & Missão no Fluxo | Benefício Arquitetural no Harness |
| :--- | :--- | :--- | :--- |
| **Context7 (`context7-mcp`)** | Servidor MCP | Pesquisa de bibliotecas, APIs e frameworks modernos (`resolve-library-id`, `query-docs`). | Injeta documentação oficial viva e tipada no contexto, impedindo que o agente alucine APIs obsoletas de bibliotecas (Next.js 15, FastAPI, Tailwind v4). |
| **Chrome DevTools (`chrome-devtools`)** | Servidor MCP | Inspeção ao vivo de runtime, rede, performance (Core Web Vitals), acessibilidade (`a11y-debugging`), heap memory leaks (`memory-leak-debugging`) e cookies (`cookie-debugging`), **sempre em perfil isolado (`--user-data-dir`)** — nunca acoplado a perfil pessoal/produção. | Permite ao agente auditar interfaces web, payloads HTTP e métricas de renderização em navegadores reais sem risco de vazamento de sessões ou credenciais do usuário. |
| **MCPs Visuais / Canvas** *(ex.: CollabDraw)* | Servidor MCP | Criação e leitura programática de diagramas arquiteturais, fluxos e wireframes colaborativos em canvas vetorial. | Permite prototipar topologias, fluxos de domínio e rascunhos visuais diretamente do harness sem acoplamento a um único fornecedor. |
| **Scrapling (`scrapling-official`)** | Skill / CLI Python | Web scraping adaptativo, bypass de anti-bots (Cloudflare Turnstile, Altcha), stealth browsing e renderização JS. | Extração automatizada e indetectável de dados web externos quando APIs oficiais não estão disponíveis, sem ser bloqueado por WAFs. |
| **Mobbin (`mobbin`)** | Plugin / Skill | Benchmarks visuais de UI/UX reais de mercado para iOS, Android e Web. | Base empírica de produtos reais para desenhar fluxos de onboarding, autenticação, checkout e configurações sem criar interfaces genéricas. |
| **Genjutsu Suite (`genjutsu`, `cast`, `paint`, `bunshin`)** | Plugin / Skills | Direção de arte anti-AI-slop, micro-interações, efeitos visuais avançados e creative coding em CSS/GSAP/Three.js. | Eleva interfaces além de templates genéricos, criando wow-factor visual alinhado a Motion Design e Tokens. |
| **Reverse Engineer Anything & Reversa (`reversa`, `reverse-engineer-anything`)** | Skills / Ferramentas | Engenharia reversa de binários nativos, firmwares, apps Electron/JS empacotados e análise forense de monolitos legados. | Extração de especificações e feature maps de artefatos compilados ou bases legadas sem documentação prévia. |
| **Vídeo Programático (`remotion-best-practices`, `video-use`)** | Skills Especializadas | Criação programática de vídeo em React (Remotion) e edição/transcrição/legendagem conversacional de vídeo. | Automação completa de pipelines de vídeo para marketing, tutoriais de produto e apresentações técnicas. |

#### 4.4 O Padrão Arquitetural MCP (revisão `2026-07-28`) e Transports Contemporâneos

O **Model Context Protocol (MCP)** é o padrão aberto universal da indústria para conectar modelos de linguagem a ferramentas, dados e serviços externos. O MCP é versionado por data (`YYYY-MM-DD`); a revisão **current** é `2026-07-28` (fonte: https://modelcontextprotocol.io/specification/versioning, acesso em 2026-12-07). O Harness adota os seguintes princípios de engenharia MCP:

1. **Transports Canônicos:**
   - **`stdio` (Standard Input/Output):** Transporte local primário para processos subprocessos na mesma máquina (scripts Python, executáveis Node.js/Rust, CLI wrappers). Baixíssima latência e isolamento seguro de processo sem abertura de portas de rede.
   - **Streamable HTTP:** Transporte para servidores MCP remotos ou desacoplados em contêineres e clusters de nuvem. O antigo HTTP+SSE é legado (deprecated desde `2025-03-26`); não o use em servidores novos.
   - **Deprecações da revisão `2026-07-28`:** Roots, Sampling, Logging e Dynamic Client Registration. Logue em `stderr` (stdio) ou OpenTelemetry e prefira Client ID Metadata Documents (fonte: https://modelcontextprotocol.io/specification/2026-07-28/deprecated, acesso em 2026-12-07).
2. **Primitivas Fundamentais de MCP:**
   - **Tools (Ferramentas):** Funções computacionais executáveis com schemas JSON rigorosamente tipados que o agente invoca de forma determinística.
   - **Resources (Recursos):** Dados contextuais somente-leitura anexáveis dinamicamente à memória de trabalho do modelo (arquivos, logs, registros de banco).
   - **Prompts (Modelos de Interação):** Templates estruturados e reutilizáveis guiando o modelo em tarefas canônicas especializadas.
3. **Lazy-Loading de Ferramentas e Otimização de Janela de Contexto:**
   - Em ecossistemas com múltiplos servidores e dezenas de ferramentas, injetar antecipadamente todos os schemas de ferramentas consome até 30% do orçamento de tokens da sessão. O Harness adota resolução preguiçosa (no Claude Code, o *tool search* nativo, ligado por padrão, carrega schemas MCP sob demanda; fonte: https://code.claude.com/docs/en/mcp, acesso em 2026-12-07), preservando o contexto ativo para o código real.

---

### 🧠 5. Memória Persistente, Estratégias de Git Hooks e Dual-Harness

À medida que um repositório evolui e múltiplos agentes e desenvolvedores interagem com a codebase, o conhecimento sobre decisões arquiteturais, bugs superados, refinamentos de esquema e convenções de teste não pode ficar restrito a janelas de contexto temporárias ou à memória volátil do modelo de linguagem. A infraestrutura do Harness deve garantir a **persistência determinística de memória** e a **sincronização automática entre o time** via versionamento no Git.

---

#### 5.1 Escopo Duplo de Memória: Privada vs. Equipe

O Harness divide o armazenamento de conhecimento em dois escopos lógicos fundamentais com propósitos e níveis de compartilhamento distintos:

##### 1. Memória Privada (`private`)

- **Propósito**: Registrar preferências individuais do desenvolvedor, estilo de comunicação, atalhos de ambiente, configurações personalizadas de IDE/CLI e atalhos operacionais locais.
- **Localização**: `~/.claude/projects/.../memory/` ou `~/.openclaude/projects/.../memory/` (no diretório home do usuário) ou `.gemini/memory/local/`.
- **Compartilhamento**: Exclusiva do ambiente local do desenvolvedor; não deve ser commitada em repositórios públicos ou compartilhada globalmente para evitar contaminação do fluxo de trabalho dos demais membros do time.

##### 2. Memória de Equipe (`team`)

- **Propósito**: Armazenar o conhecimento arquitetural compartilhado, decisões de design (ADRs), lições aprendidas em incidentes de produção, regras rígidas de banco de dados (ex: migrações defensivas), políticas de isolamento de testes e convenções de rotas FastAPI.
- **Localização**: `.claude/memory/team/` ou `.gemini/memory/team/` (na raiz do repositório).
- **Compartilhamento**: Versionada no repositório Git e compartilhada entre todos os desenvolvedores e assistentes de IA da organização (o OpenClaude reutiliza a pasta `.claude/` no repositório; nunca crie uma pasta `.openclaude/` no repo).

##### 3. Estrutura de Arquivos de Memória e Formato Frontmatter

Para que o agente consiga indexar e consultar memórias com máxima eficiência, todos os arquivos de memória no Harness devem seguir um padrão rígido de cabeçalho YAML (frontmatter) e estrutura de corpo dividida em três seções mandatórias.

###### Exemplo de Arquivo de Memória (`.gemini/memory/team/policy_migration_defensiva.md`):

````markdown
---
name: policy_migration_defensiva
description: Exigência de validação defensiva com has_table e has_column em migrações Alembic
type: team
---

### Regra / Fato
Toda migração de banco de dados gerada via Alembic deve obrigatoriamente validar a existência prévia de tabelas e colunas antes de executar operações de DDL (`op.create_table`, `op.add_column`, `op.drop_column`).

### Motivo (Why)
Em ambientes de produção e staging, migrações anteriores podem ter sido aplicadas parcialmente ou esquemas de banco podem divergir ligeiramente. Executar DDLs cegas sem verificações defensivas pode resultar em falhas catastróficas de migração em produção (conforme registrado no Incidente de Julho de 2026).

### Como Aplicar (How to apply)
Utilizar a skill `/create-migration` ou inspecionar o objeto `op.get_bind()` com `sa.inspect()`. Exemplo:
```python
bind = op.get_bind()
inspector = sa.inspect(bind)
if not inspector.has_table("minha_tabela"):
    op.create_table(...)
```
````

---

#### 5.2 Automação via Git Pre-Commit Hooks e Comandos do OpenClaude

A persistência de memória em um repositório distribuído corre o risco de falhar se depender da ação manual do desenvolvedor para adicionar (`git add`) os arquivos de memória atualizados pelo agente ao commit. O Harness resolve esse problema através da automação de Git Hooks.

##### 1. Instalação e Execução via `make setup-gemini-hook`

O comando de infraestrutura `make setup-gemini-hook` configura o script Bash no `.git/hooks/pre-commit` do repositório. O fluxo de execução do hook atua em duas frentes:

- **Validação & Formatação de Código**: Dispara `make format && make lint` (`Ruff`) para garantir zero desvios de código.
- **Auto-Staging Transparente de Memórias**: O hook varre os diretórios de memória do repositório (`.gemini/memory/team/` e `.claude/memory/team/`) em busca de modificações não estagiadas ou novos arquivos criados durante a sessão do agente e executa compulsoriamente `git add` nesses arquivos antes que o commit seja finalizado.

##### 2. Comando OpenClaude `/memory-sync-setup`

> **Não verificado** na documentação oficial: trate como específico do fork OpenClaude. No Claude Code, prefira o *auto memory* nativo em `~/.claude/projects/<projeto>/memory/` (compartilhado entre worktrees do mesmo repositório, `MEMORY.md` carregado até 200 linhas/25 KB, controlado por `autoMemoryEnabled` e relocável com `autoMemoryDirectory`; fonte: https://code.claude.com/docs/en/memory, acesso em 2026-12-07). Os scripts `cp` + pre-commit ficam para o Gemini CLI.

O comando `/memory-sync-setup`, responsável por vincular o repositório local à memória global do assistente. Ao ser executado, ele:

- Registra os ganchos de sincronização de memória no arquivo de configuração do repositório (`.claude/settings.json`).
- Garante que alterações feitas em memórias globais durante a sessão do assistente sejam imediatamente espelhadas na pasta de memórias do projeto local (`.claude/memory/team/`).
- Habilita o rastreamento automático de diffs nas memórias compartilhadas do time.

##### 3. Fluxo Sequencial de Auto-Staging de Memórias

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Agente / Desenvolvedor
    participant Mem as Pasta de Memórias (.claude/memory/team/ ou .gemini/memory/team/)
    participant Git as Git Client (git commit)
    participant Hook as Pre-Commit Hook (make setup-gemini-hook)
    participant Repo as Repositório Git Local

    Dev->>Mem: Atualiza ou cria memória (ex: policy_new_rule.md)
    Dev->>Git: Executa `git commit -m "feat: new feature"`
    Git->>Hook: Intercepta commit (Pre-Commit Hook Trigger)
    Hook->>Hook: Executa `make format && make lint`
    Hook->>Mem: Verifica alterações em `.gemini/memory/team/` e `.claude/memory/team/`
    Hook->>Git: Executa `git add .gemini/memory/team/ .claude/memory/team/` (Auto-Staging)
    Hook->>Repo: Permite que o commit prossiga com o código E as memórias
    Repo-->>Dev: Commit realizado com sucesso (Código + Memórias sincronizadas)
```

---

#### 5.3 Estratégia Dual-Harness (OpenClaude / Claude Code + Gemini CLI)

Projetos enterprise se beneficiam do uso complementar de múltiplos assistentes de IA (ex: OpenClaude / Claude Code para refinamento cirúrgico de código e agentes locais; Gemini CLI / Antigravity para auditorias de contexto longo e análises de grande escala). Para que múltiplos assistentes trabalhem no mesmo código sem conflitos, o Harness aplica a **Estratégia Dual-Harness**.

##### 1. Garantia de Paridade Funcional Absoluta

Nenhum assistente deve ter privilégios de conhecimento ou regras exclusivas que faltem ao outro. Se o OpenClaude exige o uso do Graphify ou a política de linguagem em pt-BR/EN-US, o Gemini CLI deve possuir compulsoriamente o mesmo alinhamento.

##### 2. Instrução Única: `AGENTS.md` + ponteiros

O Harness mantém um único arquivo de instruções na raiz do projeto, sem texto paralelo:

- `AGENTS.md`: fonte única das regras (arquitetura Vertical Slice/DDD, regras de Alembic, diretriz "Graphify Before Grep/Glob", política de idioma e scripts `make dev`, `make test`, `make lint`, `make pull-memory`).
- `CLAUDE.md`: contém `@AGENTS.md` (import), lido nativamente pelo OpenClaude / Claude Code CLI; só recebe o que for exclusivo do Claude.
- `.gemini/settings.json`: `"context": {"fileName": ["AGENTS.md", "GEMINI.md"]}`, para o Gemini CLI / Antigravity ler o `AGENTS.md`.

##### 3. Coexistência Limpa de Configurações (Três Eixos)

O repositório mantém **três eixos de configuração** com responsabilidades distintas:

```
┌──────────────────────────────────────────────────────────────────────┐
│                    REPOSITÓRIO DE CÓDIGO                              │
├─────────────────────┬──────────────────────┬─────────────────────────┤
│ .claude/            │ .gemini/             │ .agents/                │
├─────────────────────┼──────────────────────┼─────────────────────────┤
│ settings.json       │ settings.json        │ rules/core-skills.md   │
│ (Hooks Claude)      │ (Hooks+MCPs Gemini)  │ (regras always-on)      │
│                     │                      │                         │
│ skills/             │ skills/              │ skills/                 │
│ (Claude-specific)   │ (Gemini-specific)    │ (marketplace/genéricas) │
│                     │                      │                         │
│ agents/             │ agents/              │ workflows/              │
│ (Subagentes Claude) │ (Subagentes Gemini)  │ (audit, performance...) │
│                     │                      │                         │
│ memory/             │ memory/              │ plugins/                │
│ (Memória OpenClaude)│ (Memória Gemini)     │ (marketplace.json)      │
│                     │                      │                         │
│ protect-secrets.sh  │ sync-memory.sh       │                         │
│ verify-semver.sh    │                      │                         │
│ verify-docs.sh      │                      │                         │
│ sync-claude-mem.sh  │                      │                         │
└─────────────────────┴──────────────────────┴─────────────────────────┘
```

- **`.claude/`**: Configuração exclusiva do Claude Code CLI — hooks de segurança, governança e formatação, skills locais específicas, subagentes Claude, memória local do OpenClaude e scripts de sincronização.
- **`.gemini/`**: Configuração exclusiva do Gemini CLI — hooks `BeforeTool`/`AfterTool`, 7 servidores MCP configurados, skills específicas de padrões do projeto, subagente knowledge-graph-curator e memória do Gemini.
- **`.agents/`**: Configuração **compartilhada** entre ambos os assistentes — rules always-on (`core-skills.md`), biblioteca de 35+ skills genéricas (marketplace), 3 workflows operacionais (audit, performance, ui-polish) e plugins marketplace.

Ambos os ambientes compartilham os mesmos recursos do sistema (`make setup-gemini-hook`, o grafo em `graphify-out/`, e o `Makefile`), garantindo interoperabilidade sem conflitos no controle de versão.

---

### 📜 6. Blueprints e Modelos de Artefatos Prontos para Cópia

Nesta seção são disponibilizados 6 blueprints operacionais completos, testados e prontos para serem copiados diretamente para o seu repositório.

---

#### 6.1 Blueprint 1: Configuração de Hooks JSON em `.claude/settings.json`

O arquivo `.claude/settings.json` define a interceptação determinística de ferramentas (`PreToolUse` e `PostToolUse`). O harness real opera com **quatro blocos de hooks** distintos: proteção de secrets, governança de release, guardrail do Graphify e formatação/lint automático.

> 📌 **Nota de Formato**: Os matchers usam strings separadas por pipe (`|`) e os hooks são objetos aninhados dentro de um array `hooks`. Este formato difere de exemplos simplificados de outros guias.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Read|Write|Edit|MultiEdit|NotebookEdit|Grep|Glob|Bash",
        "hooks": [
          {
            "type": "command",
            "command": "ROOT=\"${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; for d in \"$ROOT/.claude\" . .claude .. ../.claude; do [ -f \"$d/protect-secrets.sh\" ] && exec bash \"$d/protect-secrets.sh\"; done; exit 0"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "ROOT=\"${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; [ -f \"$ROOT/.claude/verify-semver.sh\" ] && exec bash \"$ROOT/.claude/verify-semver.sh\"; exit 0"
          },
          {
            "type": "command",
            "command": "ROOT=\"${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; [ -f \"$ROOT/.claude/verify-docs.sh\" ] && exec bash \"$ROOT/.claude/verify-docs.sh\"; exit 0"
          }
        ]
      },
      {
        "matcher": "Bash|Grep",
        "hooks": [
          {
            "type": "command",
            "command": "$HOME/.local/bin/graphify hook-guard search"
          }
        ]
      },
      {
        "matcher": "Read|Glob",
        "hooks": [
          {
            "type": "command",
            "command": "$HOME/.local/bin/graphify hook-guard read"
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
            "command": "(jq -r '.tool_response.filePath // .tool_input.file_path' | grep -E '\\.py$' && make format) || true",
            "statusMessage": "Formatando código com Ruff..."
          }
        ]
      },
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

> ⚠️ **Substituição Obrigatória**: Substitua `/Users/<SEU_USER>/` pelo caminho real do seu usuário. Para encontrar o path correto do graphify: `which graphify`.

##### 6.1.1 Catálogo de Eventos e Tipos de Hook

O blueprint usa só `PreToolUse`/`PostToolUse`, mas o Claude Code expõe 34 eventos e 5 tipos de handler (`type`: `command`, `http`, `mcp_tool`, `prompt`, `agent`) (fonte: https://code.claude.com/docs/en/hooks, acesso em 2026-12-07). Os mais úteis num harness:

| Evento | Uso típico no harness |
| :--- | :--- |
| `SessionStart` / `SessionEnd` | Carregar contexto e modos (`token_economy_runtime.py`); checkpoint ao encerrar (`session_summary.py`) |
| `UserPromptSubmit` | Injetar contexto ou bloquear prompt |
| `PreToolUse` / `PermissionRequest` | Bloquear ou decidir permissão antes da ferramenta |
| `PostToolUse` / `PostToolUseFailure` | Lint/format, `graphify_sync.py mark`; reagir a falhas |
| `SubagentStart` / `SubagentStop` | Propagar modos ao subagente; validar o handoff |
| `PreCompact` / `PostCompact` | Checkpoint antes da compactação (`pre_compact.py`) |
| `Stop` | Flush do grafo, notificação de fim de turno |
| `InstructionsLoaded` / `ConfigChange` | Auditar quais `CLAUDE.md`/regras e configurações foram carregadas ou alteradas |
| `WorktreeCreate` / `WorktreeRemove` | Substituir a criação/remoção padrão de worktrees |

---

##### Scripts de Governança do Harness (`.claude/`)

Além do `settings.json`, o diretório `.claude/` contém scripts Bash que são invocados pelos hooks acima. Eles devem ser criados na raiz de `.claude/` e ter permissão de execução (`chmod +x`):

**`.claude/protect-secrets.sh`** — Bloqueia leitura de arquivos sensíveis pelas ferramentas de arquivo:

> ⚠️ **Contrato de bloqueio (PreToolUse):** use `exit 2` com motivo no stderr, ou JSON `{"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": "..."}}`. `{"continue": false}` **não** bloqueia a ferramenta: encerra o agente inteiro (fonte: https://code.claude.com/docs/en/hooks, acesso 2026-12). O matcher cobre `Read`, `Write`, `Edit`, `MultiEdit`, `NotebookEdit`, `Grep`, `Glob` (caminho ou padrão) e `Bash` (comando, ex.: `cat .env`). Sem `jq`, ou com entrada que não é JSON válido, bloqueia tudo (fail-closed) e exibe o comando de instalação. Combine com `permissions.deny` (ex.: `"Read(./.env*)"`) e o sandbox nativo como segunda camada.

```bash
#!/bin/bash
# Fonte canônica: templates/harness/protect-secrets.sh (guia-construcao-harness.md §6.1) — instalado em .claude/ pelo /setup
# Fail-closed: sem jq, com entrada vazia ou com entrada que o jq não consegue parsear, o hook bloqueia.
# Campos de caminho: file_path, filePath, path, notebook_path, glob e pattern do Glob. Campos de comando/conteúdo: command e pattern do Grep.
# Limites conhecidos (denylist, não sandbox; o sandbox ai-jail cobre os casos abaixo):
#   - truques de expansão de shell não são detectados: .e""nv, .e\nv, .[e]nv, .en?, {.env,x}
#   - .env e id_rsa/ed25519/ecdsa/dsa bloqueiam por substring (superconjunto do hook anterior): .envs/, .env2, myid_rsa e
#     também src/.environment e foo.envoy (falso-positivo aceito). Em comando, jq .env e {{.Config.Env}} também bloqueiam.
#   - exceções de código, só no command e no pattern do Grep (nunca em caminhos): process.env e import.meta.env
#     (sozinhos, .UPPER_CASE ou [...]), os.environ e Rails.env. Em comando, process.env.LOCAL também passa.
#   - .env.example|sample|template e id_*.pub só são liberados quando o nome termina ali
#     (cat .env.example*, .env.example/x e id_rsa$IFS.pub bloqueiam).
#   - .key só bloqueia em campo de caminho ou em token de comando com barra (cat ~/certs/server.key); "cat server.key" sem barra passa.
#   - o campo pattern do Grep é regex de conteúdo, então buscar o texto ".env" também bloqueia (falso-positivo aceito)
if ! command -v jq >/dev/null 2>&1; then
  echo "jq não encontrado: o protect-secrets precisa dele para ler a entrada do hook. Instale com: brew install jq (macOS) ou apt-get install jq (Linux)." >&2
  exit 2
fi

input=$(cat)
# Entrada vazia ou só com espaços: nada para inspecionar, então bloqueia (fail-closed).
if [ -z "$(printf '%s' "$input" | tr -d '[:space:]')" ]; then
  echo "Entrada vazia no hook: bloqueando por segurança (fail-closed)." >&2
  exit 2
fi

falha_json() {
  echo "Entrada do hook não é JSON válido: bloqueando por segurança (fail-closed)." >&2
  exit 2
}

# Campos de caminho (inclui o pattern do Glob, que é padrão de arquivo).
caminhos=$(printf '%s' "$input" | jq -r '[.tool_input.file_path, .tool_input.filePath, .tool_input.path, .tool_input.notebook_path, .tool_input.glob, (if .tool_name == "Glob" then .tool_input.pattern else null end)] | map(select(. != null)) | join("\n")' 2>/dev/null) || falha_json
# Campos de comando/conteúdo (command e o pattern do Grep).
comando=$(printf '%s' "$input" | jq -r '[.tool_input.command, (if .tool_name == "Glob" then null else .tool_input.pattern end)] | map(select(. != null)) | join("\n")' 2>/dev/null) || falha_json

# T: fim de token (espaço, aspas, operador/separador de shell, '/', '*', crase) ou fim de linha.
T="[[:space:]\"';|&()<>\`/*]"
# TOKEN: caractere de token de comando; '/' fica dentro do token (cat ~/certs/server.key é um token só).
TOKEN="[^[:space:]\"';|&()<>\`]"
# FIM: fim de nome para as liberações; sem '*', '?', '[', '/', '$' e '{', senão .env.example*, .env.example/x
# ou id_rsa$IFS.pub seriam liberados e expandiriam para o arquivo real.
FIM="[[:space:]\"';|&()<>\`]"

# Exceções de código, só para command/pattern do Grep e sobre o texto original (antes do lowercase).
excecoes_de_codigo() {
  printf '%s\n' "$1" \
    | sed -E 's/(^|[^[:alnum:]_.-])(process|import\.meta)\.env\.[A-Z_][A-Z0-9_]*/\1/g' \
    | sed -E 's#(^|[^[:alnum:]_.-])(process|import\.meta)\.env(\[|'"$T"'|$)#\1\3#g' \
    | sed -E 's/(^|[^[:alnum:]_.-])(os\.environ|Rails\.env)([^[:alnum:]_]|$)/\1\3/g'
}

# Põe em minúsculas (APFS/NTFS são case-insensitive) e libera .env.example|sample|template e id_*.pub só quando o nome termina ali.
normaliza() {
  printf '%s\n' "$1" \
    | tr '[:upper:]' '[:lower:]' \
    | sed -E "s#\.env\.(example|sample|template)(${FIM}|\$)#\\2#g" \
    | sed -E "s#id_(rsa|ed25519|ecdsa|dsa)[[:alnum:]_.-]*\.pub(${FIM}|\$)#\\2#g"
}

bloqueia() { printf '%s\n' "$1" | grep -qiE "$2"; }

# .env por substring, como o hook anterior (.envs/, .env2, prod.env.local, .envrc). envelope passa (sem ponto).
ENV_ARQUIVO='\.env'
# Chaves privadas por substring (os .pub já saíram em normaliza): id_rsa, myid_rsa, id_rsa.old, id_ed25519_github.
CHAVE_PRIVADA='id_(rsa|ed25519|ecdsa|dsa)'
# Certificados (server.pem, x.p12, x.pfx) em qualquer campo.
CERTIFICADO='\.(pem|p12|pfx)'
# .key em campo de caminho (certs/x.key). Em comando, só com barra no mesmo token (cat ~/certs/server.key).
CHAVE_CAMINHO='\.key([^[:alnum:]]|$)'
CHAVE_EM_TOKEN="/${TOKEN}*\.key([^[:alnum:]]|\$)"
# Credenciais de registro de pacotes.
REGISTRO='(^|[^[:alnum:].])\.(npmrc|netrc)([^[:alnum:]]|$)'
# Diretório secrets/ (mysecrets/ continua livre).
DIR_SECRETS='(^|[^[:alnum:]])secrets/'

caminhos=$(normaliza "$caminhos")
comando=$(normaliza "$(excecoes_de_codigo "$comando")")

bloqueado=""
for padrao in "$ENV_ARQUIVO" "$CHAVE_PRIVADA" "$CERTIFICADO" "$REGISTRO" "$DIR_SECRETS"; do
  bloqueia "$caminhos" "$padrao" && bloqueado=1
  bloqueia "$comando" "$padrao" && bloqueado=1
done
bloqueia "$caminhos" "$CHAVE_CAMINHO" && bloqueado=1
bloqueia "$comando" "$CHAVE_EM_TOKEN" && bloqueado=1

if [ -n "$bloqueado" ]; then
  echo "Acesso bloqueado em arquivos confidenciais (.env, secrets, chaves)." >&2
  exit 2  # exit 2 bloqueia só a ferramenta; {"continue": false} encerraria o Claude inteiro
fi

exit 0
```

**`.claude/verify-semver.sh`** — Garante que a versão SemVer seja atualizada antes de pushes ou merges na branch `main` / `develop` (suporta Python `pyproject.toml` e Node `package.json`, evitando falsos positivos):

```bash
#!/bin/bash
# verify-semver.sh
# Garante de forma automatizada que a versão SemVer seja atualizada antes de realizar merges ou pushes na branch main / develop

INPUT_DATA=""
if [ ! -t 0 ]; then
    INPUT_DATA=$(cat 2>/dev/null)
fi

COMMAND=""
if command -v jq >/dev/null 2>&1; then
    COMMAND=$(echo "$INPUT_DATA" | jq -r '.tool_input.command // empty' 2>/dev/null)
fi
if [ -z "$COMMAND" ] && [ -n "$INPUT_DATA" ]; then
    COMMAND=$(echo "$INPUT_DATA" | grep -oE '"command"[[:space:]]*:[[:space:]]*"[^"]+"' 2>/dev/null | head -n 1 | cut -d'"' -f4)
fi

if [ -z "$COMMAND" ]; then
    exit 0
fi

# Só push e merge promovem código: qualquer outro comando Bash sai aqui, sem custo de git
if ! echo "$COMMAND" | grep -qE "git[[:space:]]+(push|merge)"; then
    exit 0
fi

# Verifica se estamos dentro de um repositório git válido
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    exit 0
fi

CURRENT_BRANCH=$(git branch --show-current 2>/dev/null)
ROOT_DIR=$(git rev-parse --show-toplevel 2>/dev/null || pwd)

# Determina se a operação é uma promoção para a branch main / develop
IS_PUSH_PROTECTED=false
IS_MERGE_INTO_PROTECTED=false
TARGET_MERGE_REF=""

# 1. Checa comandos de push
if echo "$COMMAND" | grep -qE "git push.*(\bmain\b|\bdevelop\b|HEAD:main|HEAD:develop)"; then
    IS_PUSH_PROTECTED=true
elif [ "$CURRENT_BRANCH" = "main" ] || [ "$CURRENT_BRANCH" = "develop" ]; then
    if echo "$COMMAND" | grep -qE "git push\b" && ! echo "$COMMAND" | grep -qE "git push.*(origin|upstream)[[:space:]]+(dev|feature|feat|fix|hotfix|chore|docs)"; then
        IS_PUSH_PROTECTED=true
    fi
fi

# 2. Checa comandos de merge quando estamos na branch protegida (main / develop)
if [ "$CURRENT_BRANCH" = "main" ] || [ "$CURRENT_BRANCH" = "develop" ]; then
    if echo "$COMMAND" | grep -qE "git merge\b" && ! echo "$COMMAND" | grep -qE "git merge[[:space:]]+(--abort|--continue|origin/main|origin/develop)"; then
        IS_MERGE_INTO_PROTECTED=true
        # Extrai o nome da branch/ref que está sendo mergeada
        TARGET_MERGE_REF=$(echo "$COMMAND" | grep -oE "git merge[[:space:]]+(\S+)" | awk '{print $3}')
    fi
fi

if [ "$IS_PUSH_PROTECTED" = true ] || [ "$IS_MERGE_INTO_PROTECTED" = true ]; then
    BASE_REF="origin/main"
    if ! git rev-parse --verify "$BASE_REF" >/dev/null 2>&1; then
        BASE_REF="origin/develop"
        if ! git rev-parse --verify "$BASE_REF" >/dev/null 2>&1; then
            BASE_REF="main"
        fi
    fi

    # Se estamos fazendo merge em main/develop, verificamos a versão da branch que está sendo mergeada
    REF_TO_CHECK="HEAD"
    if [ "$IS_MERGE_INTO_PROTECTED" = true ] && [ -n "$TARGET_MERGE_REF" ]; then
        if git rev-parse --verify "$TARGET_MERGE_REF" >/dev/null 2>&1; then
            REF_TO_CHECK="$TARGET_MERGE_REF"
        fi
    fi

    # Verifica se há commits novos entre BASE_REF e a ref sendo promovida
    COMMITS_AHEAD=$(git rev-list --count "${BASE_REF}..${REF_TO_CHECK}" 2>/dev/null || echo "0")
    if [ "$COMMITS_AHEAD" -eq 0 ] && git diff --quiet "${BASE_REF}" "${REF_TO_CHECK}" 2>/dev/null; then
        # Sem mudanças ou sem commits à frente, permite
        exit 0
    fi

    # Coleta manifestos candidatos (raiz e subpastas comuns / monorepos)
    MANIFEST_CANDIDATES=("pyproject.toml" "package.json" "VERSION" "Cargo.toml" "backend/pyproject.toml" "frontend/package.json" "api/pyproject.toml" "web/package.json" "app/pyproject.toml")

    # Inclui manifestos rastreados pelo git em subdiretórios
    for extra_manifest in $(git ls-files "*pyproject.toml" "*package.json" "*Cargo.toml" 2>/dev/null | grep -vE "^(\.venv|venv|node_modules|vendor)/" | head -n 10); do
        [ -n "$extra_manifest" ] && MANIFEST_CANDIDATES+=("$extra_manifest")
    done

    for REL_MANIFEST in "${MANIFEST_CANDIDATES[@]}"; do
        [ ! -f "$ROOT_DIR/$REL_MANIFEST" ] && continue

        VERSION_LOCAL=""
        VERSION_BASE=""

        case "$REL_MANIFEST" in
            *pyproject.toml|*Cargo.toml)
                VERSION_LOCAL=$(git show "${REF_TO_CHECK}:${REL_MANIFEST}" 2>/dev/null | grep -E "^\s*version =" | head -n 1 | cut -d'"' -f2)
                [ -z "$VERSION_LOCAL" ] && VERSION_LOCAL=$(git show "${REF_TO_CHECK}:${REL_MANIFEST}" 2>/dev/null | grep -E "^\s*version =" | head -n 1 | cut -d"'" -f2)
                [ -z "$VERSION_LOCAL" ] && VERSION_LOCAL=$(grep -E "^\s*version =" "$ROOT_DIR/$REL_MANIFEST" 2>/dev/null | head -n 1 | cut -d'"' -f2)
                [ -z "$VERSION_LOCAL" ] && VERSION_LOCAL=$(grep -E "^\s*version =" "$ROOT_DIR/$REL_MANIFEST" 2>/dev/null | head -n 1 | cut -d"'" -f2)

                VERSION_BASE=$(git show "${BASE_REF}:${REL_MANIFEST}" 2>/dev/null | grep -E "^\s*version =" | head -n 1 | cut -d'"' -f2)
                [ -z "$VERSION_BASE" ] && VERSION_BASE=$(git show "${BASE_REF}:${REL_MANIFEST}" 2>/dev/null | grep -E "^\s*version =" | head -n 1 | cut -d"'" -f2)
                ;;
            *package.json)
                if command -v jq >/dev/null 2>&1; then
                    VERSION_LOCAL=$(git show "${REF_TO_CHECK}:${REL_MANIFEST}" 2>/dev/null | jq -r '.version // empty' 2>/dev/null)
                    [ -z "$VERSION_LOCAL" ] || [ "$VERSION_LOCAL" = "null" ] && VERSION_LOCAL=$(jq -r '.version // empty' "$ROOT_DIR/$REL_MANIFEST" 2>/dev/null)
                    VERSION_BASE=$(git show "${BASE_REF}:${REL_MANIFEST}" 2>/dev/null | jq -r '.version // empty' 2>/dev/null)
                fi
                if [ -z "$VERSION_LOCAL" ] || [ "$VERSION_LOCAL" = "null" ]; then
                    VERSION_LOCAL=$(git show "${REF_TO_CHECK}:${REL_MANIFEST}" 2>/dev/null | grep -E '"version"' | head -n 1 | cut -d'"' -f4)
                    [ -z "$VERSION_LOCAL" ] && VERSION_LOCAL=$(grep -E '"version"' "$ROOT_DIR/$REL_MANIFEST" 2>/dev/null | head -n 1 | cut -d'"' -f4)
                    VERSION_BASE=$(git show "${BASE_REF}:${REL_MANIFEST}" 2>/dev/null | grep -E '"version"' | head -n 1 | cut -d'"' -f4)
                fi
                ;;
            *VERSION)
                VERSION_LOCAL=$(git show "${REF_TO_CHECK}:${REL_MANIFEST}" 2>/dev/null | head -n 1 | tr -d '[:space:]')
                [ -z "$VERSION_LOCAL" ] && VERSION_LOCAL=$(head -n 1 "$ROOT_DIR/$REL_MANIFEST" 2>/dev/null | tr -d '[:space:]')

                VERSION_BASE=$(git show "${BASE_REF}:${REL_MANIFEST}" 2>/dev/null | head -n 1 | tr -d '[:space:]')
                ;;
        esac

        if [ -n "$VERSION_LOCAL" ] && [ -n "$VERSION_BASE" ] && [ "$VERSION_BASE" != "null" ] && [ "$VERSION_LOCAL" = "$VERSION_BASE" ]; then
            MSG="⚠️ [BLOQUEIO DE SEGURANÇA SEMVER]\n\nA versão ($VERSION_LOCAL) em ${REL_MANIFEST} na branch '${REF_TO_CHECK}' é idêntica à versão existente na branch base '${BASE_REF}' ($VERSION_BASE)!\n\nDetectamos $COMMITS_AHEAD novo(s) commit(s) sendo integrados.\nAntes de fazer merge ou push na branch protegida, você DEVE atualizar a versão SemVer (Patch, Minor ou Major) em ${REL_MANIFEST}."
            printf '%b\n' "$MSG" >&2
            exit 2  # bloqueia a ferramenta (git push/merge); stderr vai para o Claude
        fi
    done
fi

exit 0
```

**`.claude/verify-docs.sh`** — Bloqueia merge/PR sem atualização de documentação quando há mudanças em `src/`:

```bash
#!/bin/bash
COMMAND=$(jq -r '.tool_input.command' 2>/dev/null)

if echo "$COMMAND" | grep -qE "git merge|git push.*main|git push.*develop|gh pr create"; then
    CURRENT_BRANCH=$(git branch --show-current)
    if [ "$CURRENT_BRANCH" != "main" ]; then
        BASE_COMMIT=$(git merge-base main HEAD 2>/dev/null)
        MODIFIED_FILES=$(git diff --name-only "$BASE_COMMIT"...HEAD 2>/dev/null)
        LOCAL_MODIFIED=$(git status --porcelain | awk '{print $2}')
        ALL_FILES=$(echo -e "${MODIFIED_FILES}\n${LOCAL_MODIFIED}" | sort -u)

        HAS_CODE_CHANGES=false
        HAS_DOCS_CHANGES=false
        echo "$ALL_FILES" | grep -qE "^src/" && HAS_CODE_CHANGES=true
        echo "$ALL_FILES" | grep -qE "^docs/|^\.claude/memory/|\.md$" && HAS_DOCS_CHANGES=true

        if [ "$HAS_CODE_CHANGES" = true ] && [ "$HAS_DOCS_CHANGES" = false ]; then
            MSG="⚠️ [BLOQUEIO DE DOCUMENTAÇÃO] Alterações em src/ detectadas sem atualização de docs/. Atualize a documentação antes do merge."
            echo "$MSG" >&2
            exit 2
        fi
    fi
fi

exit 0
```

---

#### 6.2 Blueprint 2: Instrução Única do Repositório (`AGENTS.md` + `CLAUDE.md` stub)

> ⚠️ **Fonte Única**: as regras do projeto (DDD, Vertical Slice, Graphify, idioma, Alembic, comandos `make *`, skills e agentes locais, memória, Conventional Commits e ADRs) vivem **somente** no `AGENTS.md`. O `CLAUDE.md` é um stub com `@AGENTS.md` e o Gemini CLI lê o `AGENTS.md` por `context.fileName` (§6.2.1). Não mantenha texto paralelo.

##### Template Mínimo de `AGENTS.md`

```markdown
# AGENTS.md — Diretrizes do Projeto

## Comandos
- **Backend**: `cd backend && uvicorn main:app --reload --port 8000`
- **Testes do backend**: `cd backend && pytest -v`
- **Frontend**: `cd frontend && npm start`
- **Testes do frontend**: `cd frontend && npm test -- --watch=false --browsers=ChromeHeadless`
- **Typecheck do frontend**: `cd frontend && npx tsc --noEmit`
- **Sincronização multi-repo**: `./sync-repos.sh`

## Arquitetura: Monorepo / Multi-Módulo
- `backend/app/api/v1/endpoints/` — Rotas REST (auth, billing, inventory, logs)
- `backend/app/crud/` — Operações de persistência e repositórios
- `backend/app/models/` — Schemas e modelos de dados
- `backend/app/services/` — Regras de negócio (auth, notification, audit, export)
- `frontend/src/app/pages/` — Telas e fluxos
- `frontend/src/app/components/` — Componentes de UI reutilizáveis

## Política de Idioma
- **Documentação** (`docs/`): Português BR (pt-BR)
- **Código e commits**: English (EN-US), formato Conventional Commits

## Banco de Dados e Persistência
- Obrigatório o uso de consultas parametrizadas / ORM seguro
- Prevenção rigorosa de SQL Injection

## graphify (Knowledge Graph — Obrigatório)
- **OBRIGATÓRIO**: rode `graphify query "<pergunta>"` ANTES de qualquer `Grep` ou `Glob`
- Sincronização do grafo: automática via o hook `graphify_sync.py` (marca no `PostToolUse`, consolida em background no `Stop`); não rode `graphify update .`/`extract` à mão em repositórios grandes.
```

##### Stub de `CLAUDE.md`

```markdown
<!-- ai-guides: as instruções do projeto vivem em AGENTS.md (fonte única para todos os agentes).
     Este arquivo só importa o AGENTS.md para o Claude Code; acrescente abaixo apenas o que for exclusivo do Claude. -->
@AGENTS.md
```

---

#### 6.2.1 Blueprint Gemini `settings.json` (`.gemini/settings.json`)

O Gemini CLI utiliza seu próprio arquivo de configuração com nomenclatura diferente dos hooks Claude (`BeforeTool`/`AfterTool` em vez de `PreToolUse`/`PostToolUse`) e inclui a configuração dos **servidores MCP**. A chave `context.fileName` faz o Gemini CLI carregar o `AGENTS.md` (instrução única) e, quando existir, o `GEMINI.md` (global pessoal, fora do repositório). Ela exige Gemini CLI com settings no formato aninhado (estável desde 10/09/2025; versões a partir de 17/09/2025 migram o formato v1 sozinhas); com `contextFileName` (v1) no arquivo, o `doctor.py` avisa:

```json
{
  "context": {
    "fileName": ["AGENTS.md", "GEMINI.md"]
  },
  "general": {
    "enableNotifications": true,
    "plan": {
      "directory": "docs/ai/plans"
    }
  },
  "experimental": {
    "worktrees": true,
    "modelSteering": true,
    "contextManagement": true,
    "generalistProfile": true,
    "autoMemory": true
  },
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp@latest"]
    }
  },
  "hooks": {
    "BeforeTool": [
      {
        "matcher": "read_file|list_directory|search_file_content|grep_search|run_shell_command",
        "hooks": [
          {
            "type": "command",
            "command": "graphify hook-guard gemini"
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
            "command": "ROOT=\"${GEMINI_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}\"; python3 \"$ROOT/hooks/graphify_sync.py\" mark --auto-flush-debounce 15",
            "statusMessage": "Marcando arquivo modificado para sincronização assíncrona do Graphify..."
          }
        ]
      }
    ]
  }
}
```

> A ferramenta de edição do Gemini CLI se chama `replace` (não `edit_file`), por isso o matcher é `write_file|replace` (fonte: https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/file-system.md, acesso em 2026-12-07). As chaves `general.plan.directory` (diretório, sem glob) e `experimental.worktrees`/`modelSteering`/`contextManagement`/`generalistProfile`/`autoMemory` (todas `false` por padrão e exigem restart) constam da referência oficial: https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md (acesso em 2026-12-07); as `experimental.*` podem mudar entre versões.

---

#### 6.3 Blueprint 3: Fixtures de Testes Backend (`backend/tests/conftest.py`)

Fixture para isolamento de testes de rotas backend com mocks de banco de dados e cliente de teste:

```python
import os
import pytest
from unittest.mock import MagicMock
from fastapi.testclient import TestClient

# Configurar ambiente de teste
os.environ["DEV_MODE"] = "True"
os.environ["SECRET_KEY"] = "test-secret-key-12345"

from main import app
from app.core.deps import get_db, get_current_active_user
from app.models.auth import TokenData


@pytest.fixture
def mock_db():
    """Mock de conexão e cursor/sessão de banco para testes unitários/integração."""
    conn = MagicMock()
    cursor = MagicMock()
    conn.cursor.return_value = cursor
    return conn


@pytest.fixture
def client(mock_db):
    """Cliente HTTP com override de get_db e cleanup obrigatório via try/finally."""
    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_current_active_user] = lambda: TokenData(username="servidor.teste", is_admin=False)
    try:
        with TestClient(app) as c:
            yield c
    finally:
        app.dependency_overrides.clear()  # Limpeza obrigatória entre testes
```

---

#### 6.5 Blueprint 5: Git Pre-Commit Hook e Scripts de Sincronização de Memória

> 💡 **Nota de Referência**: Para o guia completo de gestão de variáveis de ambiente, segredos e blindagem, consulte o [Guia de Segurança Defensiva Zero-Trust](../architecture/guia-seguranca-defensiva-zero-trust.md).

O hook real instalado via `make setup-gemini-hook` em `.git/hooks/pre-commit` é deliberadamente simples — delega toda a lógica de sincronização para os scripts especializados:

```bash
#!/bin/bash
# Sync OpenClaude memory before commit
./.claude/sync-claude-memory.sh pull
```

A sincronização real é feita pelos dois scripts abaixo, que copiam só os `.md` (sem `rsync`, para rodar também no Git Bash do Windows) para mover memórias entre o repositório local e os diretórios globais dos assistentes.

##### `.gemini/sync-memory.sh` — Sincronização da Memória do Gemini CLI

```bash
#!/bin/bash

PROJECT_ROOT=$(git rev-parse --show-toplevel)
PROJECT_BASENAME=$(basename "$PROJECT_ROOT")

# O Gemini armazena memória em ~/.gemini/tmp/<nome-do-projeto>/memory/
CONFIG_HOME="$HOME/.gemini"
GLOBAL_MEM_PATH="$CONFIG_HOME/tmp/$PROJECT_BASENAME/memory/"
LOCAL_MEM_PATH="$PROJECT_ROOT/.gemini/memory/"

# copia os .md de $1 para $2 mantendo as subpastas; sem rsync, que o Git Bash (Windows) não tem
copia_md() {
  [ -d "$1" ] || return 0
  (cd "$1" && find . -type f -name '*.md') | while IFS= read -r f; do
    mkdir -p "$2/$(dirname "$f")" && cp "$1/$f" "$2/$f"
  done
}

if [ "$1" == "pull" ]; then
  echo "Pulling memory from system Gemini to local..."
  mkdir -p "$LOCAL_MEM_PATH"
  if [ -d "$GLOBAL_MEM_PATH" ]; then
    copia_md "$GLOBAL_MEM_PATH" "$LOCAL_MEM_PATH"
    git add "$LOCAL_MEM_PATH"  # Auto-staging para o commit
    echo "Memory pulled successfully."
  else
    echo "Error: Run 'make push-memory' first to initialize."; exit 1
  fi
elif [ "$1" == "push" ]; then
  echo "Pushing memory from local to system Gemini..."
  mkdir -p "$GLOBAL_MEM_PATH"
  copia_md "$LOCAL_MEM_PATH" "$GLOBAL_MEM_PATH"
  echo "Memory pushed successfully."
else
  echo "Usage: ./.gemini/sync-memory.sh [pull|push]"
  exit 1
fi
```

##### `.claude/sync-claude-memory.sh` — Sincronização da Memória do OpenClaude

```bash
#!/bin/bash

PROJECT_ROOT=$(git rev-parse --show-toplevel)
# OpenClaude sanitiza o path: substitui caracteres especiais por hífen
SANITIZED_PATH=$(echo "$PROJECT_ROOT" | sed 's/[^a-zA-Z0-9]/-/g')

# Resolve diretório home do OpenClaude (~/.openclaude com fallback para ~/.claude)
CONFIG_HOME="$HOME/.openclaude"
if [ ! -d "$CONFIG_HOME" ] && [ -d "$HOME/.claude" ]; then
  CONFIG_HOME="$HOME/.claude"
fi

GLOBAL_MEM_PATH="$CONFIG_HOME/projects/$SANITIZED_PATH/memory/"
LOCAL_MEM_PATH="$PROJECT_ROOT/.claude/memory/"

# copia os .md de $1 para $2 mantendo as subpastas; sem rsync, que o Git Bash (Windows) não tem
copia_md() {
  [ -d "$1" ] || return 0
  (cd "$1" && find . -type f -name '*.md') | while IFS= read -r f; do
    mkdir -p "$2/$(dirname "$f")" && cp "$1/$f" "$2/$f"
  done
}

if [ "$1" == "pull" ]; then
  echo "Pulling memory from global OpenClaude to local..."
  mkdir -p "$LOCAL_MEM_PATH"
  copia_md "$GLOBAL_MEM_PATH" "$LOCAL_MEM_PATH"
  git add "$LOCAL_MEM_PATH"  # Auto-staging para o commit
  echo "Memory pulled successfully."
elif [ "$1" == "push" ]; then
  echo "Pushing memory from local to global OpenClaude..."
  mkdir -p "$GLOBAL_MEM_PATH"
  copia_md "$LOCAL_MEM_PATH" "$GLOBAL_MEM_PATH"
  echo "Memory pushed successfully."
else
  echo "Usage: ./.claude/sync-claude-memory.sh [pull|push]"
  exit 1
fi
```

> 💡 **Fluxo completo**: `git commit` → hook `.git/hooks/pre-commit` → `.claude/sync-claude-memory.sh pull` → cópia dos `.md` da memória global para local → `git add .claude/memory/` → commit com código + memórias sincronizadas.

---

#### 6.6 Blueprint 6: Sandbox e Filtros (`.ai-jail` e `.graphifyignore`)

> 💡 **Nota de Referência**: Para a especificação completa da sandbox de segurança, limites de acesso a arquivos e permissões do agente, consulte o [Guia de AI Jail e Sandbox Setup](guia-ai-jail-sandbox.md).

Configuração pronta dos arquivos de restrição de sandbox e exclusão de indexação do grafo de conhecimento.

##### 1. `.ai-jail` (Isolamento de Diretórios Sensíveis)

O `.ai-jail` usa formato **TOML** (não INI) e define quais diretórios o agente pode ler/escrever (`rw_maps`) e quais são somente leitura (`ro_maps`):

```toml
# ai-jail sandbox configuration
# https://github.com/akitaonrails/ai-jail
# Regenerar com: ai-jail --clean --init

command = ["openclaude"]
# ~/.claude.json e ~/.openclaude.json ficam fora de propósito: guardam config de MCP/trust, e gravá-los
# permitiria registrar um MCP que roda fora do sandbox. O estado dessas sessões é efêmero dentro do jail.
rw_maps = [
    "~/.claude/projects",
    "~/.claude/todos",
    "~/.claude/shell-snapshots",
    "~/.claude/statsig",
    "~/.claude/session-env",
    "~/.claude/file-history",
    "~/.claude/plans",
    "~/.claude/tasks",
    "~/.claude/history.jsonl",
    "~/.openclaude/projects",
    "~/.openclaude/todos",
    "~/.openclaude/shell-snapshots",
    "~/.openclaude/statsig",
    "~/.openclaude/session-env",
    "~/.openclaude/file-history",
    "~/.openclaude/plans",
    "~/.openclaude/tasks",
    "~/.openclaude/history.jsonl",
    "~/.gemini/tmp",
    "~/.gemini/history",
    "~/.gemini/projects",
    "~/.gemini/tasks",
    "~/.cache",
    "~/.local/state/ai-guides",
]
ro_maps = ["~/.gitconfig"]
```

> 💡 O `command` define qual CLI é isolado. Para usar Gemini, substitua por `["gemini"]`. Instalar via `make jail-setup` e rodar via `make jail-openclaude` ou `make jail-gemini`.

##### 2. `.graphifyignore` (Exclusão de Indexação do Graphify)

```gitignore
# Artefatos e Metadados de IA / Agentes (Padrão docs/ai/)
docs/ai/
.agents/
.claude/
.gemini/
.superpowers/

# Ambientes Virtuais e Dependências
.venv/
venv/
node_modules/

# Artefatos de Build, Caches e Bytecode
__pycache__/
*.pyc
.pytest_cache/
.ruff_cache/
dist/
build/
*.egg-info/
graphify-out/
**/__init__.py

# Relatórios de Cobertura de Testes
.coverage
coverage/
htmlcov/

# Controle de Versão e Worktrees
.git/
.worktrees/
```

> ⚠️ **Diferença crítica do blueprint anterior**: Os diretórios `.agents/`, `.claude/`, `.gemini/` e `.superpowers/` devem ser explicitamente ignorados para que o grafo indexe apenas código de produção (o OpenClaude consome diretamente a pasta `.claude/` do repositório, não devendo ser criada nenhuma pasta `.openclaude` no repositório). O arquivo usa sintaxe `gitignore`, não INI.

---

### 🛠️ 7. Playbook do Desenvolvedor, Matriz de Maturidade e Checklist

Esta seção consolida o guia prático operacional para novos desenvolvedores e agentes de IA, apresentando o playbook de extensibilidade, a matriz de maturidade em 3 níveis e a checklist de auditoria para certificação de Harness Nível 3.

---

#### 7.1 Playbook Operacional para Desenvolvedores e Agentes

##### 1. Como Criar e Estruturar Novas Skills (Single Source of Truth em `.agents/skills/`)

As skills estendem o comportamento do agente com automações e procedimentos padronizados. Para garantir coerência total e evitar duplicação de arquivos entre assistentes:

1. **Regra de Ouro: Criação Compulsória em `.agents/skills/`**:
   - **Toda e qualquer nova skill deve ser criada exclusivamente em `.agents/skills/<nome-da-skill>/`** contendo seu respectivo `SKILL.md`.
   - O diretório `.agents/skills/` é a **única fonte da verdade (Single Source of Truth)** do repositório. Nunca crie cópias literais de pastas de skills em `.claude/skills/` ou `.gemini/skills/`.

2. **Vinculação Obrigatória nos Harnesses via Symlinks**:
   - Para que o Claude Code (`.claude/`) e o Gemini CLI (`.gemini/`) reconheçam a nova skill, crie links simbólicos (`symlinks`) apontando para a pasta canônica em `.agents/skills/`:
   ```bash
   # 1. Criar a pasta e o arquivo da skill na fonte canônica:
   mkdir -p .agents/skills/minha-skill
   touch .agents/skills/minha-skill/SKILL.md

   # 2. Criar os symlinks nos harnesses específicos:
   mkdir -p .claude/skills .gemini/skills
   ln -s "../../.agents/skills/minha-skill" ".claude/skills/minha-skill"
   ln -s "../../.agents/skills/minha-skill" ".gemini/skills/minha-skill"
   ```
   *(Alternativamente, é possível configurar o próprio diretório `.claude/skills` e `.gemini/skills` como um symlink geral apontando para `.agents/skills`: `ln -s ../.agents/skills .claude/skills && ln -s ../.agents/skills .gemini/skills`)*.

3. **Estrutura Obrigatória do Cabeçalho YAML (Frontmatter)**:
   - `name`: Identificador único da skill (kebab-case).
   - `description`: Descrição clara do propósito da skill e dos gatilhos precisos para sua invocação.
   - Opcionais do Claude Code: `when_to_use`, `argument-hint`, `allowed-tools`, `disable-model-invocation` (só via `/nome`), `user-invocable: false` (só o modelo invoca), `context: fork` + `agent` (roda em subagente), `paths` (globs que ativam a skill), `hooks`, `model` e `effort`. As skills seguem o padrão aberto [Agent Skills](https://agentskills.io); fora do Claude Code (claude.ai, Skills API) só valem `name`, `description`, `license`, `compatibility`, `metadata` e `allowed-tools`, e campo extra gera erro no upload (fonte: https://code.claude.com/docs/en/skills, acesso em 2026-12-07). O Claude Code não descobre `.agents/skills/` nativamente; por isso os symlinks acima.

4. **Template Padrão de `SKILL.md`**:

````markdown
---
name: minha-skill
description: Descricao clara da finalidade e gatilhos para invocacao desta skill
---

# Titulo da Skill

## Contexto e Objetivo
Descricao detalhada do objetivo operacional.

## Passos de Execucao
1. Passo 1 de execucao.
2. Passo 2 de execucao.

## Exemplo de Comando ou Output Esperado
```bash
# Exemplo operacional
```
````

4. **Boas Práticas de Implementação**:
   - Mantenha o escopo focado em uma única responsabilidade.
   - Evite premissas implícitas; especifique caminhos de arquivo absolutos ou baseados no diretório raiz do projeto.
   - Teste a invocação da skill usando `/nome-da-skill` na conversa com o agente.

##### 2. Como Atualizar e Consultar Memórias Locais e de Equipe

A memória persistente previne regressões e garante a continuidade do conhecimento.

- **Memórias Privadas (`private`)**:

  - Armazenadas em `~/.claude/projects/.../memory/` ou `~/.openclaude/projects/.../memory/` (no diretório home do usuário) ou `.gemini/memory/local/`.
  - Usadas para preferências de ambiente local, atalhos de ferramentas e configurações pessoais.
  - Não devem ser commitadas no Git.
- **Memórias de Equipe (`team`)**:

  - Armazenadas em `.claude/memory/team/` ou `.gemini/memory/team/` (na raiz do repositório; o OpenClaude reutiliza a pasta `.claude/` no repo sem criar `.openclaude/`).
  - Usadas para regras de banco de dados, convenções de rotas FastAPI, incidentes superados e decisões de arquitetura (ADRs).
  - Devem conter o cabeçalho YAML com `type: team`, `name` e `description`.
  - **Consulta**: O agente lê automaticamente os arquivos `MEMORY.md` e o conteúdo das memórias de equipe na inicialização.
  - **Atualização**: Para registrar um novo aprendizado, crie ou edite um arquivo `.md` na pasta de memórias do time. O Git Pre-Commit Hook fará o auto-staging transparente no próximo commit (`make setup-gemini-hook`).

##### 3. Como Gerenciar Hooks e Interagir com o Harness

- **Visualização de Hooks Ativos**: Verifique o arquivo `.claude/settings.json` para inspecionar os hooks registrados para `PreToolUse` e `PostToolUse`.
- **Inativação Temporária / Bypassing**: Caso precise realizar um commit de emergência sem disparar a suíte completa de hooks, utilize a flag `--no-verify`:

  ```bash
  git commit -m "fix: emergency patch" --no-verify
  ```
- **Interação Fluida**: Lembre-se que o agente executa `make format && make lint` automaticamente a cada edição de código Python. Não solicite formatadores manualmente, pois o Harness faz isso de forma zero-turn.

---

#### 7.2 Matriz de Maturidade do Harness

A matriz a seguir define os 3 Níveis de Maturidade do Harness para cada um dos 7 pilares de engenharia, servindo como modelo de diagnóstico e evolução para o repositório.

| Pilar do Harness                         | Nível 1: Incipiente                                                                      | Nível 2: Intermediário                                                                  | Nível 3: Maduro / Robusto (Target)                                                                                                                        |
| :--------------------------------------- | :---------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Instruções e Convenções** | Ausente ou prompt informal ad-hoc. Sem arquivo de instrução centralizado.               | Arquivo `AGENTS.md` básico sem especificações lógicas de DDD ou política de idioma. | `AGENTS.md` único (importado por `CLAUDE.md`, lido pelo Gemini) com DDD Vertical Slice, políticas rígidas pt-BR/EN-US e standards de infraestrutura.                          |
| **2. Formatação Zero-Turn**      | Manual. Erros de linter exigem múltiplos turnos de correção pelo agente.               | Scripts manuais de`make format` executados periodicamente pelo desenvolvedor.           | Interceptação determinística via Hooks JSON`PreToolUse`/`PostToolUse` rodando `Ruff` silenciosamente a cada edição.                             |
| **3. Navegação com Graphify**    | Varreduras puras via`Grep`/`Glob` consumindo dezenas de milhares de tokens por busca. | `Graphify` instalado, porém utilizado apenas manualmente a pedido do usuário.         | Diretriz mandatória "Graphify Before Grep/Glob" com hook-guard educativo e injeção compulsória em subagentes.                                          |
| **4. Skills Encadeadas**           | Sem skills configuradas ou usando apenas comandos isolados de CLI.                        | Skills de domínio isoladas sem integração metodológica com o ciclo de vida.           | Encadeamento orquestrado: Superpowers (`/brainstorming`, `/writing-plans`) + Matt Pocock (`/grill-me`) + Skills de Domínio (`/create-migration`). |
| **5. Subagentes de Verificação** | Auditorias e revisões executadas dentro do mesmo chat, poluindo o contexto.              | Subagentes criados pontualmente sem padronização de prompts ou isolamento.              | Subagentes especializados (ex:`migration-verifier`) com contexto zerado e saída sintética padronizada.                                                 |
| **6. Memória & Auto-Staging**     | Sem persistência de conhecimento. Reaprendizado constante a cada nova sessão.           | Memórias registradas em arquivos locais sem auto-staging no controle de versão.         | Arquitetura de memória dupla (Privada/Equipe) com auto-staging automático via Git Pre-Commit Hooks (`make setup-gemini-hook`).                         |
| **7. Testes em Memória**          | Testes acoplados a banco de dados físico de dev ou sem suíte de testes automáticos.    | Testes usando SQLite local em arquivo sem isolamento total de fixtures async.             | Fixtures em`conftest.py` usando SQLite `sqlite+aiosqlite:///:memory:`, FastAPI `dependency_overrides` e cleanup em `finally`.                      |

---

#### 7.3 Checklist de Auditoria do Harness para Novos Projetos

Utilize esta checklist para auditar e certificar se um repositório ou novo projeto atingiu o Nível 3 de Maturidade do Harness antes de iniciar o desenvolvimento autônomo.

##### 📋 1. Instrução Única (Pilar 1)

- [ ] `AGENTS.md` na raiz.
- [ ] `CLAUDE.md` contém `@AGENTS.md` e `.gemini/settings.json` tem `AGENTS.md` em `context.fileName`.
- [ ] Especificação explícita da arquitetura (DDD e Vertical Slice) nos arquivos de instrução.
- [ ] Política de idiomas definida: documentação em **pt-BR**, código e commits em **EN-US** (Conventional Commits).

##### 📋 2. Formatação e Linting Zero-Turn (Pilar 2)

- [ ] Arquivo `.claude/settings.json` configurado com hooks `PreToolUse` e `PostToolUse`.
- [ ] Hook de interceptação de arquivos `.py` executando `make format && make lint` (`Ruff`) silenciosamente.
- [ ] Linter configurado e validado sem ruídos no terminal.

##### 📋 3. Navegação Estruturada por Grafo (Pilar 3)

- [ ] Ferramenta `graphify` instalada e funcional na máquina de desenvolvimento.
- [ ] Grafo inicial gerado em `graphify-out/graph.json`.
- [ ] Arquivo `.graphifyignore` configurado omitindo diretórios temporários, testes e relatórios.
- [ ] Hooks `graphify_sync.py mark` (`PostToolUse`) e `flush --background` (`Stop`) configurados; nenhum `graphify update .` síncrono em hook.
- [ ] Diretriz "Graphify Before Grep/Glob" presente nas instruções e pronta para ser injetada em subagentes.

##### 📋 4. Taxonomia e Encadeamento de Skills (Pilar 4)

- [ ] Skills do Framework Superpowers (`superpowers:*`) disponíveis no ambiente.
- [ ] Skill `/grill-me` (Matt Pocock, `mattpocock-skills:*`) disponível para sabatina de especificações.
- [ ] Skills de domínio criadas e versionadas em `.claude/skills/` (`create-migration`, `gen-route-test`, etc.).
- [ ] Fluxo de transição entre `/brainstorming` -> `/grill-me` -> `/writing-plans` testado e validado.

##### 📋 5. Subagentes de Verificação Isolados (Pilar 5)

- [ ] Diretório `.claude/agents/` criado e versionado.
- [ ] Subagente `migration-verifier.md` configurado com regras de DDL defensivas (`has_table`, `has_column`).
- [ ] Prompts dos subagentes configurados com contexto zerado e saída sintética de aprovação/rejeição.

##### 📋 6. Memória Persistente e Git Hooks (Pilar 6)

- [ ] Estrutura de memória de equipe inicializada em `.gemini/memory/team/`.
- [ ] Script de Git Pre-Commit Hook configurado em `.git/hooks/pre-commit` (instalável via `make setup-gemini-hook`).
- [ ] Auto-staging de memórias ativado e validado ao executar um commit no repositório.

##### 📋 7. Infraestrutura de Testes em Memória (Pilar 7)

- [ ] Arquivo `tests/conftest.py` configurado com SQLite assíncrono em memória (`sqlite+aiosqlite:///:memory:`).
- [ ] Fixture `client` utilizando `app.dependency_overrides[get_uow]` para isolamento total das rotas FastAPI.
- [ ] Bloco `try ... finally` garantindo `app.dependency_overrides.clear()` ao término de cada teste.
- [ ] Comando `make test` ou `pytest` executando a suíte de testes com sucesso e tempo total inferior a 5 segundos.
