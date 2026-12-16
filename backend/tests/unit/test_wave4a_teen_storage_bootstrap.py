"""Testes unitários Wave 4A: Teen Bases (Import/Merge/Fila), Storage, Audit, Roles e CLI."""

from datetime import UTC, datetime, timedelta

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.auth import InMemorySessionVerifier, get_session_verifier, hash_uid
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
from app.modules.articles.schemas import ArticleRecord
from app.modules.bundles.schemas import BundleRecord
from app.modules.teen_bases.admin_store import InMemoryTeenBasesAdminStore
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.router import get_teen_bases_cache
from app.modules.teen_bases.schemas import HugRequestRecord, TeenBasePublic
from scripts.bootstrap_admin import InMemoryClaimsGateway, assign_admin_role
from scripts.bootstrap_admin import main as cli_main


def _csrf_headers(csrf_value: str = "csrf-ok") -> dict[str, str]:
    return {"Origin": "https://lamed148.com.br", "X-CSRF-Token": csrf_value}


def _build_app(
    *,
    store: InMemoryAdminContentStore | None = None,
    storage: InMemoryStorageClient | None = None,
    role_manager: InMemoryRoleManager | None = None,
    audit_repo: InMemoryAuditLogRepository | None = None,
) -> tuple[
    FastAPI,
    InMemoryAdminContentStore,
    InMemoryStorageClient,
    InMemoryRoleManager,
    InMemoryAuditLogRepository,
]:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("editor-cookie", uid="ed-uid", role="editor")
    verifier.register_cookie("admin-cookie", uid="adm-uid", role="admin")

    resolved_store = store or InMemoryAdminContentStore()
    resolved_teen_store = InMemoryTeenBasesAdminStore(
        bases=list(resolved_store.teen_bases.values()),
        hug_requests=list(resolved_store.hug_requests.values()),
    )
    resolved_storage = storage or InMemoryStorageClient()
    resolved_roles = role_manager or InMemoryRoleManager()
    resolved_audit = audit_repo or InMemoryAuditLogRepository()

    app = FastAPI()
    app.state.teen_store = resolved_teen_store
    app.dependency_overrides[get_session_verifier] = lambda: verifier
    app.dependency_overrides[get_admin_settings] = lambda: Settings(
        allowed_origin="https://lamed148.com.br"
    )
    app.dependency_overrides[get_admin_store] = lambda: resolved_store
    app.dependency_overrides[get_teen_bases_admin_store] = lambda: resolved_teen_store
    app.dependency_overrides[get_storage_client] = lambda: resolved_storage
    app.dependency_overrides[get_role_manager] = lambda: resolved_roles
    app.dependency_overrides[get_audit_log_repository] = lambda: resolved_audit
    app.dependency_overrides[get_admin_cache] = lambda: SingleFlightCache()
    app.dependency_overrides[get_teen_bases_cache] = lambda: SingleFlightCache()
    app.include_router(admin_router)
    return app, resolved_store, resolved_storage, resolved_roles, resolved_audit


