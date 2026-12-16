# Guia Normativo: Observabilidade, Telemetria & Engenharia de Confiabilidade (SRE)

Este guia normativo estabelece os requisitos mandatórios para a instrumentação de telemetria, governança de Service Level Objectives (SLOs), cálculo de orçamentos de erro (*Error Budgets*) e gestão de incidentes na Casa Publicadora Brasileira.

---

## 1. As Três Colunas da Telemetria Unificada

A observabilidade moderna repudia ferramentas desconectadas em silos. A tríade de telemetria (Logs, Métricas e Traces) deve ser correlacionada pelo padrão **OpenTelemetry (OTel)**:

```mermaid
flowchart TD
    Request["Requisição do Usuário (HTTP / gRPC)"] --> Ingress["Ingress Gateway (Injeta W3C TraceContext)"]

    subgraph Telemetria["OpenTelemetry Engine"]
        Ingress --> Trace["Trace Distribuído (W3C Trace Context: traceparent com trace_id/span_id)"]
        Trace --> Logs["Logs Estruturados JSON (com trace_id e span_id)"]
        Trace --> Metrics["Métricas RED (Rate, Errors, Duration)"]
    end

    Logs --> StorageL["Grafana Loki / CloudWatch / OpenSearch"]
    Metrics --> StorageM["Prometheus / Mimir / Thanos"]
    Trace --> StorageT["Grafana Tempo / Jaeger"]

    StorageL <-->|Jump instantâneo por trace_id| StorageT
    StorageM <-->|Correlation por Service e Status| StorageL
```

