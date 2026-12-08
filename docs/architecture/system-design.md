# System Design: Lamed — Portal de Conteúdo (reescrita)

<!-- Fonte canônica: templates/architecture/system-design.md (guia-system-design-sistemas-distribuidos.md §1, The 4-Step Blueprint) — instalado por SYSD-02 -->

> Documento vivo. Seções 1 e 2 são preenchidas no setup; as demais evoluem com ADRs em `docs/adrs/`.

## 1. Escopo e Requisitos

### 1.1. Requisitos Funcionais Essenciais
- Servir bundles de conteúdo (HTML+CSS+JS) com SEO estático e navegação por 8 níveis.
- CRUD administrativo de artigos, vídeos e listas de bundles (Firebase).
- Renderizar vídeos YouTube via embed lazy (lista de 68 vídeos com fallback JSON).
- Painel Teen com base de interações (`teen-bases`, abraços) — contrato local por enquanto.
- Analytics (GA Data API) e Search Console para métricas de conteúdo.

### 1.2. Fora do Escopo (explicitamente descartado)
- Autenticação multi-tenant / sistema de contas de leitor.
- Paginação/comércio (checkout) — página de apoio é conteúdo estático.
- Mobile nativo; streaming de vídeo próprio (usa YouTube).

### 1.3. Requisitos Não-Funcionais (QARs)
| Atributo | Meta | Como medir |
| :--- | :--- | :--- |
| Disponibilidade | 99,5% mensal (Firebase + CDN) | uptime do host estático |
| Latência | p95 < 500 ms no carregamento de bundle | Lighthouse/field data |
| Consistência | AP (Firestore, modelo eventual; leituras de cache) | — |
| Durabilidade | RPO ≈ 24h (export Firestore manual) | backup/snapshot |

## 2. Estimativas de Ordem de Grandeza (Back-of-the-Envelope)
| Métrica | Estimativa (hoje) | Estimativa (5 anos) | Base de cálculo |
| :--- | :--- | :--- | :--- |
| Usuários ativos diários (DAU) | ~150 | ~1.000 | 11.871 visits/mês ÷ 30 |
| QPS de leitura / escrita | 0,05 / 0,001 | 0,4 / 0,01 | DAU × ações / 86 400 s; pico = 2-3× |
| Storage total | ~500 MB | ~5 GB | 122 registros de conteúdo × ~4 MB (bundles) |
| Largura de banda | ~2 MB/s em pico | ~10 MB/s | QPS × payload médio (bundles ~24 KB) |
| Cache (RAM) | ~10 MB | ~100 MB | Pareto 80/20 dos 122 bundles |

## 3. Arquitetura de Alto Nível (High-Level Design)
[Diagrama C4 nível 1-2 (Mermaid) com fronteiras Frontend / Client Edge · Ingress / BFF · Backend Core · Persistência · Mensageria.]

## 4. Deep Dive e Gargalos
### 4.1. Consistência de Dados (CAP / PACELC)
[Decisão CP ou AP; quóruns N/R/W quando aplicável (W + R > N em caminhos críticos).]
### 4.2. Camada de Borda e Roteamento
[DNS/Anycast, CDN e cache-busting, LB L4/L7 com health checks, terminação TLS.]
### 4.3. Persistência e Sharding
[Paradigma (SQL/NoSQL/NewSQL), replicação, shard key e mitigação de hot partitions.]
### 4.4. Caching
[Topologia, estratégia de escrita, evicção e mitigação de stampede/avalanche/penetration.]
### 4.5. Assincronismo e Mensageria
[Filas vs. logs de eventos, semântica de entrega, idempotência, Outbox, DLQ com alertas, backpressure.]
### 4.6. Observabilidade
[Logs estruturados, métricas RED/USE e tracing OpenTelemetry.]

## 5. Decisões Registradas
| ADR | Decisão |
| :--- | :--- |
| [docs/adrs/NNNN-*.md] | [resumo] |
