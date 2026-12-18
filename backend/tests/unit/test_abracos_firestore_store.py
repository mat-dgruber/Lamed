from datetime import UTC, datetime, timedelta

import pytest

from app.modules.teen_bases.admin_store import (
    StoreUnavailableError,
    base_id_for_key,
)
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.schemas import (
    HUG_REQUEST_TTL_DAYS,
    HugRequestRecord,
    TeenBasePublic,
)
from tests.unit.fake_firestore import FakeFirestore

NOW = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
KEY = normalize_key("BR", "SP", "Campinas", "Base Alfa")


def _req(request_id: str = "request-1", **kw) -> HugRequestRecord:
    values = {
        "id": request_id,
        "status": "pending",
        "base_name": "Base Alfa",
        "church_or_district": None,
        "city": "Campinas",
        "state_code": "SP",
        "country_code": "BR",
        "message": "Precisamos de um abraço",
        "created_at": NOW,
        "resolved_at": None,
        "expire_at": NOW + timedelta(days=HUG_REQUEST_TTL_DAYS),
    }
    values.update(kw)
    return HugRequestRecord(**values)


def _base(base_id: str = "base-1", **kw) -> TeenBasePublic:
    values = {
        "id": base_id,
        "normalized_key": KEY,
        "name": "Base Alfa",
        "city": "Campinas",
        "state_code": "SP",
        "country_code": "BR",
        "hugs_count": 5,
        "last_hug_at": NOW - timedelta(days=1),
        "is_active": True,
    }
    values.update(kw)
    return TeenBasePublic(**values)


async def _make_store(client: FakeFirestore, **kw):
    from app.modules.teen_bases.admin_store import FirestoreTeenBasesAdminStore
    from tests.unit.fake_firestore import FakeTransaction

    kw.setdefault("run_transaction", lambda fn: fn(FakeTransaction(client)))
    return FirestoreTeenBasesAdminStore(client, **kw)


@pytest.mark.asyncio
async def test_approve_creates_deterministic_base_and_records_id():
    client = FakeFirestore()
    client.collection("hug_requests").document("request-1").set(_req().model_dump())
    store = await _make_store(client)

    updated, changed = await store.change_request_status("request-1", "used", NOW)

    expected_id = base_id_for_key(KEY)
    assert changed is True
    assert updated.base_id == expected_id
    doc = client.collection("teen_bases").document(expected_id).get()
    assert doc.exists is True
    assert doc.to_dict()["hugs_count"] == 1


@pytest.mark.asyncio
async def test_two_approvals_of_same_new_base_share_one_document():
    client = FakeFirestore()
    client.collection("hug_requests").document("r1").set(_req("r1").model_dump())
    client.collection("hug_requests").document("r2").set(_req("r2").model_dump())
    store = await _make_store(client)

    first, _ = await store.change_request_status("r1", "used", NOW)
    second, _ = await store.change_request_status("r2", "used", NOW)

    assert first.base_id == second.base_id == base_id_for_key(KEY)
    doc = client.collection("teen_bases").document(base_id_for_key(KEY)).get()
    assert doc.to_dict()["hugs_count"] == 2


@pytest.mark.asyncio
async def test_merge_writes_both_target_and_source():
    client = FakeFirestore()
    source = _base("source", hugs_count=3, last_hug_at=NOW)
    target = _base("target", hugs_count=5, last_hug_at=NOW - timedelta(days=2))
    for base in (source, target):
        client.collection("teen_bases").document(base.id).set(base.model_dump())
    store = await _make_store(client)

    merged = await store.merge_bases("source", "target", NOW)

    assert merged.hugs_count == 8
    assert client.collection("teen_bases").document("target").get().to_dict()["hugs_count"] == 8
    assert client.collection("teen_bases").document("source").get().to_dict()["is_active"] is False


@pytest.mark.asyncio
async def test_upsert_rejects_chunk_over_400_ops():
    client = FakeFirestore()
    store = await _make_store(client)
    chunk = [_base(f"b{i}", normalized_key=f"k{i}") for i in range(401)]

    with pytest.raises(ValueError, match="400"):
        await store.upsert_teen_bases_chunk(chunk)


@pytest.mark.asyncio
async def test_google_api_error_becomes_store_unavailable():
    client = FakeFirestore(raise_on="get")
    store = await _make_store(client)

    with pytest.raises(StoreUnavailableError):
        await store.get_teen_base("missing")


