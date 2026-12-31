"""Regressões da revisão max do admin: publicação, upload, unicidade, papéis, sync, adaptadores."""

import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.auth import InMemorySessionVerifier, get_session_verifier
from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.modules.admin import router as admin_mod
from app.modules.admin.integrations import (
    FirebaseRoleManager,
    FirebaseStorageClient,
    GoogleDriveClient,
    YouTubeApiSyncClient,
)
from app.modules.admin.repositories import (
    DriveError,
    DriveExportTooLargeError,
    DriveFileMeta,
    InMemoryAdminContentStore,
    InMemoryAuditLogRepository,
    InMemoryDriveClient,
    InMemoryRoleManager,
    InMemoryStorageClient,
    InMemoryYouTubeSyncClient,
    RoleTargetNotFoundError,
    YouTubeSyncError,
)
from app.modules.admin.schemas import StorageFileInfo
from app.modules.bundles.schemas import BundleRecord
from app.modules.teen_bases.admin_store import InMemoryTeenBasesAdminStore
from app.modules.teen_bases.schemas import HugRequestRecord
from app.modules.videos.schemas import VideoItem

ADMIN = {"__session": "admin-cookie", "csrf_token": "csrf-ok"}
EDITOR = {"__session": "editor-cookie", "csrf_token": "csrf-ok"}
HDR = {"Origin": "https://lamed148.com.br", "X-CSRF-Token": "csrf-ok"}
WEBP = b"RIFF\x10\x00\x00\x00WEBPVP8 " + b"\x00" * 16


class Ctx:
    def __init__(self, **kw: Any) -> None:
        self.store = kw.get("store") or InMemoryAdminContentStore()
        self.storage = kw.get("storage") or InMemoryStorageClient()
        self.audit = InMemoryAuditLogRepository()
        self.roles = kw.get("roles") or InMemoryRoleManager()
        self.drive = kw.get("drive") or InMemoryDriveClient()
        self.youtube = kw.get("youtube") or InMemoryYouTubeSyncClient()
        self.cache = SingleFlightCache()
        self.teen_store = InMemoryTeenBasesAdminStore()
        verifier = InMemorySessionVerifier()
        verifier.register_cookie("editor-cookie", uid="ed-uid", role="editor")
        verifier.register_cookie("admin-cookie", uid="adm-uid", role="admin")
        app = FastAPI()
        o = app.dependency_overrides
        o[get_session_verifier] = lambda: verifier
        o[admin_mod.get_admin_settings] = lambda: Settings(allowed_origin="https://lamed148.com.br")
        o[admin_mod.get_admin_store] = lambda: self.store
        o[admin_mod.get_storage_client] = lambda: self.storage
        o[admin_mod.get_audit_log_repository] = lambda: self.audit
        o[admin_mod.get_role_manager] = lambda: self.roles
        o[admin_mod.get_drive_client] = lambda: self.drive
        o[admin_mod.get_youtube_sync_client] = lambda: self.youtube
        o[admin_mod.get_admin_cache] = lambda: self.cache
        o[admin_mod.get_teen_bases_admin_store] = lambda: self.teen_store
        app.include_router(admin_mod.router)
        self.client = TestClient(app)


