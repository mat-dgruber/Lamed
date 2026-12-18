---
description: "Exibe o headroom da janela de contexto (200k tokens) e uso percentual sob demanda"
argument-hint: ""
---

# /context-meter (ou $context-meter)

Renderiza sob demanda o medidor de capacidade da janela de contexto no terminal (execução passiva contínua já coberta por `hooks/context_monitor.py`).

```bash
# Executar na sessão ativa:
/context-meter
$context-meter
```

### 📊 Informações Exibidas:
- **Janela de Contexto Utilizada**: Tokens acumulados vs teto da janela (200.000 tokens).
- **Fonte de Medição (`CLAUDE_CONTEXT_TOKENS`)**: `CLAUDE_CONTEXT_TOKENS` é a única fonte real de tokens; quando a variável não estiver definida, o medidor exibe explicitamente como **estimativa** heurística baseada em logs locais de sessão.
- **Headroom Restante**: Espaço livre seguro antes de saturação.
- **Alertas Preditivos**: Aviso preventivo a partir de **75%** e alerta crítico em **88%** antes de iniciar grandes refatorações.
