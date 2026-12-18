# Subspec 10 — Abraços do Lamed: Mapa, Ranking de Bases Teen e Fila de Pedidos (`/abracos`)

> **Rotas:** `/abracos` (`RenderMode.Server` + cache CDN; `/bases-adolescentes` faz redirect `301` → `/abracos`) e `/admin/abracos` (RBAC: `editor` para `+1`/fila; `admin` para `import`/`merge`/exclusão)  
> **Widgets Integrados:** `<lmd-kpi-abracos>` na Home (`/`), `/sobre` e `/apoie` consumindo exclusivamente `meta/abracos_kpis` (~2 KB).

---

## 1. Proposta de Valor & Fluxo Operacional (Manual-First)

- **Foco Principal (v2):** Vitrine pública em `/abracos` exibindo **Mapa SVG do Brasil (27 UFs)**, bloco **"Abraços pelo Mundo"** (internacionais), **Pódio (Top 3)** e **Ranking pesquisável** — alimentado pela importação da lista histórica completa e incrementos rápidos `+1` no `/admin`.
- **Plus no Site:** Formulário *"Pedir um Abraço"* grava em `hug_requests` como fila simples de leitura para a equipe copiar para o roteiro da gravação.

---

## 2. Privacidade & Conformidade LGPD (Art. 14 — Zero-Collection de PII de Menores)

- **Exibido publicamente (`/abracos`):** Apenas dados institucionais/geográficos da base (`name`, `church_or_district`, `city`, `state_code`, `country_code`, `hugs_count`, `last_hug_at`).
- **Zero coleta de PII pessoal:** O formulário e a coleção `hug_requests` **não coletam** `requester_name`, telefone, e-mail, WhatsApp nem `@handle`. A UI exibe aviso explícito: *"Informe apenas os dados da Base/Igreja — não inclua nome pessoal ou telefone na mensagem."*
- **Expiração Automática (Firestore TTL Policy):** Todo documento em `hug_requests` possui campo `expire_at` configurado em **Firestore TTL Policy** (`+90 dias` na criação; reduzido para `+30 dias` ao marcar como `used`/`archived`).

---

## 3. Experiência & Interface (`/abracos`)

1. **Hero Escultural + KPIs (`tabular-nums`):** Total de abraços, total de bases, UFs alcançadas (`X / 27`) e países alcançados.
2. **Mapa Coroplético do Brasil (27 UFs) + "Abraços pelo Mundo":** SVG nativo acessível por mouse e teclado (`tabindex="0"`, clique filtra o ranking) + lista limpa de países internacionais.
3. **Pódio (Top 3) + Ranking Pesquisável:** Busca por nome da base, igreja/distrito ou cidade + filtro por UF/Internacional.
4. **Formulário "Pedir um Abraço" (Plus):** Protegido por **Firebase App Check com Replay Protection (`consume=True`)** + **Honeypot** + **Rate Limit** usando `TRUSTED_PROXY_COUNT` configurável em `X-Forwarded-For`.

---

## 4. Modelo de Dados (Firestore — Anti-1MB & FinOps)

### 4.1. Coleção `teen_bases` (Schema Único Soberano)
```jsonc
{
  "normalized_key": "br|sp|campinas|base alfa", // country|state|city|name normalizados (sem acento)
  "name": "Base Alfa",
  "church_or_district": "IASD Central",         // opcional
  "city": "Campinas",
  "state_code": "SP",                           // 27 UFs se BR; opcional/região se internacional
  "country_code": "BR",                         // ISO-3166-1 alpha-2 (padrão "BR")
  "hugs_count": 12,
  "first_hug_at": "<timestamp>",
  "last_hug_at": "<timestamp>",
  "is_active": true                             // padronizado com articles/bundles/videos
}
```

### 4.2. Separação KPIs vs Ranking (Sem Risco de 1 MiB)
- **`meta/abracos_kpis` (~2 KB):** `{ total_hugs, total_bases, ufs_reached, countries_reached, uf_counts, international_counts, updated_at }`. Usado pela Home, `/sobre`, `/apoie` e Mapa SVG via `GET /teen-bases/kpis` (`Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`).
- **Ranking (`GET /teen-bases/ranking?uf=&q=&limit=100`):** Servido via projeção `.select([...])` em `teen_bases` (`is_active == true`) cacheada in-memory Single-Flight no backend (evita estouro de 1 MiB em documento único e evita trafegar o ranking na Home).

### 4.3. Coleção `hug_requests`
- `id`, `status` (`pending` | `used` | `archived`), `base_name`, `church_or_district`, `city`, `state_code`, `country_code`, `message` (≤ 300 chars), `created_at`, `resolved_at`, `expire_at` (Firestore TTL Policy).

---

## 5. Painel `/admin/abracos`

1. **Incremento Rápido (`+1` — `require_editor`):** `POST /admin/teen-bases/{id}/increment` com autocomplete → atualiza `hugs_count`, `last_hug_at` e `meta/abracos_kpis`.
2. **Fila de Pedidos (`require_editor`):** Lista `pending` com botão *"Copiar para Roteiro"* e ações `Marcar como Usado` (seta `expire_at = now + 30d`) ou `Arquivar`.
3. **Importador em Lote (`require_admin`):** `POST /admin/teen-bases/import` (CSV/JSON idempotente por `normalized_key`) com **chunking obrigatório de `<= 400 ops/batch`** e recálculo determinístico de `meta/abracos_kpis` ao final.
4. **Merge Anti-Duplicata (`require_admin`):** `POST /admin/teen-bases/merge` soma `hugs_count` em `target_id`, preserva `first_hug_at` mais antigo, seta `is_active=false` em `source_id` e recalcula `meta/abracos_kpis` em transação atômica.

---

## 6. Testes

- **Unit (Pytest):** Normalização `normalized_key` (BR e Internacional), chunking `<= 400 ops`, idempotência de import, `merge` e presença de `expire_at`.
- **Integration:** `GET /teen-bases/kpis` e `/ranking` sem PII; `POST /teen-bases/requests` bloqueando honeypot/App Check inválido; RBAC `403` para `editor` em `import`/`merge`.
- **E2E (Playwright + axe-core):** Mapa SVG por teclado, filtro por UF e formulário nos 3 temas.
