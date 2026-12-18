---
title: Guia de Instalação e Uso da Suíte Canônica de Mods de TUI e Observabilidade
description: Diretrizes e heurísticas executáveis para instalação opcional, configuração e integração da suíte de 10 mods de TUI e observabilidade de runtime em projetos Claude Code, OpenClaude e Google Antigravity.
version: 2.0.0
date: 2026-11-16
---

<!-- 
=================================================================================
LOG DE MANUTENÇÃO E ALTERAÇÕES DO DOCUMENTO
=================================================================================
Data       | Autor          | Descrição da Alteração
-----------|----------------|--------------------------------------------------
2026-10-14 | Matheus Diniz  | Criação do guia canônico para suíte de mods como módulo opcional
2026-10-19 | Eduardo Batista | mods/package.json ESM, MODS-05 (.cache/ no .gitignore), seções canônicas
2026-11-13 | Eduardo Batista | MODS-03 resiliente a git worktrees (--git-common-dir) e --replace no upgrade (v2)
2026-11-16 | Matheus Diniz  | Consolidação v2.0.0 (10 mods, terminal-browser v2, task-board, context-meter sob demanda) e remoção da duplicata em guides/desktop/
=================================================================================
-->

# Guia de Instalação e Uso da Suíte Canônica de Mods de TUI e Observabilidade

Este guia normativo padroniza a adoção opcional da **Suíte Canônica de Mods de TUI e Observabilidade** no ambiente do projeto.

A suíte adiciona uma camada leve e declarativa de visibilidade e governança no terminal, composta por 10 mods com suporte Dual-Harness (OpenClaude e Antigravity). O `/setup` registra por padrão (via `templates/settings.mods.json`) apenas os hooks `PreToolUse`, `PostToolUse`, `UserPromptSubmit` e `Stop`; os demais mods são comandos de CLI e painéis interativos:

1. **`blast-radius`** (`PreToolUse: Bash`): Intercepta comandos potencialmente destrutivos (`rm -rf`, `DROP DATABASE`, etc.) calculando impacto e acionando confirmação do usuário (`permissionDecision: ask`).
2. **`cache-tax`** (`UserPromptSubmit`): Monitora o TTL padrão de 5 minutos do cache de prompt da Anthropic (TTL de 1 h opcional, com escrita a 2x o input), alertando quando pausas de inatividade provocam perda do desconto em cache reads, que custam 10% do input na maioria dos modelos, 5% em Opus 5.5/Sonnet 5.5 e 2,5% em Fable/Mythos 5.x (fonte: https://platform.claude.com/docs/en/build-with-claude/prompt-caching, acesso em 2026-12-07).
3. **`next-steps`** (`Stop`): Sugere ações subsequentes contextuais no rodapé da resposta do agente.
4. **`reflect`** (`UserPromptSubmit`): Detecta correções e preferências explícitas do usuário, sugerindo salvá-las em memória de projeto (`CLAUDE.md`).
5. **`replay-theater`** (`PostToolUse: Write/Edit`): Registra histórico de diffs para visualização comparativa colorida.
6. **`savvy-progress`** (CLI; hooks `SubagentStart`/`SubagentStop` só se registrados à mão a partir de `mods/savvy-progress/mod.json`): Exibe telemetria visual de progresso e subagentes ativos.
7. **`terminal-browser`** v2.0 (CLI; `/browser` e `$browser`): Navegador web integrado com split-pane para Kitty/WezTerm, fallbacks em cascata e bridge Antigravity.
8. **`task-board`** (CLI; `/task-board` e `$task-board`): Painel TUI interativo in-session com navegação por teclado e escrita atômica para planos de implementação.
9. **`context-meter`** (CLI sob demanda; `/context-meter` e `$context-meter`): Monitor visual de saturação de contexto (200k tokens; usa `CLAUDE_CONTEXT_TOKENS` ou exibe estimativa heurística local). Monitoramento contínuo em `PostToolUse` é coberto por `hooks/context_monitor.py`.
10. **`you-should-know`** (`PreToolUse`): Advisor consultivo que alerta sobre efeitos colaterais ocultos de comandos complexos.

Os hooks gravam estado (histórico de diffs, regras detectadas com trecho do prompt) em `.cache/` na raiz do projeto, por isso o MODS-05 garante que essa pasta fique fora do Git. Quando `mods/` também estiver no `.gitignore`, os comandos gerados pelo `MODS-03` resolvem `$ROOT` com fallback via `git rev-parse --git-common-dir` e guard `[ -f ... ]` para não falharem em git worktrees.

## ⚙️ Heurísticas Executáveis

```yaml heuristics
guide: mods-tui-observabilidade
version: 2
requires: []
heuristics:
  - id: MODS-01
    title: Node.js instalado (runtime de execução dos mods de observabilidade)
    when: "! command -v node >/dev/null 2>&1"
    do: 'sh "$AI_GUIDES_RUNTIME/templates/install_dep.sh" node winget:OpenJS.NodeJS choco:nodejs scoop:nodejs'
    verify: "command -v node >/dev/null 2>&1"
    optional: true

  - id: MODS-02
    title: Suíte canônica de mods copiada para mods/
    when: "! test -d mods/blast-radius || ! test -d mods/next-steps || ! test -d mods/cache-tax || ! test -d mods/task-board || ! test -d mods/context-meter || ! grep -q '\"module\"' mods/package.json 2>/dev/null"
    do: |
      mkdir -p mods
      cp -R "$AI_GUIDES_RUNTIME/mods/"* mods/ 2>/dev/null || cp -R "$AI_GUIDES_RUNTIME/mods" .
      chmod +x mods/*/bin/*.js 2>/dev/null || true
    # mods/package.json ("type": "module"): os hooks são ESM; sem ele quebram num projeto "type": "commonjs" e o `node -c` do verify_hooks não acusa erro de sintaxe
    verify: "test -d mods/blast-radius && test -d mods/next-steps && test -d mods/cache-tax && test -d mods/task-board && test -d mods/context-meter && grep -q '\"module\"' mods/package.json"

  - id: MODS-03
    title: Hooks dos mods integrados no .claude/settings.json
    when: '! python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" --check "$AI_GUIDES_RUNTIME/templates/settings.mods.json" .claude/settings.json --replace "mods/(blast-radius/bin/blast-radius|you-should-know/bin/risk-advisor|replay-theater/bin/replay-collector|cache-tax/bin/cache-check|reflect/bin/reflect|next-steps/bin/next-steps)[.]js" >/dev/null 2>&1'
    do: 'python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/settings.mods.json" .claude/settings.json --replace "mods/(blast-radius/bin/blast-radius|you-should-know/bin/risk-advisor|replay-theater/bin/replay-collector|cache-tax/bin/cache-check|reflect/bin/reflect|next-steps/bin/next-steps)[.]js"'
    update: 'python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" "$AI_GUIDES_RUNTIME/templates/settings.mods.json" .claude/settings.json --replace "mods/(blast-radius/bin/blast-radius|you-should-know/bin/risk-advisor|replay-theater/bin/replay-collector|cache-tax/bin/cache-check|reflect/bin/reflect|next-steps/bin/next-steps)[.]js"'
    verify: 'python3 "$AI_GUIDES_RUNTIME/templates/harness/merge_hooks.py" --check "$AI_GUIDES_RUNTIME/templates/settings.mods.json" .claude/settings.json --replace "mods/(blast-radius/bin/blast-radius|you-should-know/bin/risk-advisor|replay-theater/bin/replay-collector|cache-tax/bin/cache-check|reflect/bin/reflect|next-steps/bin/next-steps)[.]js"'
    depends_on: [MODS-02]

  - id: MODS-04
    title: Verificador de hooks executado com sucesso
    when: '! python3 "$AI_GUIDES_RUNTIME/templates/harness/verify_hooks.py" .claude/settings.json >/dev/null 2>&1'
    do: 'python3 "$AI_GUIDES_RUNTIME/templates/harness/verify_hooks.py" .claude/settings.json'
    verify: 'python3 "$AI_GUIDES_RUNTIME/templates/harness/verify_hooks.py" .claude/settings.json'
    depends_on: [MODS-03]

  - id: MODS-05
    title: Estado dos mods (.cache/) fora do controle de versão
    when: "! git check-ignore -q .cache/replay-history.json"
    do: "printf '\\n.cache/\\n' >> .gitignore"
    verify: "git check-ignore -q .cache/replay-history.json"
    depends_on: [MODS-02]
```

## 📚 Fundamentos

### Como Usar

A instalação dos mods é estritamente **opcional** e gerenciada pelo orquestrador `/setup`:

```bash
# Diagnosticar estado da suíte de mods
uv run skills/setup/scripts/verify_setup.py verify mods-tui-observabilidade

# Aplicar e integrar a suíte de mods no projeto
uv run skills/setup/scripts/verify_setup.py apply mods-tui-observabilidade
```

### Arquitetura Dual-Harness: OpenClaude ↔ Google Antigravity

Os mods da suíte adotam o padrão **Adapter / Strategy** com detecção automática do ambiente:

- **Quando no OpenClaude (Terminal TUI / Bun/Node Runtime)**:
  - Ativa split-panels gráficos via Kitty Graphics Protocol (`wezterm cli split-pane`, `kitten @ launch`).
  - Suporta dual-trigger nativo para comandos de barra e prefixo dedicado de mod (`/browser` e `$browser`, `/task-board` e `$task-board`, `/context-meter` e `$context-meter`).
  - Renderiza prompt bands coloridas com contraste perceptual APCA ($L_c \ge 60/75$).
- **Quando no Google Antigravity (IDE / Web UI)**:
  - Despacha URLs diretamente para o navegador do sistema ou para a ferramenta nativa Playwright MCP (`browser_navigate`).
  - Atualiza sincronamente os artefatos de markdown em `docs/ai/plans/`.
  - Exibe links acionáveis e previews estruturados sem falhas de emulação de terminal.

### Catálogo dos 10 Mods Canônicos Essenciais

| # | Mod | Trigger Principal | Propósito em DX & Engenharia |
|---|:---|:---:|:---|
| 01 | **`terminal-browser`** | `/browser` ou `$browser` | Split-pane browser no terminal para validação de frontend sem Alt-Tab |
| 02 | **`task-board`** | `/task-board` ou `$task-board` | Painel interativo in-session com navegação por teclado e escrita atômica |
| 03 | **`context-meter`** | `/context-meter` ou `$context-meter` | Medidor sob demanda de headroom de contexto (200k tokens) |
| 04 | **`blast-radius`** | `PreToolUse` / `/blast-check` | Escudo pré-execução que calcula impacto de comandos destrutivos |
| 05 | **`cache-tax`** | `UserPromptSubmit` / `/keepwarm` | Guardião de custos de sessão e alerta preventivo de cache cold |
| 06 | **`reflect`** | `UserPromptSubmit` / `/reflect` | Detecção contínua e persistência de correções no `CLAUDE.md` |
| 07 | **`replay-theater`** | `PostToolUse` / `/replay` | Auditor visual diff a diff de modificações de código antes de commitar |
| 08 | **`savvy-progress`** | CLI (`/agents-info`) | Telemetria ao vivo de subagentes paralelos e consumo de tokens |
| 09 | **`you-should-know`** | `PreToolUse` (automático) | Auditor em background para efeitos colaterais e riscos ocultos |
| 10 | **`next-steps`** | `Stop` / `/next-steps` | Sugestão preditiva de próximos passos contextuais ao final de turnos |

### Navegação Web e Previews Locais sem Alt-Tab (`/browser`)

O mod `terminal-browser` v2.0 resolve a perda de contexto no desenvolvimento de interfaces (React, Next.js, Vite, Vue) com fallbacks em cascata:

1. **Split-Pane Gráfico**: Em emuladores de terminal modernos (WezTerm, Kitty, Ghostty), abre um painel dividido lado a lado renderizando a página visualmente.
2. **Visualizador TUI de Texto**: Se o terminal não tiver aceleração gráfica, degrada suavemente para navegadores em modo texto (`w3m` ou `lynx`).
3. **Navegador do Host Desacoplado**: Se nenhum visualizador TUI for encontrado, despacha para o navegador padrão do sistema operacional (`open`, `xdg-open` ou `cmd.exe`) com `detached: true`, sem travar a sessão CLI.
4. **Probe TCP com Backoff & Jitter**: Testa se `localhost:<porta>` está escutando antes de abrir a janela. Se o servidor de desenvolvimento estiver subindo, realiza até 3 tentativas automáticas.

### Gestão Interativa de Planos e Tarefas (`/task-board`)

O `task-board` transforma listas de tarefas estáticas em uma gaveta de controle de execução:

- **Leitura Automática**: Inspeciona `docs/ai/plans/` e carrega o plano mais recente.
- **Teclas de Atalho**:
  - `↑` / `↓` ou `k` / `j`: Move o foco entre as tarefas.
  - `Espaço`: Alterna entre `[ ]` e `[✓]`.
  - `Esc` ou `q`: Salva e sai.
- **Escrita Atômica**: Gravações em disco utilizam arquivo temporário `.tmp.<pid>` e `fs.renameSync`, garantindo consistência mesmo com subagentes concorrentes ativos.

### Observabilidade de Contexto sob Demanda (`/context-meter`)

O `context-meter` é invocado sob demanda via `/context-meter` ou `$context-meter` (o monitoramento passivo em `PostToolUse` é feito por `hooks/context_monitor.py`):

- **Fonte de Medição**: `CLAUDE_CONTEXT_TOKENS` é a única fonte real; quando ausente, o medidor exibe explicitamente como **estimativa** heurística baseada em arquivos locais de sessão.
- **Faixa Segura ($< 75\%$)**: Medidor azul/verde indicando tokens livres.
- **Alerta Preventivo ($\ge 75\%$)**: Prompt band amarela avisando sobre a proximidade do teto.
- **Alerta Crítico ($\ge 88\%$)**: Alerta vermelho instruindo a execução de `/compact` antes de iniciar refatorações pesadas.
- **Zero Latência**: Execução estritamente local em $< 15\text{ms}$.

### Segurança Defensiva Zero-Trust & Auditoria de Footprint

Todos os mods da suíte seguem a matriz operacional mínima:

- **READ**: Apenas caminhos necessários (`.agents/`, `docs/ai/plans/`, `package.json`).
- **WRITE**: Apenas `.cache/` (estado local ignorado pelo Git) e `docs/ai/plans/` (checkpoints autorizados via escrita atômica).
- **RUN**: Binários estritamente locais (`node`, `which`/`where`, `git`, `open`, `xdg-open`).
- **NETWORK**: Restrito a `localhost` (`127.0.0.1`) e URLs fornecidas pelo desenvolvedor.
- **Zero Hardcoded Secrets & Sanitização**: Proibido salvar tokens em código; URLs são mascaradas em logs/erros e esquemas não-HTTP ou maiores que 2.048 caracteres são rejeitados.

### Validação e Troubleshooting

```bash
# Teste temporário (sessão única no OpenClaude / Claude Code):
openclaude --plugin-dir ./mods/terminal-browser
openclaude --plugin-dir ./mods/task-board
openclaude --plugin-dir ./mods/context-meter

# Validação estática de manifestos:
claude plugin validate ./mods/terminal-browser
claude plugin validate ./mods/task-board
claude plugin validate ./mods/context-meter
```

- **Terminal travado em split-pane**: Execute `reset` ou encerre o processo do split-pane.
- **Porta não detectada**: Certifique-se de que o servidor local está rodando (`npm run dev` ou `bun dev`).
