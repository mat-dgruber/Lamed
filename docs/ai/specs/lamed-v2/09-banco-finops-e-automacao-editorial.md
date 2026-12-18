# Subspec 09 — Otimização de Banco (Firestore), FinOps Cloud Run, Automação de Bundles e Taxonomia

> **Módulos Impactados:** Backend FastAPI (`infra/cache`, `bundles`, `videos`, `articles`, `admin`), Firestore `lamed-148`, Firebase Storage / CDN e Cloud Run (`southamerica-east1`).  
> **Decisão Editorial:** **Opção A (Pasta Mágica do Google Drive)** na v2; **Opção C (Assistente IA)** prevista como evolução futura (v2.1).

---

## 1. Otimização de Banco de Dados (Firestore `lamed-148`)

Aplicando [engenharia-banco-dados.md](../../../../.agents/rules/engenharia-banco-dados.md) a Firestore (workload **99% leitura / ~1% escrita semanal**):

### 1.1. List-Detail Split (Zero Over-Fetching)
- Listagens (`GET /articles/`, `GET /bundles/`, `GET /videos/`) **nunca** retornam corpos pesados (`content`, `article_content`), usando projeção explícita `.select([...])`.

### 1.2. Documentos Agregados Leves (`meta/*`)
- `meta/home_summary` (~4 KB): `{ latest_bundle_summary, latest_articles[3], latest_videos[3], updated_at }`.
- `meta/stats` (~1 KB): contadores recalculados de forma determinística a partir das coleções (ou por transição real `prev.is_active != next.is_active`, evitando drift de `increment` em re-syncs/re-saves).
- `meta/abracos_kpis` (~2 KB): apenas totais + `uf_counts` + `international_counts` (separado do ranking para nunca estourar 1 MiB nem inflar Home/`/apoie`/`/sobre`).

### 1.3. `firestore.indexes.json` Versionado (13+ Índices Compostos)
Versionado na raiz desde a Onda 0, cobrindo todas as queries reais:
- `articles`: `(is_active, published_at DESC)`, `(is_active, pillar, published_at DESC)`, `(is_active, author, published_at DESC)`, `(is_active, series_id, published_at DESC)`, `(is_active, books CONTAINS, published_at DESC)`, `(is_active, lesson_key, published_at DESC)` *(campo `slug` usa índice single-field automático do Firestore — não declarar em `firestore.indexes.json`)*.
- `bundles`: `(is_active, year DESC, quarter DESC, week_number DESC)`, `(is_active, resource_types CONTAINS, published_at DESC)`, `(is_active, lesson_key)` *(filtros combinados `quarter` + `resource_types` + `?q=` rodam sobre o cache Single-Flight leve em memória de ~44–200 docs)*.
- `videos`: `(is_active, is_short, published_at DESC)`, `(is_active, is_short, quarter_key, published_at DESC)`, `(is_active, lesson_key)`.
- `teen_bases`: `(is_active, hugs_count DESC)`, `(is_active, state_code, hugs_count DESC)`.
- `hug_requests`: `(status, created_at DESC)`.
- `audit_logs`: `(action, timestamp DESC)`, `(resource_type, timestamp DESC)`.

### 1.4. Cache In-Memory, Chunking & Busca `?q=`
- **Single-Flight Lock + TTL com Jitter (±15%)** no FastAPI para `home_summary`, índice leve de busca de artigos (`< 500` docs, evitando cursor + `?q=` no Firestore), `sitemap.xml` e `rss.xml`.
- **Chunking Obrigatório:** Toda operação em lote (import de 386 vídeos, import CSV de abraços) executa em chunks de **`<= 400 ops/batch`** (respeitando o teto de 500 ops do Firestore), recalculando `meta/*` ao final.
- **Governança:** Executar `/db-documentar` ao final de cada onda que criar/alterar schemas (Ondas 1, 3 e 4).

---

## 2. Otimização e FinOps no Cloud Run & Firebase App Hosting

