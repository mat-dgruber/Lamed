# Subspec 09 — Otimização de Banco (Firestore), FinOps Cloud Run, Automação de Bundles e Taxonomia

> **Módulos Impactados:** Backend FastAPI (`infra/cache`, `bundles`, `videos`, `articles`, `admin`), Firestore `lamed-148`, Firebase Storage / CDN e Cloud Run (`southamerica-east1`).  
> **Decisão Editorial:** **Opção A (Pasta Mágica do Google Drive)** na v2; **Opção C (Assistente IA)** prevista como evolução futura (v2.1).

---

## 1. Otimização de Banco de Dados (Firestore `lamed-148`)

Aplicando os princípios de [engenharia-banco-dados.md](../../../../.agents/rules/engenharia-banco-dados.md) adaptados a Firestore (workload **99% leitura / ~1% escrita semanal**):

### 1.1. List-Detail Split (Zero Over-Fetching)
- Listagens (`GET /articles/`, `GET /bundles/`, `GET /videos/`) **nunca** retornam corpos pesados (`content`, `article_content`).
- Utilizar projeção explícita `.select([...])` no Firestore ou coleções/documentos de resumo.

### 1.2. Documentos Agregados (`meta/home_summary` e `meta/stats`)
- `meta/home_summary`: documento único (~4KB) contendo `{ latest_bundle_summary, latest_articles[3], latest_videos[3], updated_at }`. **1 leitura Firestore atende toda a Home.**
- `meta/stats`: contadores mantidos atomicamente (`FieldValue.increment(1/-1)`) no publish/unpublish de `articles`, `bundles`, `videos` e `teen_bases` (elimina queries `count()` repetidas).
- Atualizados via lote atômico (Unit of Work) sempre que o `/admin` publica, edita ou arquiva conteúdo.

### 1.3. Índices Compostos Obrigatórios (Igualdade → Sort)
| Coleção | Índice Composto | Caso de Uso |
| :--- | :--- | :--- |
| `articles` | `is_active ASC, published_at DESC` | Listagem principal e RSS |
| `articles` | `is_active ASC, pillar ASC, published_at DESC` | Filtro por Pilar Editorial |
| `articles` | `is_active ASC, lesson_key ASC, published_at DESC` | Vínculo automático Artigo ↔ Lição |
| `bundles` | `is_active ASC, year DESC, quarter DESC, week_number DESC` | Ordenação cronológica de Bundles e `/bundles/latest` |
| `videos` | `is_active ASC, is_short ASC, published_at DESC` | Abas Aulas Completas vs. Shorts |
| `videos` | `is_active ASC, quarter_key ASC, published_at DESC` | Filtro por Trimestre / Playlist YouTube |

### 1.4. Cache In-Memory com Defesa Contra Cache Stampede
- Cache em memória no processo FastAPI para `home_summary`, listagens quentes, `sitemap.xml` e `rss.xml`.
- **Single-Flight Lock** por chave (`asyncio.Lock` por key) evitando múltiplas leituras simultâneas ao Firestore quando o cache expira.
- **TTL com Jitter (±15%):** Ex.: base `600s` ± `90s` evitando expiração simultânea.
- **Invalidação Ativa:** Qualquer mutação no `/admin` limpa imediatamente as chaves afetadas.

> **Regra Obrigatória:** Ao implementar os modelos e índices em código, executar `/db-documentar` para gerar/atualizar `docs/database/database-schema.md` com ERD Mermaid, dicionário com escala de confiança e classificação LGPD.

---

## 2. Otimização e FinOps no Cloud Run (Meta: ~\$0/mês no Free Tier)

### 2.1. Configuração do Serviço Cloud Run
- `--min-instances=0` (scale-to-zero quando ocioso)
- `--cpu-throttling` (CPU cobrada **apenas durante o processamento de requests**)
- `--memory=512Mi`, `--cpu=1`, `--concurrency=80` (FastAPI assíncrono atende alto paralelismo em 1 instância)
- Imagem enxuta `python:3.12-slim` + `uv` e **imports lazy** para SDKs pesados (`/admin/analytics` só importa GA4/GSC sob demanda) para manter cold start abaixo de `1.5s`.

### 2.2. Cache CDN na Frente do Cloud Run
- Todas as rotas públicas retornam `Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=86400`.
- O Firebase App Hosting / CDN entrega >90% das requisições públicas diretamente da borda sem acordar o Cloud Run.

