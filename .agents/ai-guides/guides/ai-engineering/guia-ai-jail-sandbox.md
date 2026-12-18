# Guia de Configuração e Uso do ai-jail (Sandbox para Agentes de IA)

**Versão**: 1.2.1 (2026-12-07) — `~/.nvm` movido de `rw_maps` para `ro_maps` (executáveis do Node não podem ser graváveis); lista `rw_maps` do bloco principal alinhada ao conjunto de subpastas de estado de Claude/OpenClaude/Gemini. 1.2.0 (2026-12-07) — SEC-03 da revisão do PR #41: `rw_maps` deixa de montar `~/.claude`, `~/.openclaude`, `~/.gemini` e `~/.local` inteiros e passa a listar só subpastas de estado; `settings.json` e `hooks/` ficam fora. 1.1.1 (2026-10-14) — JAIL-05 verifica a referência no `AGENTS.md` (instrução única). 1.1.0 (2026-09-18) — Heurísticas Executáveis (slug `ai-jail-sandbox`); `.ai-jail` com fonte canônica em `templates/ai-jail.toml`

> **Objetivo:** Este guia fornece orientações passo a passo e configurações avançadas para isolar agentes de IA (`OpenClaude`, `Gemini CLI`, `Claude Code`, `Codex`) usando o **ai-jail**. O sandbox restringe a visibilidade do agente exclusivamente ao diretório do projeto, protegendo arquivos pessoais, chaves SSH, credenciais da nuvem e dados do sistema operacional contra acessos não autorizados.

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo `/setup` e por `skills/setup/scripts/verify_setup.py`. `when`/`verify` são shell (cwd = raiz do projeto, `AI_GUIDES_RUNTIME` aponta para `.agents/ai-guides`). `do` é shell ou começa com `agent:`.

```yaml heuristics
guide: ai-jail-sandbox
version: 2
requires: []
heuristics:
  - id: JAIL-01
    title: ai-jail instalado (brew tap no macOS ou cargo)
    when: "! command -v ai-jail >/dev/null 2>&1"
    do: |
      if command -v brew >/dev/null 2>&1; then brew tap akitaonrails/tap && brew trust --formula akitaonrails/tap/ai-jail && brew install ai-jail
      elif command -v cargo >/dev/null 2>&1; then cargo install --locked ai-jail
      else echo "instale o ai-jail via brew (macOS) ou cargo (Linux/WSL2) — ver seção 2 do guia"; exit 1; fi
    verify: "command -v ai-jail >/dev/null 2>&1 || test -x \"$HOME/.cargo/bin/ai-jail\""
    optional: true

  - id: JAIL-02
    title: Política confiável em $XDG_CONFIG_HOME/ai-jail/config.toml com command, rw_maps e ro_maps
    when: '! test -f "${XDG_CONFIG_HOME:-$HOME/.config}/ai-jail/config.toml"'
    do: 'mkdir -p "${XDG_CONFIG_HOME:-$HOME/.config}/ai-jail" && cp "$AI_GUIDES_RUNTIME/templates/ai-jail.toml" "${XDG_CONFIG_HOME:-$HOME/.config}/ai-jail/config.toml"'
    verify: 'f="${XDG_CONFIG_HOME:-$HOME/.config}/ai-jail/config.toml"; grep -q "^rw_maps" "$f" && grep -q "^ro_maps" "$f" && grep -q "^command" "$f"'

  - id: JAIL-03
    title: Sem .ai-jail legado no repositório (entrada não confiável; só restrições são importadas)
    when: "test -f .ai-jail"
    do: |
      agent: O ai-jail atual trata o `.ai-jail` do repositório como entrada legada não confiável: importa só restrições e
      ignora maps, comandos e grants. Rode `ai-jail --init <agente>` (ou um lançamento gravável) para migrar a política para
      `$XDG_CONFIG_HOME/ai-jail/projects/` e confirme a remoção do `.ai-jail` no `git status`.
    verify: "! test -f .ai-jail"
    optional: true

  - id: JAIL-04
    title: Alvos de Makefile jail-setup, jail-openclaude e jail-gemini
    when: "test -f Makefile && ! grep -qs '^jail-setup:' Makefile"
    do: |
      printf '\n# ai-guides: sandbox ai-jail (guia-ai-jail-sandbox)\njail-setup: ## Instalar e configurar o ai-jail\n\t@command -v ai-jail >/dev/null || (command -v brew >/dev/null && brew tap akitaonrails/tap && brew trust --formula akitaonrails/tap/ai-jail && brew install ai-jail) || cargo install --locked ai-jail\n\njail-openclaude: ## Iniciar OpenClaude isolado no sandbox\n\t@ai-jail openclaude\n\njail-gemini: ## Iniciar Gemini CLI isolado no sandbox\n\t@ai-jail gemini\n' >> Makefile
    verify: "grep -qs '^jail-setup:' Makefile && grep -qs '^jail-openclaude:' Makefile"
    optional: true

  - id: JAIL-05
    title: AGENTS.md referencia o sandbox ai-jail
    when: "! grep -q 'ai-jail' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md, na seção de comandos ou de segurança, a linha:
      "- **Sandbox:** execute os agentes isolados com `ai-jail` (`make jail-openclaude` / `make jail-gemini`); configuração em
      `~/.config/ai-jail/config.toml` — ver `.agents/ai-guides/guides/ai-engineering/guia-ai-jail-sandbox.md`." Se AGENTS.md não existir, aplique
      antes o guia harness-commit-memoria.
    verify: "grep -q 'ai-jail' AGENTS.md"
```

