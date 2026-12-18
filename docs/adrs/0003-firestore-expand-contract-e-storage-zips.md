<!--
================================================================================
LOG DE MANUTENÇÃO DE DOCUMENTAÇÃO
--------------------------------------------------------------------------------
Data       | Autor           | Descrição
--------------------------------------------------------------------------------
2026-12-08 | devops-engineer | Criação da ADR 0003 definindo Firestore Expand & Contract, meta/* e ZIPs no Storage.
================================================================================
-->

# ADR 0003: Firestore Expand & Contract, Documentos Agregados (`meta/*`) e ZIPs Pré-Gerados no Firebase Storage

| Metadado | Detalhe |
| :--- | :--- |
| **Status** | **Aceita** (2026-12-08) |
| **Decisores** | Arquitetura Lamed v2, Backend, FinOps |
| **Consultados** | Engenharia de Dados, Editorial |
| **Informados** | Equipe Lamed |
| **Tags** | `database`, `firestore`, `firebase-storage`, `finops`, `cloud-run`, `expand-contract` |
| **Impacto Sistêmico** | Alto (coleções `lamed-148`, `firestore.indexes.json`, `bundles`, `teen_bases`, Cloud Run) |
| **ADRs Relacionadas** | Extends ADR-0001; Complementa ADR-0002 e ADR-0004 |

## Contexto

A reescrita Lamed v2 precisa operar sobre o projeto Firebase existente (`lamed-148`) preservando 100% dos dados de produção (`articles`, `bundles`, `videos` — incluindo 386 vídeos em 27 playlists), adicionando os domínios de `teen_bases`, `hug_requests`, `audit_logs` e documentos agregados `meta/*`. O workload é fortemente assimétrico (~99% leitura pública / ~1% escrita editorial semanal), rodando em Cloud Run (`southamerica-east1`) sob orçamento enxuto (plano Blaze).

### Riscos Identificados e Problemas a Resolver:
1. **OOM e CPU em streaming de ZIP**: gerar `.zip` sob demanda no Cloud Run (`StreamBundleZip`) ou compactar arquivos no browser (`JSZip`) consome memória/CPU a cada download e provoca OOM Kill ou custos excessivos.
2. **Estouro do teto de 1 MiB e custo de leituras no Firestore**: agregar listas inteiras (ranking de bases, todos os artigos) em um único documento ou fazer `SELECT *` sem projeção aumenta tráfego, latência e risco de falha ao atingir `1 MiB`.
3. **Downtime na evolução de schema**: alterações destrutivas em coleções vivas quebram leituras em produção durante a transição v1 → v2.

---

## 1. Fundamentação Jurídica & Fontes Normativas Diretas

| Diploma Legal / Normativo | Artigos / Dispositivos Principais | Aplicação Prática no Sistema |
| :--- | :--- | :--- |
| **LGPD (Lei nº 13.709/2018)** | Art. 14 (proteção de dados de crianças e adolescentes) & Art. 16 (eliminação) | `teen_bases` guarda apenas dados institucionais da base; `hug_requests` usa Firestore TTL Policy (`expire_at`: `+90d` na criação, `+30d` após resolução) |
| **Diretriz Corporativa de Dados** | Expand & Contract, zero `SELECT *`, Single-Flight + Jitter | Projeção explícita `.select([...])`, chunking `<= 400 ops/batch` e cache com Single-Flight Lock |

---

## 2. Decisão de Arquitetura

Adotar **evolução zero-downtime via Expand & Contract** no Firestore `lamed-148`, **pré-geração única de `.zip` no Firebase Storage** durante a importação/publicação editorial (`import-drive-folder`), e **separação estrita entre listagens projetadas, documentos agregados leves (`meta/*`) e ranking paginado**.

### Direcionadores da Decisão
- Zero perda de dados e zero downtime na convivência com a base `lamed-148`
- Eliminação de picos de RAM/CPU no Cloud Run por downloads repetidos de `.zip`
- Previsibilidade FinOps com `--min-instances=0`, `--cpu-throttling`, `--memory=1Gi`, `--concurrency=40`

### Opções Consideradas
- Opção A: Streaming de ZIP em tempo real no Cloud Run (`/bundles/{id}/download-zip`) + `JSZip` no client (descartada — alto risco de OOM, consumo de banda duplicado e latência)
- **Opção B: Expand & Contract no Firestore + `meta/*` leves + ZIP pré-gerado 1× no Firebase Storage (`zip_url`) (Eleita)**
- Opção C: Migração para PostgreSQL/Cloud SQL dedicado na v2 (descartada — custo fixo mensal desnecessário para workload 99% leitura já estabilizado no Firestore)

### Matriz de Avaliação de Alternativas (Trade-off Matrix)

| Critério de Avaliação | Opção A: ZIP em Tempo Real | Opção B: Storage ZIP + `meta/*` (Eleita) | Opção C: PostgreSQL Gerenciado |
| :--- | :--- | :--- | :--- |
| **Custo / Esforço** | Médio (CPU/egress repetido) | Baixo (CDN + `min-instances=0`) | Alto (instância SQL 24/7 + ETL) |
| **Latência / Performance** | Alta (monta ZIP por request) | Baixa (CDN Storage + `meta/*`) | Baixa |
| **Segurança & Privacidade** | Média | Alta (allowlist Drive + sem `.mp4`) | Alta |
| **Complexidade Operacional** | Média | Baixa (stateless no Cloud Run) | Alta |
| **Curva de Aprendizado** | Rápida | Rápida | Moderada |

```text
[Pasta Mágica Google Drive (drive.readonly)]
        │ POST /admin/bundles/import-drive-folder (1x na semana, timeout 60s)
        ▼
[FastAPI Cloud Run (--memory=1Gi, /tmp com try/finally: unlink)]
   ├── Valida folder_id/lesson_key, bloqueia .mp4/.mov, teto <= 80 MB
   ├── Espelha Infográficos/Mapas em WebP ──► Storage: covers/bundles/{lesson_key}/
   ├── Gera ZIP único no /tmp             ──► Storage: bundles-zips/{lesson_key}.zip (zip_url)
   └── Atualiza Firestore (batch <= 400)  ──► bundles + meta/home_summary + meta/stats
```

---

## 3. Matriz de Implementação Técnica (*IN-CODE*)

### 3.1 Camada de Backend / API Gateway
- **List-Detail Split**: listagens (`GET /articles/`, `GET /bundles/`, `GET /videos/`, `GET /teen-bases/ranking`) usam `.select([...])` explícito sem carregar `content` ou `article_content`.
- **Single-Flight + TTL Jitter (±15%)**: cache in-memory para `meta/home_summary` (~4 KB), índice leve de busca (`< 500` docs), `sitemap.xml` e `rss.xml`, invalidado nas mutações do `/admin`.
- **Pasta Mágica do Drive**: `POST /admin/bundles/import-drive-folder` (`require_editor`) valida `folder_id` (`^[a-zA-Z0-9_-]{10,64}$`) e `lesson_key` (`^\d{4}-Q[1-4]-L\d{2}$`), rejeita `.mp4`/`.mov` do pacote ZIP, aplica teto `<= 80 MB` (`413 Payload Too Large` RFC 9457) e limpa `/tmp` em `try/finally: unlink`.
- **Chunking Determinístico**: importação histórica de 386 vídeos (27 playlists) e CSV/JSON de Abraços opera em lotes de **`<= 400 ops/batch`** (teto Firestore: 500 ops), recalculando `meta/*` deterministicamente (sem `increment` cego em re-syncs).
- **FinOps Cloud Run (`southamerica-east1`)**: `python:3.12-slim` + `uv`, `--min-instances=0`, `--cpu-throttling`, `--memory=1Gi`, `--cpu=1`, `--concurrency=40`, `httpx` assíncrono direto e imports lazy (GA4 apenas em `/admin/analytics`).

### 3.2 Camada de Frontend / Client
- **Download Direto via CDN**: `<lmd-bundle-detail>` e Home consomem `zip_url` diretamente do Firebase Storage/CDN — **zero `JSZip` no bundle frontend**.
- **Ativos Otimizados**: infográficos e capas servidos em WebP a partir de `covers/` no Storage, evitando hotlinks frágeis do Google Drive (`lh3.googleusercontent.com`).
- **Widgets Leves**: Home, `/sobre` e `/apoie` consomem exclusivamente `meta/abracos_kpis` (~2 KB) e `meta/home_summary` (~4 KB), mantendo o ranking completo isolado em `/abracos`.

### 3.3 Camada de Persistência e Banco de Dados (Firestore — Modelo NoSQL)
*(Nota: persistência em Cloud Firestore, sem DDL SQL; abaixo os contratos físicos equivalentes em `firestore.indexes.json` e TTL).*
- **Índices Compostos Versionados (`firestore.indexes.json`)**: 17 índices compostos cobrindo `articles` (6), `bundles` (3), `videos` (3), `teen_bases` (2), `hug_requests` (1) e `audit_logs` (2). Índices single-field (como `slug`) permanecem automáticos no Firestore e não são declarados.
- **Expand & Contract**: campo booleano unificado `is_active`, chave de ligação canônica `lesson_key` (`YYYY-Q#-L##`) e reserva opcional para v2.1 (`ai_summary_draft`, `teacher_questions[]`, `social_captions`) sem quebrar leituras v2.
- **Política TTL (`hug_requests`)**: campo `expire_at` configurado com Firestore TTL Policy para expurgo automático (`+90d` na criação; `+30d` quando `used`/`archived`).

---

## 4. Matriz de Governança & Ações Institucionais (*OFF-CODE*)

| Ref | Ação Institucional Mandatória | Área Responsável | Base Legal / Normativa | Entregável / Evidência |
| :--- | :--- | :--- | :--- | :--- |
| **OFF-01** | Ativar Firestore TTL Policy no campo `expire_at` da coleção `hug_requests` | DevOps / Infra | LGPD Art. 14 e 16 | Política TTL ativa no console GCP (`lamed-148`) |
| **OFF-02** | Configurar alerta de orçamento Blaze e documentar trade-off de egress `southamerica-east1` vs `us-central1` | DevOps / FinOps | FinOps GCP | Budget Alert configurado no projeto `lamed-148` |

---

## 5. Prazos Legais de Guarda e Políticas de Retenção

| Categoria Documental / Dado | Prazo de Guarda | Fundamento Legal | Política no Storage / Banco |
| :--- | :--- | :--- | :--- |
| **`hug_requests` pendentes** | 90 dias | LGPD Art. 14 / Minimização | Expurgo automático via Firestore TTL (`expire_at`) |
| **`hug_requests` resolvidos (`used`/`archived`)** | 30 dias após resolução | LGPD Art. 16 | Redução de `expire_at = now + 30d` na resolução |
| **Arquivos órfãos no Storage** | Sob revisão periódica | FinOps / Free Tier | Limpeza em lote via `/admin/storage` (`require_admin`) |

---

## 6. Matriz de Conformidade e Mitigação de Riscos

| Risco Mapeado no Contexto | Impacto Potencial | Mitigação Arquitetural e Técnica Adotada |
| :--- | :--- | :--- |
| OOM Kill no Cloud Run durante `import-drive-folder` | Alto | `--memory=1Gi`, teto `<= 80 MB`, proibição de `.mp4`/`.mov` e `try/finally: unlink` em `/tmp` |
| Estouro de `1 MiB` em `meta/abracos_kpis` | Alto | Separação estrita entre `meta/abracos_kpis` (~2 KB) e listagem paginada `/teen-bases/ranking` |
| Drift de contadores em `meta/stats` após re-sync | Médio | Recálculo determinístico ou apenas por transição real `prev.is_active != next.is_active` |

---

## 7. Consequências e Resultados

### Positivas
- **FinOps previsível**: downloads de `.zip` e imagens servidos por CDN do Storage sem acordar instâncias Cloud Run.
- **Compatibilidade total**: zero perda dos 386 vídeos, 27 playlists, 44+ bundles e 28+ artigos existentes em `lamed-148`.

### Mitigações e Desafios Gerenciados
- **Uso de memória no import semanal**: gerenciado com `--memory=1Gi` e limpeza imediata de arquivos temporários.
- **Queries complexas no NoSQL**: combinações raras em `bundles` (`quarter` + `resource_types` + `?q=`) rodam sobre o cache Single-Flight em memória de ~44–200 docs, evitando explosão de índices compostos.

### Confirmação
- Validação contínua de `firestore.indexes.json` no CI (`python3 -m json.tool`) e testes unitários/integração validando chunking `<= 400`, teto `80 MB` e projeção `.select([...])`.
