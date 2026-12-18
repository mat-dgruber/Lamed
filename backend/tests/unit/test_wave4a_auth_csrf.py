"""Testes unitários Wave 4A: Session Cookie __session, CSRF double-submit e RBAC (RED->GREEN)."""

from typing import Annotated

from fastapi import Depends, FastAPI, Request
from fastapi.testclient import TestClient

from app.core.auth import (
    InMemorySessionVerifier,
    SessionUser,
    get_session_verifier,
    hash_uid,
    require_admin,
    require_editor,
)
from app.core.config import Settings
from app.core.csrf import verify_csrf_and_origin
from app.modules.admin.router import get_admin_settings
from app.modules.admin.router import router as admin_router


def _build_auth_app(
    verifier: InMemorySessionVerifier | None = None,
    allowed_origin: str = "https://lamed148.com.br",
) -> tuple[FastAPI, InMemorySessionVerifier]:
    resolved_verifier = verifier or InMemorySessionVerifier()
    app = FastAPI()
    app.dependency_overrides[get_session_verifier] = lambda: resolved_verifier
    app.dependency_overrides[get_admin_settings] = lambda: Settings(allowed_origin=allowed_origin)
    app.include_router(admin_router)

    @app.get("/probe/editor")
    async def probe_editor(
        user: Annotated[SessionUser, Depends(require_editor)],
    ) -> dict[str, str]:
        return {"uid": user.uid, "uid_hash": user.uid_hash, "role": user.role}

    @app.get("/probe/admin")
    async def probe_admin(
        user: Annotated[SessionUser, Depends(require_admin)],
    ) -> dict[str, str]:
        return {"uid": user.uid, "uid_hash": user.uid_hash, "role": user.role}

    @app.post("/probe/csrf")
    async def probe_csrf(request: Request) -> dict[str, bool]:
        verify_csrf_and_origin(request, allowed_origin)
        return {"ok": True}

    return app, resolved_verifier


def test_rbac_returns_401_without_session_and_enforces_editor_vs_admin() -> None:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("editor-cookie", uid="user-editor-1", role="editor")
    verifier.register_cookie("admin-cookie", uid="user-admin-1", role="admin")
    app, _ = _build_auth_app(verifier)
    client = TestClient(app)

    # Sem cookie -> 401
    assert client.get("/probe/editor").status_code == 401
    assert client.get("/probe/admin").status_code == 401

    # Editor acessa rota editor, mas recebe 403 na rota admin
    editor_ok = client.get("/probe/editor", cookies={"__session": "editor-cookie"})
    assert editor_ok.status_code == 200
    assert editor_ok.json()["role"] == "editor"
    assert editor_ok.json()["uid_hash"] == hash_uid("user-editor-1")

    editor_denied = client.get("/probe/admin", cookies={"__session": "editor-cookie"})
    assert editor_denied.status_code == 403

    # Admin acessa ambas
    assert client.get("/probe/editor", cookies={"__session": "admin-cookie"}).status_code == 200
    assert client.get("/probe/admin", cookies={"__session": "admin-cookie"}).status_code == 200


def test_admin_router_returns_rfc9457_on_401_and_403() -> None:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("editor-cookie", uid="u-ed", role="editor")
    app, _ = _build_auth_app(verifier)
    client = TestClient(app)

    unauth = client.get("/admin/analytics/overview")
    assert unauth.status_code == 401
    assert unauth.headers["content-type"].startswith("application/problem+json")
    assert unauth.json()["status"] == 401

    forbidden = client.get("/admin/audit-logs", cookies={"__session": "editor-cookie"})
    assert forbidden.status_code == 403
    assert forbidden.headers["content-type"].startswith("application/problem+json")
    assert forbidden.json()["status"] == 403


def test_revoked_session_cookie_is_rejected_with_401() -> None:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("revoked-cookie", uid="u-rev", role="admin", revoked=True)
    app, _ = _build_auth_app(verifier)
    client = TestClient(app)

    resp = client.get("/admin/audit-logs", cookies={"__session": "revoked-cookie"})
    assert resp.status_code == 401
    assert resp.headers["content-type"].startswith("application/problem+json")