---

## 📚 Fundamentos

### 0. Escolha de Camada: ai-jail × Sandbox Nativo × Container/VM

| Camada | O que isola | Quando usar |
| :--- | :--- | :--- |
| **Sandbox nativo do Claude Code** (`/sandbox` ou `sandbox.enabled: true`) | Só os comandos do `Bash` e seus filhos (Seatbelt no macOS, `bubblewrap` + `socat` no Linux/WSL2); rede via proxy com `network.allowedDomains` (começa vazio). `Read`/`Edit`/`WebFetch` e MCPs ficam fora e seguem as regras de permissão | Claude Code puro; para endurecer, `allowUnsandboxedCommands: false` (sem fallback fora do sandbox) e `failIfUnavailable: true` (não inicia sem sandbox) |
| **ai-jail** (este guia) | O processo inteiro do agente, qualquer CLI (OpenClaude, Gemini, Codex) | Multi-agente ou quando o agente todo precisa ficar restrito ao projeto |
| **Devcontainer / VM** | Máquina ou container inteiro | Código não confiável, CI ou isolamento máximo |

Fonte: https://code.claude.com/docs/en/sandboxing, acesso em 2026-12-07.

### 1. Visão Geral e Arquitetura do ai-jail

O `ai-jail` (desenvolvido por Fábio Akita) atua como um wrapper leve e de altíssimo desempenho para isolamento de processos agênticos:

