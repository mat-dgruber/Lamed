# Backend de Abraços — Plano de Implementação

> **Para agentes:** executar task a task, na ordem. Passos usam checkbox (`- [ ]`). TDD: teste falhando → implementação mínima → teste passando. **Nenhum commit sem autorização explícita do usuário** (AGENTS.md).

**Spec:** `docs/ai/specs/2026-12-10-abracos-backend-design.md` (aprovada em 2026-12-10)
**Meta:** aprovação transacional de pedidos, store Firestore enxuto para o admin de teen-bases, atomicidade, cache coerente, `total` correto, bloqueio de PII e paginação de pedidos.
**Arquitetura:** novo módulo `teen_bases/admin_store.py` com Protocol `TeenBasesAdminStore`, impl. `InMemoryTeenBasesAdminStore` (também serve a rota pública em dev) e `FirestoreTeenBasesAdminStore` (transações). `AdminTeenBasesUseCase` passa a depender só do Protocol.
**Stack:** FastAPI, Pydantic v2, `google-cloud-firestore` (já no projeto), pytest (`asyncio_mode=auto`), ruff (linha 100; regras E,F,I,UP,B,S).

## Objetivo

Hoje o admin de Abraços grava só em memória, então nada chega ao Firestore que o site público lê, e aprovar um pedido só troca o status, sem criar ou incrementar a base. Este plano entrega o fluxo admin real e consistente (aprovação transacional, incremento e merge atômicos, cache coerente) e endurece o lado público (`total` do ranking, PII no texto do pedido). Motivação completa na seção 1 da spec.

**Domínios não aplicáveis:** não há tela, estilo nem animação neste plano. Estados de interface, contraste (WCAG 2.2, APCA), tokens e `prefers-reduced-motion` estão no plano de frontend (`2026-12-10-abracos-redesign-plan.md`).

## Restrições globais

- Rodar tudo em `/Users/matheus.diniz_1/Documents/GitHub/Lamed/backend`. Subconjunto de testes: `uv run pytest <arq> -q --no-cov` (o gate global de 80% só vale na suíte inteira). Lint: `make lint`.
- Sem dependência nova. Sem mudança de rota. Schemas só com campos aditivos.
- Escritas admin seguem atrás de `require_editor`/`require_admin` + CSRF (ADR 0004). Sem PII em audit log (blocklist em `admin/repositories.py:28`).
- Estilo enxuto (ADR 0001): Protocol + 2 impls, sem factory, sem classe nova além do necessário.
- Timeout Firestore 10 s via `asyncio.wait_for`. Sem retry manual (a transação já refaz em conflito).
- `AdminContentStore` (artigos, bundles, vídeos) **fora do escopo**; fica como está (memória `lamed-admin-store-in-memory-2026-12-10`).
- Commits: Conventional Commits, `git add` por nome de arquivo, só com autorização.

## Divergências spec × código real (decididas neste plano)

| # | Spec | Código real / decisão |
|---|---|---|
| D1 | Protocol em `teen_bases/repository.py` | Vai em `teen_bases/admin_store.py` (o `repository.py` já tem 177 linhas e dois protocolos de leitura/escrita pública). |
| D2 | Protocol com `get_hug_request`, `save_hug_request`, `approve_hug_request`, `save_teen_base`, `list_teen_bases` | Enxugado: `get_teen_base`, `upsert_teen_bases_chunk`, `list_hug_requests`, `change_request_status` (todas as transições, transacional), `increment_base`, `merge_bases`, `recalculate_abracos_kpis`. Motivo: salvar status fora de transação deixaria um `archived` sobrescrever um `used` concorrente. |
| D3 | `Increment` + transação | `increment_base` usa `update` com `firestore.Increment` (sem transação); aprovação e merge usam transação. |
| D4 | Base localizada por `normalized_key` | Só bases **ativas**. Se não houver, cria com ID determinístico `tb-<sha256(key)[:12]>` lido dentro da transação (evita duplicata em aprovações concorrentes, spec 7). Bases importadas têm ID `uuid`, por isso a consulta por chave vem primeiro. |
| D5 | Recalcular KPIs/cache falha → só log | Aprovação tolera a falha. Incremento, import e merge devolvem `kpis` na resposta: nesses, falha do recálculo vira 503 (a escrita já ocorreu; o cache é invalidado antes de levantar). Correção: `recalculate_all_meta` existente. |
| D6 | `recalculate_all_meta` | Continua lendo teen-bases do `InMemoryAdminContentStore` (fora do escopo). Risco R6. |
| D7 | Spec cita testes de rotas admin como ausentes | Já existem 5 testes em `tests/unit/test_wave4a_teen_storage_bootstrap.py`; são **migrados** (T6), e só 403 de PATCH/GET/increment é novo (T10). |

## Mapa spec → task

| Spec | Task |
|---|---|
| 4.1 store admin (Protocol + impls + DI) | T2, T3, T4 |
| 4.2 fluxo de aprovação, máquina de estados, `base_id` | T2, T3, T5, T6 |
| 4.3 `total`, `q` max_length, `Cache-Control` | T7 |
| 4.4 atomicidade (`Increment`, merge) e cache compartilhado | T3, T4, T5 |
| 4.5 PII | T8 |
| 4.6 paginação de pedidos | T9 |
| 4.7 KPIs duplicados | T1 |
| 5 arquivos afetados / 8 testes / 10 rotas admin | T6, T10 |
| 12 ADR, domínio, OpenAPI | T11 |
| 9 rollback / fatias | Fatias abaixo |

## Fatias de entrega (cada uma reversível por `git revert`)

