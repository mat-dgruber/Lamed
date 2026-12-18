---
name: engenharia-banco-dados
description: "Engenharia de Banco de Dados, Schemas Resilientes (3NF, UUIDv7/BIGINT, RCSI, Expand and Contract) e Caching In-Memory."
version: 1.0.0
priority: P0
trigger: model_decision
paths: ["**/*.sql", "**/migrations/**", "**/alembic/**", "**/prisma/**", "**/db/**", "**/database/**", "**/models/**", "**/repositories/**", "**/entities/**", "**/schema*.*"]
globs: ["**/*.sql", "**/migrations/**", "**/alembic/**", "**/prisma/**", "**/db/**", "**/database/**", "**/models/**", "**/repositories/**", "**/entities/**", "**/schema*.*"]
---

# Checklist de Engenharia de Banco de Dados e Caching (`.agents/rules/engenharia-banco-dados.md`)

<!-- Fonte canônica: templates/rules/engenharia-banco-dados.md (guides/database/guia-engenharia-banco-dados-schemas-resilientes.md) — instalado por DBENG-01 -->

Regra sob demanda (`model_decision`): aplique este checklist em modelagem de dados, criação de DDL, migrações e rotas de cache in-memory. Itens abertos bloqueiam a aprovação de PRs e deploys. Guia completo em `.agents/ai-guides/guides/database/guia-engenharia-banco-dados-schemas-resilientes.md`.

## 🚫 Catálogo de Anti-Padrões Fatais (O que NUNCA fazer)

1. ❌ **`SELECT *` em Produção:** Destrói a performance ao forçar I/O de colunas desnecessárias e impedir o uso de Covering Indexes (`INCLUDE`).
2. ❌ **`WITH (NOLOCK)` como Solução de Contenção:** Gera leituras sujas, duplicação de linhas e leitura de transações abortadas. A solução canônica é ativar o **RCSI (`READ_COMMITTED_SNAPSHOT ON`)**.
3. ❌ **`UUIDv4` Randômico em Clustered Index:** Gera fragmentação destrutiva de árvores B-Tree e tempestades de page splits. Use estritamente `UUIDv7` (time-ordered) ou `BIGINT IDENTITY`.
4. ❌ **Migração Destrutiva Direta (`DROP COLUMN` ou `DROP TABLE` em etapa única):** Derruba instâncias ativas da aplicação que mantêm queries em voo. Exija sempre o padrão **Expand and Contract** em 3 fases.
5. ❌ **Criação Bloqueante de Índices:** Criar índices em tabelas de produção sem flags online trava escritas. Exija `WITH (ONLINE = ON)` no SQL Server (Enterprise/Azure SQL; na edição Standard, agende janela de manutenção) e `CONCURRENTLY` no PostgreSQL.
6. ❌ **Cache Sem Defesa Contra Cache Stampede (Thundering Herd):** Quando uma chave quente expira, milhares de requisições simultâneas colapsam o banco relacional. Exija Single-Flight Distributed Mutex (`SET lock:{key} <token> NX PX <ms>`, liberado por compare-and-delete em Lua) ou algoritmo **XFetch**.
7. ❌ **`KEYS *` ou `DEL` Síncrono de Grandes Estruturas no Redis:** Trava o loop de eventos de thread única do Redis por centenas de milissegundos. Use estritamente `SCAN` iterativo e **`UNLINK`** assíncrono.
8. ❌ **Tipos Cegos e Ilimitados (`NVARCHAR(MAX)` ou `TEXT` para campos com tamanho semântico):** Destrói a estimativa de memória de execução do otimizador de queries. Defina limites precisos e constraints `CHECK`.
9. ❌ **Predicados Não SARGable:** Aplicar funções sobre colunas indexadas no `WHERE` (ex: `WHERE YEAR(Data) = 2026`) invalida o uso de índices (Index Scan em vez de Index Seek).
10. ❌ **Queries N+1 via ORM:** Disparar dezenas ou centenas de consultas SQL individuais dentro de loops em vez de utilizar `JOIN`, `Include` ou consultas em lote com projeção explícita.
11. ❌ **Alteração de Schema Sem Atualização de Documentação/ERD (`/db-documentar`):** Modificar tabelas, colunas, chaves primárias/estrangeiras, tipos, constraints ou índices em migrations ou modelos ORM sem rodar a skill `/db-documentar` e atualizar `docs/database/database-schema.md`. Isso gera cegueira arquitetural, quebra de contratos entre serviços e descompasso na linhagem de dados.
12. ❌ **Tabelas de Domínio no Schema `public` ou RLS Inseguro (PostgreSQL/AlloyDB):** Criar entidades de negócio em `public`, usar `SET` de sessão sob connection pooling ou conceder `BYPASSRLS` à role de aplicação. Use schema dedicado (`app`), `FORCE ROW LEVEL SECURITY` e `SET LOCAL` com `NULLIF` fail-closed.
13. ❌ **Transação Aberta Durante I/O Externo:** Manter transação de banco ativa enquanto aguarda chamadas HTTP/APIs externas. Separe em duas transações curtas (ingestão idempotente com `UNIQUE` + processamento/outbox).