* **macOS:** Utiliza o mecanismo nativo `sandbox-exec` do macOS via linguagens de perfil SBPL (Sandbox Profile Language). Não requer dependências adicionais e tem overhead baixo, mas o `sandbox-exec` é uma interface **deprecated pela Apple**, e vários recursos (ex.: `--toolchains`, `--audio`, `--kvm`, `--overlay-map` copy-on-write) são exclusivos do Linux (fonte: https://github.com/akitaonrails/ai-jail, acesso em 2026-12-07).
* **Linux / WSL2:** Utiliza `bubblewrap` (`bwrap`) para criar unprivileged user namespaces, isolando montagens de arquivos, processos e rede.
* **Mitigação de Escape e Menor Privilégio:** O isolamento desabilita primitivas de tracing (`ptrace`), restringe permissões administrativas de kernel e isola `/proc` e `/sys` no Linux, impedindo que ferramentas executadas pelo agente enumerem outros processos do host ou realizem escalada de privilégios. Sockets sensíveis do host (como o agente do 1Password ou Docker daemon) só devem ser mapeados quando estritamente necessários para a tarefa técnica.

---

### 2. Instalação por Sistema Operacional

#### macOS

O Homebrew exige confiar explicitamente no tap de terceiros antes da instalação:

```bash
# Adiciona o tap e autoriza a fórmula
brew tap akitaonrails/tap
brew trust --formula akitaonrails/tap/ai-jail
brew install ai-jail
```

*Alternativa via Cargo (Rust):*
```bash
cargo install --locked ai-jail
```

---

#### Linux (Ubuntu, Debian, Fedora, Arch)

Requer o utilitário de sandbox `bubblewrap` do sistema operacional:

```bash
# Ubuntu / Debian
sudo apt update && sudo apt install -y bubblewrap

# Arch Linux
sudo pacman -S bubblewrap

# Fedora / RHEL
sudo dnf install bubblewrap

# Instalação do ai-jail via Cargo
cargo install --locked ai-jail
```

---

#### Windows (via WSL2)

O `ai-jail` não roda nativamente no cmd/PowerShell do Windows; a execução deve ocorrer dentro do ambiente **WSL2** (Ubuntu/Debian):

1. Abra o terminal do WSL2.
2. Instale o `bubblewrap` e o `cargo` (ou Rustup):
   ```bash
   sudo apt update && sudo apt install -y bubblewrap cargo
   cargo install --locked ai-jail
   ```
3. Navegue até o repositório Linux no WSL (ex: `/home/usuario/projects/meu-projeto`).

---

### 3. Onde Vive a Configuração (`config.toml` fora do repositório)

A política confiável do `ai-jail` fica **fora do repositório** (fonte: https://github.com/akitaonrails/ai-jail, README, acesso 2026-12-06):

1. `$XDG_CONFIG_HOME/ai-jail/config.toml` (normalmente `~/.config/ai-jail/config.toml`): política global, com tabela base e tabelas opcionais `[commands.<nome>]` por agente.
2. `$XDG_CONFIG_HOME/ai-jail/projects/<identidade>.toml`: política de um projeto, gerenciada por `ai-jail --init` e `ai-jail configure <agente>`.
3. Flags de CLI: maior precedência, só na invocação atual.

> ⚠️ Um `.ai-jail` na raiz do repositório (ou `~/.ai-jail`) é **entrada legada de migração**. O arquivo do repositório é tratado como não confiável: só restrições são importadas; comandos, `rw_maps`/`ro_maps`, credenciais e rede exigem nova aprovação. Versionar `.ai-jail` **não concede** permissão a ninguém da equipe.

Exemplo de `~/.config/ai-jail/config.toml` (fonte canônica: `templates/ai-jail.toml`, instalado por JAIL-02):

```toml
# ~/.config/ai-jail/config.toml
command = ["openclaude"]

# Mapeamentos de Leitura e Escrita (Read-Write): só subpastas de estado.
# settings.json e hooks/ ficam fora (o agente não altera os próprios hooks nem permissões).
# ~/.claude.json e ~/.openclaude.json ficam fora de propósito: guardam config de MCP/trust;
# graváveis permitiriam registrar MCP que roda fora do sandbox. O estado dessas sessões é efêmero dentro do jail.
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
  "~/.local/state/ai-guides"
]

# Mapeamentos de Somente Leitura (Read-Only)
ro_maps = [
  "~/.gitconfig"
]
```

#### Campos Suportados

* Outros campos aceitos: `mask`, `deny_paths`, `network`, `lockdown`, `private_home`, `ssh` (ver README oficial).
* `command`: Vetor de strings com o comando padrão a ser executado quando o `ai-jail` for invocado sem argumentos.
* `rw_maps`: Lista de caminhos fora da pasta do projeto nos quais o agente terá permissão total para ler, criar e modificar arquivos.
* `ro_maps`: Lista de caminhos fora da pasta do projeto nos quais o agente poderá apenas ler dados, sendo bloqueado caso tente escrever ou deletar.
* Expansão de Tilde (`~`): O `ai-jail` expande automaticamente `~` para o diretório `/home/usuario` ou `/Users/usuario`.

---

### 4. Configurações Avançadas e Casos de Uso

#### 4.1. Preservando a Memória e Contexto dos Agentes

Agentes como `OpenClaude` e `Gemini CLI` mantêm logs de sessão, configurações de projetos e arquivos de memória dentro de diretórios ocultos na home do usuário. Sem esses mapeamentos em `rw_maps`, o agente falhará ao tentar salvar ou ler a memória persistente:

```toml
rw_maps = [
  "~/.openclaude/projects",         # Memória por projeto e histórico de sessões do OpenClaude
  "~/.openclaude/history.jsonl",    # Histórico de comandos do OpenClaude
  "~/.gemini/tmp",                  # Estado temporário do Gemini CLI (usado no sync-memory.sh)
  "~/.claude/projects",             # Memória por projeto do Claude Code
  "~/.claude/history.jsonl"         # Histórico de comandos do Claude Code
]
# settings.json e hooks/ de ~/.claude, ~/.openclaude e ~/.gemini ficam fora de rw_maps:
# o agente não pode alterar os próprios hooks nem as permissões.
```

---

#### 4.2. Suporte a Caches de Tooling (Python, UV, Node.js e MCPs)

Para que ferramentas como `uv`, `ruff`, `pytest` ou servidores MCP do Node funcionem perfeitamente dentro do sandbox sem re-baixar pacotes:

```toml
rw_maps = [
  "~/.cache",       # Caches do pip, uv, ruff, pytest, Playwright, etc.
  "~/.local/state/ai-guides",  # Estado do harness. Binários em ~/.local/bin (uv, graphify) entram em ro_maps, nunca em rw_maps
  "~/.npm"          # Cache de pacotes npm/npx para MCPs: tarballs e metadados, não executáveis; gravável por necessidade
]
ro_maps = [
  "~/.nvm"          # Instalação do Node via NVM (se aplicável): node/claude/openclaude são executáveis e não podem ser graváveis pelo agente
]
```

---

#### 4.3. Git e Acesso Seguro a Repositórios Remotos

Por padrão, o `ai-jail` bloqueia acesso ao `~/.ssh/` para evitar que o agente leia chaves privadas. O risco real é a **leitura e exfiltração** da chave, não a escrita: **nunca** mapeie a chave privada (`~/.ssh/id_*`), nem em `ro_maps`.

##### Opção A: Leitura Segura de Configurações Globais (Recomendado)
Permite que o Git saiba seu `user.name` e `user.email` para assinar commits, sem dar acesso a chaves SSH:

```toml
ro_maps = [
  "~/.gitconfig"
]
```

##### Opção B: Git Push/Pull via SSH sem expor a chave privada
Se o agente precisar interagir diretamente com o GitHub/GitLab via SSH, prefira, nesta ordem:

* Fazer o push **fora** do sandbox (o agente só commita).
* Usar o agente SSH do 1Password (a chave nunca sai do cofre) ou uma deploy key de escopo único por repositório.
* Em último caso, `--ssh` com seleção de chaves pelo editor da TUI. O flag é marcado como OPEN: compartilha `~/.ssh` e o agente SSH ambiente (fonte: https://github.com/akitaonrails/ai-jail, README, acesso 2026-12-06).

---

#### 4.4. Acesso ao Docker Daemon e Sockets do Sistema

> ⚠️ Acesso ao socket do Docker equivale a **root no host**: o daemon cria contêineres com qualquer diretório do host montado, o que anula o sandbox. **Nunca** mapeie `/var/run/docker.sock` em `rw_maps`.

Se seus testes precisarem do Docker (`make dev`, `docker ps`), use o flag explícito `--docker` (desligado por padrão, marcado como OPEN), que concede a autoridade total do dono do daemon. Prefira Docker rootless/Podman ou uma VM descartável. Credenciais de registry (`~/.docker/config.json`) são um grant separado (`--docker-config`) (fonte: https://github.com/akitaonrails/ai-jail, README, acesso 2026-12-06).

```bash
ai-jail --docker openclaude
```

> O próprio projeto define o `ai-jail` como camada de **prevenção de acidentes**, não como fronteira de segurança contra código hostil; para isso, use uma VM descartável.

---

#### 4.5. Variáveis de Ambiente e Injeção do `.env`

O sandbox do `ai-jail` preserva as variáveis de ambiente do shell pai por padrão. Para passar credenciais do `.env` com segurança sem expor no arquivo `.ai-jail`:

```bash
# Carrega as variáveis no shell atual e invoca o jail
source scripts/load-env.sh
ai-jail openclaude
```

---

### 5. Flags de Execução e Debug do ai-jail

| Comando | Descrição |
| :--- | :--- |
| `ai-jail openclaude` | Inicia o OpenClaude com a política de `~/.config/ai-jail/` (global + projeto). |
| `ai-jail gemini` | Inicia o Gemini CLI com a política de `~/.config/ai-jail/` (global + projeto). |
| `ai-jail bash` | Abre um subshell Bash isolado dentro do sandbox para testar quais pastas estão acessíveis. |
| `ai-jail --dry-run openclaude` | Exibe o perfil SBPL (macOS) ou o comando `bwrap` (Linux) sem executar o processo. |
| `ai-jail --verbose openclaude` | Exibe logs detalhados do processo de montagem e execução do sandbox. |
| `ai-jail --rw-map ~/outra-pasta openclaude` | Adiciona um mapeamento de leitura/escrita temporário apenas para a sessão atual. |
| `ai-jail --map /opt/docs openclaude` | Adiciona um mapeamento de somente-leitura temporário para a sessão atual (não existe `--ro-map`). |
| `ai-jail --lockdown openclaude` | Modo estrito: projeto somente-leitura e sem rede por padrão. |
| `ai-jail --no-network --allow-host github.com openclaude` | Sem rede, exceto os hosts listados (`--allow-host` é repetível). |
| `ai-jail --ssh openclaude` / `--docker` | Concede `~/.ssh` e agente SSH / socket do Docker-Podman; desligados por padrão, use só quando a tarefa exigir. |
| `ai-jail --init openclaude` | Grava a política do projeto em `$XDG_CONFIG_HOME/ai-jail/projects/` e sai. |
| `ai-jail configure openclaude` | Revisa a política salva do projeto na TUI. |

Fonte das flags: README oficial https://github.com/akitaonrails/ai-jail (acesso em 2026-12-07).

---

### 6. Sincronização e Governança em Equipe

A política do `ai-jail` vive fora do repositório e é aprovada por cada desenvolvedor na própria máquina; um `.ai-jail` versionado não concede permissões (no máximo restringe) e é migrado/removido no próximo lançamento gravável. Para padronizar a equipe, distribua `templates/ai-jail.toml` como base de `~/.config/ai-jail/config.toml` (JAIL-02) e documente no `AGENTS.md` o comando de lançamento (JAIL-05).