1. **Fatia 1 — store + atomicidade:** T0–T4.
2. **Fatia 2 — aprovação transacional:** T5, T6.
3. **Fatia 3 — cache e `total`:** T7.
4. **Fatia 4 — PII e paginação + fechamento:** T8–T11.

---

## T0 — Baseline (sem código)

**Arquivos:** nenhum.

- [ ] Rodar e anotar o resultado (devem passar antes de qualquer mudança):
  `uv run pytest tests/unit/test_wave1a_teen_bases.py tests/unit/test_wave3a_hug_requests.py tests/unit/test_wave4a_teen_storage_bootstrap.py -q --no-cov` → esperado: 18 passed (inclui os 5 testes das rotas admin de teen-bases).
- [ ] `make lint` → anotar warnings pré-existentes para não confundir com regressão.
- [ ] Confirmar dependência: `grep -n firestore pyproject.toml` (deve listar `google-cloud-firestore`).
- [ ] Ler `scripts/export_openapi.py` (cabeçalho/argumentos) para usar no T11.

## T1 — KPIs compartilhados (spec 4.7)

**Arquivos:** modificar `app/modules/teen_bases/repository.py:15-39`, `app/modules/admin/repositories.py:359-389`; teste existente cobre.

**Interface:** `compute_abracos_kpis(bases: Sequence[TeenBasePublic], *, updated_at: datetime | None = None) -> AbracosKpis` em `teen_bases/repository.py` (única implementação).

- [ ] Em `teen_bases/repository.py`, renomear `_compute_kpis` para `compute_abracos_kpis`, adicionar `from datetime import datetime`, o parâmetro `*, updated_at: datetime | None = None` e `updated_at=updated_at` no `AbracosKpis(...)` retornado. Atualizar as 3 chamadas internas (linhas 70 e 124) para o novo nome.
- [ ] Em `admin/repositories.py`, **apagar** a função `compute_abracos_kpis` (359-389) e importar a única versão: `from app.modules.teen_bases.repository import compute_abracos_kpis`. Os usos em `:510` e `:632` continuam iguais (mesma assinatura, já usam `updated_at=`).
- [ ] Rodar: `uv run pytest tests/unit/test_wave1a_teen_bases.py tests/unit/test_wave4a_teen_storage_bootstrap.py tests/unit/test_wave4a_admin_drive_and_crud.py -q --no-cov` → verde. `make lint` limpo.
- [ ] Commit (somente com autorização): `git add backend/app/modules/teen_bases/repository.py backend/app/modules/admin/repositories.py` · `refactor(abracos): unificar cálculo de KPIs`.

## T2 — Protocol, erros, máquina de estados e store em memória (spec 4.1, 4.2)

**Arquivos:** criar `app/modules/teen_bases/admin_store.py` e `tests/unit/test_abracos_admin_store.py`; modificar `app/modules/teen_bases/schemas.py` (`HugRequestRecord`).

**Interfaces (assinaturas finais):**
```python
FIRESTORE_TIMEOUT_SECONDS = 10.0
RESOLVED_TTL_DAYS = 30
ALLOWED_TRANSITIONS: dict[HugRequestStatus, frozenset[HugRequestStatus]]  # pending→used|archived, archived→pending, used→∅
class TeenBaseNotFoundError(Exception): ...        # args[0] = base_id
class HugRequestNotFoundError(Exception): ...      # args[0] = request_id
class InvalidStatusTransitionError(Exception): ... # .current, .target
class StoreUnavailableError(Exception): ...        # timeout/erro do Firestore
def base_id_for_key(normalized_key: str) -> str    # "tb-" + sha256(key).hexdigest()[:12]
def key_for_request(req: HugRequestRecord) -> str  # normalize_key(country, state, city, base_name)
def resolve_status_change(current, new_status, now) -> HugRequestRecord  # devolve `current` (mesmo objeto) se no-op
class TeenBasesAdminStore(Protocol):
    async def get_teen_base(self, base_id: str) -> TeenBasePublic | None
    async def upsert_teen_bases_chunk(self, chunk: Sequence[TeenBasePublic]) -> tuple[int, int]  # (created, updated)
    async def list_hug_requests(self, status_filter: str | None = None, limit: int = 100) -> list[HugRequestRecord]
    async def change_request_status(self, request_id: str, new_status: HugRequestStatus, now: datetime) -> tuple[HugRequestRecord, bool]  # (registro, mudou?)
    async def increment_base(self, base_id: str, delta: int, now: datetime) -> TeenBasePublic
    async def merge_bases(self, source_id: str, target_id: str, now: datetime) -> TeenBasePublic
    async def recalculate_abracos_kpis(self, now: datetime) -> AbracosKpis
```

- [ ] **Schema (aditivo, ADR 0003):** em `HugRequestRecord` (`schemas.py:120-135`) acrescentar ao final `base_id: str | None = None`.
- [ ] **Testes primeiro** (`tests/unit/test_abracos_admin_store.py`, AAA, `NOW = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)`; helper `_req(status="pending", **kw)` e `_base(**kw)` constroem `HugRequestRecord`/`TeenBasePublic` com `normalize_key("BR","SP","Campinas","Base Alfa")`). Casos:
  1. `resolve_status_change`: `pending→used` seta `resolved_at=NOW` e `expire_at=NOW+30d`; `archived→pending` zera `resolved_at` e `expire_at=NOW+90d`; `used→pending` e `archived→used` levantam `InvalidStatusTransitionError`; `used→used` devolve o mesmo objeto (`is`).
  2. `InMemoryTeenBasesAdminStore.change_request_status(..., "used", NOW)`: base existente ativa vai de 5 para 6 e `record.base_id == base.id`; segunda chamada devolve `(record, False)` e mantém 6; base inexistente é criada com `hugs_count == 1`, `id == base_id_for_key(key)`; pedido inexistente levanta `HugRequestNotFoundError`.
  3. Base **inativa** com a mesma chave não é incrementada: aprovação cria base nova (D4).
  4. `increment_base` soma; `TeenBaseNotFoundError` se não existe. `asyncio.gather` de dois `increment_base(id, 1, NOW)` → `hugs_count` final = inicial + 2.
  5. `merge_bases`: destino soma `hugs_count`, `is_active=True`, `last_hug_at` = o mais recente; origem `is_active=False`; ids inexistentes → `TeenBaseNotFoundError`.
  6. `list_hug_requests(status_filter="pending", limit=2)` ordena por `created_at` desc e respeita o limite.
  Rodar: `uv run pytest tests/unit/test_abracos_admin_store.py -q --no-cov` → falha por `ImportError` (esperado).
