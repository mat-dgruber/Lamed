# 📋 Mod: Task Board

> **Gestão Interativa de Tarefas In-Session com Navegação por Teclado e Escrita Atômica**

O **Task Board** integra um painel de tarefas de terminal diretamente na sua sessão do Claude Code e OpenClaude, lendo automaticamente os checklists do plano ativo em `docs/ai/plans/`.

---

## 📌 Principais Recursos

- **Detecção Automática do Plano**: Localiza o arquivo de plano mais recente em `docs/ai/plans/` ou aceita um caminho específico como argumento.
- **Navegação Eficiente por Teclado**:
  - `↑` / `↓` ou `k` / `j`: Navega entre as tarefas
  - `Espaço`: Alterna o status da tarefa (`[ ]` ↔ `[✓]`)
  - `Esc` ou `q`: Salva o estado e fecha o painel
- **Escrita Atômica Resiliente**: Gravações utilizam arquivos temporários (`.tmp.<pid>`) e `fs.renameSync`, prevenindo condições de corrida se subagentes paralelos estiverem ativos.
- **Compatível com Dual-Harness**: Opera como TUI interativo no terminal e como extrator/resumo executivo em ambientes headless ou no Antigravity.

---

## 💻 Instalação & Uso

```bash
# Executar na sessão ativa:
/task-board
$task-board

# Apontar para um plano específico:
/task-board docs/ai/plans/meu-plano.md

# Testar localmente sem instalar no sistema:
openclaude --plugin-dir ./mods/task-board
# ou:
claude --plugin-dir ./mods/task-board
```

---

## 🔒 Auditoria de Footprint (Permissões de Execução)

| Canal de Acesso | Permissão | Justificativa de Engenharia |
| :--- | :---: | :--- |
| **`read`** | `docs/ai/plans/*.md` | Leitura das tarefas do plano ativo para renderização no painel |
| **`write`** | `docs/ai/plans/*.md` | Atualização atômica do status das tarefas marcadas |
| **`run`** | Nenhuma | Não executa binários externos do sistema |
| **`network`** | Nenhuma | Zero tráfego de rede |

---

## 🔗 Referências
- **Manifesto Validado:** [`plugin.json`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/mods/task-board/plugin.json)
- **Launcher:** [`bin/board-launcher.js`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/mods/task-board/bin/board-launcher.js)