def _article(ctx: Ctx, **body: Any) -> dict[str, Any]:
    resp = ctx.client.post(
        "/admin/articles", json={"title": "T", **body}, cookies=EDITOR, headers=HDR
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


# ── PATCH de status (antes: 500) ──────────────────────────────────────────


def test_patch_article_status_publishes_sets_date_invalidates_cache_and_audits() -> None:
    ctx = Ctx()
    art = _article(ctx)
    ctx.cache._entries["articles:x"] = object()  # type: ignore[attr-defined]

    resp = ctx.client.patch(
        f"/admin/articles/{art['id']}", json={"is_active": True}, cookies=EDITOR, headers=HDR
    )

    assert resp.status_code == 200
    assert resp.json()["is_active"] is True
    assert resp.json()["published_at"] is not None
    assert "articles:x" not in ctx.cache._entries  # type: ignore[attr-defined]
    assert any(e.action == "toggle_article" for e in ctx.audit.items)


def test_patch_bundle_status_and_validation_and_404() -> None:
    ctx = Ctx()
    made = ctx.client.post(
        "/admin/bundles",
        json={"title": "B", "lesson_key": "2026-Q1-L01"},
        cookies=EDITOR,
        headers=HDR,
    ).json()

    ok = ctx.client.patch(
        f"/admin/bundles/{made['id']}", json={"is_active": True}, cookies=EDITOR, headers=HDR
    )
    bad = ctx.client.patch(
        f"/admin/bundles/{made['id']}", json={"is_active": "talvez"}, cookies=EDITOR, headers=HDR
    )
    missing = ctx.client.patch(
        "/admin/bundles/nope", json={"is_active": True}, cookies=EDITOR, headers=HDR
    )

    assert ok.status_code == 200 and ok.json()["is_active"] is True
    assert bad.status_code == 422
    assert missing.status_code == 404


# ── Validação e unicidade ─────────────────────────────────────────────────


def test_update_with_null_title_is_422_not_corruption() -> None:
    ctx = Ctx()
    art = _article(ctx)

    resp = ctx.client.put(
        f"/admin/articles/{art['id']}", json={"title": None}, cookies=EDITOR, headers=HDR
    )

    assert resp.status_code == 422
    assert ctx.store.articles[art["id"]].title == "T"


def test_duplicate_slug_and_lesson_key_conflict() -> None:
    ctx = Ctx()
    _article(ctx, slug="salmo-119")
    dup = ctx.client.post(
        "/admin/articles",
        json={"title": "Outro", "slug": "salmo-119"},
        cookies=EDITOR,
        headers=HDR,
    )
    ctx.client.post(
        "/admin/bundles",
        json={"title": "A", "lesson_key": "2026-Q1-L01"},
        cookies=EDITOR,
        headers=HDR,
    )
    dup_bundle = ctx.client.post(
        "/admin/bundles",
        json={"title": "B", "lesson_key": "2026-Q1-L01"},
        cookies=EDITOR,
        headers=HDR,
    )

    assert dup.status_code == 409
    assert dup_bundle.status_code == 409


# ── Upload de imagem ──────────────────────────────────────────────────────


def _upload(ctx: Ctx, data: bytes, ctype: str, **params: str) -> httpx.Response:
    return ctx.client.post(
        "/admin/storage/upload",
        params={"filename": "../capa final.webp", **params},
        content=data,
        headers={**HDR, "Content-Type": ctype},
        cookies=EDITOR,
    )


def test_upload_image_stores_with_safe_name_and_audits() -> None:
    ctx = Ctx()

    resp = _upload(ctx, WEBP, "image/webp")

    assert resp.status_code == 201
    path = resp.json()["path"]
    assert path.startswith("covers/") and path.endswith("capa_final.webp")
    assert ".." not in path
    assert ctx.storage.get_bytes(path) == WEBP
    assert any(e.action == "upload_image" for e in ctx.audit.items)


def test_upload_image_rejects_wrong_type_fake_magic_oversize_and_bad_folder() -> None:
    ctx = Ctx()

    assert _upload(ctx, b"<svg/>", "image/svg+xml").status_code == 415
    assert _upload(ctx, b"not an image", "image/webp").status_code == 422
    assert _upload(ctx, WEBP, "image/webp", folder="../etc").status_code == 422
    big = b"RIFF\x00\x00\x00\x00WEBP" + b"0" * (5 * 1024 * 1024)
    assert _upload(ctx, big, "image/webp").status_code == 413


# ── Drive: draft automático, erros e limpeza ──────────────────────────────

FOLDER = "abcdefghij1234"


def _drive_with_files() -> InMemoryDriveClient:
    return InMemoryDriveClient(
        {
            FOLDER: [
                DriveFileMeta("f1", "Slides.pdf", "application/pdf", 3, content=b"pdf"),
                DriveFileMeta("f2", "mapa.png", "image/png", 3, content=b"png"),
            ]
        }
    )


def test_drive_import_create_draft_links_video_and_blocks_duplicates() -> None:
    store = InMemoryAdminContentStore()
    store.videos["vid1"] = VideoItem(
        id="vid1", title="Aula", published_at=datetime.now(UTC), lesson_key="2026-Q1-L02"
    )
    ctx = Ctx(store=store, drive=_drive_with_files())
    body = {"folder_id": FOLDER, "lesson_key": "2026-Q1-L02", "create_draft": True}

    first = ctx.client.post(
        "/admin/bundles/import-drive-folder", json=body, cookies=EDITOR, headers=HDR
    )
    second = ctx.client.post(
        "/admin/bundles/import-drive-folder", json=body, cookies=EDITOR, headers=HDR
    )

    assert first.status_code == 200
    bundle = ctx.store.bundles[first.json()["bundle_id"]]
    assert bundle.is_active is False
    assert bundle.video_id == "vid1"
    assert bundle.year == 2026 and bundle.week_number == 2
    assert bundle.zip_url and len(bundle.resources) == 2
    assert second.status_code == 409


def test_drive_import_without_flag_creates_nothing() -> None:
    ctx = Ctx(drive=_drive_with_files())

    resp = ctx.client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": FOLDER, "lesson_key": "2026-Q1-L02"},
        cookies=EDITOR,
        headers=HDR,
    )

    assert resp.status_code == 200 and resp.json()["bundle_id"] is None
    assert not ctx.store.bundles


class _ForbiddenDrive(InMemoryDriveClient):
    async def list_folder_files(self, folder_id: str) -> list[DriveFileMeta]:
        raise DriveError(403, "sem acesso")


class _FlakyDrive(InMemoryDriveClient):
    async def download_file(self, file_id: str) -> bytes:
        raise DriveError(503, "fora")


def test_drive_errors_map_to_404_and_502() -> None:
    body = {"folder_id": FOLDER, "lesson_key": "2026-Q1-L02"}

    forbidden = Ctx(drive=_ForbiddenDrive()).client.post(
        "/admin/bundles/import-drive-folder", json=body, cookies=EDITOR, headers=HDR
    )
    flaky_drive = _FlakyDrive({FOLDER: _drive_with_files()._folders[FOLDER]})
    flaky = Ctx(drive=flaky_drive).client.post(
        "/admin/bundles/import-drive-folder", json=body, cookies=EDITOR, headers=HDR
    )

    assert forbidden.status_code == 404
    assert flaky.status_code == 502


