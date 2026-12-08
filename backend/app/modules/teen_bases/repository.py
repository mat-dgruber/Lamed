"""Protocolo e repositórios in-memory de teen_bases e hug_requests."""

from collections.abc import Sequence
from typing import Protocol

from app.modules.teen_bases.schemas import AbracosKpis, HugRequestRecord, TeenBasePublic


def _compute_kpis(bases: Sequence[TeenBasePublic]) -> AbracosKpis:
    active = [base for base in bases if base.is_active]
    uf_counts: dict[str, int] = {}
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
        elif country != "BR":
            international_counts[country] = international_counts.get(country, 0) + base.hugs_count

    return AbracosKpis(
        total_hugs=total_hugs,
        total_bases=len(active),
        ufs_reached=len(uf_counts),
        countries_reached=len(countries),
        uf_counts=uf_counts,
        international_counts=international_counts,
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
        self._bases: list[TeenBasePublic] = [
            TeenBasePublic.model_validate(base) for base in bases
        ]
        self._kpis = kpis

    async def get_kpis(self) -> AbracosKpis:
        if self._kpis is not None:
            return self._kpis
        return _compute_kpis(self._bases)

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
