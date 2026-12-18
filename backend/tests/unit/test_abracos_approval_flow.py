"""Fluxo de aprovação T6: cache de KPIs, 404 e falha de store (D5/R4)."""

from datetime import UTC, datetime, timedelta

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from app.core.auth import InMemorySessionVerifier, get_session_verifier
from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.core.errors import problem_response
from app.modules.admin.repositories import (
    InMemoryAuditLogRepository,
    InMemoryRoleManager,
    InMemoryStorageClient,
)
from app.modules.admin.router import (
    get_admin_cache,
    get_admin_settings,
    get_admin_store,
    get_audit_log_repository,
    get_role_manager,
    get_storage_client,
    get_teen_bases_admin_store,
)
from app.modules.admin.router import (
    router as admin_router,
)
from app.modules.teen_bases.admin_store import (
    InMemoryTeenBasesAdminStore,
    StoreUnavailableError,
)
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.router import get_teen_bases_cache, get_teen_bases_repository
from app.modules.teen_bases.schemas import HugRequestRecord, TeenBasePublic

NOW = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
ORIGIN = {"Origin": "https://lamed148.com.br", "X-CSRF-Token": "csrf-ok"}
COOKIES = {"__session": "editor-cookie", "csrf_token": "csrf-ok"}
EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=60, stale-while-revalidate=300"


class FailingKpiStore(InMemoryTeenBasesAdminStore):
    """Store em memória cuja recalculation de KPIs falha (D5/R4)."""

    async def recalculate_abracos_kpis(self, now: datetime):  # noqa: ANN201
        raise StoreUnavailableError("Firestore indisponível (teste)")


class ExplodingStore(InMemoryTeenBasesAdminStore):
    """Store que lança erro não mapeado — deve virar 500 com problem body."""

    async def increment_base(self, base_id: str, delta: int, now: datetime):
        raise RuntimeError("segredo interno do store")


def _base() -> TeenBasePublic:
    return TeenBasePublic(
        id="tb-1",
        normalized_key=normalize_key("BR", "SP", "Campinas", "Base Alfa"),
        name="Base Alfa",
        city="Campinas",
        state_code="SP",
        country_code="BR",
        hugs_count=6,
        last_hug_at=NOW - timedelta(days=2),
        is_active=True,
    )


def _request() -> HugRequestRecord:
    return HugRequestRecord(
        id="req-1",
        status="pending",
        base_name="Base Alfa",
        church_or_district=None,
        city="Campinas",
        state_code="SP",
        country_code="BR",
        message="Precisamos de um abraço",
        created_at=NOW - timedelta(hours=1),
        resolved_at=None,
        expire_at=NOW + timedelta(days=90),
    )


def _build_app(store: InMemoryTeenBasesAdminStore) -> FastAPI:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("editor-cookie", uid="ed-uid", role="editor")

    app = FastAPI()
    app.dependency_overrides[get_session_verifier] = lambda: verifier
    app.dependency_overrides[get_admin_settings] = lambda: Settings(
        allowed_origin="https://lamed148.com.br"
    )
    app.dependency_overrides[get_teen_bases_admin_store] = lambda: store
    app.dependency_overrides[get_teen_bases_repository] = lambda: store
    app.dependency_overrides[get_admin_store] = lambda: store
    app.dependency_overrides[get_storage_client] = lambda: InMemoryStorageClient()
    app.dependency_overrides[get_role_manager] = lambda: InMemoryRoleManager()
    app.dependency_overrides[get_audit_log_repository] = lambda: InMemoryAuditLogRepository()
    cache = SingleFlightCache()
    app.dependency_overrides[get_admin_cache] = lambda: cache
    app.dependency_overrides[get_teen_bases_cache] = lambda: cache
    app.include_router(admin_router)

    from app.modules.teen_bases.router import router as teen_router

    app.include_router(teen_router)

    @app.exception_handler(Exception)
    async def _handle_unexpected(request: Request, _exc: Exception) -> JSONResponse:
        return problem_response(
            status=500,
            title="Internal Server Error",
            detail="An unexpected internal error occurred.",
            type_uri="https://lamed148.com.br/problems/internal-error",
            instance=request.url.path,
        )

    return app


def test_kpis_public_cache_header_and_approval_refreshes_cache() -> None:
    store = InMemoryTeenBasesAdminStore(bases=[_base()], hug_requests=[_request()])
    client = TestClient(_build_app(store))

    first = client.get("/teen-bases/kpis")
    assert first.status_code == 200
    assert first.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    assert first.json()["total_hugs"] == 6

    patched = client.patch(
        "/admin/teen-bases/requests/req-1",
        json={"status": "used"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert patched.status_code == 200

    # cache invalidado: nova leitura reflete a aprovação sem esperar o TTL
    second = client.get("/teen-bases/kpis")
    assert second.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    assert second.json()["total_hugs"] == 7


def test_kpi_failure_is_503_on_increment_but_200_on_approval() -> None:
    store = FailingKpiStore(bases=[_base()], hug_requests=[_request()])
    client = TestClient(_build_app(store))

    inc = client.post(
        "/admin/teen-bases/tb-1/increment",
        json={"delta": 1},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert inc.status_code == 503
    assert inc.headers["retry-after"] == "30"
    body = inc.json()
    assert body["type"] == "https://lamed148.com.br/problems/store-unavailable"
    assert "Traceback" not in body["detail"]
    assert "StoreUnavailableError" not in body["detail"]

    patched = client.patch(
        "/admin/teen-bases/requests/req-1",
        json={"status": "used"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "used"


def test_unexpected_error_is_problem_500_without_leak() -> None:
    store = ExplodingStore(bases=[_base()], hug_requests=[_request()])
    client = TestClient(_build_app(store), raise_server_exceptions=False)

    inc = client.post(
        "/admin/teen-bases/tb-1/increment",
        json={"delta": 1},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert inc.status_code == 500
    body = inc.json()
    assert body["title"] == "Internal Server Error"
    assert body["type"] == "https://lamed148.com.br/problems/internal-error"
    assert "segredo interno" not in body["detail"]