class _FailZipStorage(InMemoryStorageClient):
    async def upload_bytes(self, path: str, data: bytes, content_type: str) -> str:
        if path.startswith("bundles-zips/"):
            raise RuntimeError("boom")
        return await super().upload_bytes(path, data, content_type)


def test_drive_import_failure_removes_mirrored_images() -> None:
    ctx = Ctx(drive=_drive_with_files(), storage=_FailZipStorage())

    resp = ctx.client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": FOLDER, "lesson_key": "2026-Q1-L02"},
        cookies=EDITOR,
        headers=HDR,
    )

    assert resp.status_code == 502
    assert ctx.storage.get_bytes("covers/bundles/2026-Q1-L02/mapa.png") is None


# ── YouTube: preserva edição manual e auto-vincula ────────────────────────


def _vid(vid: str, **kw: Any) -> VideoItem:
    return VideoItem(id=vid, title=f"V {vid}", published_at=datetime.now(UTC), **kw)


def test_sync_keeps_manual_link_and_links_bundles() -> None:
    store = InMemoryAdminContentStore()
    store.videos["v1"] = _vid("v1", lesson_key="2026-Q1-L05", is_active=False)
    store.bundles["b1"] = BundleRecord(
        id="b1", title="L06", lesson_key="2026-Q1-L06", resources_count=0, is_active=True
    )
    youtube = InMemoryYouTubeSyncClient(
        incremental_videos=[_vid("v1"), _vid("v2", lesson_key="2026-Q1-L06")]
    )
    ctx = Ctx(store=store, youtube=youtube)

    resp = ctx.client.post("/admin/sync-youtube", json={}, cookies=EDITOR, headers=HDR)

    assert resp.status_code == 200
    assert resp.json()["linked_bundles"] == 1
    assert store.videos["v1"].lesson_key == "2026-Q1-L05"
    assert store.videos["v1"].is_active is False
    assert store.bundles["b1"].video_id == "v2"


class _NoKeyYouTube:
    async def fetch_videos(self, *, historical: bool) -> list[VideoItem]:
        raise YouTubeSyncError("YOUTUBE_API_KEY não configurada.", configured=False)


def test_sync_without_api_key_is_503_not_500() -> None:
    ctx = Ctx(youtube=_NoKeyYouTube())  # type: ignore[arg-type]

    resp = ctx.client.post("/admin/sync-youtube", json={}, cookies=EDITOR, headers=HDR)

    assert resp.status_code == 503


# ── Papéis ────────────────────────────────────────────────────────────────


def test_roles_validate_role_resolve_target_and_list() -> None:
    roles = InMemoryRoleManager({"u1": {"role": "editor"}})
    ctx = Ctx(roles=roles)

    invalid = ctx.client.put(
        "/admin/users/role", json={"target": "u1", "role": "superadmin"}, cookies=ADMIN, headers=HDR
    )
    ok = ctx.client.put(
        "/admin/users/role", json={"target": "u2", "role": "editor"}, cookies=ADMIN, headers=HDR
    )
    listing = ctx.client.get("/admin/users", cookies=ADMIN)

    assert invalid.status_code == 422  # antes: papel inválido revogava em silêncio
    assert roles.get_claims_sync("u1")["role"] == "editor"
    assert ok.json()["uid"] == "u2"
    assert {i["uid"] for i in listing.json()["items"]} == {"u1", "u2"}


class _FakeAuth:
    class UserNotFoundError(Exception):
        pass

    def __init__(self) -> None:
        self.claims: dict[str, dict[str, Any] | None] = {"u1": {"x": 1}}
        self.revoked: list[str] = []

    def get_user(self, uid: str) -> SimpleNamespace:
        if uid not in self.claims:
            raise self.UserNotFoundError(uid)
        return SimpleNamespace(uid=uid, custom_claims=self.claims[uid], email=f"{uid}@x.com")

    def get_user_by_email(self, email: str) -> SimpleNamespace:
        return self.get_user(email.split("@")[0])

    def set_custom_user_claims(self, uid: str, claims: dict[str, Any] | None) -> None:
        self.claims[uid] = claims

    def revoke_refresh_tokens(self, uid: str) -> None:
        self.revoked.append(uid)

    def list_users(self) -> SimpleNamespace:
        users = [self.get_user(u) for u in self.claims]
        return SimpleNamespace(iterate_all=lambda: iter(users))


async def test_firebase_role_manager_merges_claims_revokes_tokens_and_resolves_email() -> None:
    auth = _FakeAuth()
    mgr = FirebaseRoleManager(auth)

    merged = await mgr.set_role("u1", "admin")
    assert merged == {"x": 1, "role": "admin"} and auth.revoked == ["u1"]
    assert await mgr.resolve_uid("u1@x.com") == "u1"
    assert [r["uid"] for r in await mgr.list_roles()] == ["u1"]
    await mgr.set_role("u1", None)
    assert auth.claims["u1"] == {"x": 1}
    try:
        await mgr.resolve_uid("ghost")
    except RoleTargetNotFoundError:
        pass
    else:
        raise AssertionError("esperava RoleTargetNotFoundError")


# ── Storage: órfãos seguros ───────────────────────────────────────────────


