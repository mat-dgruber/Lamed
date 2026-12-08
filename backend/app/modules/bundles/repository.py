"""Protocolo e repositório in-memory de bundles."""

from collections.abc import Sequence
from datetime import UTC
from typing import Protocol

from app.modules.bundles.schemas import BundleRecord, BundleSummary


def _bundle_sort_key(record: BundleRecord) -> tuple[int, int, int, float, str]:
    dt = record.published_at
    ts = 0.0
    if dt is not None:
        aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
        ts = aware.timestamp()
    return (
        record.year or 0,
        record.quarter or 0,
        record.week_number or 0,
        ts,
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

    async def get_latest(self) -> BundleRecord | None:
        """Retorna o bundle ativo mais recente."""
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

    async def get_latest(self) -> BundleRecord | None:
        active = [record for record in self._records if record.is_active]
        if not active:
            return None
        active.sort(key=_bundle_sort_key, reverse=True)
        return active[0]

    async def get_by_id(self, bundle_id: str) -> BundleRecord | None:
        for record in self._records:
            if record.id == bundle_id:
                return record
        return None