- [ ] **Implementar** `admin_store.py` (parte comum + em memória). Pontos de código:
```python
def base_id_for_key(normalized_key: str) -> str:
    return "tb-" + hashlib.sha256(normalized_key.encode()).hexdigest()[:12]

def resolve_status_change(current, new_status, now):
    if new_status == current.status:
        return current
    if new_status not in ALLOWED_TRANSITIONS[current.status]:
        raise InvalidStatusTransitionError(current.status, new_status)
    if new_status in {"used", "archived"}:
        resolved_at, expire_at = now, now + timedelta(days=RESOLVED_TTL_DAYS)
    else:
        resolved_at, expire_at = None, now + timedelta(days=HUG_REQUEST_TTL_DAYS)
    return current.model_copy(update={"status": new_status, "resolved_at": resolved_at, "expire_at": expire_at})

def base_from_request(req, key, now) -> TeenBasePublic:   # hugs_count=1, last_hug_at=now, id=base_id_for_key(key)
def merge_fields(src, tgt, src_first, tgt_first) -> dict[str, Any]:
    """hugs_count somado, last_hug_at mais recente, is_active=True e first_hug_at mais antigo."""
```
  `InMemoryTeenBasesAdminStore(bases=(), hug_requests=())` expõe `teen_bases: dict[str, TeenBasePublic]`, `hug_requests: dict[str, HugRequestRecord]`, `recorded_batch_sizes: list[int]`, `abracos_kpis: AbracosKpis` (atributos usados pelos testes migrados no T6). Sem `await` dentro dos métodos de escrita → atômico no event loop. `upsert_teen_bases_chunk` copia a lógica de `admin/repositories.py:589-612` (limite `MAX_BATCH_OPS` = 400 importado de `app.modules.admin.repositories`? **não**: definir `MAX_BATCH_OPS = 400` local para não criar import circular `teen_bases → admin`) usando `row.id or base_id_for_key(row.normalized_key)` para IDs novos. Também implementa, para o modo dev compartilhado (T4): `get_kpis() -> AbracosKpis` (calcula ao vivo com `compute_abracos_kpis`), `list_active_bases()` (ordenação de `repository.py:72-75`) e `create_hug_request(record)`.
- [ ] Rodar o arquivo de testes → verde. `make lint` limpo.
- [ ] Commit (com autorização): `git add backend/app/modules/teen_bases/admin_store.py backend/app/modules/teen_bases/schemas.py backend/tests/unit/test_abracos_admin_store.py` · `feat(abracos): protocolo do store admin e store em memória`.

## T3 — `FirestoreTeenBasesAdminStore` + fake de Firestore (spec 4.1, 4.4, 7)

**Arquivos:** modificar `app/modules/teen_bases/admin_store.py`; criar `tests/unit/fake_firestore.py` e `tests/unit/test_abracos_firestore_store.py`.

**Interface:** `FirestoreTeenBasesAdminStore(client: Any | None = None, *, run_transaction: Callable[[Callable[[Any], Any]], Any] | None = None, timeout: float = FIRESTORE_TIMEOUT_SECONDS)`; implementa o Protocol do T2.

