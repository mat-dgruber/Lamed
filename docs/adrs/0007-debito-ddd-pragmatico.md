<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor          | Descrição
--------------------------------------------------------------------------------
2026-12-16 | setup-update   | Criação da ADR 0007 registrando a dívida de DDD pragmático detectada pelo pre-flight do DDDP-04.
================================================================================
-->

# ADR 0007: Débito de DDD pragmático: use case do admin acoplado ao framework HTTP

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Proposta** (2026-12-16), dívida registrada e aguardando decisão |
| **Decisores** | Arquitetura Lamed v2, Backend |
| **Consultados** | N/A |
| **Informados** | Equipe Lamed |
| **Tags** | `ddd-pragmatico`, `use-cases`, `admin`, `debito-tecnico` |
| **Impacto Sistêmico** | Baixo (`backend/app/modules/admin/use_cases.py`) |
| **ADRs Relacionadas** | Complementa ADR-0001 |

## Contexto

O pre-flight do DDDP-04 rodou `python3 .agents/scripts/architecture/check_ddd_pragmatico.py` e saiu com exit 1. O script não foi ligado ao lint nem ao CI, para não deixar vermelho o que hoje passa, e o código não foi refatorado nesta rodada.

Saída copiada do pre-flight:

```text
backend/app/modules/admin/use_cases.py:1 [DDDP-W1] use_cases.py com 1901 linhas (limite 400); divida em um pacote use_cases/ por caso de uso
backend/app/modules/admin/use_cases.py:17 [DDDP-R4] use case importa framework HTTP; a camada de aplicação não conhece HTTP (levante exceção de domínio e traduza no router)
```

### Riscos Identificados e Problemas a Resolver:
1. **R4, aplicação conhece HTTP**: `use_cases.py:17` importa o framework HTTP, então a regra de negócio levanta erros com semântica de transporte em vez de exceções de domínio.
2. **W1, arquivo monolítico (aviso)**: `use_cases.py` tem 1901 linhas contra o limite de 400. Não conta como violação, mas dificulta revisão e teste.

---

## 2. Decisão de Arquitetura

- Manter o script desligado do lint/CI enquanto a violação R4 existir.
- Tratar a correção como evolução própria: levantar exceções de domínio nos use cases e traduzi-las para `ProblemHTTPException` no router, e dividir `use_cases.py` em um pacote `use_cases/` por caso de uso.
- Quando o pre-flight sair com exit 0, ligar `check_ddd_pragmatico.py` ao alvo `lint` do Makefile e marcar esta ADR como resolvida.

## Consequências

- Enquanto a dívida existir, o DDDP-04 permanece ⚠️ e o `/setup` refaz apenas o pre-flight.
- Sem supressão pontual (`# ddd-pragmatico: allow R4`): a correção é preferível ao silenciamento.
