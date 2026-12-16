from __future__ import annotations

import asyncio
import hashlib
from collections.abc import Callable, Sequence
from datetime import datetime, timedelta
from typing import Any, Protocol, TypeVar, cast
from uuid import uuid4

from google.api_core.exceptions import GoogleAPICallError

from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.repository import compute_abracos_kpis
from app.modules.teen_bases.schemas import (
    HUG_REQUEST_TTL_DAYS,
    AbracosKpis,
    HugRequestRecord,
    HugRequestStatus,
    TeenBasePublic,
)

_T = TypeVar("_T")

FIRESTORE_TIMEOUT_SECONDS = 10.0
RESOLVED_TTL_DAYS = 30
MAX_BATCH_OPS = 400
ALLOWED_TRANSITIONS: dict[HugRequestStatus, frozenset[HugRequestStatus]] = {
    "pending": frozenset({"used", "archived"}),
    "archived": frozenset({"pending"}),
    "used": frozenset(),
}


class TeenBaseNotFoundError(Exception):
    pass


class TeenBaseInactiveError(Exception):
    pass


class HugRequestNotFoundError(Exception):
    pass


class InvalidStatusTransitionError(Exception):
    def __init__(self, current: HugRequestStatus, target: HugRequestStatus) -> None:
        self.current = current
        self.target = target
        super().__init__(current, target)


class StoreUnavailableError(Exception):
    pass


def base_id_for_key(normalized_key: str) -> str:
    return "tb-" + hashlib.sha256(normalized_key.encode()).hexdigest()[:12]


def key_for_request(req: HugRequestRecord) -> str:
    return normalize_key(req.country_code, req.state_code, req.city, req.base_name)


def resolve_status_change(
    current: HugRequestRecord,
    new_status: HugRequestStatus,
    now: datetime,
) -> HugRequestRecord:
    if new_status == current.status:
        return current
    if new_status not in ALLOWED_TRANSITIONS[current.status]:
        raise InvalidStatusTransitionError(current.status, new_status)
    if new_status in {"used", "archived"}:
        resolved_at, expire_at = now, now + timedelta(days=RESOLVED_TTL_DAYS)
    else:
        resolved_at, expire_at = None, now + timedelta(days=HUG_REQUEST_TTL_DAYS)
    return current.model_copy(
        update={"status": new_status, "resolved_at": resolved_at, "expire_at": expire_at}
    )


def base_from_request(req: HugRequestRecord, key: str, now: datetime) -> TeenBasePublic:
    return TeenBasePublic(
        id=base_id_for_key(key),
        normalized_key=key,
        name=req.base_name,
        church_or_district=req.church_or_district,
        city=req.city,
        state_code=req.state_code,
        country_code=req.country_code,
        hugs_count=1,
        last_hug_at=now,
        is_active=True,
    )


def merge_fields(
    src: TeenBasePublic,
    tgt: TeenBasePublic,
    src_first: datetime | None,
    tgt_first: datetime | None,
) -> dict[str, Any]:
    dates = [date for date in (src.last_hug_at, tgt.last_hug_at) if date is not None]
    first_dates = [date for date in (src_first, tgt_first) if date is not None]
    return {
        "hugs_count": src.hugs_count + tgt.hugs_count,
        "last_hug_at": max(dates) if dates else None,
        "first_hug_at": min(first_dates) if first_dates else None,
        "is_active": True,
    }


class TeenBasesAdminStore(Protocol):
    recorded_batch_sizes: list[int]

    async def get_teen_base(self, base_id: str) -> TeenBasePublic | None: ...

    async def list_active_bases(self) -> list[TeenBasePublic]: ...

    async def upsert_teen_bases_chunk(self, chunk: Sequence[TeenBasePublic]) -> tuple[int, int]: ...

    async def list_hug_requests(
        self, status_filter: str | None = None, limit: int = 100
    ) -> list[HugRequestRecord]: ...

    async def change_request_status(
        self, request_id: str, new_status: HugRequestStatus, now: datetime
    ) -> tuple[HugRequestRecord, bool]: ...

    async def increment_base(
        self,
        base_id: str,
        delta: int,
        now: datetime,
        *,
        idempotency_key: str | None = None,
    ) -> TeenBasePublic: ...

    async def merge_bases(
        self, source_id: str, target_id: str, now: datetime
    ) -> TeenBasePublic: ...

    async def recalculate_abracos_kpis(self, now: datetime) -> AbracosKpis: ...