**Desenho (ler antes de codar):**
- `_db()` carrega `get_firestore_client()` de forma preguiçosa (mesmo padrão de `repository.py:113-118`).
- `_call(fn, *args)`: `await asyncio.wait_for(asyncio.to_thread(fn, *args), timeout)`; `TimeoutError` e `google.api_core.exceptions.GoogleAPICallError` viram `StoreUnavailableError`. Erros de domínio (`*NotFoundError`, `InvalidStatusTransitionError`) passam direto.
- `_run_tx(fn)`: se `run_transaction` foi injetado usa-o; senão `from google.cloud import firestore; return firestore.transactional(fn)(self._db().transaction())`. A função da transação **não pode ter efeito colateral fora de `tx.*`** (o SDK a reexecuta em conflito).
- Docs: `teen_bases/{id}` guarda o `TeenBasePublic` + `first_hug_at`; `hug_requests/{id}` guarda o `HugRequestRecord`; `meta/abracos_kpis` guarda `AbracosKpis`.
- `change_request_status` (transação): lê o pedido (`tx.get(ref)`; inexistente → `HugRequestNotFoundError`), `resolve_status_change`; se `updated is current` devolve `(current, False)`. Se `new_status == "used"`: consulta `where("normalized_key","==",key).where("is_active","==",True).limit(1)` via `tx.get(query)`. Achou → `tx.update(base_ref, {"hugs_count": firestore.Increment(1), "last_hug_at": now})`. Não achou → `tx.get(det_ref)` (registra leitura para travar concorrência) e `tx.set(det_ref, {**base_from_request(...).model_dump(), "first_hug_at": now})` com `det_ref = teen_bases/base_id_for_key(key)`. Por fim `tx.update(req_ref, {status, resolved_at, expire_at, "base_id": base_id})` e devolve `(updated.model_copy(update={"base_id": base_id}), True)`.
- `increment_base`: `ref.update({"hugs_count": firestore.Increment(delta), "last_hug_at": now})`; `google.api_core.exceptions.NotFound` → `TeenBaseNotFoundError`; depois `ref.get()` para devolver a base.
- `merge_bases` (transação): `tx.get` das duas refs; ausente → `TeenBaseNotFoundError`; `fields = merge_fields(src, tgt, src_first, tgt_first)` (lê `first_hug_at` do dict cru, com fallback em `last_hug_at`); `tx.update(tgt_ref, fields)`; `tx.update(src_ref, {"is_active": False})`; devolve o destino atualizado.
- `upsert_teen_bases_chunk`: consulta `where("normalized_key","in", keys[i:i+30])` (limite do `in` = 30) para achar IDs existentes (ativos ou não, como no in-memory); `db.batch()` com `set(..., merge=True)` nos existentes e `set` completo (+`first_hug_at`) nos novos; `batch.commit()`; recusa chunk > 400 com `ValueError`.
- `list_hug_requests`: `where("status","==",s)` opcional + `order_by("created_at", direction="DESCENDING").limit(limit)` (índice `status+created_at` já existe em `firestore.indexes.json`).
- `recalculate_abracos_kpis`: `stream` das ativas → `compute_abracos_kpis(bases, updated_at=now)` → `meta/abracos_kpis.set(model_dump())`. Teto conhecido: leitura de todas as bases ativas por escrita (ok até alguns milhares; comentário `# ponytail:` com upgrade = contadores incrementais).

- [ ] **Fake** `tests/unit/fake_firestore.py` (~80 linhas): `FakeFirestore` com `collection(name).document(id)` (`get/set/update`), `collection(name).where(field, op, value)` encadeável com `.limit(n)`/`.order_by(...)`/`.stream()` (ops `==` e `in`), `batch()` (`set/commit`), e `FakeTransaction` com `get(ref_or_query)` (iterável de snapshots), `set`, `update`. `update` entende `google.cloud.firestore.Increment` (atributo `.value`). `FakeFirestore.transaction()` devolve `FakeTransaction`; os testes injetam `run_transaction=lambda fn: fn(db.transaction())` (sem rede, sem decorator real). Snapshots expõem `.id`, `.exists`, `.to_dict()`.
- [ ] **Testes** (`test_abracos_firestore_store.py`, mesmos casos do T2 itens 2-6 contra o fake, mais): aprovar pedido cria `teen_bases/tb-<hash>` e preenche `base_id` no pedido; duas aprovações de **pedidos diferentes** da mesma base nova (sequenciais no fake) → uma base com `hugs_count == 2`; merge grava destino e origem juntos; chunk de 401 → `ValueError`; `GoogleAPICallError`/timeout (`FakeFirestore` com `raise_on="get"`; timeout com `timeout=0.01` e `time.sleep` no fake) → `StoreUnavailableError`; `recalculate_abracos_kpis` grava `meta/abracos_kpis`.
  Rodar → falha; implementar → `uv run pytest tests/unit/test_abracos_firestore_store.py -q --no-cov` verde; `make lint` limpo.
- [ ] Smoke manual no emulador (fora do CI): `FIRESTORE_EMULATOR_HOST=localhost:8080`, criar pedido, aprovar via rota (T5), conferir `teen_bases` e `meta/abracos_kpis`.
- [ ] Commit (com autorização): `git add backend/app/modules/teen_bases/admin_store.py backend/tests/unit/fake_firestore.py backend/tests/unit/test_abracos_firestore_store.py` · `feat(abracos): store Firestore do admin com aprovação transacional`.

## T4 — DI do store admin e estado único em dev (spec 4.1, decisão "uma instância")

**Arquivos:** modificar `app/modules/teen_bases/admin_store.py` (constante), `app/modules/teen_bases/router.py:44-66`, `app/modules/admin/router.py:134-152`; criar teste em `tests/unit/test_abracos_admin_store.py`.

**Interfaces:** `DEFAULT_IN_MEMORY_STORE = InMemoryTeenBasesAdminStore()` (módulo `admin_store`); `get_teen_bases_admin_store() -> TeenBasesAdminStore` em `admin/router.py`.

- [ ] **Teste primeiro** (em `test_abracos_admin_store.py`): com `should_use_firestore` patchado para `False` (`monkeypatch.setattr("app.modules.admin.router.should_use_firestore", lambda: False)` e o equivalente em `teen_bases.router`), `get_teen_bases_admin_store()`, `get_hug_requests_repository()` e `get_teen_bases_repository()` devolvem **o mesmo objeto** (`is DEFAULT_IN_MEMORY_STORE`); com `True`, o primeiro devolve `FirestoreTeenBasesAdminStore`.
- [ ] `teen_bases/router.py`: remover `_default_repository` e `_default_hug_requests_repository` (e os imports `InMemory*` que ficarem sem uso); nos dois provedores trocar o ramo não-Firestore por `return DEFAULT_IN_MEMORY_STORE`. O `InMemoryTeenBasesAdminStore` satisfaz `TeenBasesReadRepository` e `HugRequestsRepository` (T2: `get_kpis`, `list_active_bases`, `create_hug_request`, `list_hug_requests` com defaults). Os testes existentes sempre usam `dependency_overrides` (conferido em `test_wave1a_teen_bases.py` e `test_wave3a_hug_requests.py`), então não dependem dos defaults removidos; confirmar com `grep -rn "_default_repository\|_default_hug_requests_repository" tests app`.
- [ ] `admin/router.py`: adicionar `_default_firestore_teen_admin_store = FirestoreTeenBasesAdminStore()` e
```python
def get_teen_bases_admin_store() -> TeenBasesAdminStore:
    """Store admin de teen-bases: Firestore em produção; instância única em memória em dev."""
    if should_use_firestore():
        return _default_firestore_teen_admin_store
    return DEFAULT_IN_MEMORY_STORE
```
  importando `should_use_firestore` de `app.core.firestore_client` e os nomes de `teen_bases.admin_store`. Não mexer em `get_admin_store()` (fora do escopo).
