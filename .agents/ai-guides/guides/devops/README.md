# Engenharia DevOps, CI/CD, Kubernetes & SRE

Bem-vindo à vertical canônica de **DevOps, Infraestrutura como Código (IaC), Orquestração de Contêineres e Confiabilidade de Sites (SRE)** da Casa Publicadora Brasileira.

Este diretório estabelece os padrões normativos, arquiteturais e operacionais para a entrega contínua, resiliência de infraestrutura e observabilidade de todos os sistemas corporativos.

---

## 🧭 Guias Normativos da Vertical

1. **[CI/CD Defensivo & Pipelines Seguras](guia-devops-ci-cd-pipelines-seguras.md)**
   - Automação determinística via GitHub Actions e GitLab CI.
   - Eliminação de credenciais estáticas de longa duração via federação de identidade OIDC (OpenID Connect).
   - Fixação rígida por hash SHA-256 de todas as Actions de terceiros.
   - Segurança da cadeia de suprimentos: conformidade SLSA Level 3, geração de SBOM (Software Bill of Materials no padrão CycloneDX) e assinatura de artefatos com Sigstore/Cosign.
   - Estratégias de release e deploy zero-downtime: Progressive Canary e Blue-Green com ArgoCD/Flux.

2. **[Infraestrutura como Código (IaC), Contêineres & Kubernetes](guia-infraestrutura-iac-containers-kubernetes.md)**
   - Engenharia de contêineres: Dockerfiles multi-stage, bases `cgr.dev/chainguard` e Distroless, execução estrita como `USER nonroot`, buildkit cache mounts (`--mount=type=cache`) e varredura de CVEs via Trivy.
   - Hardening de Kubernetes: Pod Security Standards nível `Restricted`, NetworkPolicies em modo `default-deny`, probes de ciclo de vida (`startupProbe`, `livenessProbe`, `readinessProbe`) e autoscaling orientado a eventos via KEDA.
   - Infraestrutura como Código com OpenTofu / Terraform: state backend remoto com criptografia e distributed lease/lock, modularização DRY, detecção contínua de drifts e linting via TFLint.

3. **[Observabilidade, Telemetria & Engenharia SRE](guia-observabilidade-sre-telemetria.md)**
   - As 3 Colunas da Telemetria: Logs estruturados em formato JSON com correlação de traces, métricas RED (Rate, Errors, Duration) e traces distribuídos via OpenTelemetry e W3C Baggage.
   - Engenharia de Confiabilidade de Sites (SRE): Indicadores de Nível de Serviço (SLIs), Objetivos de Nível de Serviço (SLOs com alvo $\ge 99.9\%$), orçamentos de erro (*Error Budgets*) e alertas baseados em taxa de queima (*Multi-Window Multi-Burn-Rate Alerts*).
   - Gestão de Incidentes: Runbooks executáveis, automação de mitigação e cultura de Post-mortems Blameless.

---

## 📊 Matriz DORA de Maturidade DevOps

A governança corporativa avalia todas as equipes técnicas através das quatro métricas cardeais do *DevOps Research and Assessment* (DORA):

| Métrica DORA | Nível Baixo | Nível Médio | Nível Alto (Padrão CPB) | Nível Elite |
|---|:---:|:---:|:---:|:---:|
| **Deployment Frequency (DF)** | Entre 1 mês e 6 meses | Entre 1 semana e 1 mês | **Múltiplas vezes por semana** | Múltiplas vezes por dia |
| **Lead Time for Changes (LTTC)** | Entre 1 mês e 6 meses | Entre 1 semana e 1 mês | **Menor que 1 dia (< 24h)** | Menor que 1 hora |
| **Change Failure Rate (CFR)** | 46% - 60% | 31% - 45% | **0% - 15%** | 0% - 5% |
| **Failed Deployment Recovery Time (FDRT)** | Mais de 1 semana | Entre 1 dia e 1 semana | **Menor que 1 hora (< 60m)** | Menor que 15 minutos |

---

## 🤖 Especialistas & Ferramentas Associadas
- **Auditor Especializado (Read-Only):** [`agents/devops-reviewer.md`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/agents/devops-reviewer.md)
- **Implementador Especializado (Read-Write):** [`agents/devops-engineer.md`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/agents/devops-engineer.md)
- **Skill de Auditoria & Linters:** [`/devops-audit`](file:///Users/matheus.diniz_1/Documents/GitHub/ai-guides/skills/devops/devops-audit/SKILL.md)