@pytest.mark.asyncio
async def test_timeout_becomes_store_unavailable():
    client = FakeFirestore(sleep=2)
    store = await _make_store(client, timeout=0.01)

    with pytest.raises(StoreUnavailableError):
        await store.list_active_bases()


@pytest.mark.asyncio
async def test_recalculate_abracos_kpis_writes_meta_document():
    client = FakeFirestore()
    client.collection("teen_bases").document("base-1").set(_base().model_dump())
    store = await _make_store(client)

    kpis = await store.recalculate_abracos_kpis(NOW)

    meta = client.collection("meta").document("abracos_kpis").get()
    assert meta.exists is True
    assert meta.to_dict()["total_bases"] == 1
    assert kpis.total_bases == 1


@pytest.mark.asyncio
async def test_get_teen_base_reads_document():
    client = FakeFirestore()
    client.collection("teen_bases").document("base-1").set(_base().model_dump())
    store = await _make_store(client)

    base = await store.get_teen_base("base-1")

    assert base is not None
    assert base.hugs_count == 5
    assert await store.get_teen_base("missing") is None


@pytest.mark.asyncio
async def test_increment_base_updates_document_or_raises():
    from app.modules.teen_bases.admin_store import TeenBaseNotFoundError

    client = FakeFirestore()
    client.collection("teen_bases").document("base-1").set(_base().model_dump())
    store = await _make_store(client)

    updated = await store.increment_base("base-1", 2, NOW)

    assert updated.hugs_count == 7
    doc = client.collection("teen_bases").document("base-1").get().to_dict()
    assert doc["hugs_count"] == 7
    with pytest.raises(TeenBaseNotFoundError):
        await store.increment_base("missing", 1, NOW)


@pytest.mark.asyncio
async def test_upsert_creates_first_hug_at_and_keeps_existing():
    client = FakeFirestore()
    existing = _base("base-1")
    client.collection("teen_bases").document("base-1").set(existing.model_dump())
    store = await _make_store(client)

    new_row = _base("base-2", normalized_key="other-key", name="Outra")
    created, updated = await store.upsert_teen_bases_chunk([existing, new_row])

    assert (created, updated) == (1, 1)
    new_doc = client.collection("teen_bases").document("base-2").get().to_dict()
    assert new_doc["first_hug_at"] == new_row.last_hug_at
    assert client.collection("teen_bases").document("base-1").get().exists is True


@pytest.mark.asyncio
async def test_merge_keeps_first_hug_at_from_raw_document():
    client = FakeFirestore()
    older = NOW - timedelta(days=40)
    source = _base("source", hugs_count=3, last_hug_at=NOW)
    target = _base("target", hugs_count=5, last_hug_at=NOW - timedelta(days=2))
    for base in (source, target):
        client.collection("teen_bases").document(base.id).set(base.model_dump())
    client.collection("teen_bases").document("source").set(
        {"first_hug_at": older}, merge=True
    )
    store = await _make_store(client)

    await store.merge_bases("source", "target", NOW)

    target_doc = client.collection("teen_bases").document("target").get().to_dict()
    assert target_doc["first_hug_at"] == older
    assert target_doc["hugs_count"] == 8


@pytest.mark.asyncio
async def test_merge_rejects_inactive_base_inside_transaction():
    from app.modules.teen_bases.admin_store import TeenBaseInactiveError

    client = FakeFirestore()
    source = _base("source", is_active=False)
    target = _base("target", is_active=True)
    for base in (source, target):
        client.collection("teen_bases").document(base.id).set(base.model_dump())
    store = await _make_store(client)

    with pytest.raises(TeenBaseInactiveError):
        await store.merge_bases("source", "target", NOW)


@pytest.mark.asyncio
async def test_increment_base_with_idempotency_key_is_idempotent():
    client = FakeFirestore()
    client.collection("teen_bases").document("base-1").set(_base().model_dump())
    store = await _make_store(client)

    first = await store.increment_base("base-1", 2, NOW, idempotency_key="key-123")
    second = await store.increment_base("base-1", 2, NOW, idempotency_key="key-123")

    assert first.hugs_count == 7
    assert second.hugs_count == 7
    assert client.collection("teen_bases").document("base-1").get().to_dict()["hugs_count"] == 7