- [ ] Rodar `uv run pytest tests/unit/test_abracos_admin_store.py tests/unit/test_wave1a_teen_bases.py tests/unit/test_wave3a_hug_requests.py -q --no-cov` → verde; `make lint` limpo.
- [ ] Commit (com autorização): `git add backend/app/modules/teen_bases/admin_store.py backend/app/modules/teen_bases/router.py backend/app/modules/admin/router.py backend/tests/unit/test_abracos_admin_store.py` · `feat(abracos): provedor DI do store admin com estado único em dev`. **Fim da Fatia 1.**

## T5 — `AdminTeenBasesUseCase` sobre o novo Protocol + rotas + aprovação (spec 4.2, 4.4, 7)

**Arquivos:** modificar `app/modules/admin/use_cases.py:734-993` e `:63-70` (imports), `app/modules/admin/router.py:563-650`.

**Interface:** `AdminTeenBasesUseCase(*, store: TeenBasesAdminStore, audit_repo, cache, clock=_utc_now)`; métodos `increment(base_id, delta, *, actor)`, `import_bases(payload, *, actor)`, `merge_bases(source_id, target_id, *, actor)`, `list_requests(status_filter=None, limit=100)`, `update_request_status(request_id, new_status, *, actor)`.

- [ ] **Helper de erros** (um só ponto de tradução domínio → RFC 9457), dentro da classe:
```python
async def _call[T](self, coro: Awaitable[T], instance: str) -> T:
    try:
        return await coro
    except TeenBaseNotFoundError as exc:      # 404 .../teen-base-not-found
    except HugRequestNotFoundError as exc:    # 404 .../hug-request-not-found
    except InvalidStatusTransitionError as exc:  # 409 .../invalid-status-transition
    except StoreUnavailableError as exc:      # 503 .../store-unavailable, headers={"Retry-After": "30"}
```
  Cada `except` levanta `ProblemHTTPException(status_code=..., title=..., detail=..., type_uri="https://lamed148.com.br/problems/<slug>", instance=instance, headers=...) from exc` (assinatura em `app/core/auth.py`; o `AdminProblemRoute` já serializa `headers`). Detalhe do 409: `f"Transição {exc.current} → {exc.target} não permitida."`.
- [ ] **`_refresh(now, *, required, instance)`**: `try: kpis = await self._store.recalculate_abracos_kpis(now)` → `except StoreUnavailableError`: loga com `logger.exception`, e **antes de levantar** chama `_invalidate_content_caches(self._cache)`; se `required` levanta o 503 (D5), senão devolve `None`. No caminho feliz invalida o cache e devolve `kpis`. (O cache passado é o do módulo público, ver rotas.)
- [ ] **Refatorar os métodos** (substituir o corpo; preservar a validação de CSV/UF de `import_bases` e `_parse_csv_rows` exatamente como estão em `:787-878`):
  - `increment`: `now = self._clock()`; `base = await self._call(self._store.increment_base(base_id, delta, now), f"/admin/teen-bases/{base_id}/increment")`; `kpis = await self._refresh(now, required=True, ...)`; audit `increment_teen_base` com `{"delta": delta, "hugs_count": base.hugs_count}`; retorna `TeenBaseIncrementResponse(base=base, kpis=kpis)`.
  - `import_bases`: trocar só `self._store.upsert_teen_bases_chunk(chunk)` por `await self._call(..., "/admin/teen-bases/import")` e o recálculo por `_refresh(required=True)`.
  - `merge_bases`: manter a checagem `source_id == target_id` (422); depois `target = await self._call(self._store.merge_bases(source_id, target_id, now), "/admin/teen-bases/merge")`; `_refresh(required=True)`; audit `merge_teen_bases` com `{"source_id": source_id, "merged_hugs": target.hugs_count}`; retorna `TeenBaseMergeResponse(source_id=source_id, target=target, kpis=kpis)`. Remover `get_first_hug_at` (agora dentro do store).
  - `list_requests(status_filter, limit)` → `await self._call(self._store.list_hug_requests(status_filter, limit), "/admin/teen-bases/requests")`.
  - `update_request_status`: `record, changed = await self._call(self._store.change_request_status(request_id, new_status, now), f"/admin/teen-bases/requests/{request_id}")`; se `not changed` retorna `record` (idempotente, sem audit nem KPIs); se `new_status == "used"` → `await self._refresh(now, required=False, ...)`; audit `update_hug_request_status` com `{"status": new_status, "base_id": record.base_id, "delta": 1 if new_status == "used" else 0}` (chaves fora da blocklist de PII, conferir `admin/repositories.py:28-40`); retorna `record`.
