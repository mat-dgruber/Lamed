"""Protocolo e repositórios in-memory de teen_bases e hug_requests."""

import asyncio
import logging
from collections.abc import Sequence
from datetime import datetime
from typing import Any, Protocol

from pydantic import ValidationError

from app.modules.teen_bases.schemas import AbracosKpis, HugRequestRecord, TeenBasePublic

logger = logging.getLogger(__name__)


def compute_abracos_kpis(
    bases: Sequence[TeenBasePublic],
    *,
    updated_at: datetime | None = None,
) -> AbracosKpis:
    """Recalcula meta/abracos_kpis de forma determinística a partir das bases ativas."""
    active = [base for base in bases if base.is_active]
    uf_counts: dict[str, int] = {}
    uf_base_counts: dict[str, int] = {}
    international_counts: dict[str, int] = {}
    countries: set[str] = set()
    total_hugs = 0

    for base in active:
        total_hugs += base.hugs_count
        country = (base.country_code or "BR").upper()
        countries.add(country)
        if country == "BR" and base.state_code:
            uf = base.state_code.upper()
            uf_counts[uf] = uf_counts.get(uf, 0) + base.hugs_count
            uf_base_counts[uf] = uf_base_counts.get(uf, 0) + 1
        elif country != "BR":
            international_counts[country] = international_counts.get(country, 0) + base.hugs_count

    return AbracosKpis(
        total_hugs=total_hugs,
        total_bases=len(active),
        ufs_reached=len(uf_counts),
        countries_reached=len(countries),
        uf_counts=uf_counts,
        uf_base_counts=uf_base_counts,
        international_counts=international_counts,
        updated_at=updated_at,
    )


class TeenBasesReadRepository(Protocol):
    """Contrato de leitura pública para KPIs e ranking de bases teen."""

    async def get_kpis(self) -> AbracosKpis:
        """Lê o documento agregado leve meta/abracos_kpis."""
        ...

    async def list_active_bases(self) -> list[TeenBasePublic]:
        """Retorna bases ativas ordenadas por hugs_count DESC (projeção sem PII)."""
        ...


class InMemoryTeenBasesRepository:
    """Implementação in-memory de TeenBasesReadRepository."""

    def __init__(
        self,
        bases: Sequence[TeenBasePublic] = (),
        kpis: AbracosKpis | None = None,
    ) -> None:
        self._bases: list[TeenBasePublic] = [TeenBasePublic.model_validate(base) for base in bases]
        self._kpis = kpis

    async def get_kpis(self) -> AbracosKpis:
        if self._kpis is not None:
            return self._kpis
        return compute_abracos_kpis(self._bases)

    async def list_active_bases(self) -> list[TeenBasePublic]:
        active = [base for base in self._bases if base.is_active]
        active.sort(key=lambda b: (-b.hugs_count, b.name.casefold(), b.id))
        return active


class HugRequestsRepository(Protocol):
    """Contrato de escrita e listagem para fila de pedidos de abraços (hug_requests)."""

    async def create_hug_request(self, record: HugRequestRecord) -> HugRequestRecord:
        """Persiste um pedido de abraço sem PII."""
        ...

    async def list_hug_requests(self) -> list[HugRequestRecord]:
        """Lista pedidos gravados."""
        ...


class InMemoryHugRequestsRepository:
    """Implementação in-memory de HugRequestsRepository."""

    def __init__(self, records: Sequence[HugRequestRecord] = ()) -> None:
        self._records: list[HugRequestRecord] = [
            HugRequestRecord.model_validate(item) for item in records
        ]

    async def create_hug_request(self, record: HugRequestRecord) -> HugRequestRecord:
        saved = HugRequestRecord.model_validate(record)
        self._records.append(saved)
        return saved

    async def list_hug_requests(self) -> list[HugRequestRecord]:
        return list(self._records)


class FirestoreTeenBasesRepository:
    """Implementação Cloud Firestore (lamed-148) de TeenBasesReadRepository."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def _get_kpis_sync(self) -> AbracosKpis:
        snap = self._db().collection("meta").document("abracos_kpis").get()
        if snap.exists:
            return AbracosKpis.model_validate(snap.to_dict() or {})
        return compute_abracos_kpis(self._list_active_sync())

    async def get_kpis(self) -> AbracosKpis:
        return await asyncio.to_thread(self._get_kpis_sync)

    def _list_active_sync(self) -> list[TeenBasePublic]:
        docs = self._db().collection("teen_bases").where("is_active", "==", True).stream()
        bases: list[TeenBasePublic] = []
        for doc in docs:
            data = doc.to_dict() or {}
            data.setdefault("id", doc.id)
            try:
                bases.append(TeenBasePublic.model_validate(data))
            except ValidationError:
                logger.warning("Skipping invalid teen_base doc id=%s", doc.id)
        bases.sort(key=lambda b: (-b.hugs_count, b.name.lower()))
        return bases

    async def list_active_bases(self) -> list[TeenBasePublic]:
        return await asyncio.to_thread(self._list_active_sync)


class FirestoreHugRequestsRepository:
    """Implementação Cloud Firestore (lamed-148) de HugRequestsRepository."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def _create_sync(self, record: HugRequestRecord) -> None:
        self._db().collection("hug_requests").document(record.id).set(record.model_dump())

    async def create_hug_request(self, record: HugRequestRecord) -> HugRequestRecord:
        await asyncio.to_thread(self._create_sync, record)
        return record

    def _list_sync(self) -> list[HugRequestRecord]:
        docs = self._db().collection("hug_requests").stream()
        items: list[HugRequestRecord] = []
        for doc in docs:
            data = doc.to_dict() or {}
            data.setdefault("id", doc.id)
            items.append(HugRequestRecord.model_validate(data))
        return items

    async def list_hug_requests(self) -> list[HugRequestRecord]:
        return await asyncio.to_thread(self._list_sync)