class _AgedStorage(InMemoryStorageClient):
    async def list_files(self) -> list[StorageFileInfo]:
        now = datetime.now(UTC)
        return [
            StorageFileInfo(
                path="covers/old.webp",
                folder="covers/",
                size_bytes=1,
                updated_at=now - timedelta(days=3),
            ),
            StorageFileInfo(path="covers/new.webp", folder="covers/", size_bytes=1, updated_at=now),
            StorageFileInfo(
                path="covers/enc.webp",
                folder="covers/",
                size_bytes=1,
                updated_at=now - timedelta(days=3),
            ),
            StorageFileInfo(
                path="covers/inline.webp",
                folder="covers/",
                size_bytes=1,
                updated_at=now - timedelta(days=3),
            ),
        ]


def test_inventory_protects_fresh_uploads_encoded_urls_and_inline_images() -> None:
    ctx = Ctx(storage=_AgedStorage())
    _article(
        ctx,
        cover_image="https://firebasestorage.googleapis.com/v0/b/b/o/covers%2Fenc.webp?alt=media",
        content='<p><a href="https://x/o/covers%2Finline.webp?alt=media">anexo</a></p>',
    )

    inv = ctx.client.get("/admin/storage/inventory", cookies=ADMIN).json()

    assert inv["orphans"] == ["covers/old.webp"]


# ── Adaptadores reais (sem rede) ──────────────────────────────────────────


class _Blob:
    def __init__(self, bucket: "_Bucket", name: str) -> None:
        self.bucket, self.name = bucket, name
        self.size, self.content_type, self.updated = 3, "image/webp", datetime.now(UTC)
        self.cache_control = ""

    def upload_from_string(self, data: bytes, content_type: str) -> None:
        self.bucket.data[self.name] = data

    def delete(self) -> None:
        from google.api_core.exceptions import NotFound

        if self.name not in self.bucket.data:
            raise NotFound("x")
        del self.bucket.data[self.name]


class _Bucket:
    def __init__(self) -> None:
        self.data: dict[str, bytes] = {}

    def blob(self, name: str) -> _Blob:
        return _Blob(self, name)

    def list_blobs(self) -> list[_Blob]:
        return [_Blob(self, n) for n in [*self.data, "covers/"]]


async def test_firebase_storage_client_roundtrip() -> None:
    bucket = _Bucket()
    client = FirebaseStorageClient("bkt", lambda: bucket)

    url = await client.upload_bytes("covers/a b.webp", b"123", "image/webp")
    files = await client.list_files()
    deleted = await client.delete_files(["covers/a b.webp", "covers/missing.webp"])

    assert url.startswith("https://firebasestorage.googleapis.com/v0/b/bkt/o/covers%2Fa%20b.webp?alt=media&token=")
    assert len(url.split("&token=", 1)[1]) > 0
    assert [f.path for f in files] == ["covers/a b.webp"] and files[0].updated_at is not None
    assert deleted == ["covers/a b.webp"]


def _drive(handler: Any) -> GoogleDriveClient:
    return GoogleDriveClient(token_provider=lambda: "tok", transport=httpx.MockTransport(handler))


async def test_drive_client_paginates_retries_and_maps_errors(monkeypatch: Any) -> None:
    async def no_sleep(_: float) -> None:
        return None

    monkeypatch.setattr("app.modules.admin.integrations.asyncio.sleep", no_sleep)
    calls: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        calls.append(req)
        assert req.headers["authorization"] == "Bearer tok"
        if req.url.path.endswith("/export"):
            return httpx.Response(403, text="exportSizeLimitExceeded")
        if "pageToken" not in req.url.params:
            if len([c for c in calls if "pageToken" not in c.url.params]) == 1:
                return httpx.Response(503)  # transitório -> retry
            return httpx.Response(
                200,
                json={
                    "files": [
                        {"id": "a", "name": "a.pdf", "mimeType": "application/pdf", "size": "9"}
                    ],
                    "nextPageToken": "p2",
                },
            )
        return httpx.Response(200, json={"files": [{"id": "b", "name": "b.pdf", "mimeType": "x"}]})

    client = _drive(handler)
    files = await client.list_folder_files(FOLDER)
    assert [f.file_id for f in files] == ["a", "b"] and files[0].size_bytes == 9
    try:
        await client.export_file("a", "m")
    except DriveExportTooLargeError:
        pass
    else:
        raise AssertionError("esperava DriveExportTooLargeError")
    forbidden = _drive(lambda _r: httpx.Response(403))
    try:
        await forbidden.download_file("a")
    except DriveError as exc:
        assert exc.status == 403