- [ ] **Imports:** em `use_cases.py` trocar `AdminContentStore` (só neste uso; os demais use cases continuam com ele) e adicionar `TeenBasesAdminStore`, os 4 erros e `Awaitable` (`collections.abc`), `logging`. Remover imports que ficarem sem uso (`csv`/`io` continuam: `_parse_csv_rows`).
- [ ] **Rotas** (`admin/router.py:563-650`): nas 5 rotas de teen-bases trocar `store: Annotated[AdminContentStore, Depends(get_admin_store)]` por `Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)]` e `cache: ...Depends(get_admin_cache)` por `Annotated[SingleFlightCache, Depends(get_teen_bases_cache)]` (importar `get_teen_bases_cache` de `app.modules.teen_bases.router`; sem ciclo: o módulo público não importa `admin`). Na rota GET de pedidos acrescentar o parâmetro `limit` (T9). `get_admin_cache` segue usado pelas outras rotas.
- [ ] **Verificar de forma estática antes dos testes do T6:** `uv run ruff check app/modules/admin app/modules/teen_bases` e `uv run python -c "import app.main"` (confirma ausência de import circular).
- [ ] Commit só junto com o T6 (os testes antigos quebram até a migração): ver T6.

## T6 — Migrar testes das rotas admin e cobrir o fluxo de aprovação (spec 8)

**Arquivos:** modificar `tests/unit/test_wave4a_teen_storage_bootstrap.py`; criar `tests/unit/test_abracos_approval_flow.py`.

- [ ] **Migrar `_build_app`** (`test_wave4a_teen_storage_bootstrap.py:40-73`): novo parâmetro `teen_store: InMemoryTeenBasesAdminStore | None = None`; criar `resolved_teen = teen_store or InMemoryTeenBasesAdminStore()` e `resolved_teen_cache = SingleFlightCache()`; overrides `app.dependency_overrides[get_teen_bases_admin_store] = lambda: resolved_teen` e `[get_teen_bases_cache] = lambda: resolved_teen_cache`; expor `app.state.teen_store = resolved_teen` e `app.state.teen_cache = resolved_teen_cache` (a tupla de retorno de 5 itens **não muda**, para não tocar o teste de storage). Imports: `get_teen_bases_admin_store` de `admin.router`, `get_teen_bases_cache` de `teen_bases.router`, `InMemoryTeenBasesAdminStore` de `teen_bases.admin_store`.
- [ ] **Teste 1** (`:76-128`): trocar `InMemoryAdminContentStore(teen_bases=[base], hug_requests=[hug_req])` por `InMemoryTeenBasesAdminStore(bases=[base], hug_requests=[hug_req])`, passar `teen_store=` ao `_build_app`. Asserções existentes continuam válidas (incremento 5→6, `kpis.total_hugs == 6`, fila com 1 item, `expire_at - resolved_at == 30d`). Acrescentar no fim: `app.state.teen_store.teen_bases["tb-1"].hugs_count == 7` (o pedido aprova a mesma base pela chave normalizada) e `patched.json()["base_id"] == "tb-1"`.
- [ ] **Testes 2 e 5** (`:131-202`, `:299-326`): trocar `app, store, _, _, _ = _build_app()` por `app, *_ = _build_app()` e `store = app.state.teen_store`. Asserções de `recorded_batch_sizes`, `abracos_kpis`, `teen_bases`, `is_active` permanecem (mesmos atributos no store em memória, T2). O teste 3 (storage/auditoria/roles) **não muda**.
- [ ] **Novo `test_abracos_approval_flow.py`** (reaproveitar `_build_app` e `_csrf_headers` por import de `tests.unit.test_wave4a_teen_storage_bootstrap`; conferir antes se `tests/unit` é pacote com `ls tests/unit/__init__.py`, senão copiar as duas funções). Casos via `TestClient`:
  1. Aprovar pedido de base inexistente: 200, `base_id` preenchido, base criada com `hugs_count == 1`, `GET /admin/teen-bases/requests?status=used` lista o pedido.
  2. Aprovar duas vezes: segundo PATCH 200 e contador **igual** (idempotente); audit log tem **uma** entrada `update_hug_request_status`.
  3. `used → pending` e `used → archived`: 409, corpo RFC 9457 com `type` terminando em `/invalid-status-transition`.
  4. `pending → archived → pending`: 200 nos dois, contador inalterado.
  5. Pedido inexistente: 404 `hug-request-not-found`.
  6. **Cache (spec 4.4):** pré-popular `app.state.teen_cache` com `await cache.get_or_set("teen_bases:kpis", ...)` ou chamar o use case de leitura `GetAbracosKpis(repository=store, cache=cache).execute()` (o store em memória é um `TeenBasesReadRepository`); após o PATCH `used`, nova leitura reflete `total_hugs` atualizado sem esperar o TTL.
  7. Falha de KPIs na aprovação não vira 500: store de teste (subclasse do in-memory) cuja `recalculate_abracos_kpis` levanta `StoreUnavailableError` → PATCH `used` responde 200; no `increment` o mesmo cenário responde 503 com `Retry-After`.
- [ ] Rodar: `uv run pytest tests/unit/test_wave4a_teen_storage_bootstrap.py tests/unit/test_abracos_approval_flow.py tests/unit/test_abracos_admin_store.py -q --no-cov` → verde (os 5 testes antigos + novos).
- [ ] Suíte completa: `uv run pytest tests/unit -q` → sem regressão e cobertura ≥ 80%; `make lint` limpo.
- [ ] Commit (com autorização), T5+T6 juntos: `git add backend/app/modules/admin/use_cases.py backend/app/modules/admin/router.py backend/tests/unit/test_wave4a_teen_storage_bootstrap.py backend/tests/unit/test_abracos_approval_flow.py` · `feat(abracos): aprovação transacional de pedidos no admin`. **Fim da Fatia 2.**

## T7 — `total` do ranking, `q` limitado e `Cache-Control` (spec 4.3, 4.4)