def test_teen_bases_increment_and_hug_requests_queue_for_editor() -> None:
    now = datetime(2026, 12, 8, 12, 0, tzinfo=UTC)
    base = TeenBasePublic(
        id="tb-1",
        normalized_key=normalize_key("BR", "SP", "Campinas", "Base Alfa"),
        name="Base Alfa",
        city="Campinas",
        state_code="SP",
        country_code="BR",
        hugs_count=5,
        last_hug_at=now - timedelta(days=2),
        is_active=True,
    )
    hug_req = HugRequestRecord(
        id="req-1",
        status="pending",
        base_name="Base Alfa",
        city="Campinas",
        state_code="SP",
        country_code="BR",
        message="Um abraço pra turma!",
        created_at=now - timedelta(hours=1),
        expire_at=now + timedelta(days=90),
    )
    store = InMemoryAdminContentStore(teen_bases=[base], hug_requests=[hug_req])
    app, *_ = _build_app(store=store)
    client = TestClient(app)

    inc = client.post(
        "/admin/teen-bases/tb-1/increment",
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert inc.status_code == 200
    assert inc.json()["base"]["hugs_count"] == 6
    assert inc.json()["kpis"]["total_hugs"] == 6

    # Fila é restrita a admin (editor recebe 403)
    assert (
        client.get(
            "/admin/teen-bases/requests",
            cookies={"__session": "editor-cookie"},
        ).status_code
        == 403
    )

    queue = client.get("/admin/teen-bases/requests", cookies={"__session": "admin-cookie"})
    assert queue.status_code == 200
    assert len(queue.json()) == 1

    patched = client.patch(
        "/admin/teen-bases/requests/req-1",
        json={"status": "used"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["status"] == "used"
    assert body["base_id"] == "tb-1"
    resolved_at = datetime.fromisoformat(body["resolved_at"])
    expire_at = datetime.fromisoformat(body["expire_at"])
    assert expire_at - resolved_at == timedelta(days=30)
    # aprovação incrementa a base existente pela normalized_key (spec 4.4)
    assert app.state.teen_store.teen_bases["tb-1"].hugs_count == 7


def test_teen_bases_import_chunks_le_400_and_merge_require_admin() -> None:
    app, *_ = _build_app()
    store = app.state.teen_store
    client = TestClient(app)

    items = [
        {
            "name": f"Base {i:04d}",
            "city": "São Paulo",
            "state_code": "SP",
            "country_code": "BR",
            "hugs_count": 2,
        }
        for i in range(850)
    ]

    # Editor bloqueado (403) em import e merge
    assert (
        client.post(
            "/admin/teen-bases/import",
            json={"items": items[:5]},
            cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
            headers=_csrf_headers(),
        ).status_code
        == 403
    )

    # Admin importa 850 registros -> 3 batches (400, 400, 50)
    imp = client.post(
        "/admin/teen-bases/import",
        json={"items": items},
        cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert imp.status_code == 200
    assert imp.json()["imported_count"] == 850
    assert imp.json()["batches"] == 3
    assert max(store.recorded_batch_sizes) <= 400
    assert store.abracos_kpis.total_bases == 850
    assert store.abracos_kpis.total_hugs == 1700

    # Reimportação idempotente não duplica
    reimp = client.post(
        "/admin/teen-bases/import",
        json={"items": items[:10]},
        cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert reimp.status_code == 200
    assert len(store.teen_bases) == 850

    # Merge anti-duplicata
    ids = list(store.teen_bases.keys())
    src_id, tgt_id = ids[0], ids[1]
    assert (
        client.post(
            "/admin/teen-bases/merge",
            json={"source_id": src_id, "target_id": tgt_id},
            cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
            headers=_csrf_headers(),
        ).status_code
        == 403
    )

    merged = client.post(
        "/admin/teen-bases/merge",
        json={"source_id": src_id, "target_id": tgt_id},
        cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert merged.status_code == 200
    assert merged.json()["target"]["hugs_count"] == 4
    assert store.teen_bases[src_id].is_active is False


def test_storage_inventory_orphans_cache_audit_and_user_roles() -> None:
    storage = InMemoryStorageClient(
        files={
            "covers/art-1.webp": b"webp-1",
            "covers/orphan-old.webp": b"orphan-1",
            "bundles-zips/2026-Q4-L01.zip": b"zip-1",
            "about/team.webp": b"about-1",
        }
    )
    store = InMemoryAdminContentStore(
        articles=[
            ArticleRecord(
                id="art-1",
                title="Artigo",
                cover_image="https://storage.example/covers/art-1.webp",
                is_active=True,
            )
        ],
        bundles=[
            BundleRecord(
                id="bnd-1",
                title="Bundle",
                zip_url="bundles-zips/2026-Q4-L01.zip",
                is_active=True,
            )
        ],
    )
    roles = InMemoryRoleManager(
        initial_claims={"target-uid": {"department": "editorial", "custom_flag": True}}
    )
    app, _, _, _, _ = _build_app(store=store, storage=storage, role_manager=roles)
    client = TestClient(app)

    inv = client.get("/admin/storage/inventory", cookies={"__session": "admin-cookie"})
    assert inv.status_code == 200
    inv_body = inv.json()
    assert "covers/orphan-old.webp" in inv_body["orphans"]
    assert "covers/art-1.webp" not in inv_body["orphans"]
    assert "bundles-zips/2026-Q4-L01.zip" not in inv_body["orphans"]

    del_orphans = client.request(
        "DELETE",
        "/admin/storage/orphans",
        json={"paths": ["covers/orphan-old.webp", "covers/art-1.webp"]},
        cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert del_orphans.status_code == 200
    assert del_orphans.json()["deleted_paths"] == ["covers/orphan-old.webp"]
    assert storage.get_bytes("covers/art-1.webp") is not None
    assert storage.get_bytes("covers/orphan-old.webp") is None

    # User roles preserva claims existentes
    role_resp = client.post(
        "/admin/users/roles",
        json={"uid": "target-uid", "role": "editor"},
        cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert role_resp.status_code == 200
    assert roles.get_claims_sync("target-uid") == {
        "department": "editorial",
        "custom_flag": True,
        "role": "editor",
    }

    # Audit logs listados sem PII
    logs_resp = client.get("/admin/audit-logs", cookies={"__session": "admin-cookie"})
    assert logs_resp.status_code == 200
    logs = logs_resp.json()["items"]
    assert len(logs) >= 2
    assert all(item["actor_uid_hash"] == hash_uid("adm-uid") for item in logs)
    assert "target-uid" not in logs_resp.text


def test_bootstrap_admin_merges_role_preserving_existing_claims() -> None:
    gateway = InMemoryClaimsGateway(
        initial_claims={"uid-founder": {"org": "lamed", "beta_access": True}}
    )

    updated = assign_admin_role("uid-founder", gateway)
    assert updated == {"org": "lamed", "beta_access": True, "role": "admin"}
    assert gateway.get_custom_claims("uid-founder") == updated

    # Usuário sem claims prévias e --dry-run
    dry_code = cli_main(["--uid", "uid-dry", "--dry-run"], gateway=gateway)
    assert dry_code == 0
    assert gateway.get_custom_claims("uid-dry") is None

    exit_code = cli_main(["--uid", "uid-new-admin"], gateway=gateway)
    assert exit_code == 0
    assert gateway.get_custom_claims("uid-new-admin") == {"role": "admin"}


def test_teen_bases_csv_import_and_analytics_healthy() -> None:
    app, *_ = _build_app()
    store = app.state.teen_store
    client = TestClient(app)

    csv_text = (
        "name,city,state_code,country_code,church_or_district,hugs_count\n"
        "Base Horizonte,Belo Horizonte,MG,BR,IASD Central,3\n"
        "Base Tejo,Lisboa,,PT,IASD Lisboa,5\n"
    )
    resp = client.post(
        "/admin/teen-bases/import",
        json={"csv_content": csv_text},
        cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert resp.status_code == 200
    assert resp.json()["imported_count"] == 2
    assert store.abracos_kpis.total_hugs == 8
    assert store.abracos_kpis.countries_reached == 2

    # Analytics saudável
    for suffix in ("overview", "realtime", "status", "top-content", "traffic-sources"):
        ga_resp = client.get(
            f"/admin/analytics/{suffix}",
            cookies={"__session": "editor-cookie"},
        )
        assert ga_resp.status_code == 200
        assert ga_resp.json()["degraded"] is False