async def test_youtube_client_builds_items_marks_shorts_and_reads_lesson_key() -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        assert req.url.params["key"] == "k"
        path = req.url.path
        if path.endswith("/channels"):
            assert req.url.params["forHandle"] == "@Lamed148"
            return httpx.Response(
                200,
                json={
                    "items": [
                        {"id": "UC1", "contentDetails": {"relatedPlaylists": {"uploads": "UU1"}}}
                    ]
                },
            )
        if path.endswith("/playlistItems"):
            return httpx.Response(
                200,
                json={
                    "items": [
                        {"contentDetails": {"videoId": "v1"}},
                        {"contentDetails": {"videoId": "v2"}},
                    ]
                },
            )
        return httpx.Response(
            200,
            json={
                "items": [
                    {
                        "id": "v1",
                        "snippet": {
                            "title": "Aula 2026-Q2-L03",
                            "publishedAt": "2026-05-10T10:00:00Z",
                        },
                        "contentDetails": {"duration": "PT1H2M3S"},
                    },
                    {
                        "id": "v2",
                        "snippet": {"title": "Corte", "publishedAt": "2026-01-02T00:00:00Z"},
                        "contentDetails": {"duration": "PT45S"},
                    },
                ]
            },
        )

    client = YouTubeApiSyncClient(
        api_key="k", channel="@Lamed148", transport=httpx.MockTransport(handler)
    )

    videos = await client.fetch_videos(historical=False)

    by_id = {v.id: v for v in videos}
    assert by_id["v1"].is_short is False and by_id["v1"].lesson_key == "2026-Q2-L03"
    assert by_id["v1"].quarter_key == "2026-Q2"
    assert by_id["v2"].is_short is True and by_id["v2"].lesson_key is None


async def test_youtube_client_requires_key_and_maps_api_errors() -> None:
    try:
        await YouTubeApiSyncClient(api_key="", channel="@x").fetch_videos(historical=False)
    except YouTubeSyncError as exc:
        assert exc.configured is False
    failing = YouTubeApiSyncClient(
        api_key="k",
        channel="@x",
        transport=httpx.MockTransport(
            lambda _r: httpx.Response(403, content=json.dumps({}).encode())
        ),
    )
    try:
        await failing.fetch_videos(historical=False)
    except YouTubeSyncError as exc:
        assert exc.configured is True


# ── Importação de bases: CSV/JSON + dry-run ───────────────────────────────

CSV = "name,city,state_code\nBase Dry Run Zeta,Campinas,SP\n"


def test_teen_bases_import_dry_run_reports_conflicts_without_writing() -> None:
    ctx = Ctx()

    def post(body: dict[str, Any]) -> dict[str, Any]:
        resp = ctx.client.post("/admin/teen-bases/import", json=body, cookies=ADMIN, headers=HDR)
        assert resp.status_code == 200, resp.text
        return resp.json()

    first = post({"csv_content": CSV, "dry_run": True})
    assert first["dry_run"] is True and first["created_count"] == 1 and first["conflicts"] == []

    again = post({"csv_content": CSV, "dry_run": True})
    assert again["created_count"] == 1  # dry-run não gravou nada

    real = post({"csv_content": CSV})
    assert real["created_count"] == 1 and real["dry_run"] is False

    after = post({"csv_content": CSV, "dry_run": True})
    assert after["updated_count"] == 1 and "já existe" in after["conflicts"][0]


class _ScopeDrive(InMemoryDriveClient):
    async def list_folder_files(self, folder_id: str) -> list[DriveFileMeta]:
        raise DriveError(403, "x", "ACCESS_TOKEN_SCOPE_INSUFFICIENT")


def test_drive_credential_problem_is_not_reported_as_unshared_folder() -> None:
    resp = Ctx(drive=_ScopeDrive()).client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": FOLDER, "lesson_key": "2026-Q4-L12"},
        cookies=EDITOR,
        headers=HDR,
    )

    assert resp.status_code == 502
    assert "drive.readonly" in resp.json()["detail"]


async def test_drive_client_extracts_google_reason() -> None:
    body = {"error": {"details": [{"reason": "ACCESS_TOKEN_SCOPE_INSUFFICIENT"}]}}
    client = _drive(lambda _r: httpx.Response(403, json=body))

    try:
        await client.list_folder_files(FOLDER)
    except DriveError as exc:
        assert exc.reason == "ACCESS_TOKEN_SCOPE_INSUFFICIENT"
    else:
        raise AssertionError("esperava DriveError")


# ── Materiais com arquivo de origem + vídeo da semana ─────────────────────


def test_drive_import_returns_files_with_names_and_week_video_without_creating() -> None:
    store = InMemoryAdminContentStore()
    store.videos["vid1"] = VideoItem(
        id="vid1", title="Aula da Semana", published_at=datetime.now(UTC), lesson_key="2026-Q1-L02"
    )
    ctx = Ctx(store=store, drive=_drive_with_files())

    data = ctx.client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": FOLDER, "lesson_key": "2026-Q1-L02"},
        cookies=EDITOR,
        headers=HDR,
    ).json()

    assert data["video_id"] == "vid1" and data["video_title"] == "Aula da Semana"
    assert {r["file_name"] for r in data["resources"]} == {"Slides.pdf", "mapa.png"}
    assert all(r["title"] and r["url"] and r["type"] for r in data["resources"])
    assert not ctx.store.bundles


def test_saving_bundle_links_synced_video_by_lesson_key_but_keeps_manual_choice() -> None:
    store = InMemoryAdminContentStore()
    store.videos["vid1"] = VideoItem(
        id="vid1", title="Aula", published_at=datetime.now(UTC), lesson_key="2026-Q1-L03"
    )
    ctx = Ctx(store=store)

    auto = ctx.client.post(
        "/admin/bundles",
        json={"title": "B", "lesson_key": "2026-Q1-L03"},
        cookies=EDITOR,
        headers=HDR,
    ).json()
    manual = ctx.client.post(
        "/admin/bundles",
        json={"title": "C", "lesson_key": "2026-Q1-L04", "video_id": "outro"},
        cookies=EDITOR,
        headers=HDR,
    ).json()

    assert auto["video_id"] == "vid1"
    assert manual["video_id"] == "outro"