**Arquivos:** modificar `app/modules/teen_bases/use_cases.py:105-111`, `app/modules/teen_bases/router.py:42,114-126`, `tests/unit/test_wave1a_teen_bases.py:14` e um teste novo no mesmo arquivo.

**Interface:** `ListTeenBasesRanking.execute(query) -> tuple[list[TeenBasePublic], int]` (itens após o corte, total antes do corte). Único chamador: `router.py:124` (conferido por grep).

- [ ] **Testes primeiro** em `test_wave1a_teen_bases.py` (usar o helper de app já existente no arquivo, ler-o antes): (a) com 3 bases ativas e `limit=1`, `GET /teen-bases/ranking?limit=1` devolve `len(items) == 1` e `total == 3`; (b) com filtro `uf=SP` que casa 2 de 3, `total == 2`; (c) `q` com 101 caracteres → 422; (d) `EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=60, stale-while-revalidate=300"` (alterar a constante da linha 14; as outras constantes homônimas em `test_wave1a_articles/bundles/home/videos/bible` **não** mudam, pertencem a outros módulos). Rodar → falham.
- [ ] `use_cases.py`: `filtered = [...]`; `return filtered[: query.limit], len(filtered)`; ajustar anotação de retorno.
- [ ] `router.py`: `CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=60, stale-while-revalidate=300"`; `q: Annotated[str | None, Query(max_length=100)] = None`; `items, total = await ListTeenBasesRanking(...).execute(query)`; `return TeenBaseRankingResponse(items=items, total=total)`.
- [ ] Rodar `uv run pytest tests/unit/test_wave1a_teen_bases.py tests/unit/test_wave3a_hug_requests.py -q --no-cov` → verde; `make lint` limpo.
- [ ] Commit (com autorização): `git add backend/app/modules/teen_bases/use_cases.py backend/app/modules/teen_bases/router.py backend/tests/unit/test_wave1a_teen_bases.py` · `feat(abracos): total do ranking antes do limit e cache público de 60s`. **Fim da Fatia 3.** Aviso ao frontend: o plano do redesign passa a poder anunciar `total` real (spec do front, seção 4.3).

## T8 — Bloqueio de e-mail e telefone no texto do pedido (spec 4.5)

**Arquivos:** modificar `app/modules/teen_bases/schemas.py:82-117`; testes em `tests/unit/test_wave3a_hug_requests.py` (já tem `_valid_payload` e `_build_test_app`).

- [ ] **Testes primeiro** (acrescentar a `test_wave3a_hug_requests.py`): com `pytest.mark.parametrize` sobre `message`, `base_name` e `church_or_district`, `HugRequestCreate(**_valid_payload(<campo>=valor))` levanta `ValidationError` para `"fale comigo: ana@exemplo.com"`, `"(11) 98765-4321"`, `"11987654321"`, `"+55 11 98765 4321"`; e **não** levanta para `"Base Alfa 148"`, `"Manda um abraço para a nossa base teen!"` e `"Reunião às 19h30, sala 12"`. Um teste HTTP com `TestClient(_build_test_app()[0])` e o payload com e-mail: `POST /teen-bases/requests` com header `X-Firebase-AppCheck` aceito pelo `InMemoryAppCheckVerifier` (ver como o teste de 201 existente no arquivo envia o token) responde 422 e o corpo contém `"Não inclua telefone ou e-mail."`. Rodar → falha.
- [ ] **Implementar** em `schemas.py` (importar `re`):
```python
_EMAIL_RE = re.compile(r"\S+@\S+\.\S+")
_PHONE_NOISE_RE = re.compile(r"[\s\-()]")
_LONG_DIGITS_RE = re.compile(r"\d{8,}")
PII_ERROR = "Não inclua telefone ou e-mail."

@field_validator("base_name", "church_or_district", "message")
@classmethod
def _reject_contact_data(cls, value: str | None) -> str | None:
    # Defesa barata, não garantia: números por extenso ("zero oito um") passam (LGPD Art. 14).
    if value is None:
        return value
    if _EMAIL_RE.search(value) or _LONG_DIGITS_RE.search(_PHONE_NOISE_RE.sub("", value)):
        raise ValueError(PII_ERROR)
    return value
```
  O validador é declarado **depois** de `_strip_required`/`_strip_optional` (a ordem de definição define a ordem de execução).
- [ ] Rodar `uv run pytest tests/unit/test_wave3a_hug_requests.py tests/unit/test_wave1a_teen_bases.py -q --no-cov` → verde; `make lint` limpo (a regex não dispara S/B).
- [ ] Commit (com autorização): `git add backend/app/modules/teen_bases/schemas.py backend/tests/unit/test_wave3a_hug_requests.py` · `feat(abracos): bloquear e-mail e telefone no texto do pedido`.

## T9 — Paginação da listagem de pedidos no admin (spec 4.6)

**Arquivos:** `app/modules/admin/router.py` (rota GET `/teen-bases/requests`), testes em `tests/unit/test_abracos_approval_flow.py`.

- [ ] **Teste primeiro:** com 3 pedidos `pending` de `created_at` distintos, `GET /admin/teen-bases/requests?limit=2` devolve 2 itens, o mais recente primeiro; `?limit=501` e `?limit=0` → 422 (`ge=1, le=500`); sem `limit` assume 100.
- [ ] Na rota: `limit: Annotated[int, Query(ge=1, le=500)] = 100` e `.list_requests(status_filter=status_filter, limit=limit)` (a assinatura do use case já nasceu no T5; o store já aplica `limit`/`order_by` desc no T2/T3).
- [ ] Rodar o arquivo de testes → verde; `make lint`.
- [ ] Commit (com autorização): `git add backend/app/modules/admin/router.py backend/tests/unit/test_abracos_approval_flow.py` · `feat(abracos): paginar listagem de pedidos no admin`.