### 2.1. Configuração Realista do Cloud Run (Sem OOM)
- `--min-instances=0`, `--cpu-throttling` (cobra CPU só durante o request).
- **`--memory=1Gi`**, `--cpu=1`, `--concurrency=40` (garante folga de RAM para `/tmp` tmpfs no `import-drive-folder` sem OOM Kill).
- Imagem `python:3.12-slim` + `uv`, `httpx` assíncrono direto (sem discovery lento de `google-api-python-client`) e **imports lazy** para SDKs pesados (GA4 só em `/admin/analytics`).

### 2.2. Cache CDN Realista & Normalização de Query Params
- Padrão unificado: `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600` (eliminando falsa promessa de purge instantâneo na CDN do Firebase App Hosting; atualização visível em até 5 min).
- No servidor SSR (`server.ts`), remover/normalizar query params de tracking (`?fbclid`, `?igshid`, `?utm_*`, `?gclid`) antes de resolver cache/chaves de rota, evitando 100% de Cache MISS em tráfego vindo do Instagram/TikTok/WhatsApp.
- **Transparência de Custos Blaze:** Firebase App Hosting roda no plano Blaze (com 2º Cloud Run para SSR) e buckets Storage em `southamerica-east1` não possuem Always Free Tier de egress (documentar opção `us-central1` Free Tier vs `southamerica-east1` + configurar alerta de billing no GCP).

### 2.3. Eliminação do Proxy de ZIP em Tempo Real
- **Proibido** `JSZip` no client ou `StreamBundleZip` / `/bundles/{id}/download-zip` no Cloud Run.
- O `.zip` é gerado **1 única vez** no `import-drive-folder` e salvo no **Firebase Storage** (`bundles-zips/{lesson_key}.zip`, `zip_url`).

---

## 3. Automação de Bundles — Opção A: Pasta Mágica do Google Drive (v2)

1. A equipe coloca os materiais do NotebookLM na pasta semanal do Drive (`Lamed/2026-4T/Licao-10/`).
2. `POST /admin/bundles/import-drive-folder` (protegido por **`require_editor`**, timeout `60s`):
   - **Validação Anti-Injection:** `folder_id` validado contra `^[a-zA-Z0-9_-]{10,64}$`; `lesson_key` contra `^\d{4}-Q[1-4]-L\d{2}$`; nomes de arquivo sanitizados com `basename` + allowlist estrita. Service Account restrita ao escopo **`drive.readonly`**.
   - **Pré-checagem de tamanho & tipos:** Lê metadados do Drive antes de baixar. **Proibido incluir `.mp4`/`.mov` dentro do `.zip`** (vídeos permanecem apenas como link/embed YouTube/Drive). Limite máximo do pacote ZIP: **`<= 80 MB`** (retorna `413 Payload Too Large` RFC 9457 se excedido).
   - **Exportação Google Slides:** `application/vnd.google-apps.presentation` usa `files.export` (`pptx`/`pdf`, respeitando limite de 10 MB da Drive API com fallback claro para link direto se excedido).
   - **Espelhamento WebP:** Infográficos e Mapas Mentais são convertidos/espelhados em WebP no Storage (`covers/bundles/{lesson_key}/...`) para eliminar hotlinking frágil de `lh3.googleusercontent.com`.
   - **Geração segura de ZIP:** Streaming em arquivo temporário com `try/finally: unlink`, upload para `bundles-zips/{lesson_key}.zip` e retorno do payload completo em `draft` (incluindo `resource_types[]`).

### Evolução Futura (v2.1 — Opção C)
- Campos opcionais `ai_summary_draft`, `teacher_questions[]` e `social_captions` reservados via Expand & Contract para ativação futura sem mudar o schema v2.

---

## 4. Organização Unificada de Vídeos e Artigos

- **Chave Canônica (`lesson_key`):** `YYYY-Q#-L##` conectando Vídeo ↔ Bundle ↔ Artigo.
- **Vídeos:** Importação histórica em chunks (`<= 400 ops/batch`) dos 386 vídeos e 27 playlists (`quarter_key`).
- **Artigos:** 4 Pilares (`exegese`, `escola-sabatina`, `teologia`, `vida-crista`) + `books[]` + `series_id` + `highlights` + `lesson_key`.
