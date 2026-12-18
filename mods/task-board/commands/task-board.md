---
description: "Abre o painel visual de tarefas in-session com navegação por teclado para inspecionar e marcar etapas de planos de implementação"
argument-hint: "[opcional: caminho-do-plano.md]"
---

# /task-board (ou $task-board)

Exibe o estado das tarefas do plano de implementação ativo (`docs/ai/plans/`).

- **Via comando (`/task-board`):** resumo estático no chat (slash commands não possuem TTY).
- **Modo interativo:** rodar `node mods/task-board/bin/board-launcher.js` num terminal próprio.

```bash
ROOT="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
[ -f "$ROOT/mods/task-board/bin/board-launcher.js" ] || ROOT="$(cd "$(git rev-parse --git-common-dir 2>/dev/null)/.." 2>/dev/null && pwd)"
node "$ROOT/mods/task-board/bin/board-launcher.js" $ARGUMENTS
```

```bash
# Uso no OpenClaude / Claude Code:
/task-board

# Com prefixo de mod dedicado:
$task-board

# Apontando para um plano específico:
/task-board docs/ai/plans/2026-11-15-suite-mods-dx-browser-openclaude-antigravity.md
```

### ⌨️ Controles por Teclado (Modo Interativo):
- `↑` / `↓` ou `k` / `j`: Navega entre as tarefas da lista
- `Espaço`: Alterna o status da tarefa (`[ ]` ↔ `[x]`)
- `Esc` ou `q`: Fecha o painel e salva o estado atômico
