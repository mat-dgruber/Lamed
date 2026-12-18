---
title: Guia Corporativo de Engenharia de Banco de Dados, Schemas Resilientes e Caching
description: Diretriz normativa corporativa para modelagem relacional e NoSQL, integridade soberana no storage engine, concorrência não bloqueante (RCSI), migrações zero-downtime (Expand and Contract), temporal tables e caching in-memory de alta performance (Redis / Microsoft Garnet).
version: 1.2.1
date: 2026-12-07
author: Comitê Corporativo de Arquitetura & Engenharia de Software
---

<!-- markdownlint-disable MD022 MD025 MD031 MD032 MD040 MD026 -->

<!--
LOG DE MANUTENÇÃO E ALTERAÇÕES DO DOCUMENTO

| Data          | Autor                                                      | Descrição da Alteração                                                                 |
| ------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 2026-11-05    | Matheus Diniz                                              | Criação do Guia Técnico Oficial de Engenharia de Banco de Dados, Schemas Resilientes    |
|               |                                                            | e Caching In-Memory (v1.0.0) sob ADR 0010, contemplando SQL Server, Redis, Garnet,     |
|               |                                                            | Postgres, MySQL, Firestore e integração com roadmaps da indústria (roadmap.sh).       |
| 2026-11-05    | Matheus Diniz                                              | v1.1.0 — DBENG-03 usa classes POSIX no when e exige ALGORITHM=INPLACE/INSTANT;        |
|               |                                                            | DBENG-04 avalia defesa anti-stampede por repositório (não por linha). Bloco v2.        |

