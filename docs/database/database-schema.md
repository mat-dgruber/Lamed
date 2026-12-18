# Schema de Banco de Dados — Lamed v2 (Cloud Firestore `lamed-148`)

> **Última atualização:** 2026-12-08 (Onda 4 — Inclusão de `audit_logs` e mutações `/admin`)  
> **Store:** Google Cloud Firestore (modo nativo, documentos) — zero acesso direto pelo client SDK (`firestore.rules`: `allow read, write: if false;`).

---

## 1. Diagrama Entidade-Relacionamento (`erDiagram`)

```mermaid
erDiagram
    ARTICLES {
        string id PK
        string title
        string slug
        string pillar
        string lesson_key
        boolean is_active
        datetime published_at
    }
    BUNDLES {
        string id PK
        string title
        int year
        int quarter
        int week_number
        string lesson_key
        string zip_url
        boolean is_active
        datetime published_at
    }
    VIDEOS {
        string id PK
        string title
        boolean is_short
        string quarter_key
        string lesson_key
        boolean is_active
        datetime published_at
    }
    TEEN_BASES {
        string id PK
        string normalized_key UK
        string name
        string church_or_district
        string city
        string state_code
        string country_code
        int hugs_count
        boolean is_active
    }
    META_DOCS {
        string id PK
        datetime updated_at
    }

    BUNDLES ||--o{ ARTICLES : "lesson_key"
    VIDEOS ||--o{ BUNDLES : "lesson_key"
    META_DOCS ||--o{ ARTICLES : "home_summary_stats"
    META_DOCS ||--o{ TEEN_BASES : "abracos_kpis"
```

---

## 2. Dicionário de Dados & Escala de Confiança

| Coleção | Campos Principais | Confiança | Classificação LGPD |
| :--- | :--- | :---: | :--- |
| **`articles`** | `id`, `title`, `subtitle`, `summary`, `cover_image`, `content`, `highlights`, `tags[]`, `author`, `is_active`, `published_at`, `slug`, `reading_time_minutes`, `pillar`, `books[]`, `series_id`, `lesson_key` | 🟢 **CONFIRMADO** | Conteúdo público editorial (sem PII de usuários) |
| **`bundles`** | `id`, `title`, `description`, `week_number`, `year`, `quarter`, `lesson_key`, `author`, `video_id`, `thumbnail_url`, `zip_url`, `resource_types[]`, `article_content`, `article_url`, `resources[]`, `related_video_urls[]`, `is_active`, `published_at` | 🟢 **CONFIRMADO** | Conteúdo público educacional (sem PII) |
| **`videos`** | `id` (YouTube ID), `title`, `is_short`, `is_active`, `published_at`, `created_at`, `quarter_key`, `playlist_title`, `lesson_key` | 🟢 **CONFIRMADO** | Conteúdo público audiovisual (sem PII) |
| **`teen_bases`** | `id`, `normalized_key`, `name`, `church_or_district`, `city`, `state_code`, `country_code`, `hugs_count`, `first_hug_at`, `last_hug_at`, `is_active` | 🟢 **CONFIRMADO** | Apenas dados institucionais/geográficos da base; **zero PII pessoal** (LGPD Art. 14) |
| **`hug_requests`** | `id`, `status` (`pending`/`used`/`archived`), `base_name`, `church_or_district`, `city`, `state_code`, `country_code`, `message`, `created_at`, `resolved_at`, `expire_at` | 🟢 **CONFIRMADO** | **Zero-Collection LGPD Art. 14** (sem `requester_name`/telefone/e-mail) + Firestore TTL Policy (`+90d` / `+30d`) |
| **`audit_logs`** | `id`, `actor_uid_hash` (SHA-256), `actor_role`, `action`, `resource_type`, `resource_id`, `timestamp`, `metadata` | 🟢 **CONFIRMADO** | **Sem PII** (`uid` armazenado apenas em hash irreversível) |
| **`meta/*`** | `meta/home_summary`, `meta/stats`, `meta/abracos_kpis` (~2 KB cada) | 🟢 **CONFIRMADO** | Contadores públicos agregados |

---

## 3. Matriz de Linhagem Transacional (Onda 1)

| Coleção | Quem Lê | Quem Escreve | Cache / Estratégia |
| :--- | :--- | :--- | :--- |
| `articles` | `articles` router, `bible/study-trails` | `/admin` (Onda 4) | Projeção leve sem `content` + `SingleFlightCache` |
| `bundles` | `bundles` router | `/admin` (Onda 4) | `SingleFlightCache` + `zip_url` em Firebase Storage |
| `videos` | `videos` router | `/admin/sync-youtube` (Onda 4) | `SingleFlightCache` + paginação por cursor |
| `teen_bases` | `teen_bases` router | `/admin/abracos` (Onda 4) | `meta/abracos_kpis` (~2 KB) separado do ranking |
| `meta/*` | `home` router, `teen_bases` router | Mutações `/admin` (Onda 4) | `SingleFlightCache` + recálculo determinístico |
