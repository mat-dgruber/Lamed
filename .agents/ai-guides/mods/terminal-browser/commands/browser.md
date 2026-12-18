---
description: "Abre o navegador web no terminal (split-pane) ou navegador padrão com fallback resiliente e suporte dual-trigger (/browser e $browser)"
argument-hint: "[url, ex: http://localhost:3000]"
---

# /browser (ou $browser)

Abre uma URL para visualização e testes rápidos de frontend sem sair do fluxo do terminal.

Execute o launcher instalado no projeto resolvendo `$ROOT` (compatível com git worktrees):

```bash
ROOT="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
[ -f "$ROOT/mods/terminal-browser/bin/browser-launcher.js" ] || ROOT="$(cd "$(git rev-parse --git-common-dir 2>/dev/null)/.." 2>/dev/null && pwd)"
node "$ROOT/mods/terminal-browser/bin/browser-launcher.js" $ARGUMENTS
```

```bash
# Exemplos no OpenClaude / Claude Code:
/browser
/browser http://localhost:3000
/browser http://localhost:5173
/browser https://github.com

# Ou usando o trigger direto de Mod no OpenClaude:
$browser http://localhost:3000
```

### 🎮 Comportamento em Tempo de Execução:
- **No OpenClaude (Terminal TUI)**: Abre painel lateral dividido (*split-pane*) via Kitty Graphics Protocol (Kitty, WezTerm, Ghostty). Se indisponível, faz fallback progressivo para `w3m`/`lynx` ou despacha para o navegador padrão do sistema operacional de forma desacoplada.
- **No Google Antigravity**: Detecta o ambiente e fornece link direto acionável, integrando com o ecossistema de Artefatos e Playwright MCP.
- **Resiliência**: Verifica a disponibilidade do servidor local com timeouts e retries exponenciais com jitter.
