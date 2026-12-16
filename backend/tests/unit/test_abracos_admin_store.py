from datetime import UTC, datetime, timedelta

import pytest

from app.modules.teen_bases.admin_store import (
    HugRequestNotFoundError,
    InMemoryTeenBasesAdminStore,
    InvalidStatusTransitionError,
    TeenBaseNotFoundError,
    base_id_for_key,
    resolve_status_change,
)
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.schemas import HugRequestRecord, TeenBasePublic

NOW = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
KEY = normalize_key("BR", "SP", "Campinas", "Base Alfa")


def _req(status="pending", **kw):
    values = {
        "id": "request-1",
        "status": status,
        "base_name": "Base Alfa",
        "church_or_district": None,
        "city": "Campinas",
        "state_code": "SP",
        "country_code": "BR",
        "message": "Precisamos de um abraço",
        "created_at": NOW,
        "resolved_at": None,
        "expire_at": NOW + timedelta(days=90),
    }
    values.update(kw)
    return HugRequestRecord(**values)


def _base(**kw):
    values = {
        "id": "base-1",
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


def test_resolve_status_change_transitions_and_noop():
    used = resolve_status_change(_req(), "used", NOW)
    assert used.resolved_at == NOW
    assert used.expire_at == NOW + timedelta(days=30)

    pending = resolve_status_change(
        _req("archived", resolved_at=NOW), "pending", NOW
    )
    assert pending.resolved_at is None
    assert pending.expire_at == NOW + timedelta(days=90)

    with pytest.raises(InvalidStatusTransitionError):
        resolve_status_change(_req("used"), "pending", NOW)
    with pytest.raises(InvalidStatusTransitionError):
        resolve_status_change(_req("archived"), "used", NOW)

    already_used = _req("used")
    assert resolve_status_change(already_used, "used", NOW) is already_used


@pytest.mark.asyncio
async def test_change_status_approves_existing_base_once_and_records_base_id():
    base = _base()
    req = _req()
    store = InMemoryTeenBasesAdminStore(bases=[base], hug_requests=[req])

    updated, changed = await store.change_request_status(req.id, "used", NOW)
    assert changed is True
    assert updated.base_id == base.id
    assert store.teen_bases[base.id].hugs_count == 6

    repeated, changed = await store.change_request_status(req.id, "used", NOW)
    assert changed is False
    assert repeated is updated
    assert store.teen_bases[base.id].hugs_count == 6


@pytest.mark.asyncio
async def test_concurrent_approvals_only_one_wins():
    import asyncio

    base = _base()
    req = _req()
    store = InMemoryTeenBasesAdminStore(bases=[base], hug_requests=[req])

    results = await asyncio.gather(
        store.change_request_status(req.id, "used", NOW),
        store.change_request_status(req.id, "used", NOW),
    )

    assert sorted(changed for _, changed in results) == [False, True]
    assert store.teen_bases[base.id].hugs_count == 6


@pytest.mark.asyncio
async def test_concurrent_approve_and_archive_conflict_after_first_wins():
    import asyncio

    req = _req()
    store = InMemoryTeenBasesAdminStore(hug_requests=[req])

    results = await asyncio.gather(
        store.change_request_status(req.id, "used", NOW),
        store.change_request_status(req.id, "archived", NOW),
        return_exceptions=True,
    )

    assert isinstance(results[0], tuple) and results[0][1] is True
    assert isinstance(results[1], InvalidStatusTransitionError)
    assert store.hug_requests[req.id].status == "used"


@pytest.mark.asyncio
async def test_change_status_creates_distinct_base_when_matching_import_is_inactive():
    inactive = _base(id="inactive", is_active=False)
    req = _req()
    store = InMemoryTeenBasesAdminStore(bases=[inactive], hug_requests=[req])

    updated, changed = await store.change_request_status(req.id, "used", NOW)

    assert changed is True
    assert updated.base_id != inactive.id
    assert store.teen_bases[inactive.id].hugs_count == inactive.hugs_count
    assert store.teen_bases[inactive.id].is_active is False
    assert store.teen_bases[updated.base_id].hugs_count == 1
    assert len(store.teen_bases) == 2


@pytest.mark.asyncio
async def test_change_status_creates_deterministic_base_when_missing():
    req = _req()
    store = InMemoryTeenBasesAdminStore(hug_requests=[req])
    updated, changed = await store.change_request_status(req.id, "used", NOW)
    assert changed is True
    assert updated.base_id == base_id_for_key(KEY)
    assert store.teen_bases[updated.base_id].hugs_count == 1


@pytest.mark.asyncio
async def test_change_status_missing_request_raises():
    store = InMemoryTeenBasesAdminStore()
    with pytest.raises(HugRequestNotFoundError):
        await store.change_request_status("missing", "used", NOW)


@pytest.mark.asyncio
async def test_increment_base_and_missing_base():
    store = InMemoryTeenBasesAdminStore(bases=[_base()])
    result = await store.increment_base("base-1", 2, NOW)
    assert result.hugs_count == 7
    with pytest.raises(TeenBaseNotFoundError):
        await store.increment_base("missing", 1, NOW)


@pytest.mark.asyncio
async def test_concurrent_increments_are_not_lost():
    import asyncio

    store = InMemoryTeenBasesAdminStore(bases=[_base()])
    await asyncio.gather(
        store.increment_base("base-1", 1, NOW),
        store.increment_base("base-1", 1, NOW),
    )
    assert store.teen_bases["base-1"].hugs_count == 7


@pytest.mark.asyncio
async def test_merge_bases_combines_counts_latest_date_and_deactivates_source():
    source = _base(id="source", hugs_count=3, last_hug_at=NOW)
    target = _base(id="target", hugs_count=5, last_hug_at=NOW - timedelta(days=2))
    store = InMemoryTeenBasesAdminStore(bases=[source, target])
    merged = await store.merge_bases("source", "target", NOW)
    assert merged.hugs_count == 8
    assert merged.is_active is True
    assert merged.last_hug_at == NOW
    assert store.teen_bases["source"].is_active is False

    with pytest.raises(TeenBaseNotFoundError):
        await store.merge_bases("missing", "target", NOW)


@pytest.mark.asyncio
async def test_merge_bases_preserves_oldest_first_hug_at_across_reimport():
    from app.modules.teen_bases.admin_store import TeenBaseInactiveError

    older_first = NOW - timedelta(days=30)
    newer_first = NOW - timedelta(days=10)
    source = _base(id="source", hugs_count=3, last_hug_at=NOW)
    target = _base(id="target", hugs_count=5, last_hug_at=NOW - timedelta(days=2))
    store = InMemoryTeenBasesAdminStore(bases=[source, target])
    store._first_hug_at.update(source=older_first, target=newer_first)

    await store.merge_bases("source", "target", NOW)
    with pytest.raises(TeenBaseInactiveError):
        await store.merge_bases("source", "target", NOW)

    await store.upsert_teen_bases_chunk([source])
    reimported_id = next(
        bid
        for bid in store.teen_bases
        if bid.startswith("source-") and store.teen_bases[bid].is_active
    )
    await store.merge_bases(reimported_id, "target", NOW)

    assert store._first_hug_at["target"] == older_first
    assert store._first_hug_at["source"] == older_first


@pytest.mark.asyncio
async def test_merge_bases_rejects_inactive_target():
    from app.modules.teen_bases.admin_store import TeenBaseInactiveError

    source = _base(id="source", is_active=True)
    target = _base(id="target", is_active=False)
    store = InMemoryTeenBasesAdminStore(bases=[source, target])

    with pytest.raises(TeenBaseInactiveError):
        await store.merge_bases("source", "target", NOW)


@pytest.mark.asyncio
async def test_increment_base_with_idempotency_key_is_idempotent():
    store = InMemoryTeenBasesAdminStore(bases=[_base()])
    first = await store.increment_base("base-1", 2, NOW, idempotency_key="inc-1")
    second = await store.increment_base("base-1", 2, NOW, idempotency_key="inc-1")

    assert first.hugs_count == 7
    assert second.hugs_count == 7
    assert store.teen_bases["base-1"].hugs_count == 7


@pytest.mark.asyncio
async def test_first_hug_at_uses_first_known_timestamp_after_missing_values():
    base = _base(last_hug_at=None)
    store = InMemoryTeenBasesAdminStore(bases=[base])
    first_known = NOW - timedelta(days=20)
    later = NOW - timedelta(days=10)

    await store.increment_base(base.id, 1, first_known)
    await store.upsert_teen_bases_chunk([base.model_copy(update={"last_hug_at": later})])

    assert store._first_hug_at[base.id] == first_known


@pytest.mark.asyncio
async def test_list_hug_requests_filters_orders_and_limits():
    older = _req(id="older", created_at=NOW - timedelta(days=1))
    newer = _req(id="newer", created_at=NOW)
    archived = _req("archived", id="archived", created_at=NOW + timedelta(days=1))
    store = InMemoryTeenBasesAdminStore(hug_requests=[older, newer, archived])
    records = await store.list_hug_requests(status_filter="pending", limit=1)
    assert [record.id for record in records] == ["newer"]


def test_di_returns_single_in_memory_instance(monkeypatch):
    import importlib

    from app.modules.admin.router import get_teen_bases_admin_store
    from app.modules.teen_bases.admin_store import DEFAULT_IN_MEMORY_STORE

    admin_router = importlib.import_module("app.modules.admin.router")
    teen_router = importlib.import_module("app.modules.teen_bases.router")
    monkeypatch.setattr(admin_router, "should_use_firestore", lambda: False)
    monkeypatch.setattr(teen_router, "should_use_firestore", lambda: False)

    store = get_teen_bases_admin_store()

    assert store is DEFAULT_IN_MEMORY_STORE
    assert teen_router.get_hug_requests_repository() is store
    assert teen_router.get_teen_bases_repository() is store


def test_di_returns_firestore_store_when_enabled(monkeypatch):
    import importlib

    from app.modules.teen_bases.admin_store import FirestoreTeenBasesAdminStore

    admin_router = importlib.import_module("app.modules.admin.router")
    monkeypatch.setattr(admin_router, "should_use_firestore", lambda: True)

    assert isinstance(
        admin_router.get_teen_bases_admin_store(), FirestoreTeenBasesAdminStore
    )
