"""Testes TDD da Onda R2: Firebase verifiers, FirestoreBackfillStore, CSP/HSTS e hardening."""

import pytest
from fastapi.testclient import TestClient

from app.core.auth import (
    AuthenticationError,
    AuthorizationError,
    FirebaseSessionVerifier,
    ProblemHTTPException,
    SessionUser,
)
from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.main import create_app
from app.modules.admin.repositories import (
    InMemoryAdminContentStore,
    InMemoryAuditLogRepository,
    InMemoryRoleManager,
    InMemoryStorageClient,
)
from app.modules.admin.use_cases import (
    IMAGE_EXTENSIONS,
    AdminStorageAndSettingsUseCase,
)
from app.modules.teen_bases.security import AppCheckError, FirebaseAppCheckVerifier
from scripts.backfill_v2 import FirestoreBackfillStore


async def test_firebase_session_verifier_validates_role_and_revocation() -> None:
    calls: list[tuple[str, bool]] = []

    class FakeAuth:
        def create_session_cookie(self, id_token: str, expires_in: object) -> str:
            assert id_token == "valid-id-token"  # noqa: S105
            return "fb-cookie-123"

        def verify_session_cookie(
            self,
            cookie: str,
            check_revoked: bool = True,
        ) -> dict[str, object]:
            calls.append((cookie, check_revoked))
            if cookie == "revoked":
                raise RuntimeError("Token revoked")
            if cookie == "no-role":
                return {"uid": "u2", "role": "guest"}
            return {"uid": "u1", "role": "admin"}

    verifier = FirebaseSessionVerifier(auth_module=FakeAuth())
    cookie = await verifier.create_session_cookie("valid-id-token")
    assert cookie == "fb-cookie-123"

    user = await verifier.verify_session_cookie(cookie, check_revoked=True)
    assert user.uid == "u1"
    assert user.role == "admin"
    assert calls[0] == ("fb-cookie-123", True)

    with pytest.raises(AuthenticationError):
        await verifier.verify_session_cookie("revoked")

    with pytest.raises(AuthorizationError):
        await verifier.verify_session_cookie("no-role")


async def test_firebase_app_check_verifier_rejects_invalid_and_replays() -> None:
    consumed: set[str] = set()

    class FakeAppCheck:
        def verify_token(self, token: str, consume: bool = True) -> dict[str, str]:
            if token == "bad":  # noqa: S105
                raise ValueError("Invalid App Check token")
            if consume and token in consumed:
                raise RuntimeError("Replay detected")
            if consume:
                consumed.add(token)
            return {"app_id": "lamed-web"}

    verifier = FirebaseAppCheckVerifier(app_check_module=FakeAppCheck())
    await verifier.verify("good-token", consume=True)

    with pytest.raises(AppCheckError) as replay_err:
        await verifier.verify("good-token", consume=True)
    assert replay_err.value.is_replay is True

    with pytest.raises(AppCheckError):
        await verifier.verify("bad", consume=True)


def test_svg_is_excluded_from_public_image_extensions() -> None:
    assert ".svg" not in IMAGE_EXTENSIONS
    assert ".png" in IMAGE_EXTENSIONS


async def test_assign_user_role_blocks_admin_self_revocation() -> None:
    role_mgr = InMemoryRoleManager(initial_claims={"admin-1": {"role": "admin"}})
    audit_repo = InMemoryAuditLogRepository()
    actor = SessionUser(uid="admin-1", uid_hash="hash-1", role="admin")
    uc = AdminStorageAndSettingsUseCase(
        storage=InMemoryStorageClient(),
        store=InMemoryAdminContentStore(),
        role_manager=role_mgr,
        audit_repo=audit_repo,
        cache=SingleFlightCache(),
    )

    with pytest.raises(ProblemHTTPException):
        await uc.assign_user_role(uid="admin-1", role="editor", actor=actor)

    with pytest.raises(ProblemHTTPException):
        await uc.assign_user_role(uid="admin-1", role=None, actor=actor)


def test_security_headers_include_csp_and_hsts_in_production() -> None:
    app = create_app(Settings(env="production"))
    client = TestClient(app)

    resp = client.get("/livez")
    assert resp.status_code == 200
    assert "frame-ancestors 'none'" in resp.headers.get("content-security-policy", "")
    assert "max-age=31536000" in resp.headers.get("strict-transport-security", "")


def test_firestore_backfill_store_reads_and_commits_batches() -> None:
    committed_ops: list[tuple[str, str, dict[str, object]]] = []

    class FakeBatch:
        def set(self, ref: object, data: dict[str, object], merge: bool = False) -> None:
            committed_ops.append((str(ref), "set", data))

        def commit(self) -> None:
            return None

    class FakeDoc:
        def __init__(self, doc_id: str, data: dict[str, object]) -> None:
            self.id = doc_id
            self._data = data

        def to_dict(self) -> dict[str, object]:
            return dict(self._data)

    class FakeCollection:
        def __init__(self, name: str) -> None:
            self._name = name

        def stream(self) -> list[FakeDoc]:
            if self._name == "bundles":
                return [FakeDoc("b1", {"title": "B1", "is_active": True})]
            return []

        def where(self, *args: object, **kwargs: object) -> "FakeCollection":
            return self

        def document(self, doc_id: str) -> str:
            return f"{self._name}/{doc_id}"

    class FakeClient:
        def collection(self, name: str) -> FakeCollection:
            return FakeCollection(name)

        def batch(self) -> FakeBatch:
            return FakeBatch()

    store = FirestoreBackfillStore(client=FakeClient())
    bundles = store.list_bundles()
    assert len(bundles) == 1
    assert bundles[0]["id"] == "b1"

    count = store.commit_batch_updates("bundles", [("b1", {"resource_types": ["pdf"]})])
    assert count == 1
    assert len(committed_ops) == 1
