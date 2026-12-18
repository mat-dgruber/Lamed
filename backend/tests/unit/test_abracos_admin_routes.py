"""Testes T5: rotas admin de teen-bases contra o store admin (spec 4.4, 7)."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.auth import InMemorySessionVerifier, get_session_verifier
from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.modules.admin.repositories import (
    InMemoryAdminContentStore,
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
from app.modules.teen_bases.admin_store import InMemoryTeenBasesAdminStore
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.router import (
    get_app_check_verifier,
    get_hug_requests_repository,
    get_teen_bases_cache,
    get_teen_bases_repository,
)
from app.modules.teen_bases.router import (
    router as teen_public_router,
)
from app.modules.teen_bases.schemas import HugRequestRecord, TeenBasePublic
from app.modules.teen_bases.security import InMemoryAppCheckVerifier

NOW = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
ORIGIN = {"Origin": "https://lamed148.com.br", "X-CSRF-Token": "csrf-ok"}
COOKIES = {"__session": "admin-cookie", "csrf_token": "csrf-ok"}
EDITOR_COOKIES = {"__session": "editor-cookie", "csrf_token": "csrf-ok"}


def _base(base_id: str = "tb-1", **kw) -> TeenBasePublic:
    values = {
        "id": base_id,
        "normalized_key": normalize_key("BR", "SP", "Campinas", "Base Alfa"),
        "name": "Base Alfa",
        "city": "Campinas",
        "state_code": "SP",
        "country_code": "BR",
        "hugs_count": 5,
        "last_hug_at": NOW - timedelta(days=2),
        "is_active": True,
    }
    values.update(kw)
    return TeenBasePublic(**values)


def _request(request_id: str = "req-1", **kw) -> HugRequestRecord:
    values = {
        "id": request_id,
        "status": "pending",
        "base_name": "Base Alfa",
        "church_or_district": None,
        "city": "Campinas",
        "state_code": "SP",
        "country_code": "BR",
        "message": "Precisamos de um abraço",
        "created_at": NOW - timedelta(hours=1),
        "resolved_at": None,
        "expire_at": NOW + timedelta(days=90),
    }
    values.update(kw)
    return HugRequestRecord(**values)


def _build_app(
    store: InMemoryTeenBasesAdminStore | None = None,
) -> tuple[FastAPI, InMemoryTeenBasesAdminStore]:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("editor-cookie", uid="ed-uid", role="editor")
    verifier.register_cookie("admin-cookie", uid="adm-uid", role="admin")
    verifier.register_cookie("viewer-cookie", uid="view-uid", role="viewer")

    resolved = store or InMemoryTeenBasesAdminStore()
    audit = InMemoryAuditLogRepository()
    app = FastAPI()
    app.state.audit = audit
    app.dependency_overrides[get_session_verifier] = lambda: verifier
    app.dependency_overrides[get_admin_settings] = lambda: Settings(
        allowed_origin="https://lamed148.com.br"
    )
    app.dependency_overrides[get_teen_bases_admin_store] = lambda: resolved
    app.dependency_overrides[get_teen_bases_repository] = lambda: resolved
    app.dependency_overrides[get_hug_requests_repository] = lambda: resolved
    app.dependency_overrides[get_admin_store] = lambda: InMemoryAdminContentStore()
    app.dependency_overrides[get_storage_client] = lambda: InMemoryStorageClient()
    app.dependency_overrides[get_role_manager] = lambda: InMemoryRoleManager()
    app.dependency_overrides[get_audit_log_repository] = lambda: audit
    app.dependency_overrides[get_admin_cache] = lambda: SingleFlightCache()
    app.dependency_overrides[get_teen_bases_cache] = lambda: SingleFlightCache()
    app.dependency_overrides[get_app_check_verifier] = lambda: InMemoryAppCheckVerifier(
        require_token=False
    )
    app.include_router(admin_router)
    app.include_router(teen_public_router)
    return app, resolved


def test_increment_missing_base_404_and_delta_recomputes_kpis() -> None:
    store = InMemoryTeenBasesAdminStore(bases=[_base()])
    app, _ = _build_app(store)
    client = TestClient(app)

    missing = client.post(
        "/admin/teen-bases/tb-404/increment",
        json={"delta": 1},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert missing.status_code == 404
    assert missing.json()["type"] == "https://lamed148.com.br/problems/teen-base-not-found"

    inc = client.post(
        "/admin/teen-bases/tb-1/increment",
        json={"delta": 2},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert inc.status_code == 200
    assert inc.json()["base"]["hugs_count"] == 7
    assert inc.json()["kpis"]["total_hugs"] == 7


def test_import_items_batch_limit_and_invalid_uf_422() -> None:
    app, store = _build_app()
    client = TestClient(app)

    items = [
        {"name": f"Base {i:04d}", "city": "São Paulo", "state_code": "SP",
         "country_code": "BR", "hugs_count": 2}
        for i in range(450)
    ]
    imp = client.post(
        "/admin/teen-bases/import",
        json={"items": items},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert imp.status_code == 200
    assert imp.json()["imported_count"] == 450
    assert imp.json()["batches"] == 2
    assert max(store.recorded_batch_sizes) <= 400

    invalid = client.post(
        "/admin/teen-bases/import",
        json={"items": [{"name": "X", "city": "Y", "state_code": "XX",
                         "country_code": "BR", "hugs_count": 1}]},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert invalid.status_code == 422


def test_merge_writes_both_documents_and_same_base_422() -> None:
    src = _base("tb-src", name="Fonte", normalized_key="k-src")
    tgt = _base("tb-tgt", name="Alvo", normalized_key="k-tgt", hugs_count=3)
    app, store = _build_app(InMemoryTeenBasesAdminStore(bases=[src, tgt]))
    client = TestClient(app)

    same = client.post(
        "/admin/teen-bases/merge",
        json={"source_id": "tb-src", "target_id": "tb-src"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert same.status_code == 422

    merged = client.post(
        "/admin/teen-bases/merge",
        json={"source_id": "tb-src", "target_id": "tb-tgt"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert merged.status_code == 200
    assert merged.json()["target"]["hugs_count"] == 8
    assert store.teen_bases["tb-tgt"].hugs_count == 8
    assert store.teen_bases["tb-src"].is_active is False
    assert merged.json()["kpis"]["total_bases"] == 1

    missing = client.post(
        "/admin/teen-bases/merge",
        json={"source_id": "nope", "target_id": "tb-tgt"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert missing.status_code == 404


def test_list_requests_empty_filter_and_editor_403() -> None:
    store = InMemoryTeenBasesAdminStore(hug_requests=[_request()])
    app, _ = _build_app(store)
    client = TestClient(app)

    assert client.get(
        "/admin/teen-bases/requests", cookies=EDITOR_COOKIES
    ).status_code == 403

    all_rows = client.get("/admin/teen-bases/requests", cookies=COOKIES)
    assert all_rows.status_code == 200
    assert [row["id"] for row in all_rows.json()] == ["req-1"]

    used = client.get(
        "/admin/teen-bases/requests?status=used", cookies=COOKIES
    )
    assert used.status_code == 200
    assert used.json() == []

    store2 = InMemoryTeenBasesAdminStore()
    app2, _ = _build_app(store2)
    empty = TestClient(app2).get("/admin/teen-bases/requests", cookies=COOKIES)
    assert empty.status_code == 200
    assert empty.json() == []


def test_patch_used_sets_ttl_missing_404_and_invalid_transition_422() -> None:
    store = InMemoryTeenBasesAdminStore(hug_requests=[_request()])
    app, _ = _build_app(store)
    client = TestClient(app)

    patched = client.patch(
        "/admin/teen-bases/requests/req-1",
        json={"status": "used"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert patched.status_code == 200
    body = patched.json()
    resolved_at = datetime.fromisoformat(body["resolved_at"])
    expire_at = datetime.fromisoformat(body["expire_at"])
    assert expire_at - resolved_at == timedelta(days=30)
    assert store.hug_requests["req-1"].status == "used"

    missing = client.patch(
        "/admin/teen-bases/requests/nope",
        json={"status": "used"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert missing.status_code == 404
    assert missing.json()["type"] == (
        "https://lamed148.com.br/problems/hug-request-not-found"
    )

    invalid = client.patch(
        "/admin/teen-bases/requests/req-1",
        json={"status": "pending"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert invalid.status_code == 409
    assert invalid.json()["type"] == (
        "https://lamed148.com.br/problems/invalid-status-transition"
    )


def test_audit_log_scrubs_pii_from_metadata_and_resource_id() -> None:
    import asyncio

    from app.core.auth import SessionUser
    from app.modules.admin.use_cases import AUDIT_PII_KEYS, _record_audit

    repo = InMemoryAuditLogRepository()
    asyncio.run(
        _record_audit(
            repo,
            actor=SessionUser(uid="u1", uid_hash="h1", role="admin"),
            action="increment_teen_base",
            resource_type="teen_base",
            resource_id="maria@exemplo.com",
            now=NOW,
            metadata={
                "email": "maria@exemplo.com",
                "message": "oi",
                "full_name": "Maria",
                "delta": 1,
                "hugs_count": 7,
            },
        )
    )

    entry = repo.items[0]
    assert not {"email", "message", "full_name"} & set(entry.metadata)
    assert entry.metadata["delta"] == 1
    assert entry.metadata["hugs_count"] == 7
    assert entry.resource_id == "***"
    assert {"email", "telefone", "cpf", "message"} <= AUDIT_PII_KEYS


def test_mutating_routes_write_audit_entries_without_pii() -> None:
    store = InMemoryTeenBasesAdminStore(
        bases=[_base(), _base("tb-2", normalized_key="k-2", name="Outra")],
        hug_requests=[_request()],
    )
    app, _ = _build_app(store)
    client = TestClient(app)

    client.post(
        "/admin/teen-bases/tb-1/increment",
        json={"delta": 1},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    client.post(
        "/admin/teen-bases/import",
        json={"items": [{"name": "B", "city": "C", "state_code": "SP",
                         "country_code": "BR", "hugs_count": 1}]},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    client.post(
        "/admin/teen-bases/merge",
        json={"source_id": "tb-2", "target_id": "tb-1"},
        cookies=COOKIES,
        headers=ORIGIN,
    )

    entries = app.state.audit.items
    assert {entry.action for entry in entries} == {
        "increment_teen_base",
        "import_teen_bases",
        "merge_teen_bases",
    }
    for entry in entries:
        assert not set(entry.metadata) & {"email", "message", "full_name", "cpf"}
        assert "@" not in entry.resource_id


def test_authz_matrix_for_public_and_admin_routes() -> None:
    store = InMemoryTeenBasesAdminStore(bases=[_base()], hug_requests=[_request()])
    app, _ = _build_app(store)
    client = TestClient(app)

    # público: sempre 200, sem sessão
    assert client.get("/teen-bases/kpis").status_code == 200

    viewer = {"__session": "viewer-cookie", "csrf_token": "csrf-ok"}
    editor = EDITOR_COOKIES
    admin = COOKIES

    for cookies in (viewer, editor):
        assert (
            client.get("/admin/teen-bases/requests", cookies=cookies).status_code == 403
        )
    assert client.get("/admin/teen-bases/requests", cookies=admin).status_code == 200

    import_payload = {
        "items": [
            {"name": "B", "city": "C", "state_code": "SP",
             "country_code": "BR", "hugs_count": 1}
        ]
    }
    merge_payload = {"source_id": "tb-1", "target_id": "tb-1"}
    for cookies in (viewer, editor):
        assert (
            client.post(
                "/admin/teen-bases/import",
                json=import_payload,
                cookies=cookies,
                headers=ORIGIN,
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/admin/teen-bases/merge",
                json=merge_payload,
                cookies=cookies,
                headers=ORIGIN,
            ).status_code
            == 403
        )
    assert (
        client.post(
            "/admin/teen-bases/import",
            json=import_payload,
            cookies=admin,
            headers=ORIGIN,
        ).status_code
        == 200
    )

    # público anônimo: pedido de abraço sempre responde 201
    anon = client.post(
        "/teen-bases/requests",
        json={
            "base_name": "Base Alfa",
            "city": "Campinas",
            "state_code": "SP",
            "country_code": "BR",
            "message": "Precisamos de um abraço",
            "honeypot": "",
        },
        headers={"Origin": "https://lamed148.com.br"},
    )
    assert anon.status_code == 201


def test_session_and_csrf_guards_on_teen_base_routes() -> None:
    store = InMemoryTeenBasesAdminStore(bases=[_base()], hug_requests=[_request()])
    app, _ = _build_app(store)
    client = TestClient(app)

    # sem sessão → 401
    assert client.get("/admin/teen-bases/requests").status_code == 401

    # editor pode incrementar (200)
    inc = client.post(
        "/admin/teen-bases/tb-1/increment",
        json={"delta": 1},
        cookies=EDITOR_COOKIES,
        headers=ORIGIN,
    )
    assert inc.status_code == 200

    # cookie sem header X-CSRF-Token → 403
    no_csrf_headers = {"Origin": "https://lamed148.com.br"}
    assert (
        client.post(
            "/admin/teen-bases/tb-1/increment",
            json={"delta": 1},
            cookies=EDITOR_COOKIES,
            headers=no_csrf_headers,
        ).status_code
        == 403
    )
    assert (
        client.patch(
            "/admin/teen-bases/requests/req-1",
            json={"status": "used"},
            cookies=EDITOR_COOKIES,
            headers=no_csrf_headers,
        ).status_code
        == 403
    )


def test_merge_inactive_base_returns_409() -> None:
    store = InMemoryTeenBasesAdminStore(
        bases=[_base(id="src", is_active=False), _base(id="dst", is_active=True)]
    )
    app, _ = _build_app(store)
    client = TestClient(app)

    resp = client.post(
        "/admin/teen-bases/merge",
        json={"source_id": "src", "target_id": "dst"},
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert resp.status_code == 409
    assert resp.headers["content-type"].startswith("application/problem+json")


def test_increment_with_idempotency_key_does_not_double_count() -> None:
    store = InMemoryTeenBasesAdminStore(bases=[_base(id="tb-1", hugs_count=5)])
    app, _ = _build_app(store)
    client = TestClient(app)

    r1 = client.post(
        "/admin/teen-bases/tb-1/increment",
        json={"delta": 2, "idempotency_key": "req-abc"},
        cookies=EDITOR_COOKIES,
        headers=ORIGIN,
    )
    r2 = client.post(
        "/admin/teen-bases/tb-1/increment",
        json={"delta": 2, "idempotency_key": "req-abc"},
        cookies=EDITOR_COOKIES,
        headers=ORIGIN,
    )
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json()["base"]["hugs_count"] == 7
    assert r2.json()["base"]["hugs_count"] == 7


def test_import_invalid_csv_hugs_count_returns_422() -> None:
    store = InMemoryTeenBasesAdminStore()
    app, _ = _build_app(store)
    client = TestClient(app)

    resp = client.post(
        "/admin/teen-bases/import",
        json={
            "csv_content": "name,city,state_code,country_code,hugs_count\nBase X,Campinas,SP,BR,abc"
        },
        cookies=COOKIES,
        headers=ORIGIN,
    )
    assert resp.status_code == 422
    assert resp.headers["content-type"].startswith("application/problem+json")


def test_admin_teen_bases_use_case_requires_store() -> None:
    from app.modules.admin.repositories import InMemoryAuditLogRepository
    from app.modules.admin.use_cases import AdminTeenBasesUseCase

    with pytest.raises(TypeError):
        AdminTeenBasesUseCase(  # type: ignore[call-arg]
            audit_repo=InMemoryAuditLogRepository(),
            cache=SingleFlightCache(),
        )


@pytest.mark.asyncio
async def test_audit_log_scrubs_phone_and_email_but_keeps_resource_id() -> None:
    from datetime import UTC, datetime

    from app.core.auth import SessionUser
    from app.modules.admin.repositories import InMemoryAuditLogRepository
    from app.modules.admin.use_cases import _record_audit

    repo = InMemoryAuditLogRepository()
    actor = SessionUser(uid="u1", uid_hash="h1", email="admin@lamed148.com.br", role="admin")
    await _record_audit(
        repo,
        actor=actor,
        action="test_action",
        resource_type="teen_base",
        resource_id="tb-12345",
        now=datetime.now(UTC),
        metadata={"note": "ligar 11 98765-4321", "contact": "a@b.com", "email": "x@y.com"},
    )
    entry = repo.items[0]
    assert entry.resource_id == "tb-12345"
    assert "email" not in entry.metadata
    assert entry.metadata["contact"] == "***"
    assert entry.metadata["note"] == "***"