class InMemoryTeenBasesAdminStore:
    def __init__(
        self,
        bases: Sequence[TeenBasePublic] = (),
        hug_requests: Sequence[HugRequestRecord] = (),
    ) -> None:
        self.teen_bases = {base.id: TeenBasePublic.model_validate(base) for base in bases}
        self.hug_requests = {req.id: HugRequestRecord.model_validate(req) for req in hug_requests}
        self.recorded_batch_sizes: list[int] = []
        self.abracos_kpis = compute_abracos_kpis(list(self.teen_bases.values()))
        self._first_hug_at: dict[str, datetime | None] = {}
        self._increment_keys: dict[tuple[str, str], TeenBasePublic] = {}
        for base in bases:
            self._record_first_hug_at(
                base.id, getattr(base, "first_hug_at", None) or base.last_hug_at
            )

    def _record_first_hug_at(self, base_id: str, first_hug_at: datetime | None) -> None:
        if first_hug_at is None:
            return
        current = self._first_hug_at.get(base_id)
        if current is None or first_hug_at < current:
            self._first_hug_at[base_id] = first_hug_at

    async def get_teen_base(self, base_id: str) -> TeenBasePublic | None:
        return self.teen_bases.get(base_id)

    async def upsert_teen_bases_chunk(self, chunk: Sequence[TeenBasePublic]) -> tuple[int, int]:
        """Upsert idempotente por normalized_key (hugs_count do lote sobrescreve)."""
        if len(chunk) > MAX_BATCH_OPS:
            raise ValueError(f"Chunk exceeds {MAX_BATCH_OPS} operations")
        self.recorded_batch_sizes.append(len(chunk))
        created = updated = 0
        by_key = {base.normalized_key: base_id for base_id, base in self.teen_bases.items()}
        for row in chunk:
            base_id = (
                row.id or by_key.get(row.normalized_key) or base_id_for_key(row.normalized_key)
            )
            existing = self.teen_bases.get(base_id)
            first_hug_at = self._first_hug_at.get(base_id) or row.last_hug_at
            if existing is not None and not existing.is_active:
                base_id = f"{base_id}-{uuid4().hex[:12]}"
            existed = base_id in self.teen_bases
            self.teen_bases[base_id] = row.model_copy(update={"id": base_id})
            self._record_first_hug_at(base_id, first_hug_at)
            if existed:
                updated += 1
            else:
                created += 1
        return created, updated

    async def list_hug_requests(
        self, status_filter: str | None = None, limit: int = 100
    ) -> list[HugRequestRecord]:
        records = [
            req
            for req in self.hug_requests.values()
            if status_filter is None or req.status == status_filter
        ]
        records.sort(key=lambda req: req.created_at, reverse=True)
        return records[:limit]

    async def change_request_status(
        self, request_id: str, new_status: HugRequestStatus, now: datetime
    ) -> tuple[HugRequestRecord, bool]:
        current = self.hug_requests.get(request_id)
        if current is None:
            raise HugRequestNotFoundError(request_id)
        updated = resolve_status_change(current, new_status, now)
        if updated is current:
            return current, False

        if new_status == "used":
            key = key_for_request(current)
            base = next(
                (
                    item
                    for item in self.teen_bases.values()
                    if item.normalized_key == key and item.is_active
                ),
                None,
            )
            if base is None:
                base = base_from_request(current, key, now)
                existing = self.teen_bases.get(base.id)
                if existing is not None:
                    base = base.model_copy(update={"id": f"{base.id}-{uuid4().hex[:12]}"})
            else:
                base = base.model_copy(
                    update={"hugs_count": base.hugs_count + 1, "last_hug_at": now}
                )
            self.teen_bases[base.id] = base
            self._record_first_hug_at(base.id, now)
            updated = updated.model_copy(update={"base_id": base.id})

        self.hug_requests[request_id] = updated
        return updated, True

    async def increment_base(
        self,
        base_id: str,
        delta: int,
        now: datetime,
        *,
        idempotency_key: str | None = None,
    ) -> TeenBasePublic:
        if idempotency_key is not None:
            cached = self._increment_keys.get((base_id, idempotency_key))
            if cached is not None:
                return cached
        base = self.teen_bases.get(base_id)
        if base is None:
            raise TeenBaseNotFoundError(base_id)
        if not base.is_active:
            raise TeenBaseInactiveError(base_id)
        self._record_first_hug_at(base_id, base.last_hug_at)
        updated = base.model_copy(
            update={"hugs_count": base.hugs_count + delta, "last_hug_at": now}
        )
        self.teen_bases[base_id] = updated
        self._record_first_hug_at(base_id, now)
        if idempotency_key is not None:
            self._increment_keys[(base_id, idempotency_key)] = updated
        return updated

    async def merge_bases(self, source_id: str, target_id: str, now: datetime) -> TeenBasePublic:
        source = self.teen_bases.get(source_id)
        target = self.teen_bases.get(target_id)
        if source is None:
            raise TeenBaseNotFoundError(source_id)
        if target is None:
            raise TeenBaseNotFoundError(target_id)
        if not source.is_active:
            raise TeenBaseInactiveError(source_id)
        if not target.is_active:
            raise TeenBaseInactiveError(target_id)
        self._record_first_hug_at(source_id, source.last_hug_at)
        self._record_first_hug_at(target_id, target.last_hug_at)
        fields = merge_fields(
            source,
            target,
            self._first_hug_at.get(source_id) or source.last_hug_at,
            self._first_hug_at.get(target_id) or target.last_hug_at,
        )
        merged = target.model_copy(
            update={key: value for key, value in fields.items() if key != "first_hug_at"}
        )
        self._record_first_hug_at(target_id, fields["first_hug_at"])
        self.teen_bases[target_id] = merged
        self.teen_bases[source_id] = source.model_copy(update={"is_active": False})
        return merged

    async def recalculate_abracos_kpis(self, now: datetime) -> AbracosKpis:
        self.abracos_kpis = compute_abracos_kpis(list(self.teen_bases.values()), updated_at=now)
        return self.abracos_kpis

    async def get_kpis(self) -> AbracosKpis:
        return compute_abracos_kpis(list(self.teen_bases.values()))

    async def list_active_bases(self) -> list[TeenBasePublic]:
        active = [base for base in self.teen_bases.values() if base.is_active]
        active.sort(key=lambda base: (-base.hugs_count, base.name.casefold(), base.id))
        return active

    async def create_hug_request(self, record: HugRequestRecord) -> HugRequestRecord:
        self.hug_requests[record.id] = record
        return record


