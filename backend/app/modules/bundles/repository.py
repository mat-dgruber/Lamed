"""Protocolo e repositórios de bundles (InMemory e Cloud Firestore)."""

import asyncio
import logging
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any, Protocol

from pydantic import ValidationError

from app.core.vertical import DEFAULT_VERTICAL, VALID_VERTICALS, Vertical
from app.modules.bundles.schemas import BundleRecord, BundleSummary

logger = logging.getLogger(__name__)


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _bundle_sort_key(record: BundleRecord) -> tuple[int, int, float, int, str]:
    # ponytail: legado sem year usa published_at/created_at; timestamp antes de week.
    reference = record.published_at or record.created_at
    year, quarter = record.year, record.quarter
    if reference is not None:
        aware = _as_utc(reference)
        year = year or aware.year
        quarter = quarter or (aware.month - 1) // 3 + 1
    ts = _as_utc(reference).timestamp() if reference is not None else 0.0
    return (
        year or 0,
        quarter or 0,
        ts,
        record.week_number or 0,
        record.id,
    )


def _to_summary(record: BundleRecord) -> BundleSummary:
    data = record.model_dump()
    if not data.get("resources_count") and record.resources:
        data["resources_count"] = len(record.resources)
    return BundleSummary.model_validate(data)


class BundleRepository(Protocol):
    """Contrato de leitura para bundles semanais."""

    async def list_active_summaries(self) -> list[BundleSummary]:
        """Retorna projeções leves dos bundles ativos ordenados do mais recente ao mais antigo."""
        ...

    async def get_latest(self, vertical: Vertical = DEFAULT_VERTICAL) -> BundleRecord | None:
        """Retorna o bundle ativo mais recente da vertical informada."""
        ...

    async def get_by_id(self, bundle_id: str) -> BundleRecord | None:
        """Busca bundle completo por ID."""
        ...


class InMemoryBundleRepository:
    """Implementação in-memory de BundleRepository para testes e desenvolvimento."""

    def __init__(self, records: Sequence[BundleRecord] = ()) -> None:
        self._records: list[BundleRecord] = list(records)

    async def list_active_summaries(self) -> list[BundleSummary]:
        active = [record for record in self._records if record.is_active]
        active.sort(key=_bundle_sort_key, reverse=True)
        return [_to_summary(record) for record in active]

    async def get_latest(self, vertical: Vertical = DEFAULT_VERTICAL) -> BundleRecord | None:
        if vertical not in VALID_VERTICALS:
            raise ValueError(f"Vertical inválida: {vertical!r}")
        active = [
            record for record in self._records if record.is_active and record.vertical == vertical
        ]
        if not active:
            return None
        active.sort(key=_bundle_sort_key, reverse=True)
        return active[0]

    async def get_by_id(self, bundle_id: str) -> BundleRecord | None:
        for record in self._records:
            if record.id == bundle_id and record.is_active:
                return record
        return None


class FirestoreBundleRepository:
    """Implementação Cloud Firestore (lamed-148) de BundleRepository."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def _load_active_sync(self) -> list[BundleRecord]:
        docs = self._db().collection("bundles").where("is_active", "==", True).stream()
        records: list[BundleRecord] = []
        for doc in docs:
            data = doc.to_dict() or {}
            data.setdefault("id", doc.id)
            try:
                records.append(BundleRecord.model_validate(data))
            except ValidationError:
                logger.warning("Skipping invalid bundle doc id=%s", doc.id)
        records.sort(key=_bundle_sort_key, reverse=True)
        return records

    async def list_active_summaries(self) -> list[BundleSummary]:
        records = await asyncio.to_thread(self._load_active_sync)
        return [_to_summary(r) for r in records]

    async def get_latest(self, vertical: Vertical = DEFAULT_VERTICAL) -> BundleRecord | None:
        if vertical not in VALID_VERTICALS:
            raise ValueError(f"Vertical inválida: {vertical!r}")
        records = [
            r for r in await asyncio.to_thread(self._load_active_sync) if r.vertical == vertical
        ]
        return records[0] if records else None

    def _get_sync(self, bundle_id: str) -> BundleRecord | None:
        snap = self._db().collection("bundles").document(bundle_id).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        data.setdefault("id", snap.id)
        record = BundleRecord.model_validate(data)
        return record if record.is_active else None

    async def get_by_id(self, bundle_id: str) -> BundleRecord | None:
        cleaned = bundle_id.strip()
        if not cleaned:
            return None
        return await asyncio.to_thread(self._get_sync, cleaned)
