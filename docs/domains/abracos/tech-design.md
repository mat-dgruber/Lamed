# Domínio de Abraços: Design Técnico (Tech Design)

---

## 1. Camada Frontend (Agnóstica de Framework)

- **Formulário público**: envia `{base_name, church_or_district, city, state_code, country_code, message, honeypot}` para `POST /teen-bases/requests`; oculta o campo `honeypot` (`display:none`) e envia valor vazio. Não há campo de identidade — PII não é coletada.
- **Fila do admin**: `GET /admin/teen-bases/requests?status=&limit=`; a resposta não traz o texto do pedido, só status, base e datas. Ações usam `PATCH .../requests/{id}` com `{status}` e devolvem `{status, resolved_at, expire_at, base_id}`.
- **Idempotência**: botão de aprovação é desabilitado após o primeiro clique; a API é idempotente para a mesma transição.
- **Leitura pública**: `GET /teen-bases/kpis` e `GET /teen-bases/ranking` respeitam `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600` — o front pode servir do cache do navegador/CDN sem refetch imediato.

---

## 2. Camada Backend (Agnóstica de Stack)

- **Store dedicado** `TeenBasesAdminStore` (Protocolo) com duas implementações:
  - `InMemoryTeenBasesAdminStore` — dev/teste; instância única `DEFAULT_IN_MEMORY_STORE` compartilhada entre as rotas públicas e as de admin.
  - `FirestoreTeenBasesAdminStore` — produção, sob `should_use_firestore()` (sempre `False` sob pytest).
- **Use case** `AdminTeenBasesUseCase(store, audit_repo, cache, clock)`:
  - `_call(coro, instance)` traduz erros de domínio em Problem Details RFC 9457:
    `404 /problems/teen-base-not-found`, `404 /problems/hug-request-not-found`,
    `409 /problems/invalid-status-transition`, `503 /problems/store-unavailable` (+ `Retry-After: 30`).
  - `_refresh(now, required, instance)` recalcula `meta/abracos_kpis` e invalida o cache com prefixo `teen_bases:`; `required=True` (increment/import/merge) devolve `503` em falha, `required=False` (aprovação) degrada para `None` **sem nunca virar 500** (D5).
- **Provedores DI** (`app/modules/admin/router.py`): `get_teen_bases_admin_store()`; as rotas usam `get_teen_bases_cache()` (não o cache de conteúdo) para que a invalidação atinja o mesmo cache da leitura pública.
- **Auditoria**: `_record_audit` com blocklist LGPD de chaves e máscara de valores contendo `@`.

---

## 3. Acesso a Dados, Persistência e Transacionalidade

- **Aprovação é uma transação Firestore** (`firestore.transactional`): lê `hug_requests/{id}`, lê a base ativa pela `normalized_key`, faz `tx.get` no `teen_bases/{tb-<hash>}` (registra a leitura para serializar aprovadores concorrentes), aplica `firestore.Increment(1)` em `hugs_count` e grava `status`, `resolved_at`, `expire_at` e `base_id`.
- **ID determinístico** para bases criadas por aprovação: `tb-<sha256(normalized_key)[:12]>`. Se o documento existir e estiver inativo, um sufixo é gerado — **nunca** sobrescreve a base fundida.
- **Import em lote**: `batch.set(merge=True)` por linha, `<= 400` operações por batch (limite do SDK). IDs existentes são descobertos com `where("normalized_key", "in", [...])` em lotes de **30** valores (limite do Firestore) — 14 consultas por chunk de 400.
- **Merge**: transação que soma `hugs_count`, preserva `first_hug_at` (lido do documento bruto, com fallback para `last_hug_at`), desativa a origem e recalcula KPIs.
- **KPIs**: `meta/abracos_kpis` é regravado a cada escrita lendo **todas** as bases ativas (corpo pequeno). Ok até alguns milhares de bases; upgrade futuro = contadores incrementais.
- **TTL**: `expire_at` gerenciado pela política de TTL do Firestore (`+90d` pendente, `+30d` resolvido).

---

## 4. Assinatura de Endpoints (API Layer)

| Método | Caminho | Papel | Corpo de sucesso | Erros |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/teen-bases/kpis` | público | `AbracosKpis` | — |
| `GET` | `/teen-bases/ranking?country=&uf=&q=&limit=` | público | `TeenBaseRankingResponse` | `422` (`limit>500`, `q>60`) |
| `POST` | `/teen-bases/requests` | público (App Check) | `HugRequestRecord` (`201`) | `422`, honeypot fake `201` |
| `GET` | `/admin/teen-bases/requests?status=&limit=` | `admin` | `HugRequestRecord[]` | `401`, `403`, `422` |
| `PATCH` | `/admin/teen-bases/requests/{id}` | `editor` | `{status, resolved_at, expire_at, base_id}` | `404 hug-request-not-found`, `409 invalid-status-transition` |
| `POST` | `/admin/teen-bases/{id}/increment` | `editor` | `{base, kpis}` | `404 teen-base-not-found`, `503 store-unavailable` |
| `POST` | `/admin/teen-bases/import` | `admin` | `{imported_count, created_count, updated_count, batches, kpis}` | `404/409/503` |
| `POST` | `/admin/teen-bases/merge` | `admin` | `{source_id, target, kpis}` | `422` (mesma base), `404`, `503` |

Todas as rotas admin usam `AdminProblemRoute` (RFC 9457) e exigem CSRF. `docs/api/openapi.json` é regenerado por `uv run python scripts/export_openapi.py` e validado pelo CI (`openapi-diff`).

---

## 5. Resiliência, Filas e Eventos Assíncronos

- **Timeout**: toda chamada ao Firestore passa por `asyncio.wait_for(..., timeout=10s)` (`FIRESTORE_TIMEOUT_SECONDS`) → `StoreUnavailableError`.
- **Erro de transporte**: `GoogleAPICallError` → `StoreUnavailableError` → `503` + `Retry-After: 30`.
- **Degradação (D5)**: falha ao recalcular KPIs **nunca** transforma uma aprovação em erro — a escrita é preservada e o log registra a falha; `POST /admin/teen-bases/recalc-all-meta` é a mitigação.
- **R4**: em `increment`/`import`/`merge` a falha de KPI vira `503` com a escrita já concluída (reexecutar é seguro — incremento usa `Increment`, import é idempotente por `normalized_key`).
- **R5**: consultas `in` limitadas a 30 valores e 10 s de timeout cobrem os lotes de 400.
- **Single-Flight + jitter** no cache `teen_bases:` evita thundering herd nas leituras públicas.