### 2.3. Eliminação do Proxy de ZIP em Tempo Real
- **Problema atual:** `GET /bundles/{id}/download-zip` baixa arquivos do Drive no Cloud Run e re-envia a cada clique (consumindo RAM, vCPU e egress).
- **Solução v2:** O `.zip` é gerado **uma única vez** no momento da importação/publicação do bundle no `/admin` e salvo no **Firebase Storage** (`bundles-zips/{lesson_key}.zip`, público com cache CDN longo). O botão *Baixar Tudo (.ZIP)* aponta diretamente para a URL estática (`zip_url`), reduzindo o custo de Cloud Run nos downloads para **zero**. (Mantém fallback de links individuais se `zip_url` ainda não existir em bundles antigos.)

---

## 3. Automação de Bundles — Opção A: Pasta Mágica do Google Drive (v2)

```mermaid
flowchart LR
    NLM["NotebookLM (Áudio, Slides, PDF, Infográficos, Mapa)"] --> Drive["Pasta no Google Drive (ex: 2026-4T/Licao-10)"]
    Drive -->|"1 clique no /admin"| API["POST /admin/bundles/import-drive-folder"]
    API -->|"Drive API (Service Account)"| Classify["Classificação automática por extensão/prefixo"]
    Classify --> Zip["Gera 1 único .ZIP -> Firebase Storage (CDN)"]
    Classify --> Draft["Preenche formulário Bundle (draft) + link YouTube"]
    Draft --> Review["Revisão humana rápida (1 min) -> Publicar"]
```

### 3.1. Fluxo no `/admin`
1. A equipe gera os materiais no **NotebookLM** e coloca todos na pasta semanal do Google Drive (ex.: `Lamed/2026-4T/Licao-10/`).
2. No `/admin`, cola o **URL ou ID da pasta do Drive** (ou seleciona na lista de pastas recentes) e clica em **Importar Pasta**.
3. `POST /admin/bundles/import-drive-folder` (protegido por `require_admin`):
   - Lista os arquivos via Google Drive API v3 (timeout `8s`, retry com jitter).
   - Classifica automaticamente cada item:
     - `.pdf` → `pdf`
     - `.pptx` / `application/vnd.google-apps.presentation` → `slides`
     - `.mp3`, `.wav`, `.m4a`, `.ogg` → `audio`
     - Nome contendo `mapa` / `mind` (`.png`/`.jpg`/`.pdf`) → `mapa_mental`
     - Demais `.png`, `.jpg`, `.webp` → `infografico`
     - `.mp4`, `.mov` → `video`
   - Gera o arquivo consolidado `bundles-zips/{lesson_key}.zip` no Firebase Storage e retorna o payload pronto para o formulário do Bundle (em estado `draft` para revisão de título/descrição e vínculo com o vídeo da semana).

### 3.2. Evolução Futura (v2.1 — Opção C, fora do escopo inicial)
- Os campos `ai_summary_draft`, `teacher_questions[]` e `social_captions` ficam reservados como **extensão futura não bloqueante** (Expand & Contract), permitindo ativar o assistente Gemini a partir da transcrição do YouTube/PDF sem alterar o schema base da v2.

---

## 4. Organização Unificada de Vídeos e Artigos

### 4.1. Chave Canônica da Lição (`lesson_key`)
- Formato padronizado: `YYYY-Q#-L##` (ex.: `2026-Q4-L10`, acompanhado de `year: 2026`, `quarter: 4`, `week_number: 10`).
- **Cross-linking automático:** Qualquer Bundle, Vídeo, Artigo ou `teen-base` com o mesmo `lesson_key` se conecta automaticamente na UI (*"Veja também a aula em vídeo e os slides desta lição"*).

### 4.2. Organização de Vídeos (`/videos`)
- **Importação Histórica One-Shot:** Script/job administrativo importa os **386 vídeos** e as **27 playlists trimestrais** (`2020-Q2` a `2026-Q4`) do canal `@Lamed148`, populando `quarter_key` (ex.: `2026-Q4`) e `playlist_title`.
- **Filtros na UI:** Trimestre/Ano (`quarter_key`), Formato (`Aulas Completas` vs. `Shorts`) e Busca por título.

### 4.3. Organização de Artigos (`/artigos`)
- **4 Pilares Editoriais Fixos (`pillar`):**
  1. `exegese` — Exegese & Hermenêutica
  2. `escola-sabatina` — Escola Sabatina
  3. `teologia` — Teologia & Doutrinas
  4. `vida-crista` — Vida Cristã & Cosmovisão
- **Campos Aditivos Opcionais (Expand & Contract):** `pillar`, `books[]` (livros bíblicos citados, ex.: `Daniel`, `Marcos`, `Apocalipse`), `series_id` (trilhas de leitura como *"Milagres de Jesus"* ou *"Reforma Protestante"*) e `lesson_key`.