def test_admin_videos_filter_by_lesson_key_and_get_by_id() -> None:
    store = InMemoryAdminContentStore()
    for vid, key in (("a", "2026-Q1-L01"), ("b", "2026-Q1-L02")):
        store.videos[vid] = VideoItem(
            id=vid,
            title=f"Aula {vid}",
            published_at=datetime.now(UTC),
            lesson_key=key,
            description="Texto da aula",
        )
    ctx = Ctx(store=store)

    only = ctx.client.get("/admin/videos?lesson_key=2026-Q1-L02", cookies=EDITOR).json()
    one = ctx.client.get("/admin/videos/a", cookies=EDITOR)
    missing = ctx.client.get("/admin/videos/zzz", cookies=EDITOR)

    assert [v["id"] for v in only["items"]] == ["b"]
    assert one.json()["description"] == "Texto da aula"
    assert missing.status_code == 404


def test_admin_bundles_list_is_newest_lesson_first_and_keyless_last() -> None:
    ctx = Ctx()
    for key in ("2026-Q3-L12", "2026-Q4-L02", "2026-Q4-L10", None):
        body: dict[str, Any] = {"title": f"B {key}"}
        if key:
            body["lesson_key"] = key
        ctx.client.post("/admin/bundles", json=body, cookies=EDITOR, headers=HDR)

    items = ctx.client.get("/admin/bundles", cookies=EDITOR).json()["items"]

    assert [i["lesson_key"] for i in items] == ["2026-Q4-L10", "2026-Q4-L02", "2026-Q3-L12", None]


# ── Revisão dos bundles: reimportação, validação e vídeo público ──────────


def test_reimport_of_existing_lesson_never_touches_live_files_even_on_failure() -> None:
    store = InMemoryAdminContentStore()
    storage = _FailZipStorage()
    live_cover = "covers/bundles/2026-Q1-L02/mapa.png"
    live_zip = "bundles-zips/2026-Q1-L02.zip"
    storage._files[live_cover] = (b"live", "image/png")
    storage._files[live_zip] = (b"live-zip", "application/zip")
    ctx = Ctx(store=store, storage=storage, drive=_drive_with_files())
    ctx.client.post(
        "/admin/bundles",
        json={"title": "Existente", "lesson_key": "2026-Q1-L02"},
        cookies=EDITOR,
        headers=HDR,
    )

    resp = ctx.client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": FOLDER, "lesson_key": "2026-Q1-L02"},
        cookies=EDITOR,
        headers=HDR,
    )

    assert resp.status_code == 502
    assert storage.get_bytes(live_cover) == b"live"
    assert storage.get_bytes(live_zip) == b"live-zip"


def test_reimport_of_existing_lesson_uses_versioned_paths_on_success() -> None:
    ctx = Ctx(drive=_drive_with_files())
    ctx.client.post(
        "/admin/bundles",
        json={"title": "Existente", "lesson_key": "2026-Q1-L02"},
        cookies=EDITOR,
        headers=HDR,
    )

    data = ctx.client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": FOLDER, "lesson_key": "2026-Q1-L02"},
        cookies=EDITOR,
        headers=HDR,
    ).json()

    assert data["zip_path"].startswith("bundles-zips/2026-Q1-L02-")
    assert ctx.storage.get_bytes(data["zip_path"])


def test_bundle_payload_rejects_bad_lesson_key_and_non_http_links() -> None:
    ctx = Ctx()

    def post(body: dict[str, Any]) -> int:
        return ctx.client.post("/admin/bundles", json=body, cookies=EDITOR, headers=HDR).status_code

    bad_res = {"title": "t", "type": "pdf", "url": "javascript:alert(1)"}
    good_res = {
        "title": "t",
        "type": "pdf",
        "url": "https://drive.google.com/x",
        "file_name": "a.pdf",
    }

    assert post({"title": "x", "lesson_key": "abc"}) == 422
    assert post({"title": "x", "resources": [bad_res]}) == 422
    assert post({"title": "x", "lesson_key": "2026-Q1-L09", "resources": [good_res]}) == 201


def test_public_video_endpoints_do_not_expose_description() -> None:
    from fastapi import FastAPI

    from app.modules.videos.repositories import InMemoryVideoRepository
    from app.modules.videos.router import create_videos_router

    video = VideoItem(
        id="pub1", title="Aula", published_at=datetime.now(UTC), description="texto longo"
    )
    app = FastAPI()
    app.include_router(create_videos_router(repository=InMemoryVideoRepository([video])))
    client = TestClient(app)

    listing = client.get("/videos/").json()["items"][0]
    single = client.get("/videos/pub1").json()

    assert "description" not in listing and "description" not in single


# ── Revisão de artigos e vídeos ───────────────────────────────────────────


def _videos_store(n: int = 30) -> InMemoryAdminContentStore:
    store = InMemoryAdminContentStore()
    base = datetime(2026, 1, 1, tzinfo=UTC)
    for i in range(n):
        vid = f"v{i:02d}"
        store.videos[vid] = VideoItem(id=vid, title=vid, published_at=base + timedelta(days=i))
    return store