## T10 — Testes de autorização das rotas admin de teen-bases (spec 8)

**Arquivos:** `tests/unit/test_abracos_approval_flow.py`.

- [ ] Testes: sem cookie → 401 em `GET /admin/teen-bases/requests`; `increment` com `editor-cookie` funciona (200) e com cookie sem CSRF → 403; `import` e `merge` com `editor-cookie` → 403 (já coberto no teste 2 migrado; **não duplicar**, só referenciar); `PATCH` sem o header `X-CSRF-Token` → 403. Usar o `_build_app` e as constantes de cookie do T6.
- [ ] Rodar o arquivo → verde. Se algum caso expuser comportamento diferente do esperado (p.ex. 401 vs 403), registrar no relatório em vez de alterar a regra de auth (ADR 0004 fora do escopo).
- [ ] Commit (com autorização): `git add backend/tests/unit/test_abracos_approval_flow.py` · `test(abracos): cobrir autorização das rotas admin de teen-bases`.

## T11 — ADR 0005, domínio e OpenAPI (spec 12, 5)

**Arquivos:** criar `docs/adrs/0005-aprovacao-transacional-de-abracos.md`; criar/atualizar `docs/domains/abracos/{overview,business-rules,tech-design}.md` (checar `ls docs/domains/` antes: se o domínio não existir, criar os 3 arquivos a partir de `docs/domains/_template/`); regenerar `docs/api/openapi.json`.

- [ ] ADR (MADR, copiar de `docs/adrs/TEMPLATE.md`): contexto (admin em memória, aprovação sem efeito no contador); decisão (store Firestore enxuto + `change_request_status` transacional + `base_id`); alternativas (implementar o `AdminContentStore` inteiro; manter incremento manual); consequências (`used` terminal, irreversível pela UI; contadores já incrementados só voltam por script a partir do audit log; ID determinístico para bases criadas por aprovação; KPIs recalculados lendo todas as bases ativas). Link para a spec e para o ADR 0003.
- [ ] Domínio (pt-BR): máquina de estados do pedido, regra "aprovar incrementa", regra de chave normalizada e base ativa, TTL 90/30 dias, regras de PII; contrato do `ranking` (`total` antes do `limit`, `q` ≤ 100) e do `Cache-Control`. Atualizar `docs/domains/glossary.md` se houver termo novo ("base", "pedido de abraço").
- [ ] OpenAPI: executar o comando de `scripts/export_openapi.py` (conforme o T0); `git diff docs/api/openapi.json` deve mostrar só `total`/`limit`/`base_id`/`q.maxLength`; o job `openapi-diff` do CI usa esse arquivo.
- [ ] Verificação final: `uv run pytest tests/unit -q` (cobertura ≥ 80%), `make lint`, `uv run python scripts/export_openapi.py` sem diff residual; rodar o subagente `verification` (backend, 3+ arquivos) antes de reportar conclusão; smoke manual no emulador (T3).
- [ ] Commit (com autorização): `git add docs/adrs/0005-aprovacao-transacional-de-abracos.md docs/domains/abracos docs/api/openapi.json` · `docs(abracos): ADR 0005, regras de domínio e OpenAPI`. **Fim da Fatia 4.**

---

## Riscos conhecidos

- **R1 — Bases fundidas × novo pedido com a mesma chave:** a aprovação cria base nova com o ID determinístico, que pode sobrescrever o documento da base fundida (inativa). Totais não se perdem (a contagem já foi para o destino); só o histórico da origem. Teste no T3.
- **R2 — Transação Firestore com query:** o SDK reexecuta a função em conflito; ela não pode ter efeito fora de `tx.*`. Validar no emulador (T3).
- **R3 — `recalculate_abracos_kpis` lê todas as bases ativas** a cada escrita: ok até alguns milhares; upgrade = contadores incrementais.
- **R4 — Falha de KPIs após escrita:** em increment/import/merge vira 503 com a escrita já feita (D5); repetir o incremento duplicaria. Mitigação: `recalculate_all_meta` e a nota no ADR.
- **R5 — Consulta `in` limitada a 30 valores** no import (14 consultas por chunk de 400): admin raro, tolerável; timeout de 10 s coberto por `StoreUnavailableError`.
- **R6 — `recalculate_all_meta` ainda usa o content store em memória** (fora do escopo).
- **R7 — Rate limit por instância** e idempotência do POST público continuam como na spec (pontos 3 e 5).

## Autorrevisão

- **Cobertura da spec:** seções 4.1–4.7, 5, 7, 8, 9, 10 e 12 mapeadas no quadro "Mapa spec → task"; critérios de aceite da seção 13 cobertos por T3/T6 (aprovação em `teen_bases` e KPIs, idempotência, incrementos simultâneos), T6.6 (cache em até o TTL), T8 (PII), T7 (`total`), T6/T10 (testes de rotas) e T11 (ADR).
- **Sem placeholders:** cada passo traz arquivo, assinatura ou trecho; os pontos que dependem de leitura prévia (helper de app em `test_wave1a_teen_bases.py`, envio do token App Check em `test_wave3a_hug_requests.py`, `ls tests/unit/__init__.py`, comando do `export_openapi.py`) estão explícitos como passo de leitura.
- **Consistência de tipos:** `change_request_status -> tuple[HugRequestRecord, bool]`, `increment_base`/`merge_bases -> TeenBasePublic`, `list_hug_requests(status_filter, limit)` iguais em T2, T3, T5, T9; `ListTeenBasesRanking.execute -> tuple[list, int]` em T7.

