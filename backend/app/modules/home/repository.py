"""Protocolo e repositório in-memory dos documentos agregados da Home."""

from typing import Protocol

from app.modules.home.schemas import HomeStats, HomeSummaryMeta
from app.modules.teen_bases.schemas import AbracosKpis


class HomeRepository(Protocol):
    """Contrato de leitura dos documentos meta/* da Home."""

    async def get_home_summary_meta(self) -> HomeSummaryMeta:
        """Lê meta/home_summary (~4 KB)."""
        ...

    async def get_stats(self) -> HomeStats:
        """Lê meta/stats (~1 KB)."""
        ...

    async def get_abracos_kpis(self) -> AbracosKpis:
        """Lê meta/abracos_kpis (~2 KB, sem ranking)."""
        ...


class InMemoryHomeRepository:
    """Implementação in-memory de HomeRepository para testes e desenvolvimento."""

    def __init__(
        self,
        summary_meta: HomeSummaryMeta | None = None,
        stats: HomeStats | None = None,
        abracos_kpis: AbracosKpis | None = None,
    ) -> None:
        self._summary_meta = summary_meta or HomeSummaryMeta()
        self._stats = stats or HomeStats()
        self._abracos_kpis = abracos_kpis or AbracosKpis()

    async def get_home_summary_meta(self) -> HomeSummaryMeta:
        return self._summary_meta

    async def get_stats(self) -> HomeStats:
        return self._stats

    async def get_abracos_kpis(self) -> AbracosKpis:
        return self._abracos_kpis