def test_admin_videos_are_newest_first_and_paginate_by_cursor() -> None:
    ctx = Ctx(store=_videos_store())

    first = ctx.client.get("/admin/videos?limit=24", cookies=EDITOR).json()
    second = ctx.client.get(
        f"/admin/videos?limit=24&start_after_id={first['next_cursor']}", cookies=EDITOR
    ).json()

    assert first["items"][0]["id"] == "v29" and len(first["items"]) == 24
    assert first["next_cursor"] == first["items"][-1]["id"]
    assert [v["id"] for v in second["items"]] == ["v05", "v04", "v03", "v02", "v01", "v00"]
    assert second["next_cursor"] is None
    seen = {v["id"] for v in first["items"]} | {v["id"] for v in second["items"]}
    assert len(seen) == 30


def test_admin_articles_are_newest_first() -> None:
    ctx = Ctx()
    for title in ("Antigo", "Novo"):
        _article(ctx, title=title, is_active=True)

    items = ctx.client.get("/admin/articles", cookies=EDITOR).json()["items"]

    assert [i["title"] for i in items] == ["Novo", "Antigo"]


def test_blank_titles_are_rejected_and_trimmed() -> None:
    ctx = Ctx()

    def post(path: str, title: str) -> httpx.Response:
        return ctx.client.post(path, json={"title": title}, cookies=EDITOR, headers=HDR)

    assert post("/admin/articles", "   ").status_code == 422
    assert post("/admin/bundles", "   ").status_code == 422
    ok = post("/admin/articles", "  Com espaços  ")
    assert ok.status_code == 201 and ok.json()["title"] == "Com espaços"


def test_article_rejects_bad_slug_cover_and_lesson_key() -> None:
    ctx = Ctx()

    def post(**body: Any) -> int:
        return ctx.client.post(
            "/admin/articles", json={"title": "t", **body}, cookies=EDITOR, headers=HDR
        ).status_code

    assert post(slug="Meu Slug/../x") == 422
    assert post(cover_image="javascript:alert(1)") == 422
    assert post(cover_image="//evil.example/x.png") == 422
    assert post(lesson_key="abc") == 422
    assert post(slug="meu-artigo", cover_image="/assets/a.webp", lesson_key="2026-Q1-L01") == 201


def test_video_lesson_key_must_be_unique_among_lessons_and_sync_keeps_manual_fields() -> None:
    base = datetime(2026, 1, 1, tzinfo=UTC)
    store = InMemoryAdminContentStore()
    store.videos["a"] = VideoItem(id="a", title="A", published_at=base)
    store.videos["b"] = VideoItem(id="b", title="B", published_at=base)
    ctx = Ctx(store=store)

    def patch(vid: str, **body: Any) -> int:
        return ctx.client.patch(
            f"/admin/videos/{vid}", json=body, cookies=EDITOR, headers=HDR
        ).status_code

    assert patch("a", lesson_key="2026-Q1-L01") == 200
    assert patch("b", lesson_key="2026-Q1-L01") == 409
    assert patch("a", title="não editável") == 422  # título vem sempre do YouTube
    assert patch("a", quarter_key="2026-Q2") == 200

    yt = InMemoryYouTubeSyncClient(
        incremental_videos=[VideoItem(id="a", title="A", published_at=base, quarter_key="2026-Q1")]
    )
    synced = Ctx(store=store, youtube=yt)
    synced.client.post("/admin/sync-youtube", json={}, cookies=EDITOR, headers=HDR)
    assert store.videos["a"].quarter_key == "2026-Q2"


def test_patch_video_derives_quarter_key_from_lesson_key() -> None:
    base = datetime(2026, 1, 1, tzinfo=UTC)
    store = InMemoryAdminContentStore()
    store.videos["v1"] = VideoItem(id="v1", title="Aula 11", published_at=base)
    ctx = Ctx(store=store)

    resp = ctx.client.patch(
        "/admin/videos/v1",
        json={"lesson_key": "2026-Q4-L11"},
        cookies=EDITOR,
        headers=HDR,
    )

    assert resp.status_code == 200
    assert resp.json()["lesson_key"] == "2026-Q4-L11"
    assert resp.json()["quarter_key"] == "2026-Q4"
    assert store.videos["v1"].quarter_key == "2026-Q4"


def test_sync_incremental_creates_draft_bundle_for_new_lesson_video() -> None:
    base = datetime(2026, 10, 10, tzinfo=UTC)
    store = InMemoryAdminContentStore()
    yt = InMemoryYouTubeSyncClient(
        incremental_videos=[
            VideoItem(
                id="aula-nova",
                title="Aula Nova | Lição 12",
                published_at=base,
                lesson_key="2026-Q4-L12",
                description="Descrição da aula semanal.",
                is_short=False,
                is_active=True,
            ),
            VideoItem(
                id="short-novo",
                title="Corte rápido",
                published_at=base,
                is_short=True,
                is_active=True,
            ),
        ]
    )
    ctx = Ctx(store=store, youtube=yt)

    resp = ctx.client.post("/admin/sync-youtube", json={}, cookies=EDITOR, headers=HDR)

    assert resp.status_code == 200
    body = resp.json()
    assert body["created_draft_bundles"] == 1
    drafts = list(store.bundles.values())
    assert len(drafts) == 1
    assert drafts[0].video_id == "aula-nova"
    assert drafts[0].lesson_key == "2026-Q4-L12"
    assert drafts[0].year == 2026 and drafts[0].quarter == 4 and drafts[0].week_number == 12
    assert drafts[0].is_active is False

    second = ctx.client.post("/admin/sync-youtube", json={}, cookies=EDITOR, headers=HDR)
    assert second.status_code == 200
    assert second.json()["created_draft_bundles"] == 0
    assert len(store.bundles) == 1


