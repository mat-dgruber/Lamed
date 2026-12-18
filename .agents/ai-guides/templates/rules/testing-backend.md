---
description: "Pirâmide de Testes Backend, padrão AAA, fixtures em memória e cobertura >= 80%."
trigger: model_decision
paths: ["tests/**", "test/**", "**/*_test.*", "**/*.test.*", "**/*.spec.*", "conftest.py", "pytest.ini", "pyproject.toml"]
globs: ["tests/**", "test/**", "**/*_test.*", "**/*.test.*", "**/*.spec.*", "conftest.py", "pytest.ini", "pyproject.toml"]
---

# Checklist Canônico de Testes Automatizados Backend (`.agents/rules/testing-backend.md`)

<!-- Fonte canônica: templates/rules/testing-backend.md (guides/testing/backend/README.md) — instalado por TESTB-09 -->

Regra sob demanda (`model_decision`): aplique este checklist ao escrever, refatorar ou revisar testes de backend (unitários, integração e E2E). Guia completo em `.agents/ai-guides/guides/testing/backend/README.md`.

## 1. Pirâmide de Testes e Padrão AAA
- [ ] **Padrão AAA (*Arrange, Act, Assert*):** blocos separados visualmente; um único comportamento verificado por teste.
- [ ] **Isolamento Unitário:** testes `unit` rodam em memória sem rede, disco real ou banco externo (`< 50ms` por teste).
- [ ] **Fixtures Determinísticas:** sessões de banco e clientes HTTP de teste isolados por transação/rollback em `conftest.py` (ou equivalente da stack).
- [ ] **Marcadores Estritos:** categorização explícita (`unit`, `integration`, `e2e`) com `--strict-markers`.

## 2. Cobertura e Qualidade
- [ ] **Piso de Cobertura (`>= 80%`):** `fail_under >= 80` (ou catraca progressiva sem regressão).
- [ ] **Zero Flakiness:** relógio, UUIDs e seeds controlados deterministicamente; proibido `sleep` arbitrário em testes.
- [ ] **Erros e Casos de Borda:** caminhos infelizes (4xx/5xx, timeouts, violações de domínio) cobertos ao lado do caminho feliz.
- [ ] **Limites de Payload e Contrato:** testes negativos de `HTTP 413` (limite excedido), `HTTP 400` em formato **RFC 9457** (`application/problem+json`) e diff de contrato OpenAPI sem breaking changes silenciosas.
- [ ] **Deterministic Simulation Testing (DST):** aplicar com clock/seed determinísticos **exclusivamente** em motores distribuídos/concorrentes (filas, retries, locks, outbox, consenso) — nunca em CRUDs simples.