def test_csrf_and_origin_validation_blocks_mismatch_and_allows_valid_double_submit() -> None:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("admin-cookie", uid="u-adm", role="admin")
    app, _ = _build_auth_app(verifier, allowed_origin="https://lamed148.com.br")
    client = TestClient(app)

    # Sem Origin/Referer -> 403
    no_origin = client.post(
        "/admin/cache/rebuild",
        cookies={"__session": "admin-cookie", "csrf_token": "tok-1"},
        headers={"X-CSRF-Token": "tok-1"},
    )
    assert no_origin.status_code == 403
    assert no_origin.headers["content-type"].startswith("application/problem+json")

    # Origin inválido -> 403
    bad_origin = client.post(
        "/admin/cache/rebuild",
        cookies={"__session": "admin-cookie", "csrf_token": "tok-1"},
        headers={"Origin": "https://evil.example", "X-CSRF-Token": "tok-1"},
    )
    assert bad_origin.status_code == 403

    # Origin "null" -> 403
    null_origin = client.post(
        "/admin/cache/rebuild",
        cookies={"__session": "admin-cookie", "csrf_token": "tok-1"},
        headers={"Origin": "null", "X-CSRF-Token": "tok-1"},
    )
    assert null_origin.status_code == 403

    # CSRF mismatch -> 403
    csrf_mismatch = client.post(
        "/admin/cache/rebuild",
        cookies={"__session": "admin-cookie", "csrf_token": "tok-1"},
        headers={"Origin": "https://lamed148.com.br", "X-CSRF-Token": "wrong-tok"},
    )
    assert csrf_mismatch.status_code == 403
    assert csrf_mismatch.headers["content-type"].startswith("application/problem+json")

    # Referer válido + double submit correto -> 200
    ok_resp = client.post(
        "/admin/cache/rebuild",
        cookies={"__session": "admin-cookie", "csrf_token": "tok-1"},
        headers={"Referer": "https://lamed148.com.br/admin/storage", "X-CSRF-Token": "tok-1"},
    )
    assert ok_resp.status_code == 200


def test_post_and_delete_admin_session_cookies_and_revocation() -> None:
    verifier = InMemorySessionVerifier()
    verifier.register_token("firebase-id-token-admin", uid="admin-uid-1", role="admin")
    app, _ = _build_auth_app(verifier)
    client = TestClient(app)

    # POST /admin/session exige Origin válido
    bad_origin_login = client.post(
        "/admin/session",
        json={"id_token": "firebase-id-token-admin"},
        headers={"Origin": "https://attacker.example"},
    )
    assert bad_origin_login.status_code == 403

    # Login válido emite __session (HttpOnly, Secure, SameSite=Strict) e csrf_token (JS-readable)
    login_resp = client.post(
        "/admin/session",
        json={"id_token": "firebase-id-token-admin"},
        headers={"Origin": "https://lamed148.com.br"},
    )
    assert login_resp.status_code == 200
    body = login_resp.json()
    assert body["role"] == "admin"
    assert body["uid_hash"] == hash_uid("admin-uid-1")
    assert body["csrf_token"]

    set_cookies = login_resp.headers.get_list("set-cookie")
    session_header = next(c for c in set_cookies if c.startswith("__session="))
    csrf_header = next(c for c in set_cookies if c.startswith("csrf_token="))  # nosec: busca o nome do cookie, sem segredo
    assert "HttpOnly" in session_header
    assert "Secure" in session_header
    assert "SameSite=strict" in session_header or "SameSite=Strict" in session_header
    assert "HttpOnly" not in csrf_header
    assert "Secure" in csrf_header
    assert "SameSite=strict" in csrf_header or "SameSite=Strict" in csrf_header

    session_cookie_val = login_resp.cookies["__session"]
    csrf_cookie_val = login_resp.cookies["csrf_token"]

    # Acesso autenticado funciona com cookie emitido
    overview = client.get(
        "/admin/analytics/overview",
        cookies={"__session": session_cookie_val},
    )
    assert overview.status_code == 200

    # Logout via DELETE /admin/session exige CSRF e revoga sessão
    logout_resp = client.delete(
        "/admin/session",
        cookies={"__session": session_cookie_val, "csrf_token": csrf_cookie_val},
        headers={"Origin": "https://lamed148.com.br", "X-CSRF-Token": csrf_cookie_val},
    )
    assert logout_resp.status_code == 200

    # Sessão revogada não pode mais acessar
    after_logout = client.get(
        "/admin/analytics/overview",
        cookies={"__session": session_cookie_val},
    )
    assert after_logout.status_code == 401


def test_get_session_verifier_uses_firebase_in_runtime_and_inmemory_under_pytest(
    monkeypatch,
) -> None:
    import app.core.auth as auth_mod
    from app.core.auth import FirebaseSessionVerifier

    assert isinstance(get_session_verifier(), InMemorySessionVerifier)

    monkeypatch.setattr(auth_mod, "should_use_firestore", lambda: True)
    assert isinstance(get_session_verifier(), FirebaseSessionVerifier)