# ── Revisão de abraços ────────────────────────────────────────────────────


def _import(ctx: Ctx, **body: Any) -> httpx.Response:
    return ctx.client.post("/admin/teen-bases/import", json=body, cookies=ADMIN, headers=HDR)


def _bases(ctx: Ctx) -> dict[str, dict[str, Any]]:
    items = ctx.client.get("/admin/teen-bases", cookies=EDITOR).json()["items"]
    return {i["name"]: i for i in items}


def test_reimport_without_hugs_count_keeps_existing_count() -> None:
    ctx = Ctx()
    row = {"name": "Base A", "city": "São Paulo", "state_code": "SP"}
    _import(ctx, items=[{**row, "hugs_count": 500}])

    assert _import(ctx, csv_content="name,city,state_code\nBase A,São Paulo,SP").status_code == 200
    assert _bases(ctx)["Base A"]["hugs_count"] == 500

    _import(ctx, items=[row])  # sem contagem em JSON também preserva
    assert _bases(ctx)["Base A"]["hugs_count"] == 500
    _import(ctx, items=[{**row, "hugs_count": 7}])  # explícita sobrescreve
    assert _bases(ctx)["Base A"]["hugs_count"] == 7


def test_new_base_without_hugs_count_starts_at_one_and_dry_run_shows_change() -> None:
    ctx = Ctx()
    _import(ctx, items=[{"name": "Nova", "city": "Rio", "state_code": "RJ"}])
    assert _bases(ctx)["Nova"]["hugs_count"] == 1

    dry = _import(
        ctx,
        dry_run=True,
        items=[{"name": "Nova", "city": "Rio", "state_code": "RJ", "hugs_count": 9}],
    ).json()
    assert "1 → 9" in dry["conflicts"][0]


def test_import_rejects_blank_names_huge_counts_bad_headers_and_big_csv() -> None:
    ctx = Ctx()
    ok = {"name": "X", "city": "Y", "state_code": "SP"}

    assert _import(ctx, items=[{**ok, "name": "   "}]).status_code == 422
    assert _import(ctx, items=[{**ok, "city": "  "}]).status_code == 422
    assert _import(ctx, items=[{**ok, "hugs_count": 10**12}]).status_code == 422
    bad = _import(ctx, csv_content="name,city,state_code,hug_count\nA,B,SP,3")
    assert bad.status_code == 422 and "hug_count" in bad.json()["detail"]
    assert _import(ctx, csv_content="name,state_code\nA,SP").status_code == 422
    assert _import(ctx, csv_content="name,city\n" + "a,b\n" * 300_000).status_code == 422


def test_increment_rejects_inactive_merged_base() -> None:
    ctx = Ctx()
    _import(ctx, items=[{"name": "A", "city": "X", "state_code": "SP"}])
    _import(ctx, items=[{"name": "B", "city": "Y", "state_code": "RJ"}])
    bases = _bases(ctx)
    ctx.client.post(
        "/admin/teen-bases/merge",
        json={"source_id": bases["B"]["id"], "target_id": bases["A"]["id"]},
        cookies=ADMIN,
        headers=HDR,
    )

    inc = ctx.client.post(
        f"/admin/teen-bases/{bases['B']['id']}/increment",
        json={"delta": 1},
        cookies=EDITOR,
        headers=HDR,
    )

    assert inc.status_code == 409


def test_hug_requests_list_reports_has_more_when_truncated() -> None:
    ctx = Ctx()
    base = datetime(2026, 1, 1, tzinfo=UTC)
    for i in range(3):
        ctx.teen_store.hug_requests[f"r{i}"] = HugRequestRecord(
            id=f"r{i}",
            base_name="B",
            city="C",
            message="oi",
            created_at=base + timedelta(minutes=i),
            expire_at=base + timedelta(days=90),
        )

    assert ctx.client.get("/admin/hug-requests", cookies=EDITOR).status_code == 403

    page = ctx.client.get("/admin/hug-requests?limit=2", cookies=ADMIN).json()

    assert len(page["items"]) == 2 and page["has_more"] is True
    assert ctx.client.get("/admin/hug-requests?limit=5", cookies=ADMIN).json()["has_more"] is False


def test_rebuild_summaries_alias_returns_200() -> None:
    ctx = Ctx()

    resp = ctx.client.post("/admin/cache/rebuild-summaries", cookies=ADMIN, headers=HDR)

    assert resp.status_code == 200
    body = resp.json()
    assert body["rebuilt"] is True
    assert body["summaries"] == ["home_summary", "stats", "abracos_kpis"]
    assert body["updated_at"] is not None
