# 📊 Mod: Context Meter

> **Monitor Visual de Headroom de Contexto e Taxa de Cache Hits para Claude Code e OpenClaude**

O **Context Meter** fornece observabilidade contínua sobre a utilização da janela de contexto (200.000 tokens), alertando o desenvolvedor antes de refatorações complexas que possam saturar o contexto ou esfriar o cache de prompt.

---

## 📌 Principais Recursos

- **Prompt Bands Visuais**: Exibe barra de progresso com contraste APCA ($L_c \ge 60$) indicando saturação de tokens.
- **Alertas Proativos Pré-Refatoração**:
  - Alerta Amarelo ($\ge 75\%$): Sugere planejar a compactação da sessão.
  - Alerta Vermelho ($\ge 88\%$): Recomenda a execução imediata de `/compact` para evitar truncamento de memória.
- **Execução Ultrarrápida**: Roda localmente em $< 15\text{ms}$ sem chamadas de rede ou consumo de tokens.
- **Integração Dual-Harness**: Opera via hook em segundo plano no OpenClaude e como comando sob demanda no Antigravity.

---

## 💻 Instalação & Uso

```bash
# Executar na sessão ativa:
/context-meter
$context-meter

# Testar localmente sem instalar no sistema:
openclaude --plugin-dir ./mods/context-meter
# ou:
claude --plugin-dir ./mods/context-meter
```

---

## 🔒 Auditoria de Footprint (Permissões de Execução)

| Canal de Acesso | Permissão | Justificativa de Engenharia |
| :--- | :---: | :--- |
| **`read`** | `.claude/sessions` | Leitura de metadados de tamanho de log de sessão para estimativa de tokens |
| **`write`** | Nenhuma | Não grava arquivos em disco |
| **`run`** | Nenhuma | Não executa binários externos do sistema |
| **`network`** | Nenhuma | Zero requisições de rede |

---

## 🔗 Referências
- **Manifesto Validado:** [`plugin.json`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/mods/context-meter/plugin.json)
- **Hook Script:** [`bin/meter-hook.js`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/mods/context-meter/bin/meter-hook.js)