| 2026-12-07    | Matheus Diniz                                              | v1.2.1 — Ressalva de MVCC e ACCESS EXCLUSIVE no REPACK (CONCURRENTLY) do PG 19; nota    |
|               |                                                            | de PG 18+ para uuidv7() no AlloyDB (RISK-02 e NIT-03 da revisão do PR #41).           |

=================================================================================
-->

# 🗄️ Guia Corporativo de Engenharia de Banco de Dados, Schemas Resilientes e Caching

> **Manifesto de Engenharia de Dados:** _Aplicações nascem, são refatoradas e mudam de framework; os dados, contudo, persistem por décadas. A integridade dos dados nunca é negociável: ela reside primariamente no storage engine, e não apenas no código da aplicação._

Este guia estabelece o padrão canônico corporativo para modelagem de dados, concorrência transacional, indexação de alta performance, migrações seguras sem downtime (*Zero-Downtime Schema Evolution*) e camadas de cache in-memory de baixa latência.

---

## ⚙️ Heurísticas Executáveis

Bloco lido pelo orquestrador `/setup` e validado por `skills/setup/scripts/verify_setup.py`.

```yaml heuristics
guide: engenharia-banco-dados
version: 5
requires: []
heuristics:
  - id: DBENG-01
    title: Checklist de engenharia de banco de dados e anti-padrões em .agents/rules/engenharia-banco-dados.md
    when: "! test -f .agents/rules/engenharia-banco-dados.md"
    do: |
      mkdir -p .agents/rules
      awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/engenharia-banco-dados.md" > .agents/rules/engenharia-banco-dados.md
    update: |
      if test -f .agents/rules/engenharia-banco-dados.md && grep -q '<!-- Fonte canônica:' .agents/rules/engenharia-banco-dados.md && { grep -q '^\(paths\|globs\): \[' .agents/rules/engenharia-banco-dados.md || ! grep -q '^paths:' .agents/rules/engenharia-banco-dados.md; }; then
        awk 'NR==1&&/^---$/{fm=1;print;next} fm&&/^---$/{fm=0} fm&&/^(paths|globs): \[/{next} {print}' "$AI_GUIDES_RUNTIME/templates/rules/engenharia-banco-dados.md" > .agents/rules/engenharia-banco-dados.md
      fi
      if test -f .claude/rules/engenharia-banco-dados.md && grep -q '<!-- Fonte canônica:' .claude/rules/engenharia-banco-dados.md && ! grep -q '^paths:' .claude/rules/engenharia-banco-dados.md; then
        cp "$AI_GUIDES_RUNTIME/templates/rules/engenharia-banco-dados.md" .claude/rules/engenharia-banco-dados.md
      fi
    verify: "grep -q 'Expand and Contract' .agents/rules/engenharia-banco-dados.md && ! grep -q '^\\(paths\\|globs\\): \\[' .agents/rules/engenharia-banco-dados.md"

  - id: DBENG-02
    title: Verificação de migrações sem downtime com o padrão Expand and Contract (§7)
    when: |
      git grep -i -E "drop column|drop table" -- "migrations/**" "**/migrations/**" "db/**" 2>/dev/null | grep -v -E "down|rollback|test" >/dev/null 2>&1
    do: |
      agent: Conforme §7 deste guia, migrações destrutivas com DROP COLUMN ou DROP TABLE não devem ser executadas em etapa única em ambientes com tráfego contínuo.
      Adote o padrão Expand and Contract:
      1. Adicione a nova estrutura como opcional (Expand);
      2. Mantenha suporte a leitura/escrita dupla na aplicação e execute o backfill de dados;
      3. Apenas após a desconexão completa do código legado, execute a limpeza (Contract) em migração tardia separada.
    verify: "! git grep -i -E 'drop column|drop table' -- 'migrations/**' '**/migrations/**' 'db/**' 2>/dev/null | grep -v -E 'down|rollback|test'"
    optional: true

  - id: DBENG-03
    title: Índices criados com flag não bloqueante em produção (ONLINE = ON ou CONCURRENTLY) (§4)
    when: |
      git grep -i -E "create (unique )?index" -- "migrations/**" "**/migrations/**" "db/**" 2>/dev/null | grep -v -i -E "online[[:space:]]*=[[:space:]]*on|concurrently|algorithm[[:space:]]*=[[:space:]]*(inplace|instant)" >/dev/null 2>&1
    do: |
      agent: Conforme §4 deste guia, a criação de índices em tabelas de produção deve utilizar opções online não bloqueantes:
      - SQL Server: CREATE INDEX ... WITH (ONLINE = ON);
      - PostgreSQL: CREATE INDEX CONCURRENTLY ...;
      - MySQL (InnoDB): CREATE INDEX ... ALGORITHM=INPLACE, LOCK=NONE;
      Ajuste os scripts de migração para incluir a respectiva flag conforme a engine adotada.
    verify: |
      ! git grep -i -E 'create (unique )?index' -- 'migrations/**' '**/migrations/**' 'db/**' 2>/dev/null | grep -v -i -E 'online[[:space:]]*=[[:space:]]*on|concurrently|algorithm[[:space:]]*=[[:space:]]*(inplace|instant)'
    optional: true

  - id: DBENG-04
    title: Defesa contra Cache Stampede em rotas e serviços com caching in-memory (§8)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" backend && git grep -q -i -E 'redis\.(get|set)\(' -- ':!node_modules' ':!vendor' ':(exclude,glob)**/test*/**' ':(exclude,glob)**/*test*' ':!.agents' ':!docs' ':!*.md' 2>/dev/null && ! git grep -q -i -E 'single[-_]?flight|xfetch|redlock|mutex|[^[:alnum:]_]nx[^[:alnum:]_]' -- ':!node_modules' ':!vendor' ':(exclude,glob)**/test*/**' ':(exclude,glob)**/*test*' ':!.agents' ':!docs' ':!*.md' 2>/dev/null
    do: |
      agent: Conforme §8 deste guia, operações de cache de alto volume devem implementar defesas ativas contra Cache Stampede (Thundering Herd):
      1. Utilize Distributed Mutex (Single-Flight Pattern via SET lock_key token NX PX 5000) para que apenas uma requisição consulte o banco relacional e popule o cache no miss;
      2. Ou aplique o algoritmo probabilístico XFetch para reaquecer chaves quentes em background antes da expiração física do TTL.
    verify: |
      ! git grep -q -i -E 'redis\.(get|set)\(' -- ':!node_modules' ':!vendor' ':(exclude,glob)**/test*/**' ':(exclude,glob)**/*test*' ':!.agents' ':!docs' ':!*.md' 2>/dev/null || git grep -q -i -E 'single[-_]?flight|xfetch|redlock|mutex|[^[:alnum:]_]nx[^[:alnum:]_]' -- ':!node_modules' ':!vendor' ':(exclude,glob)**/test*/**' ':(exclude,glob)**/*test*' ':!.agents' ':!docs' ':!*.md' 2>/dev/null
    optional: true

  - id: DBENG-05
    title: AGENTS.md referencia o guia de engenharia de banco de dados
    when: "! grep -q 'guia-engenharia-banco-dados-schemas-resilientes' AGENTS.md 2>/dev/null"
    do: |
      agent: Acrescente ao AGENTS.md, na seção de guias normativos corporativos, a linha:
      "- **Engenharia de Banco de Dados & Caching:** Siga `.agents/ai-guides/guides/database/guia-engenharia-banco-dados-schemas-resilientes.md` (3NF base, UUIDv7 vs BIGINT, RCSI em SQL Server, Temporal Tables, migrações Expand-and-Contract sem downtime, índices com INCLUDE e mitigação de Cache Stampede via Single-Flight/XFetch no Redis; checklist em `.agents/rules/engenharia-banco-dados.md`)."
    verify: "grep -q 'guia-engenharia-banco-dados-schemas-resilientes' AGENTS.md"

  - id: DBENG-06
    title: Habilitação de concorrência não bloqueante (RCSI em SQL Server ou MVCC) (§5)
    when: |
      test -f appsettings.json && grep -q -i "sqlserver" appsettings.json 2>/dev/null && ! grep -q -i "Snapshot" appsettings.json 2>/dev/null
    do: |
      agent: Em aplicações que utilizam SQL Server, garanta que a base de dados opere com Read Committed Snapshot Isolation (RCSI):
      ALTER DATABASE [SeuBanco] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
      Isso elimina bloqueios entre leituras e escritas sem a necessidade de hints destrutivos como NOLOCK.
    verify: "test ! -f appsettings.json || ! grep -q -i 'sqlserver' appsettings.json 2>/dev/null || grep -q -i 'Snapshot' appsettings.json 2>/dev/null"
    optional: true

  - id: DBENG-07
    title: Documentação reversa de dados e diagrama ERD Mermaid em docs/database/database-schema.md (§11)
    when: |
      sh "$AI_GUIDES_RUNTIME/templates/detect_stack.sh" backend && (test -d migrations || test -d db || test -d prisma || git grep -q -i -E "create table|schema\.prisma|models\.Model|Base = declarative_base|Table\(" 2>/dev/null) && ! test -f docs/database/database-schema.md
    do: |
      agent: Conforme §11 deste guia, todo repositório que possui entidades ou esquemas relacionais/NoSQL DEVE manter o documento canônico `docs/database/database-schema.md` atualizado via skill `/db-documentar`.
      Execute a skill `/db-documentar` para inspecionar os modelos e migrações existentes e gerar o documento estruturado com diagrama Mermaid `erDiagram`, Dicionário de Dados com escala de confiança (🟢/🟡/🔴), matriz de linhagem transacional e classificação LGPD.
    verify: "test -f docs/database/database-schema.md && grep -q 'erDiagram' docs/database/database-schema.md"
    optional: true
```

---

## 1. 🏛️ Filosofia de Dados & Integridade Soberana no Storage Engine

A camada de banco de dados é a única fronteira perene de um sistema. Mudanças de bibliotecas de validação, migração de microsserviços ou reescritas de API nunca devem colocar em risco a consistência e a veracidade das informações corporativas.

### 1.1 Os Quatro Princípios Fundamentais
1. **A Integridade Mora no Engine:** Toda regra de formato, unicidade e relacionamento deve ser validada por constraints no banco de dados (`FOREIGN KEY`, `CHECK`, `UNIQUE`, `NOT NULL`, constraints de domínio). A validação em código de aplicação (Zod, Pydantic, FluentValidation) existe para fornecer mensagens amigáveis de UX, mas não é garantia de persistência.
2. **3ª Forma Normal (3NF) como Ponto de Partida Obrigatório:** Todo modelo de dados nasce na 3NF (cada atributo depende da chave, de toda a chave e nada mais que a chave). A desnormalização é uma decisão técnica de exceção, só admitida quando métricas reais de profiling apontarem gargalos insuperáveis de leitura.
3. **Imutabilidade e Rastreabilidade por Design:** Dados corporativos críticos (transações financeiras, auditoria, pedidos, status de workflow) não devem ser sobrescritos sem registro histórico. Utilizamos tabelas temporais nativas ou eventos com carimbo de tempo rigoroso.
4. **Respeito ao Custo de Escrita e I/O:** Cada coluna, índice adicional e constraint tem impacto físico no log de transações (LDF no SQL Server, WAL no Postgres). Schemas enxutos garantem alta densidade em memória (Buffer Pool) e baixa latência de I/O.

---

## 2. 🔑 Estratégias de Chaves e Identificadores Primários

A escolha do identificador primário de uma entidade define a topologia física da árvore B-Tree no armazenamento em disco. A má escolha gera fragmentação extrema, page splits frequentes e degradação de inserções.

### 2.1 Comparativo Arquitetural: BIGINT vs UUIDv4 vs UUIDv7

| Característica | `BIGINT IDENTITY` / `BIGSERIAL` | `UUIDv4` (Randômico) | `UUIDv7` (Time-Ordered RFC 9562) |
| :--- | :--- | :--- | :--- |
| **Tamanho Físico** | 8 bytes (Compacto) | 16 bytes (128 bits) | 16 bytes (128 bits) |
| **Ordenação Física** | Monotônica sequencial estrita | Totalmente caótica / randômica | Monotônica temporal nos 48 bits iniciais |
| **Impacto no Clustered B-Tree & WAL** | Mínimo: inserções sempre no final da página (Zero Page Splits) | **Catastrófico:** inserções no meio da árvore geram Page Splits contínuos, menor vazão de inserção e mais volume de WAL por linha que chaves ordenadas (meça no seu hardware/versão antes de citar números) | **Excelente:** inserções sequenciais no tempo preservam a localidade B-Tree e reduzem pressão de escrita em disco e WAL |
| **Geração Distribuída** | Requer coordenação central no banco | Segura sem coordenação no cliente/serviço | Segura sem coordenação no cliente/serviço |
| **Exposição de Volume de Negócio** | Expõe métricas de volume (enumeração simples) | Não expõe volume | Não expõe volume (apenas instante aproximado) |
| **Recomendação Canônica** | **OLTP sequencial enxuto em monólitos ou tabelas filhas internas** | ❌ **Categoricamente banido em Clustered Indexes / tabelas de alto volume** | **Padrão mandatário para sistemas distribuídos, multi-tenant e clientes** |

### 2.2 Implementação Recomendada de UUIDv7
No SQL Server, ao usar `UNIQUEIDENTIFIER` como chave primária clustered, priorize `UUIDv7` (gerado na borda conforme RFC 9562) ou chave substituta sequencial (`NEWSEQUENTIALID()`). No **PostgreSQL 18+ / AlloyDB**, prefira a função nativa `uuidv7()` diretamente no DDL:

```sql
CREATE TABLE app.registros (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    tenant_id UUID NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

> **Compatibilidade:** `uuidv7()` exige PostgreSQL 18+ (no AlloyDB, uma versão com motor PG 18+). Em PG 16/17, gere o UUIDv7 na aplicação ou use `gen_random_uuid()` (UUIDv4) apenas em tabelas de baixo volume.

---

## 3. 🛡️ Modelagem e Tipagem Defensiva

### 3.1 Proibição de Tipos Genéricos e Cegos
- ❌ **Banido:** `NVARCHAR(MAX)` ou `TEXT` para campos com tamanho semântico conhecido (ex: nomes, códigos, status).
- ✅ **Correto:** Defina limites intencionais: `NVARCHAR(150)`, `VARCHAR(50)`, `CHAR(2)` para UFs, `DECIMAL(18, 4)` para moedas e taxas financeiras.

### 3.2 Uso Rigoroso de Constraints Semânticas
Constraints `CHECK` custam quase zero em CPU e protegem o banco contra anomalias catastróficas:

```sql
-- Exemplo T-SQL (SQL Server) de Modelagem Defensiva
CREATE TABLE dbo.Pedidos (
    PedidoId BIGINT IDENTITY(1,1) NOT NULL,
    PublicId UNIQUEIDENTIFIER NOT NULL, -- UUIDv7 gerado na borda (RFC 9562); NEWID() (UUIDv4) proibido em índices de alto volume
    ClienteId INT NOT NULL,
    ValorTotal DECIMAL(18,2) NOT NULL,
    Desconto DECIMAL(18,2) NOT NULL CONSTRAINT DF_Pedidos_Desconto DEFAULT (0.00),
    StatusPedido VARCHAR(20) NOT NULL,
    DataCriacao DATETIME2(7) NOT NULL CONSTRAINT DF_Pedidos_DataCriacao DEFAULT SYSUTCDATETIME(),

    -- Constraints de integridade soberana
    CONSTRAINT PK_Pedidos PRIMARY KEY CLUSTERED (PedidoId),
    CONSTRAINT UQ_Pedidos_PublicId UNIQUE (PublicId),
    CONSTRAINT FK_Pedidos_Cliente FOREIGN KEY (ClienteId) REFERENCES dbo.Clientes(ClienteId) ON DELETE NO ACTION,
    CONSTRAINT CK_Pedidos_ValorPositivo CHECK (ValorTotal >= 0),
    CONSTRAINT CK_Pedidos_DescontoValido CHECK (Desconto >= 0 AND Desconto <= ValorTotal),
    CONSTRAINT CK_Pedidos_StatusValido CHECK (StatusPedido IN ('Pendente', 'Pago', 'Enviado', 'Cancelado'))
);
```

---

## 4. ⚡ Engenharia de Índices e Otimização de Consultas

Índices são estruturas fundamentais de leitura, mas representam débito e sobrecarga direta na escrita (*Write Amplification*). Projetar índices requer compreender o plano de execução e o acesso físico às páginas de dados.

### 4.1 Anatomia de um Índice B-Tree de Alta Performance
1. **Clustered Index (Físico):** Define a ordem física das linhas na tabela. Deve ser **estreito, único e monotônico** para evitar fragmentação de páginas (*page splits*).
2. **Non-Clustered Index (Lógico):** Ponteiro lógico contendo as colunas indexadas mais a chave do Clustered Index (Bookmark).

### 4.2 Regra de Ouro para Índices Compostos
Ao criar um índice composto para consultas com múltiplos predicados, respeite rigorosamente a ordem:
$$\text{Coluna de Igualdade (=)} \longrightarrow \text{Coluna de Faixa / Ordenação (BETWEEN, >, <, ORDER BY)} \longrightarrow \text{Colunas em INCLUDE}$$

```sql
-- Consulta alvo:
-- SELECT Nome, Email, Saldo FROM dbo.Usuarios WHERE TenantId = 42 AND Status = 'Ativo' ORDER BY DataCadastro DESC;

-- Índice Perfeito (Covering Index):
CREATE NONCLUSTERED INDEX IX_Usuarios_Tenant_Status_Data
ON dbo.Usuarios (TenantId, Status, DataCadastro DESC)
INCLUDE (Nome, Email, Saldo)
WITH (ONLINE = ON);
```

> [!IMPORTANT]
> A cláusula **`INCLUDE`** armazena as colunas complementares apenas no nível folha do índice. Isso evita que o engine execute operações caras de **Key Lookup** no Clustered Index, atendendo 100% da consulta diretamente da memória do índice (*Covering Index*).

No **PostgreSQL 18+**, o *skip scan* permite usar um B-Tree multicoluna mesmo sem predicado de igualdade na coluna líder; isso não revoga a ordem acima (Igualdade → Faixa), apenas reduz o custo quando a consulta foge dela. Confirme o plano com `EXPLAIN (ANALYZE, BUFFERS)` (https://www.postgresql.org/docs/release/18.0/, acesso em 2026-12-07).

### 4.3 Índices Filtrados (Partial Indexes)
Reduza o tamanho de árvores B-Tree criando índices restritos apenas aos subconjuntos de linhas que participam de fluxos ativos:

```sql
-- Indexa apenas pedidos que demandam processamento urgente
CREATE NONCLUSTERED INDEX IX_Pedidos_FilaProcessamento
ON dbo.Pedidos (DataCriacao)
INCLUDE (ClienteId, ValorTotal)
WHERE StatusPedido = 'Pendente'
WITH (ONLINE = ON);
```

### 4.4 SARGability: Consultas Otimizáveis
Consultas com funções aplicadas nas colunas do predicado desabilitam o uso de índices (Index Scan em vez de Index Seek):
- ❌ **Não SARGable:** `WHERE YEAR(DataCriacao) = 2026 AND MONTH(DataCriacao) = 11` (Força leitura completa de toda a tabela).
- ✅ **SARGable:** `WHERE DataCriacao >= '2026-11-01' AND DataCriacao < '2026-12-01'` (Executa Index Seek direto e instantâneo).

---

## 5. 🔄 Concorrência, Isolamento e Transações

Em sistemas corporativos concorrentes, conflitos de concorrência geram lentidão, contenção de recursos e travamentos de banco de dados (*deadlocks*).

### 5.1 O Fim das Leituras Bloqueantes: RCSI no SQL Server
No modo padrão legado do SQL Server, leituras geram Shared Locks (`S-Lock`) que bloqueiam escritas (`X-Lock`), levando desenvolvedores inexperientes a disseminar hints destrutivos (`WITH (NOLOCK)`), provocando leituras sujas e dados inconsistentes.

A solução canônica definitiva é a ativação do **Read Committed Snapshot Isolation (RCSI)**:
```sql
ALTER DATABASE [SeuBancoCorporativo]
SET READ_COMMITTED_SNAPSHOT ON
WITH ROLLBACK IMMEDIATE;
```
- **Como funciona:** Leituras não colocam locks nas páginas. Quando uma escrita atualiza uma linha, o estado anterior é gravado no *version store* dentro do **`tempdb`**. Leituras concorrentes leem a versão estável da linha sem qualquer bloqueio mútuo.
- **Cuidados Obrigatórios com o `tempdb`:** Provisione o `tempdb` com múltiplos arquivos de dados de tamanho idêntico (1 arquivo por núcleo de CPU até 8) em armazenamento NVMe de altíssima velocidade para prevenir contenção de alocação de páginas (`PAGELATCH_UP`).

### 5.2 Concorrência Otimista com `RowVersion`
Para proteger contra atualizações concorrentes que sobrescrevem dados (*Lost Updates*) sem recorrer a locks pessimistas pesados:
```sql
ALTER TABLE dbo.Contratos ADD VersaoLinha ROWVERSION NOT NULL;

-- Na atualização pela aplicação:
UPDATE dbo.Contratos
SET Saldo = @NovoSaldo
WHERE ContratoId = @Id AND VersaoLinha = @VersaoOriginal;

-- Se @@ROWCOUNT == 0 -> Dispara conflito de concorrência na aplicação para reprocessamento seguro.
```

---

## 6. ⏱️ Rastreabilidade com Temporal Tables (SQL Server)

Em vez de triggers de auditoria lentos ou tabelas manuais de histórico com inconsistências, o SQL Server oferece tabelas temporais nativas com controle de versão pelo próprio storage engine (*System-Versioned Temporal Tables*).

```sql
CREATE TABLE dbo.ContratosFinanceiros (
    ContratoId INT IDENTITY(1,1) NOT NULL PRIMARY KEY CLUSTERED,
    ClienteId INT NOT NULL,
    ValorLimite DECIMAL(18,2) NOT NULL,
    TaxaJuros DECIMAL(5,4) NOT NULL,

    -- Períodos de validade mantidos pelo sistema
    SysStartTime DATETIME2(7) GENERATED ALWAYS AS ROW START NOT NULL,
    SysEndTime DATETIME2(7) GENERATED ALWAYS AS ROW END NOT NULL,
    PERIOD FOR SYSTEM_TIME (SysStartTime, SysEndTime)
)
WITH (
    SYSTEM_VERSIONING = ON (
        HISTORY_TABLE = dbo.ContratosFinanceirosHistory,
        DATA_CONSISTENCY_CHECK = ON
    )
);

-- Ativação de retenção automática de dados históricos para evitar saturação de disco
ALTER TABLE dbo.ContratosFinanceiros
SET (SYSTEM_VERSIONING = ON (HISTORY_RETENTION_PERIOD = 2 YEARS));
```

---

## 7. 🚀 Migrações Seguras Zero-Downtime (*Expand and Contract*)

Nenhuma alteração estrutural em banco de dados em produção deve provocar indisponibilidade da aplicação ou bloqueio massivo de tabelas. Toda alteração destrutiva ou de alteração de tipo deve ser conduzida pelo padrão **Expand and Contract**:

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Engenharia / CI
    participant DB as Banco de Dados
    participant AppV1 as Aplicação v1 (Legada)
    participant AppV2 as Aplicação v2 (Nova)

    Note over DB, AppV1: Fase 1: Expand (Adição não-destrutiva)
    Dev->>DB: Adiciona nova coluna como NULL ou nova tabela
    Dev->>AppV2: Deploy da v2 com escrita dupla (Dual-Write)
    AppV2->>DB: Escreve no campo novo e no legado

    Note over DB, AppV2: Fase 2: Migrate (Backfill de dados)
    Dev->>DB: Script de backfill assíncrono em lotes pequenos
    Dev->>AppV2: v2 passa a ler exclusivamente do campo novo
    Dev->>AppV1: App v1 desligada com tráfego 100% na v2

    Note over DB, AppV2: Fase 3: Contract (Remoção da estrutura antiga)
    Dev->>DB: Migração tardia com DROP COLUMN ou DROP TABLE do campo obsoleto
```

### Regras Mandatórias de Zero-Downtime:
1. **Adição de Colunas:** Sempre adicione colunas novas com valor default sem lock exclusivo: no SQL Server 2012+ Enterprise e no PostgreSQL 11+, `ALTER TABLE ADD Coluna INT NOT NULL CONSTRAINT DF_Nome DEFAULT (0)` é uma operação puramente de metadados (tempo instantâneo) quando o default é constante em runtime (no SQL Server, `NEWID()` força operação offline com lock Sch-M — https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-table-transact-sql, acesso em 2026-12-07).
2. **Backfill em Lotes:** Nunca execute `UPDATE Tabela SET ColunaNova = ColunaAntiga` em uma tabela de milhões de linhas de uma só vez (isso estoura o log de transações e derruba o banco). Divida a atualização em lotes controlados (`WHILE @@ROWCOUNT > 0 UPDATE TOP (5000)...`).
3. **Criação de Índices Online:** SQL Server: `WITH (ONLINE = ON)` ("Online index create and rebuild" só existe na edição Enterprise; na Standard, agende janela de manutenção — https://learn.microsoft.com/en-us/sql/sql-server/editions-and-components-of-sql-server-2022, acesso em 2026-12-07). PostgreSQL: `CREATE INDEX CONCURRENTLY` não roda dentro de bloco de transação, então execute-o em migration **não transacional** (Alembic/Flyway/Prisma envolvem migrations em transação por padrão), com `lock_timeout` curto (https://www.postgresql.org/docs/current/sql-createindex.html, acesso em 2026-12-07).
4. **Timeouts de Lock (PostgreSQL):** um `ALTER TABLE` esperando `ACCESS EXCLUSIVE` enfileira todas as queries seguintes atrás dele. Inicie cada migration com `SET lock_timeout = '3s';` e `SET statement_timeout` acima da duração esperada, e reexecute com retry/backoff se o lock expirar (https://www.postgresql.org/docs/current/runtime-config-client.html, acesso em 2026-12-07).

---

## 8. ⚡ Engenharia de Caching In-Memory (Redis, Valkey e Garnet)

A camada de cache in-memory reduz a latência para menos de 1 milissegundo e desacopla picos de leitura da camada de armazenamento persistente.

### 8.1 Padrão Canônico Cache-Aside com Blindagem contra Cache Stampede
O fenômeno do **Cache Stampede** (ou *Thundering Herd*) ocorre quando uma chave de altíssimo acesso expira e milhares de requisições concorrentes recebem um cache miss simultâneo, bombardeando o banco de dados e derrubando a infraestrutura.

#### Padrão de Resolução: Single-Flight Distributed Mutex
Apenas a primeira requisição adquire a trava de recálculo; todas as outras aguardam ou reutilizam o dado anterior:

```typescript
// Exemplo canônico de Cache-Aside com Single-Flight Mutex
const RELEASE_LOCK_LUA = `
  if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
  else
    return 0
  end
`;

async function getWithSingleFlight<T>(
  key: string,
  fetchFromDb: () => Promise<T>,
  ttlSeconds: number,
  maxRetries = 10
): Promise<T> {
  // 1. Tenta leitura do cache
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);

  const lockKey = `lock:${key}`;
  const lockToken = crypto.randomUUID();

  // 2. Tenta adquirir trava com tentativas limitadas e jitter
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const lockAcquired = await redis.set(lockKey, lockToken, "NX", "PX", 5000);

    if (lockAcquired) {
      try {
        // Double-check após obter a trava
        const doubleCheck = await redis.get(key);
        if (doubleCheck) return JSON.parse(doubleCheck);

        // 3. Esta thread venceu a trava: busca do banco relacional
        const freshData = await fetchFromDb();
        // 4. Salva no cache com TTL acrescido de Jitter aleatório para evitar Cache Avalanche
        const jitteredTtl = ttlSeconds + Math.floor(ttlSeconds * (0.10 + Math.random() * 0.05)); // +10% a +15%
        await redis.set(key, JSON.stringify(freshData), "EX", jitteredTtl);
        return freshData;
      } finally {
        // 5. Liberação atômica via Lua garantindo ownership do token
        await redis.eval(RELEASE_LOCK_LUA, 1, lockKey, lockToken);
      }
    }

    // Outra thread está reaquecendo o cache. Aguarda com jitter e tenta novamente
    await new Promise((resolve) => setTimeout(resolve, 50 + Math.random() * 20));
    const checkWhileWaiting = await redis.get(key);
    if (checkWhileWaiting) return JSON.parse(checkWhileWaiting);
  }

  // Fallback defensivo se exceder tentativas
  return fetchFromDb();
}
```

> [!TIP]
> **Liberação Segura de Distributed Lock via Script Lua (Anti-Lease Expiry Race):**
> Em cenários de alta concorrência em produção, se a execução de `fetchFromDb()` ultrapassar a duração do lease (ex: 5 segundos sob pico de I/O no banco), o lock expirará e poderá ser concedido a outra requisição. Nesse caso, um `redis.del(lockKey)` incondicional no `finally` apagaria indevidamente o lock da outra requisição.
> **Padrão Defensivo:** Armazene um token exclusivo (`const lockToken = crypto.randomUUID()`) como valor do lock (`SET lockKey lockToken NX PX 5000`) e libere-o via script Lua atômico (`redis.eval`) que valida se o token ainda pertence à thread atual antes de deletar:
> ```lua
> if redis.call("get", KEYS[1]) == ARGV[1] then
>   return redis.call("del", KEYS[1])
> else
>   return 0
> end
> ```

#### Algoritmo Probabilístico XFetch (Early Expiration)
Para chaves quentes de altíssimo tráfego, utilize o algoritmo **XFetch** para reaquecer o cache antes do vencimento do TTL em background:
$$-\Delta \beta \ln(\text{rand}()) > \text{TTL}_{\text{restante}}$$
Se a condição for verdadeira, a requisição voluntaria um recálculo assíncrono em background sem bloquear o usuário.

### 8.2 Higiene Operacional de Memória no Redis
- **Proibição de `DEL` em Chaves Grandes:** A deleção síncrona de um Hash ou Set com 500 mil elementos trava a thread principal do Redis por centenas de milissegundos. Utilize estritamente **`UNLINK`**, que remove a chave dos metadados imediatamente e libera a memória de forma assíncrona em background.
- **Proibição de `KEYS *`:** O comando `KEYS` bloqueia todo o servidor até escanear todo o espaço de chaves. Em produção, use exclusivamente comandos baseados em cursor iterativo: **`SCAN`**, **`HSCAN`**, **`SSCAN`**, **`ZSCAN`**.
- **Política de Eviction Mandatória:** Configure `maxmemory` e estabeleça `maxmemory-policy allkeys-lru` ou `allkeys-lfu` para evitar falhas de OOM (*Out of Memory*).

### 8.3 Seleção de Engine In-Memory (Licença) e Microsoft Garnet
- **Redis 8+:** passou a oferecer AGPLv3 como opção adicional de licença; avalie com o Jurídico antes de oferecer o serviço a terceiros (https://redis.io/blog/agplv3/, acesso em 2026-12-07).
- **Valkey (Linux Foundation):** licença BSD-3-Clause, alternativa permissiva compatível com o protocolo RESP (https://github.com/valkey-io/valkey, acesso em 2026-12-07).

Para stacks em .NET ou ambientes de altíssima concorrência com servidores multi-core, o **Microsoft Garnet** (pesquisa da Microsoft) funciona com clientes Redis existentes via protocolo RESP (compatibilidade ampla, não total: valide os comandos usados contra a matriz oficial em https://microsoft.github.io/garnet/docs/commands/api-compatibility, acesso em 2026-12-07), executando em arquitetura **multi-threaded nativa** com tiering híbrido de memória RAM e SSD (FLASH), eliminando o gargalo de thread única do Redis tradicional.

---

## 9. 🌐 Adaptação Multi-Engine (Postgres, MySQL e Firebase Firestore)

Embora o SQL Server e o Redis representem o padrão primário da organização, as mesmas regras de integridade aplicam-se com adaptações idiomáticas:

### 9.1 PostgreSQL, AlloyDB, Multi-Tenancy RLS & Lakehouse

#### Matriz de Seleção Cloud (OLTP vs HTAP vs Escala Global)
| Engine | Perfil Ideal | Diferencial Arquitetural | Quando Evitar |
| :--- | :--- | :--- | :--- |
| **AlloyDB for PostgreSQL** | Cargas OLTP pesadas e mistas (HTAP) em nuvem | Compatibilidade PostgreSQL + **Columnar Engine** para aceleração analítica e acesso direto a tabelas Apache Iceberg (Preview, PostgreSQL 18+) | Workloads triviais de baixíssimo volume onde Cloud SQL atende com menor custo fixo |
| **Cloud SQL (PostgreSQL)** | OLTP gerenciado moderado | Simplicidade operacional e menor custo base | Consultas analíticas concorrentes pesadas sobre dados vivos sem camada colunar |
| **Cloud Spanner** | Escala horizontal global multi-região | Consistência externa forte (Paxos / TrueTime) | Cargas regionais típicas (custo de entrada e complexidade de schema desnecessários) |
| **SQL Server** | ERPs e sistemas transacionais legados/corporativos | Temporal Tables, RCSI e integração legada | Novos serviços cloud-native padronizados em PostgreSQL/Lakehouse aberto |

#### PostgreSQL 18: recursos a considerar
- **I/O assíncrono:** controlado por `io_method` e observável na view `pg_aios`; meça scans sequenciais/bitmap e `VACUUM` antes e depois de alterar o padrão.
- **Autenticação OAuth:** método `oauth` no `pg_hba.conf` (exige biblioteca validadora de tokens em `oauth_validator_libraries`) para integrar o banco ao IdP corporativo em vez de senhas estáticas.
- Fonte: https://www.postgresql.org/docs/release/18.0/ (acesso em 2026-12-07).

#### PostgreSQL 19 (lançado em 2026-11-19)
- **`REPACK (CONCURRENTLY)`:** substitui `VACUUM FULL`/`CLUSTER` e reconstrói tabelas com leituras e escritas liberadas durante a cópia, mas **não é MVCC-safe**: transações iniciadas antes da troca podem enxergar a tabela vazia. Na troca final adquire `ACCESS EXCLUSIVE`, bloqueio curto porém real. Rode fora de `pg_dump` e de transações longas, dimensione `max_repack_replication_slots` para a reconstrução e agende em janela controlada.
- **MD5 em fim de vida:** o servidor passa a emitir aviso após autenticação MD5 (depreciada desde o 18); migre todas as roles para `scram-sha-256`.
- Fonte: https://www.postgresql.org/docs/19/release-19.html (acesso em 2026-12-07).

#### Isolamento de Schema (`app` vs `public`)
- **Proibido criar tabelas de domínio no schema `public`:** concentre entidades de negócio em um schema dedicado (ex.: `app`) via `search_path` e migrations explícitas, mantendo extensões globais (`pgcrypto`, `pgvector`) isoladas do domínio.

#### Multi-Tenancy & Row-Level Security (RLS) Fail-Closed
- Exija `tenant_id` em todas as entidades multi-tenant (com suporte a PK composta `(tenant_id, id)` para localidade/particionamento) e `ON DELETE RESTRICT` nas FKs críticas.
- Separe a role da aplicação (proibido `BYPASSRLS`) da role de migrations/administração e ative `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`.
- **Injeção segura sob Connection Pooling (PgBouncer transaction mode):** use estritamente `set_config(..., true)` (equivalente a `SET LOCAL` dentro de transação explícita, nunca `SET` de sessão) com *bind parameter* — **proibido** interpolar o `tenant_id` em string SQL (`SET LOCAL` não aceita `$1`, abrindo vetor de SQL injection) — e policy *fail-closed* com `NULLIF`:
```sql
ALTER TABLE app.documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.documentos FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON app.documentos
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
-- No início da transação (sempre parametrizado; nunca interpolar string):
SELECT set_config('app.current_tenant_id', $1, true);
```

#### Transações Curtas & Consultas Append-Only
- **Nunca mantenha transação aberta durante I/O externo (HTTP/APIs):** separe o fluxo em duas transações curtas (ver `guides/architecture/guia-ddd-pragmatico-unit-of-work-use-cases.md`): (1) ingestão crua idempotente protegida por constraint `UNIQUE`; (2) processamento de estado e despacho externo com timeout explícito, retry exponencial com jitter e recuperação de pendentes via outbox/reaper.
- Em tabelas de histórico/eventos *append-only* sob alta concorrência, prefira `LATERAL JOIN` e *window functions* para derivar o estado atual sem contenção de locks de linha, combinando com cache/locks distribuídos (Redis/Garnet) para absorver picos.

#### Trade-off de Armazenamento `JSONB` vs `JSON` & Busca Vetorial
- Em **espaço em disco (storage size)**, `jsonb` pode ocupar menos ou mais que `json` dependendo do formato do documento (chaves repetidas vs payloads pequenos/planos); meça com amostras reais antes de decidir. Adote `jsonb` + índice GIN (`CREATE INDEX ... USING GIN (dados jsonb_path_ops);`) quando houver filtragem/consulta interna; avalie `json` (ou offload para Object Storage) para payloads brutos puramente de auditoria nunca filtrados por chave.
- Para buscas vetoriais com IA generativa, utilize **`pgvector`** com índices HNSW.

#### Camada Analítica Lakehouse (OLTP vs OLAP, Iceberg, BigLake & Federação AlloyDB)
- Separe responsabilidades: **PostgreSQL/AlloyDB** para OLTP de baixa latência; **Data Warehouse (ex.: BigQuery)** para OLAP e agregações gerenciais.
- **Lakehouse Aberto (Apache Iceberg em Object Storage + BigLake):** formato aberto com ACID, *time travel*, evolução de schema e particionamento oculto sem vendor lock-in, governado com controle fino por linha/coluna sem duplicação física.
- **Iceberg format v3:** adiciona o tipo `variant` (semiestruturado, em vez de JSON em string), *deletion vectors* binários e *row lineage* (`_row_id`) útil para CDC incremental. Só adote `format-version = 3` quando **todos** os engines consumidores suportarem v3; o spec já descreve uma v4 (https://iceberg.apache.org/spec/, acesso em 2026-12-07).
- **Acesso Direto AlloyDB + Apache Iceberg (Preview, AlloyDB para PostgreSQL 18+; não use em produção crítica até GA — https://cloud.google.com/alloydb/docs/release-notes, acesso em 2026-12-07):** permite cruzar dados operacionais vivos com tabelas históricas Iceberg em Object Storage em uma única query SQL, evitando pipelines extras de ETL apenas para enriquecer histórico com estado atual.

### 9.2 MySQL (InnoDB)
- Toda tabela InnoDB é obrigatoriamente um Clustered Index baseado na Chave Primária. Se nenhuma PK for definida, o MySQL criará um identificador oculto de 6 bytes (`GEN_CLUST_INDEX`). Defina sempre chaves primárias explícitas.
- Garanta sempre o charset `utf8mb4` com collation `utf8mb4_0900_ai_ci` ou `utf8mb4_unicode_ci` para suporte a emojis e caracteres multibyte universais.

### 9.3 Firebase Firestore (NoSQL Documental)
- O custo do Firestore é tarifado por leitura de documento. A regra de ouro é **desnormalizar deliberadamente para leitura**: se uma tela precisa exibir o nome do autor junto com o post, armazene `autorNome` duplicado dentro do documento do post.
- Toda consulta que combina múltiplos filtros de desigualdade ou `ORDER BY` em campos distintos requer a criação de **Composite Indexes** no console do Firebase ou no `firestore.indexes.json`.

---

## 10. 🧪 Governança de Banco de Dados em Desenvolvimento & Testes de API

### 10.1. O Anti-Padrão Fatal: Dumps de Produção no Ambiente Local
Conectar APIs em desenvolvimento ou suítes de testes a contêineres Docker alimentados por cópias diretas (*dumps*) do banco de produção é uma prática expressamente proibida pelos padrões corporativos da CPB:

1. **Risco Crítico de Segurança e LGPD / Compliance:** Dados reais de clientes (nomes, CPFs, e-mails, endereços, registros financeiros e hashes de senhas) NUNCA devem transitar para discos de notebooks de desenvolvedores. Qualquer furto ou infecção por malware na máquina local converte-se em incidente de segurança reportável à ANPD com pesadas sanções legais.
2. **Poluição de Estado e Falhas Não-Determinísticas (*Flaky Tests*):** Testes que compartilham uma base com dados acumulados sofrem com testes que passam ou quebram aleatoriamente dependendo da ordem de execução de `INSERT`, `UPDATE` e `DELETE`.
3. **Mascaramento de Erros de Schema (*Schema Drift*):** O banco de dados deve ser derivado exclusivamente das migrations versionadas no Git. Um dump de produção mascara que uma migration recente omitiu um valor `DEFAULT` ou violou uma constraint `NOT NULL`.
4. **Volumetria Antieconômica:** Restaurar dumps de gigabytes ou terabytes em discos locais degrada o tempo de inicialização, sobrecarrega I/O de disco e inviabiliza a execução de testes automatizados na esteira de CI/CD.

### 10.2. A Tríade da Engenharia Profissional

```mermaid
flowchart LR
    subgraph Repo["1. Código-Fonte (Git)"]
        Mig["Migrations Versionadas"]
        Seed["Seeds Canônicos / Factories"]
    end

    subgraph Runtime["2. Execução Efêmera"]
        TC["Testcontainers (Docker Efêmero)"]
        DB["Banco Vazio"]
    end

    subgraph Resultado["3. Confiabilidade Total"]
        Testes["Testes Rápidos e Herméticos"]
        Clean["Destruição Automática"]
    end

    Mig -->|Aplica DDL limpo| DB
    Seed -->|Injeta dados sintéticos mínimos| DB
    DB --> TC
    TC --> Testes
    Testes --> Clean
```

1. **Schema-First via Migrations Idempotentes:** O banco de dados local e de testes deve nascer rigorosamente vazio, sendo construído do zero pela execução de todas as migrações versionadas (`prisma migrate`, `dotnet ef database update`, `alembic upgrade head`, `flyway migrate`). Se a migration falhar no banco vazio, ela nunca deve ir para produção.
2. **Seeds Canônicos e Dados Sintéticos (Factories/Fakers):** Crie apenas os registros estritamente necessários para os cenários de teste via scripts de seed ou bibliotecas de dados sintéticos (ex.: Bogus no C#, Faker no Python/Node, FactoryBoy).
3. **Testcontainers para Testes de Integração:** Em vez de depender de um contêiner "estático" rodando o dia todo na máquina que vai acumulando lixo residual, a suíte de testes de integração sobe contêineres efêmeros automaticamente via código ([`testcontainers-python`](https://github.com/testcontainers/testcontainers-python), [`testcontainers-go`](https://github.com/testcontainers/testcontainers-go) ou [`testcontainers-dotnet`](https://github.com/testcontainers/testcontainers-dotnet)), roda as migrações, executa os testes em milissegundos e destrói o contêiner ao final.

### 10.3. Pipeline de Sanitização e Mascaramento de Dados (Casos Excepcionais)
Se a equipe técnica demandar volume real para depurar planos de execução de queries complexas (*Execution Plans*) ou investigar problemas de performance em larga escala:
- A extração de dados deve ocorrer **exclusivamente dentro da fronteira segura da nuvem**.
- Deve ser executada uma esteira de anonimização e sanitização irreversível (substituindo nomes, CPFs, telefones e senhas por geradores determinísticos de máscara).
- Apenas uma amostra limitada (ex.: $\le 2\%$ do volume) após a sanitização pode ser disponibilizada para download seguro em ambiente de homologação.

---

## 11. 📊 Documentação Contínua de Esquemas e Diagramas Relacionais (`/db-documentar`)

A integridade do software depende da perfeita visibilidade sobre o esquema de dados. Alterações de banco sem documentação imediata geram **cegueira arquitetural**, descompasso na linhagem de dados e quebra silenciosa de contratos entre microsserviços.

### 11.1. O Princípio da Documentação Sincronizada
> **"Nenhuma alteração de dados vai para produção sem seu respectivo ERD e Dicionário de Dados atualizados no Git."**

Sempre que tabelas, colunas, chaves, índices, constraints, migrações DDL ou modelos ORM (`schema.prisma`, `models.py`, `entities/`) forem criados, renomeados ou modificados:
1. O agente DEVE rodar autonomamente a skill `/db-documentar`.
2. O documento canônico `docs/database/database-schema.md` deve ser gerado/atualizado.
3. O diagrama visual Mermaid `erDiagram` deve refletir as novas entidades e cardinalidades sem tipos com parênteses (validado por `db_erd_linter.py`).
4. O Dicionário de Dados deve catalogar novos atributos com níveis de confiança (`🟢 CONFIRMADO`, `🟡 INFERIDO`, `🔴 LACUNA`) e marcação LGPD.

### 11.2. Estrutura do Documento Canônico (`docs/database/database-schema.md`)
O arquivo gerado por `/db-documentar` reúne:
- **Visão Geral e Métricas:** Total de tabelas, colunas, relacionamentos e engine de persistência.
- **Diagrama Relacional Mermaid (`erDiagram`):** Sintaxe estrita sem tipos compostos (ex.: `varchar` em vez de `VARCHAR(100)`), cardinalidades `||--o{` e rótulos entre aspas duplas.
- **Dicionário de Dados:** Tabela, coluna, tipo primitivo, nulabilidade, PK/FK e descrição semântica.
- **Matriz de Linhagem Transacional:** Quem lê, quem escreve e ciclo de vida do registro.
- **Classificação LGPD/GDPR:** Identificação de dados cadastrais, financeiros e sensíveis.

---

## 12. ⚠️ Anti-Padrões Fatais e Checklist de Auditoria Técnica

### ❌ Anti-Padrões Fatais
1. ❌ **`SELECT *` em Produção:** Destrói a performance ao forçar I/O de colunas desnecessárias e impedir o uso de Covering Indexes.
2. ❌ **`WITH (NOLOCK)` como Solução de Contenção:** Gera leituras sujas, linhas duplicadas e dados fantasmas. A solução correta é RCSI.
3. ❌ **UUIDv4 em Clustered Index:** Gera desfragmentação contínua de disco e degradação de inserções. Use UUIDv7 ou BIGINT.
4. ❌ **Migrações Destrutivas Diretas (`DROP COLUMN` em passo único):** Derruba aplicações que ainda mantêm queries apontando para o campo.
5. ❌ **`KEYS *` ou `DEL` massivo no Redis:** Congela o servidor de cache inteiro e derruba todas as aplicações dependentes.
6. ❌ **Consultas N+1 via ORMs:** Ocorre quando uma entidade é listada e o código busca seus relacionamentos em queries individuais dentro de um loop. Exija `JOIN` explícito ou `Include`/eager loading.
7. ❌ **Dumps de Produção em Desenvolvimento Local:** Violação de LGPD, poluição cruzada de estado e mascaramento de erros em migrations.
8. ❌ **Alteração de Schema Sem Atualização de Documentação/ERD:** Modificar tabelas, colunas, chaves primárias/estrangeiras ou migrações sem atualizar `docs/database/database-schema.md` via `/db-documentar`.

### ✅ Checklist de Auditoria Técnica de Banco de Dados
- [ ] Todas as tabelas possuem Chave Primária explícita e adequada (`BIGINT IDENTITY` ou `UUIDv7`).
- [ ] Relacionamentos possuem `FOREIGN KEY` explícitas com regras claras de exclusão (`ON DELETE NO ACTION / RESTRICT`).
- [ ] Campos de status, valores e datas possuem constraints `CHECK` garantindo a sanidade dos dados.
- [ ] Índices compostos seguem a ordem **Igualdade $\to$ Faixa $\to$ INCLUDE**.
- [ ] O banco opera sob **RCSI (`READ_COMMITTED_SNAPSHOT ON`)** no SQL Server ou MVCC.
- [ ] Tabelas críticas possuem histórico versionado via **Temporal Tables** ou trilha de auditoria append-only.
- [ ] Scripts DDL de criação de índices utilizam opções online (`WITH (ONLINE = ON)` / `CONCURRENTLY`).
- [ ] Migrações estruturais seguem o padrão **Expand and Contract**.
- [ ] A camada de cache implementa proteção contra **Cache Stampede** (Single-Flight Distributed Mutex ou XFetch).
- [ ] As deleções de estruturas massivas no Redis utilizam exclusivamente **`UNLINK`**.
- [ ] O ambiente de desenvolvimento utiliza banco limpo via migrações idempotentes e Testcontainers (zero dumps de produção).
- [ ] A documentação externa `docs/database/database-schema.md` foi atualizada via `/db-documentar` com o novo diagrama ERD Mermaid e Dicionário de Dados.
