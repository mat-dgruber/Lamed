---
name: engenharia-banco-dados
description: "Engenharia de Banco de Dados, Schemas Resilientes (3NF, UUIDv7/BIGINT, RCSI, Expand and Contract) e Caching In-Memory."
version: 1.0.0
priority: P0
trigger: model_decision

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
7. ❌ **`KEYS *` ou `DEL` Síncrono de Grandes Estruturas no Redis:** Trava o loop de eventos de thread única do Redis por centenas de milissegundos. Use estritamente `SCAN` iterativo e **`UNLINK`**.
8. ❌ **Tipos Cegos e Ilimitados (`NVARCHAR(MAX)` ou `TEXT` para campos com tamanho semântico):** Destrói a estimativa de memória de execução do otimizador de queries. Defina limites precisos e constraints `CHECK`.
9. ❌ **Predicados Não SARGable:** Aplicar funções sobre colunas indexadas no `WHERE` (ex: `WHERE YEAR(Data) = 2026`) invalida o uso de índices (Index Scan em vez de Index Seek).
10. ❌ **Queries N+1 via ORM:** Disparar dezenas ou centenas de consultas SQL individuais dentro de loops em vez de utilizar `JOIN`, `Include` ou consultas em lote com projeção explícita.
11. ❌ **Alteração de Schema Sem Atualização de Documentação/ERD (`/db-documentar`):** Modificar estruturas em migrations ou modelos ORM sem atualizar `docs/database/database-schema.md`.

---

## 📊 Regra Compulsória de Documentação de Dados (`/db-documentar`)

Toda alteração de esquema (DDL, migrações, modelos ORM/ODM, colunas, tabelas ou relacionamentos) exige atualização de `docs/database/database-schema.md` via `/db-documentar`.

### Protocolo
1. Acione `/db-documentar` quando arquivos de modelagem forem criados, alterados ou removidos.
2. Inclua diagrama Mermaid `erDiagram`, dicionário de dados com nível de confiança, linhagem transacional, integridade referencial e classificação LGPD/GDPR.
3. A ausência de sincronização bloqueia commits, revisões e merges relacionados a mudanças de schema.

---

## ✅ Checklist de Homologação e Code Review de Banco de Dados

- [ ] **Documentação e ERD:** Se houve mudança estrutural, `docs/database/database-schema.md` foi atualizado com diagrama, dicionário e classificação LGPD?
- [ ] **Chaves primárias:** Toda tabela tem PK explícita adequada (BIGINT para OLTP interno; UUIDv7 para sistemas distribuídos)?
- [ ] **Integridade:** Há FKs, regras de exclusão claras e constraints semânticas?
- [ ] **Normalização:** Schema em 3NF; desnormalização justificada por profiling?
- [ ] **Concorrência:** SQL Server usa RCSI quando aplicável?
- [ ] **Auditoria:** Tabelas históricas usam temporal tables ou eventos com retenção definida?
- [ ] **Índices:** Índices compostos ordenam igualdade, faixa/sort e INCLUDE?
- [ ] **Zero downtime:** Migrações seguem Expand and Contract?
- [ ] **Índices online:** SQL Server usa ONLINE quando disponível; PostgreSQL usa CONCURRENTLY?
- [ ] **Cache:** Há Single-Flight ou XFetch contra Cache Stampede, TTL com jitter e Redis SCAN/UNLINK para grandes conjuntos?
