"""Testes unitários do módulo teen_bases read-only (Onda 1A — TDD)."""

from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.modules.teen_bases.admin_store import DEFAULT_IN_MEMORY_STORE
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.repository import InMemoryTeenBasesRepository
from app.modules.teen_bases.router import get_teen_bases_cache, get_teen_bases_repository, router
from app.modules.teen_bases.schemas import AbracosKpis, TeenBasePublic

EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=60, stale-while-revalidate=300"


def _build_test_app(
    repo: InMemoryTeenBasesRepository,
    cache: SingleFlightCache | None = None,
) -> FastAPI:
    app = FastAPI()
    resolved_cache = cache or SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app.dependency_overrides[get_teen_bases_repository] = lambda: repo
    app.dependency_overrides[get_teen_bases_cache] = lambda: resolved_cache
    app.include_router(router)
    return app


def _seed_bases() -> list[TeenBasePublic]:
    return [
        TeenBasePublic(
            id="tb-1",
            normalized_key=normalize_key("BR", "SP", "Campinas", "Base Alfa"),
            name="Base Alfa",
            church_or_district="IASD Central",
            city="Campinas",
            state_code="SP",
            country_code="BR",
            hugs_count=12,
            last_hug_at=datetime(2026, 12, 1, 18, 0, tzinfo=UTC),
            is_active=True,
        ),
        TeenBasePublic(
            id="tb-2",
            normalized_key=normalize_key("BR", "RJ", "Niterói", "Base Ágape"),
            name="Base Ágape",
            church_or_district="Distrito Icaraí",
            city="Niterói",
            state_code="RJ",
            country_code="BR",
            hugs_count=25,
            last_hug_at=datetime(2026, 12, 3, 18, 0, tzinfo=UTC),
            is_active=True,
        ),
        TeenBasePublic(
            id="tb-3",
            normalized_key=normalize_key("PT", None, "Lisboa", "Base Tejo"),
            name="Base Tejo",
            church_or_district="IASD Lisboa Norte",
            city="Lisboa",
            state_code=None,
            country_code="PT",
            hugs_count=8,
            last_hug_at=datetime(2026, 12, 2, 18, 0, tzinfo=UTC),
            is_active=True,
        ),
        TeenBasePublic(
            id="tb-inactive",
            normalized_key=normalize_key("BR", "SP", "São Paulo", "Base Arquivada"),
            name="Base Arquivada",
            city="São Paulo",
            state_code="SP",
            country_code="BR",
            hugs_count=99,
            is_active=False,
        ),
    ]


def test_normalize_key_br_and_international() -> None:
    assert normalize_key("BR", "SP", "Campinas", "Base Alfa") == "br|sp|campinas|base alfa"
    assert (
        normalize_key("BR", "SP", "São   Paulo", "Base   Ágape & Fé")
        == "br|sp|sao paulo|base agape & fe"
    )
    assert normalize_key("PT", None, "Lisboa", "Base Tejo") == "pt||lisboa|base tejo"
    assert normalize_key("US", "FL", "Miami", "Teen   Central") == "us|fl|miami|teen central"


def test_get_teen_bases_kpis_returns_metrics_and_cache_headers() -> None:
    kpis = AbracosKpis(
        total_hugs=45,
        total_bases=3,
        ufs_reached=2,
        countries_reached=2,
        uf_counts={"SP": 12, "RJ": 25},
        international_counts={"PT": 8},
    )
    repo = InMemoryTeenBasesRepository(bases=_seed_bases(), kpis=kpis)
    client = TestClient(_build_test_app(repo))

    resp = client.get("/teen-bases/kpis")

    assert resp.status_code == 200
    assert resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    body = resp.json()
    assert body["total_hugs"] == 45
    assert body["total_bases"] == 3
    assert body["ufs_reached"] == 2
    assert body["countries_reached"] == 2
    assert body["uf_counts"] == {"SP": 12, "RJ": 25}
    assert body["international_counts"] == {"PT": 8}
    assert "top_bases" not in body


def test_get_teen_bases_ranking_filters_and_contains_zero_pii() -> None:
    repo = InMemoryTeenBasesRepository(bases=_seed_bases())
    client = TestClient(_build_test_app(repo))

    all_resp = client.get("/teen-bases/ranking?limit=100")
    assert all_resp.status_code == 200
    assert all_resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    items = all_resp.json()["items"]
    assert [b["id"] for b in items] == ["tb-2", "tb-1", "tb-3"]

    pii_keys = {"email", "phone", "whatsapp", "requester_name", "handle"}
    for base in items:
        assert pii_keys.isdisjoint(base.keys())

    by_uf = client.get("/teen-bases/ranking?uf=sp").json()["items"]
    assert [b["id"] for b in by_uf] == ["tb-1"]

    by_country = client.get("/teen-bases/ranking?country=pt").json()["items"]
    assert [b["id"] for b in by_country] == ["tb-3"]

    by_q = client.get("/teen-bases/ranking?q=niteroi%20agape").json()["items"]
    assert [b["id"] for b in by_q] == ["tb-2"]

    limited = client.get("/teen-bases/ranking?limit=2").json()
    assert len(limited["items"]) == 2
    assert limited["total"] == 3

    country_limited = client.get("/teen-bases/ranking?country=br&limit=1").json()
    assert len(country_limited["items"]) == 1
    assert country_limited["total"] == 2

    combined = client.get("/teen-bases/ranking?uf=sp&q=alfa&limit=1").json()
    assert [b["id"] for b in combined["items"]] == ["tb-1"]
    assert combined["total"] == 1

    assert client.get("/teen-bases/ranking?q=" + "a" * 100).status_code == 200
    assert client.get("/teen-bases/ranking?q=" + "a" * 101).status_code == 422


def test_teen_bases_endpoints_use_single_flight_cache() -> None:
    class CountingRepo(InMemoryTeenBasesRepository):
        def __init__(self, bases: list[TeenBasePublic]) -> None:
            super().__init__(bases=bases)
            self.kpi_calls = 0
            self.ranking_calls = 0

        async def get_kpis(self) -> AbracosKpis:
            self.kpi_calls += 1
            return await super().get_kpis()

        async def list_active_bases(self) -> list[TeenBasePublic]:
            self.ranking_calls += 1
            return await super().list_active_bases()

    repo = CountingRepo(_seed_bases())
    client = TestClient(_build_test_app(repo))

    assert client.get("/teen-bases/kpis").status_code == 200
    assert client.get("/teen-bases/kpis").status_code == 200
    assert client.get("/teen-bases/ranking").status_code == 200
    assert client.get("/teen-bases/ranking?uf=RJ").status_code == 200

    assert repo.kpi_calls == 1
    assert repo.ranking_calls == 1


def test_teen_bases_empty_and_default_di() -> None:
    assert normalize_key("", None, "  São   José ", " Base ") == "br||sao jose|base"
    repo = InMemoryTeenBasesRepository()
    client = TestClient(_build_test_app(repo))

    kpis = client.get("/teen-bases/kpis").json()
    assert kpis["total_hugs"] == 0
    assert kpis["total_bases"] == 0
    assert client.get("/teen-bases/ranking?q=nada").json()["items"] == []
    assert get_teen_bases_repository() is DEFAULT_IN_MEMORY_STORE
    assert isinstance(get_teen_bases_cache(), SingleFlightCache)