> Os IDs de trace trafegam no header `traceparent` (https://www.w3.org/TR/trace-context/); W3C Baggage (https://www.w3.org/TR/baggage/) carrega só contexto de negócio chave-valor, nunca PII (acesso em 2026-12-07).

---

## 2. Logs Estruturados em Formato JSON

Logs em texto puro ou strings não estruturadas são proibidos em produção. Todos os serviços corporativos devem emitir logs em formato JSON estrito para a saída padrão (`stdout` / `stderr`), contendo campos de rastreabilidade obrigatórios:

```json
{
  "timestamp": "2026-11-05T21:40:00.123Z",
  "severity_text": "INFO",
  "service.name": "orders-api",
  "deployment.environment.name": "production",
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
  "span_id": "00f067aa0ba902b7",
  "message": "Ordem de pagamento processada com sucesso",
  "order_id": "ord_987452",
  "duration_ms": 42.8,
  "http.request.method": "POST",
  "http.route": "/v1/orders/{orderId}/pay",
  "http.response.status_code": 200
}
```

> Nomes de campos conforme as OpenTelemetry Semantic Conventions estáveis (https://opentelemetry.io/docs/specs/semconv/http/http-spans/ e https://opentelemetry.io/docs/specs/semconv/resource/deployment-environment/, acesso em 2026-12-07).

### Regras de Ouro de Logging:
1. **Zero Segredos (Logs, Traces & Error Trackers):** Nunca registre senhas, números de cartão de crédito (PAN), CVVs, tokens JWT, Bearer tokens ou CPF em logs, spans OpenTelemetry ou payloads enviados a Error Trackers (Sentry/Bugsnag/Crashpad). Configure `send_default_pii=False` e filtre headers (`Authorization`, `Cookie`) e corpo bruto (`dontFlash` / `before_send`) antes de enviar eventos externos.
2. **Contexto Correlacionado:** Todo log emitido dentro do ciclo de vida de uma requisição deve herdar o `trace_id` e o `span_id` ativos.
3. **Nível Correto:** Use `ERROR` apenas para falhas que demandam ação humana ou que causaram interrupção parcial para o usuário. Erros esperados de validação de input (HTTP 400/422) devem ser logados como `WARN` ou `INFO`.

---

## 3. Métricas RED & USE com Prometheus

Todo serviço HTTP ou gRPC corporativo deve expor um endpoint `/metrics` protegido no formato Prometheus contendo as métricas do modelo **RED** (e nunca expor endpoints de telemetria detalhada, rotas internas, IPs RFC1918 ou tokens em rotas públicas como `/health/traffic` ou `/health/ldap`; restrinja-os a rede interna, mTLS ou allowlist de IP):
- **Rate:** Número de requisições por segundo (ex.: `http_requests_total`).
- **Errors:** Quantidade de requisições que resultaram em falha (ex.: `http_requests_total{status=~"5.."}`).
- **Duration:** Latência e tempo de resposta medido em histograma de percentis (ex.: `http_request_duration_seconds_bucket`).

Para infraestrutura (nós, bancos, brokers), adota-se o modelo **USE** (Utilization, Saturation, Errors).

---

## 4. Engenharia de Confiabilidade (SRE) & Service Level Objectives (SLOs)

### 4.1. Definições Canônicas
- **SLI (Service Level Indicator):** A métrica real medida quantitativamente (ex.: porcentagem de requisições HTTP retornadas em < 200ms com status < 500 nos últimos 30 dias).
- **SLO (Service Level Objective):** A meta de confiabilidade acordada entre engenharia e produto (ex.: $99.9\%$ de disponibilidade no mês).
- **SLA (Service Level Agreement):** O contrato legal externo com penalidades financeiras (geralmente mais tolerante que o SLO, ex.: $99.5\%$).

### 4.2. Cálculo do Orçamento de Erro (*Error Budget*)
A confiabilidade perfeita ($100\%$) é uma falácia antieconômica que desacelera a inovação. O **Error Budget** é a quantidade de falhas permitidas sem quebrar o SLO:

$$\text{Error Budget} = 100\% - \text{SLO}$$

Para um serviço de missão crítica com SLO de $99.9\%$ em um mês (43.200 minutos):
$$\text{Downtime Máximo Permitido} = 43.200 \times (1 - 0.999) = 43.2\text{ minutos}$$

Se o Error Budget for consumido antes do fim do ciclo:
1. Congela-se o lançamento de novas features de risco.
2. Prioriza-se 100% do tempo de engenharia em resiliência, correção de bugs e estabilidade de infraestrutura.

---

## 5. Alertas Multi-Window Multi-Burn-Rate (Padrão Google SRE)

Alertas ingênuos baseados em limites fixos de CPU (ex.: "CPU > 80% por 5 minutos") geram fadiga de alerta (*alert fatigue*) e páginas desnecessárias durante a madrugada.

Adota-se o modelo **Multi-Window Multi-Burn-Rate Alerts**, onde um alerta crítico (Página/PagerDuty) só dispara se a taxa de consumo do Error Budget for veloz o suficiente para esgotar o orçamento em um período curto:

| Severidade | Consumo do Orçamento | Janela Curta | Janela Longa | Canal de Notificação |
|---|:---:|:---:|:---:|:---:|
| **P1 - Crítico** | 2% do orçamento em 1 hora | 5 minutos | 1 hora | PagerDuty / Plantão 24/7 |
| **P2 - Alto** | 5% do orçamento em 6 horas | 30 minutos | 6 horas | PagerDuty / Plantão (Page) |
| **P3 - Médio** | 10% do orçamento em 3 dias | 6 horas | 3 dias | Ticket (Slack / Teams) |

> Parâmetros da Tabela 5-8 do SRE Workbook para SLO de 99,9% (https://sre.google/workbook/alerting-on-slos/, acesso em 2026-12-07).

### Exemplo de regra de alerta do Prometheus (roteada pelo Alertmanager):
```yaml
- alert: HighErrorBudgetBurnRate
  expr: |
    (
      sum(rate(http_requests_total{status=~"5.."}[1h]))
      /
      sum(rate(http_requests_total[1h]))
    ) > (1 - 0.999) * 14.4
    and
    (
      sum(rate(http_requests_total{status=~"5.."}[5m]))
      /
      sum(rate(http_requests_total[5m]))
    ) > (1 - 0.999) * 14.4
  for: 2m
  labels:
    severity: critical
  annotations:
    summary: "Consumo de 2% do Error Budget na última hora (Burn Rate 14.4x)"
    runbook_url: "https://docs.empresa.com/runbooks/billing-burn-rate"
```

---

## 6. Cultura de Post-Mortems Blameless (Sem Culpa)

Perante qualquer incidente P1 ou P2, a equipe DEVE conduzir um post-mortem blameless em até 72 horas após a restauração do serviço:

1. **Princípio Fundamental:** "Erros humanos são sintomas de falhas sistêmicas no design da ferramenta, processo ou automação, nunca a causa raiz."
2. **Cronologia Minuto a Minuto:** Linha do tempo dos fatos desde a introdução do bug até a detecção, mitigação e resolução final.
3. **Análise dos 5 Porquês:** Foco nas defesas ausentes (por que o teste de regressão não pegou? Por que o canary não reverteu automaticamente?).
4. **Action Items com Donos e Deadlines:** Tarefas práticas que impossibilitam a ocorrência da mesma falha no futuro.