---

## 📊 Regra Compulsória de Documentação de Dados (`/db-documentar`)

> [!IMPORTANT]
> **Toda e qualquer alteração de esquema (DDL, migrações, modelos ORM/ODM, colunas, tabelas ou relacionamentos) OBRIGA a execução imediata e autônoma da skill `/db-documentar`.**

### Protocolo de Execução Mandatório:
1. **Gatilho Automático:** Sempre que arquivos em `migrations/`, `db/`, scripts `.sql`, `schema.prisma`, `models.py`, `entities/` ou quaisquer arquivos de modelagem relacional/NoSQL forem criados, modificados ou excluídos.
2. **Ação Autônoma do Agente:** O agente DEVE rodar `/db-documentar` sem esperar comando explícito do usuário.
3. **Artefatos Obrigatórios em `docs/database/database-schema.md`:**
   - **Diagrama Mermaid `erDiagram`:** Sintaticamente válido (sem parênteses nos tipos, cardinalidades estritas `||--o{`, etc.), validado por `db_erd_linter.py`.
   - **Dicionário de Dados com Escala de Confiança:** Cada entidade e coluna com nível explícito (`🟢 CONFIRMADO`, `🟡 INFERIDO`, `🔴 LACUNA`), tipo e descrição de negócio.
   - **Matriz de Linhagem Transacional:** Mapeamento de "Quem Lê", "Quem Escreve" e ciclo de vida.
   - **Matriz de Integridade Referencial:** PKs, FKs e regras de exclusão/atualização.
   - **Classificação LGPD/GDPR:** Identificação de campos com Dados Pessoais ou Dados Sensíveis.
4. **Gate de Aprovação:** A ausência de sincronização em `docs/database/database-schema.md` quando há diffs em estruturas de dados bloqueia commits (`/commit-e-documentar`), revisões (`/review`) e merges de PRs.

---

## ✅ Checklist de Homologação e Code Review de Banco de Dados

Antes de aprovar Pull Requests ou subir novas migrações e rotas de cache para produção, verifique:

- [ ] **Sincronização Compulsória de Documentação e ERD (`/db-documentar`):** Se este PR alterou tabelas, colunas, chaves, índices, migrações DDL ou modelos ORM, o documento `docs/database/database-schema.md` foi atualizado via `/db-documentar` com diagrama Mermaid válido, dicionário com escala de confiança e classificação LGPD?

- [ ] **Chaves Primárias (PK):** Toda tabela possui PK explícita e sequencial (`BIGINT IDENTITY` para OLTP interno; `UUIDv7` time-ordered para sistemas distribuídos)?
- [ ] **Integridade Soberana no Storage Engine:** Relacionamentos possuem `FOREIGN KEY` explícita com regra clara (`ON DELETE NO ACTION / RESTRICT`)? Status e valores possuem constraints `CHECK` semânticas?
- [ ] **Normalização 3NF:** O schema foi modelado na 3ª Forma Normal? Qualquer desnormalização está formalmente justificada por medições empíricas de profiling?
- [ ] **Concorrência Não Bloqueante (RCSI):** Em SQL Server, a base opera com `READ_COMMITTED_SNAPSHOT ON`? O `tempdb` possui múltiplos data files dimensionados para os núcleos de CPU?
- [ ] **Auditoria por Temporal Tables:** Tabelas com histórico de auditoria utilizam `SYSTEM_VERSIONING = ON` nativo com política de retenção automática configurada?
- [ ] **Índices Compostos e Covering:** A ordem das colunas no índice composto segue **Igualdade $\to$ Faixa/Sort $\to$ `INCLUDE`**?
- [ ] **Zero-Downtime:** A migração segue o ciclo **Expand and Contract** (adição não-destrutiva, escrita dupla, backfill em lote e remoção tardia)?
- [ ] **Índices Online:** A criação de índices em tabelas ativas inclui `WITH (ONLINE = ON)` (SQL Server) ou `CONCURRENTLY` (PostgreSQL)?
- [ ] **Resiliência do Cache In-Memory:** As operações de cache implementam Single-Flight Mutex (`lock:{key}`) ou algoritmo XFetch contra Cache Stampede?
- [ ] **TTL com Jitter:** Os tempos de expiração de chaves de cache incluem jitter aleatório (+10% a 15%) para evitar Cache Avalanche?
- [ ] **Comandos Seguros no Redis:** A desalocação de chaves massivas utiliza `UNLINK` e inspeções iterativas usam `SCAN`?
- [ ] **PostgreSQL/AlloyDB & Lakehouse:** Entidades residem em schema dedicado (`app`), RLS usa `SET LOCAL` + `NULLIF` fail-closed sem `BYPASSRLS`, escolha `jsonb` vs `json` considera armazenamento/consulta e relatórios híbridos avaliam federação direta com Apache Iceberg antes de criar ETLs extras?
