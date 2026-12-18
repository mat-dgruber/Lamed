# 🗄️ Guia de Engenharia de Banco de Dados, Schemas Resilientes e Caching

<div align="center">

[![Category](https://img.shields.io/badge/Pilar-Data%20Engineering%20%26%20Persistence-0284C7?style=for-the-badge)](../../README.md)
[![ADR](https://img.shields.io/badge/ADR-0010%20Institucionalizada-10B981?style=for-the-badge)](../../docs/adrs/0010-acervo-normativo-engenharia-banco-dados-caching.md)
[![Status](https://img.shields.io/badge/Status-Normativo%20Corporativo-7C3AED?style=for-the-badge)](README.md)

<p align="center">
  <b>Diretriz canônica corporativa para modelagem relacional e NoSQL, integridade soberana no storage engine, concorrência não bloqueante (RCSI), migrações seguras sem downtime (*Expand and Contract*), rastreabilidade temporal e arquitetura de cache in-memory de alta performance (Redis / Microsoft Garnet).</b>
</p>

</div>

---

## 🏛️ Visão Geral e Filosofia do Pilar

Na arquitetura de software corporativa, **o banco de dados não é mero depósito de bytes — ele é a fundação de integridade de todo o sistema**. Aplicações nascem, são refatoradas e mudam de framework; os dados, contudo, persistem por décadas.

Este pilar estabelece a paridade entre a velocidade de desenvolvimento e a **resiliência da camada de persistência**, sintetizando os melhores padrões da indústria, as trilhas técnicas do [roadmap.sh/sql](https://roadmap.sh/sql) e [roadmap.sh/redis](https://roadmap.sh/redis), e os requisitos de alta volumetria do ecossistema corporativo:

```mermaid
graph TD
    App[⚡ Aplicação / APIs / Workers] --> CacheLayer{Camada de Cache In-Memory}

    subgraph Caching ["In-Memory Caching (Redis / Garnet)"]
        CacheLayer -->|Hit < 1ms| ReturnFast[Resposta Imediata]
        CacheLayer -->|Miss / Stampede Guard| SingleFlight[Single-Flight Distributed Mutex / XFetch]
    end

    SingleFlight --> RelationalDB[(🗄️ Relational OLTP/HTAP: SQL Server / Postgres / AlloyDB)]
    SingleFlight --> DocumentDB[(📦 Document / NoSQL Store: Firestore / MongoDB)]
    RelationalDB -.->|Federação Iceberg / ELT| Lakehouse[(🏔️ Data Lakehouse: BigQuery / BigLake + Apache Iceberg)]

    subgraph RelationalCore ["Garantias do Storage Engine Relacional"]
        RelationalDB --> Integrity["Integridade: 3NF + Constraints CHECK / FK"]
        RelationalDB --> Concurrency["Concorrência: RCSI / MVCC (Zero Leitura Bloqueante)"]
        RelationalDB --> Temporal["Auditoria: System-Versioned Temporal Tables"]
        RelationalDB --> Indexes["Indexação: Clustered + Non-Clustered INCLUDE + Columnstore"]
        RelationalDB --> Migrations["Evolução: Expand & Contract Zero-Downtime"]
    end
```

---

## 📊 Matriz Comparativa e Seleção de Tecnologias

| Engine / Tecnologia | Perfil de Carga & Casos Ideais | Mecanismos de Concorrência & Isolamento | Vantagens Corporativas | Cuidados e Anti-Padrões a Evitar |
| :--- | :--- | :--- | :--- | :--- |
| **SQL Server (T-SQL)** *(Padrão Primário)* | Sistemas transacionais OLTP corporativos, ERPs, sistemas de gestão e missão crítica. | **RCSI (`READ_COMMITTED_SNAPSHOT ON`)** e Snapshot Isolation via version store no `tempdb`. | Suporte nativo a Temporal Tables, In-Memory OLTP, Índices Columnstore analíticos e alta integração com ecossistema corporativo. | Não rodar em `READ COMMITTED` legado com lock compartilhado; nunca usar UUIDv4 como PK Clustered; monitorar contenção de `tempdb`. |
| **PostgreSQL (16–19)** | Aplicações web modernas, microsserviços multi-tenant e busca vetorial de IA. | MVCC nativo + Row-Level Security (RLS) fail-closed via `set_config(..., true)` (equivalente a `SET LOCAL`, com bind parameter). | `uuidv7()` nativo (PG 18+), `REPACK (CONCURRENTLY)` (PG 19), `JSONB`/GIN, extensões (`pgvector`, PostGIS) e isolamento em schema dedicado (`app`). | Avaliar trade-off de disco `jsonb` vs `json`; requer PgBouncer sob conexões massivas e role sem `BYPASSRLS`; `REPACK (CONCURRENTLY)` não é MVCC-safe (transações antigas podem ver a tabela vazia) e adquire `ACCESS EXCLUSIVE` na troca final. |
| **AlloyDB for PostgreSQL** *(HTAP Cloud)* | Cargas transacionais pesadas e consultas analíticas híbridas em nuvem. | MVCC + RLS + **Columnar Engine** para aceleração de leitura. | Compatibilidade PostgreSQL + acesso direto a tabelas **Apache Iceberg** em Object Storage (Preview, PostgreSQL 18+; evite em produção crítica até GA). | Custo fixo superior ao Cloud SQL para workloads triviais; manter transações curtas fora de I/O externo. |
| **Data Lakehouse (BigQuery / BigLake + Iceberg)** | OLAP, relatórios gerenciais, histórico frio e analytics em larga escala. | ACID em formato aberto (**Apache Iceberg** com *time travel* e schema evolution). | Zero vendor lock-in em Object Storage + governança fina por linha/coluna via BigLake sem duplicação. | Não usar para OLTP de baixa latência; manter fronteira clara com o banco transacional. |
| **MySQL (InnoDB)** | Aplicações web tradicionais, leitura massiva e estruturas simples. | MVCC com InnoDB Undo Logs e Next-Key Locks. | Simplicidade operacional, ampla adoção de mercado e suporte a particionamento. | Clustering compulsório na chave primária; cuidado com collation `utf8mb4` e locks de gap em leituras repetíveis. |
| **Firebase Firestore** *(NoSQL)* | Aplicações mobile em tempo real, sincronização offline-first e catálogo flexível. | Consistência forte por documento, ACID em transações multi-documento com limite estrito de escrita. | Escalabilidade global automática, SDKs reativos em tempo real e offline out-of-the-box. | Modelo de custo por leitura/escrita exige desnormalização deliberada; falta de joins nativos e agregações complexas. |
| **Redis / Valkey / Garnet** *(Cache/In-Memory)* | Cache de baixa latência (<1ms), controle de sessão, distributed lock, rate limiting e filas reativas. | Single-threaded event loop (Redis/Valkey) ou multi-threaded concorrente nativo (**Garnet**). | Estruturas de dados ricas (Hashes, Sorted Sets, Streams, HyperLogLog, Bitmaps) e altíssimo throughput. | Nunca usar comandos $\mathcal{O}(N)$ bloqueantes (`KEYS *`); proibido `DEL` em estruturas gigantes (usar `UNLINK`); proteger contra Cache Stampede. |

---

## 🧭 Guias e Documentos Normativos Integrados

1. **[Guia Corporativo de Engenharia de Banco de Dados e Schemas Resilientes](guia-engenharia-banco-dados-schemas-resilientes.md)**:
   - Diretriz normativa mestre (12 seções).
   - Heurísticas executáveis integradas ao orquestrador `/setup` (`DBENG-01..07`).
   - Padrão **Expand and Contract** detalhado com snippets T-SQL e migrações seguras.
   - Padrões de caching in-memory com defesa contra Cache Stampede (Single-Flight Mutex e XFetch).
2. **[ADR 0010: Institucionalização do Acervo Normativo de Banco de Dados](../../docs/adrs/0010-acervo-normativo-engenharia-banco-dados-caching.md)**:
   - Registro arquitetural formal da decisão corporativa.
3. **Subagentes Especialistas de Banco de Dados**:
   - `agents/database-architect.md` (`@database-architect`): Construtor e desenhista ativo de schemas, índices, migrações e caching.
   - `agents/database-reviewer.md` (`@database-reviewer`): Auditor estático e revisor independente de DDL, ORM e migrações.