def _increment(value: int) -> Any:
    from google.cloud import firestore

    return firestore.Increment(value)


class FirestoreTeenBasesAdminStore:
    """Implementação Cloud Firestore (spec 4.1, 4.4, 7) do Protocolo do T2."""

    def __init__(
        self,
        client: Any | None = None,
        *,
        run_transaction: Any | None = None,
        timeout: float = FIRESTORE_TIMEOUT_SECONDS,
    ) -> None:
        self._client = client
        self._run_transaction = run_transaction
        self.timeout = timeout
        self.recorded_batch_sizes: list[int] = []

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    async def _call(self, fn: Callable[..., _T], *args: Any) -> _T:
        # Nota: asyncio.wait_for não cancela a thread em voo no timeout; em escritas,
        # 503 indica resultado incerto (clientes devem usar idempotency_key no retry).
        try:
            return await asyncio.wait_for(asyncio.to_thread(fn, *args), timeout=self.timeout)
        except TimeoutError as exc:
            raise StoreUnavailableError("Firestore excedeu o timeout") from exc
        except GoogleAPICallError as exc:
            raise StoreUnavailableError("Firestore indisponível") from exc

    def _run_tx(self, fn: Callable[[Any], _T]) -> _T:
        if self._run_transaction is not None:
            return cast(_T, self._run_transaction(fn))
        from google.cloud import firestore

        return cast(_T, firestore.transactional(fn)(self._db().transaction()))

    # --- leitura -------------------------------------------------------
    def _get_base_sync(self, base_id: str) -> TeenBasePublic | None:
        snap = self._db().collection("teen_bases").document(base_id).get()
        if not snap.exists:
            return None
        return TeenBasePublic.model_validate(snap.to_dict() or {})

    async def get_teen_base(self, base_id: str) -> TeenBasePublic | None:
        return await self._call(self._get_base_sync, base_id)

    def _list_active_sync(self) -> list[TeenBasePublic]:
        snaps = self._db().collection("teen_bases").where("is_active", "==", True).stream()
        bases: list[TeenBasePublic] = []
        for snap in snaps:
            data = snap.to_dict() or {}
            data.setdefault("id", snap.id)
            bases.append(TeenBasePublic.model_validate(data))
        bases.sort(key=lambda base: (-base.hugs_count, base.name.casefold(), base.id))
        return bases

    async def list_active_bases(self) -> list[TeenBasePublic]:
        return await self._call(self._list_active_sync)

    def _list_requests_sync(self, status_filter: str | None, limit: int) -> list[HugRequestRecord]:
        query: Any = self._db().collection("hug_requests")
        if status_filter:
            snaps = query.where("status", "==", status_filter).stream()
            items = [HugRequestRecord.model_validate(snap.to_dict() or {}) for snap in snaps]
            items.sort(key=lambda r: r.created_at, reverse=True)
            return items[:limit]
        snaps = query.order_by("created_at", "DESCENDING").limit(limit).stream()
        return [HugRequestRecord.model_validate(snap.to_dict() or {}) for snap in snaps]

    async def list_hug_requests(
        self, status_filter: str | None = None, limit: int = 100
    ) -> list[HugRequestRecord]:
        return await self._call(self._list_requests_sync, status_filter, limit)

    def _get_kpis_sync(self) -> AbracosKpis:
        snap = self._db().collection("meta").document("abracos_kpis").get()
        if snap.exists:
            return AbracosKpis.model_validate(snap.to_dict() or {})
        return compute_abracos_kpis(self._list_active_sync())

    async def get_kpis(self) -> AbracosKpis:
        return await self._call(self._get_kpis_sync)

    # --- escrita -------------------------------------------------------
    @staticmethod
    def _existing_ids(coll: Any, keys: Sequence[str]) -> dict[str, str]:
        """Mapeia normalized_key → id existente (ativo preferido), em lotes de 30."""
        found: dict[str, tuple[str, bool]] = {}
        for start in range(0, len(keys), 30):
            for snap in coll.where("normalized_key", "in", list(keys[start : start + 30])).stream():
                data = snap.to_dict() or {}
                key = str(data.get("normalized_key", ""))
                active = bool(data.get("is_active", True))
                previous = found.get(key)
                if previous is None or (active and not previous[1]):
                    found[key] = (snap.id, active)
        return {key: doc_id for key, (doc_id, _active) in found.items()}

    def _upsert_sync(self, chunk: Sequence[TeenBasePublic]) -> tuple[int, int]:
        if len(chunk) > MAX_BATCH_OPS:
            raise ValueError(f"Chunk exceeds {MAX_BATCH_OPS} operations")
        self.recorded_batch_sizes.append(len(chunk))
        db = self._db()
        coll = db.collection("teen_bases")
        by_key = self._existing_ids(coll, sorted({row.normalized_key for row in chunk}))
        created = updated = 0
        batch = db.batch()
        for row in chunk:
            base_id = (
                row.id or by_key.get(row.normalized_key) or base_id_for_key(row.normalized_key)
            )
            ref = coll.document(base_id)
            snap = ref.get()
            if snap.exists and not (snap.to_dict() or {}).get("is_active", True):
                base_id = f"{base_id}-{uuid4().hex[:12]}"
                ref = coll.document(base_id)
                snap = ref.get()
            data = row.model_dump()
            data["id"] = base_id
            if snap.exists:
                updated += 1
                batch.set(ref, data, merge=True)
            else:
                created += 1
                data["first_hug_at"] = row.last_hug_at
                batch.set(ref, data)
        batch.commit()
        return created, updated

    async def upsert_teen_bases_chunk(self, chunk: Sequence[TeenBasePublic]) -> tuple[int, int]:
        """Upsert em batch <= 400 ops (hugs_count do lote sobrescreve a contagem existente)."""
        return await self._call(self._upsert_sync, chunk)

    def _increment_sync(
        self,
        base_id: str,
        delta: int,
        now: datetime,
        idempotency_key: str | None = None,
    ) -> TeenBasePublic:
        from google.api_core.exceptions import NotFound

        db = self._db()
        ref = db.collection("teen_bases").document(base_id)
        if idempotency_key is not None:
            key_hash = hashlib.sha256(f"{base_id}:{idempotency_key}".encode()).hexdigest()[:24]
            idem_ref = db.collection("teen_bases_idempotency").document(key_hash)

            def body(tx: Any) -> TeenBasePublic:
                idem_snap = tx.get(idem_ref)
                base_snap = tx.get(ref)
                if not base_snap.exists:
                    raise TeenBaseNotFoundError(base_id)
                base_data = base_snap.to_dict() or {}
                if not base_data.get("is_active", True):
                    raise TeenBaseInactiveError(base_id)
                if idem_snap.exists:
                    return TeenBasePublic.model_validate(base_data)
                new_count = int(base_data.get("hugs_count", 0)) + delta
                updates: dict[str, Any] = {
                    "hugs_count": _increment(delta),
                    "last_hug_at": now,
                }
                if base_data.get("first_hug_at") is None:
                    updates["first_hug_at"] = now
                tx.update(ref, updates)
                tx.set(idem_ref, {"base_id": base_id, "created_at": now})
                return TeenBasePublic.model_validate(
                    {**base_data, "hugs_count": new_count, "last_hug_at": now}
                )

            return self._run_tx(body)

        current = ref.get()
        if not current.exists:
            raise TeenBaseNotFoundError(base_id)
        if not (current.to_dict() or {}).get("is_active", True):
            raise TeenBaseInactiveError(base_id)
        try:
            ref.update({"hugs_count": _increment(delta), "last_hug_at": now})
        except NotFound as exc:
            raise TeenBaseNotFoundError(base_id) from exc
        snap = ref.get()
        if not snap.exists:
            raise TeenBaseNotFoundError(base_id)
        return TeenBasePublic.model_validate(snap.to_dict() or {})

    async def increment_base(
        self,
        base_id: str,
        delta: int,
        now: datetime,
        *,
        idempotency_key: str | None = None,
    ) -> TeenBasePublic:
        return await self._call(self._increment_sync, base_id, delta, now, idempotency_key)

    def _change_status_sync(
        self,
        request_id: str,
        new_status: HugRequestStatus,
        now: datetime,
    ) -> tuple[HugRequestRecord, bool]:
        db = self._db()

        def body(tx: Any) -> tuple[HugRequestRecord, bool]:
            req_ref = db.collection("hug_requests").document(request_id)
            snap = tx.get(req_ref)
            if not snap.exists:
                raise HugRequestNotFoundError(request_id)
            current = HugRequestRecord.model_validate(snap.to_dict() or {})
            updated = resolve_status_change(current, new_status, now)
            if updated is current:
                return current, False

            if new_status == "used":
                key = key_for_request(current)
                active = list(
                    tx.get(
                        db.collection("teen_bases")
                        .where("normalized_key", "==", key)
                        .where("is_active", "==", True)
                        .limit(1)
                    )
                )
                if active:
                    base_id = active[0].id
                    tx.update(
                        db.collection("teen_bases").document(base_id),
                        {"hugs_count": _increment(1), "last_hug_at": now},
                    )
                else:
                    det_id = base_id_for_key(key)
                    det_ref = db.collection("teen_bases").document(det_id)
                    det_snap = tx.get(det_ref)
                    if det_snap.exists and (det_snap.to_dict() or {}).get("is_active", True):
                        base_id = det_id
                        tx.update(
                            det_ref,
                            {"hugs_count": _increment(1), "last_hug_at": now},
                        )
                    else:
                        base_id = det_id if not det_snap.exists else f"{det_id}-{uuid4().hex[:12]}"
                        created = {
                            **base_from_request(current, key, now).model_dump(),
                            "first_hug_at": now,
                        }
                        tx.set(db.collection("teen_bases").document(base_id), created)
                updated = updated.model_copy(update={"base_id": base_id})

            tx.update(
                req_ref,
                {
                    "status": updated.status,
                    "resolved_at": updated.resolved_at,
                    "expire_at": updated.expire_at,
                    "base_id": updated.base_id,
                },
            )
            return updated, True

        return self._run_tx(body)

    async def change_request_status(
        self, request_id: str, new_status: HugRequestStatus, now: datetime
    ) -> tuple[HugRequestRecord, bool]:
        return await self._call(self._change_status_sync, request_id, new_status, now)

    def _merge_sync(self, source_id: str, target_id: str, now: datetime) -> TeenBasePublic:
        db = self._db()

        def body(tx: Any) -> TeenBasePublic:
            coll = db.collection("teen_bases")
            source_snap = tx.get(coll.document(source_id))
            if not source_snap.exists:
                raise TeenBaseNotFoundError(source_id)
            target_snap = tx.get(coll.document(target_id))
            if not target_snap.exists:
                raise TeenBaseNotFoundError(target_id)
            source_data = source_snap.to_dict() or {}
            target_data = target_snap.to_dict() or {}
            source = TeenBasePublic.model_validate(source_data)
            target = TeenBasePublic.model_validate(target_data)
            if not source.is_active:
                raise TeenBaseInactiveError(source_id)
            if not target.is_active:
                raise TeenBaseInactiveError(target_id)
            fields = merge_fields(
                source,
                target,
                source_data.get("first_hug_at") or source.last_hug_at,
                target_data.get("first_hug_at") or target.last_hug_at,
            )
            tx.update(coll.document(target_id), fields)
            tx.update(coll.document(source_id), {"is_active": False})
            return target.model_copy(
                update={key: value for key, value in fields.items() if key != "first_hug_at"}
            )

        return self._run_tx(body)

    async def merge_bases(self, source_id: str, target_id: str, now: datetime) -> TeenBasePublic:
        return await self._call(self._merge_sync, source_id, target_id, now)

    def _recalc_sync(self, now: datetime) -> AbracosKpis:
        kpis = compute_abracos_kpis(self._list_active_sync(), updated_at=now)
        self._db().collection("meta").document("abracos_kpis").set(kpis.model_dump())
        return kpis

    async def recalculate_abracos_kpis(self, now: datetime) -> AbracosKpis:
        return await self._call(self._recalc_sync, now)


# Instância única compartilhada em dev/teste (spec 4.1, decisão "uma instância").
DEFAULT_IN_MEMORY_STORE = InMemoryTeenBasesAdminStore()
