# 🌐 Mod: Terminal Browser v2.0

> **Navegador Web Integrado & Split-Pane DX com Suporte Dual-Harness (OpenClaude & Google Antigravity)**

O **Terminal Browser** elimina a quebra de foco gerada pela constante troca de janelas (Alt+Tab), permitindo testar e visualizar páginas web, SPAs locais (React, Next.js, Vite, Vue) e documentações técnicas diretamente no terminal ou com integração adaptativa.

---

## 📌 Principais Recursos da v2.0

- **Dual-Trigger Nativo**: Pode ser acionado tanto pelo slash command tradicional quanto pelo prefixo direto de mod:
  ```text
  /browser                           # Abre http://localhost:3000 por padrão
  /browser http://localhost:5173    # Abre porta específica do Vite
  $browser http://localhost:3000    # Gatilho de mod nativo no OpenClaude
  ```
- **Cascata Inteligente de Fallbacks**:
  1. *Kitty / WezTerm / Ghostty*: Split-pane gráfico e visual nativo;
  2. *Terminal Browser CLI*: Janela dividida TUI via binário local;
  3. *Texto Puro*: Visualização em terminal via `w3m` ou `lynx`;
  4. *Navegador do Sistema*: Despacho desacoplado (`detached`) via `open` (macOS), `xdg-open` (Linux) ou `start` (Windows);
  5. *Google Antigravity*: Detecção automática de ambiente, gerando link limpo no chat e direcionando para Playwright MCP / Browser Subagent.
- **Probe TCP com Backoff & Jitter**: Verifica se a porta local (ex: 3000 ou 5173) está aberta antes de abrir o navegador, avisando caso o servidor de desenvolvimento ainda não tenha sido iniciado (`npm run dev`).
- **Sanitização RFC & Proteção de Segredos**: Bloqueia protocolos perigosos (`javascript:`, `file:`) e mascara parâmetros sensíveis em logs (`token`, `auth`, `key`, `secret`).

---

## 💻 Instalação & Uso

### No OpenClaude / Claude Code (CLI):
```bash
# Testar localmente sem instalar no sistema:
openclaude --plugin-dir ./mods/terminal-browser
# ou:
claude --plugin-dir ./mods/terminal-browser

# Instalação permanente via marketplace:
claude plugin marketplace add ./mods/terminal-browser
claude plugin install terminal-browser@local
```

### No Google Antigravity:
O mod reconhece a presença do Antigravity automaticamente e integra as saídas de URL diretamente ao chat e aos artefatos de sessão.

---

## 🔒 Auditoria de Footprint (Permissões de Execução)

| Canal de Acesso | Permissão | Justificativa de Engenharia |
| :--- | :---: | :--- |
| **`read`** | Nenhuma | Não realiza leitura arbitrária de arquivos de usuário |
| **`write`** | `/tmp` | Criação de arquivo efêmero de lock (`/tmp/terminal-browser.lock`) para prevenir instâncias concorrentes |
| **`run`** | Restrito | `which`/`where`, `open`/`xdg-open`, e emuladores locais de terminal |
| **`network`** | Localhost & Alvo | Probe TCP de socket em portas locais (3000, 5173, 8080) e conexões para as URLs solicitadas |

---

## 🔗 Referências
- **Manifesto Validado:** [`plugin.json`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/mods/terminal-browser/plugin.json)
- **Launcher:** [`bin/browser-launcher.js`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/mods/terminal-browser/bin/browser-launcher.js)
