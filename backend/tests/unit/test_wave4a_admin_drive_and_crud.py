"""Testes unitários Wave 4A: Analytics, Drive Import, Artigos/Bundles CRUD e Vídeos."""

import io
import os
import zipfile
from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.auth import InMemorySessionVerifier, get_session_verifier, hash_uid
from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.modules.admin.repositories import (
    DriveFileMeta,
    InMemoryAdminContentStore,
    InMemoryAnalyticsProvider,
    InMemoryAuditLogRepository,
    InMemoryDriveClient,
    InMemoryStorageClient,
    InMemoryYouTubeSyncClient,
)
from app.modules.admin.router import (
    get_admin_cache,
    get_admin_settings,
    get_admin_store,
    get_analytics_provider,
    get_audit_log_repository,
    get_drive_client,
    get_storage_client,
    get_youtube_sync_client,
)
from app.modules.admin.router import (
    router as admin_router,
)
from app.modules.videos.schemas import VideoItem


def _csrf_headers(csrf_value: str = "csrf-ok") -> dict[str, str]:
    return {"Origin": "https://lamed148.com.br", "X-CSRF-Token": csrf_value}


def _build_app(
    *,
    drive_client: InMemoryDriveClient | None = None,
    storage_client: InMemoryStorageClient | None = None,
    analytics_provider: InMemoryAnalyticsProvider | None = None,
    youtube_client: InMemoryYouTubeSyncClient | None = None,
    store: InMemoryAdminContentStore | None = None,
    audit_repo: InMemoryAuditLogRepository | None = None,
) -> tuple[
    FastAPI,
    InMemorySessionVerifier,
    InMemoryStorageClient,
    InMemoryAdminContentStore,
    InMemoryAuditLogRepository,
]:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("editor-cookie", uid="ed-uid", role="editor")
    verifier.register_cookie("admin-cookie", uid="adm-uid", role="admin")

    resolved_storage = storage_client or InMemoryStorageClient()
    resolved_drive = drive_client or InMemoryDriveClient()
    resolved_analytics = analytics_provider or InMemoryAnalyticsProvider()
    resolved_youtube = youtube_client or InMemoryYouTubeSyncClient()
    resolved_store = store or InMemoryAdminContentStore()
    resolved_audit = audit_repo or InMemoryAuditLogRepository()
    resolved_cache = SingleFlightCache()

    app = FastAPI()
    app.dependency_overrides[get_session_verifier] = lambda: verifier
    app.dependency_overrides[get_admin_settings] = lambda: Settings(
        allowed_origin="https://lamed148.com.br"
    )
    app.dependency_overrides[get_storage_client] = lambda: resolved_storage
    app.dependency_overrides[get_drive_client] = lambda: resolved_drive
    app.dependency_overrides[get_analytics_provider] = lambda: resolved_analytics
    app.dependency_overrides[get_youtube_sync_client] = lambda: resolved_youtube
    app.dependency_overrides[get_admin_store] = lambda: resolved_store
    app.dependency_overrides[get_audit_log_repository] = lambda: resolved_audit
    app.dependency_overrides[get_admin_cache] = lambda: resolved_cache
    app.include_router(admin_router)
    return app, verifier, resolved_storage, resolved_store, resolved_audit


def test_analytics_endpoints_for_editor_and_degraded_fallback_when_ga4_down() -> None:
    app, *_ = _build_app(analytics_provider=InMemoryAnalyticsProvider(available=False))
    client = TestClient(app)

    for suffix in ("overview", "realtime", "status", "top-content", "traffic-sources"):
        resp = client.get(
            f"/admin/analytics/{suffix}",
            cookies={"__session": "editor-cookie"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["degraded"] is True


def test_import_drive_folder_validation_excludes_mp4_enforces_80mb_and_slides() -> None:
    drive = InMemoryDriveClient(
        folders={
            "1AbCdEfGhIjKlMnOpQr": [
                DriveFileMeta(
                    file_id="f-pdf",
                    name="../../traversal/Guia-Estudo.pdf",
                    mime_type="application/pdf",
                    size_bytes=1024,
                    content=b"%PDF-1.4 sample",
                ),
                DriveFileMeta(
                    file_id="f-slides",
                    name="Apresentacao-Aula",
                    mime_type="application/vnd.google-apps.presentation",
                    size_bytes=2048,
                    export_bytes=b"PPTX-EXPORTED-BYTES",
                    web_view_link="https://drive.google.com/file/d/f-slides/view",
                ),
                DriveFileMeta(
                    file_id="f-mp4",
                    name="video-aula.mp4",
                    mime_type="video/mp4",
                    size_bytes=5_000_000,
                    content=b"FAKE-MP4-DATA",
                    web_view_link="https://drive.google.com/file/d/f-mp4/view",
                ),
                DriveFileMeta(
                    file_id="f-mov",
                    name="chamada.mov",
                    mime_type="video/quicktime",
                    size_bytes=3_000_000,
                    content=b"FAKE-MOV-DATA",
                    web_view_link="https://drive.google.com/file/d/f-mov/view",
                ),
            ],
            "hugeFolder1234567890": [
                DriveFileMeta(
                    file_id="f-huge",
                    name="enorme.pdf",
                    mime_type="application/pdf",
                    size_bytes=81 * 1024 * 1024,
                    content=b"x",
                )
            ],
        }
    )
    app, _, storage, _, audit_repo = _build_app(drive_client=drive)
    client = TestClient(app)

    # 1. Regex injection em folder_id -> 422 RFC 9457
    bad_folder = client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": "../etc/passwd", "lesson_key": "2026-Q4-L10"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert bad_folder.status_code == 422
    assert bad_folder.headers["content-type"].startswith("application/problem+json")

    # 2. lesson_key inválido -> 422 RFC 9457
    bad_lesson = client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": "1AbCdEfGhIjKlMnOpQr", "lesson_key": "2026-Q9-L10"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert bad_lesson.status_code == 422
    assert bad_lesson.headers["content-type"].startswith("application/problem+json")

    # 3. > 80 MB -> 413 RFC 9457
    too_large = client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": "hugeFolder1234567890", "lesson_key": "2026-Q4-L10"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert too_large.status_code == 413
    assert too_large.headers["content-type"].startswith("application/problem+json")

    # 4. Import válido: basename seguro, Slides exportado, .mp4/.mov fora do ZIP
    ok = client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": "1AbCdEfGhIjKlMnOpQr", "lesson_key": "2026-Q4-L10"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert ok.status_code == 200
    payload = ok.json()
    assert payload["status"] == "draft"
    assert payload["lesson_key"] == "2026-Q4-L10"
    assert payload["zip_path"] == "bundles-zips/2026-Q4-L10.zip"
    assert "video-aula.mp4" not in str(payload["zip_entries"])
    assert len(payload["related_video_urls"]) == 2

    zip_bytes = storage.get_bytes("bundles-zips/2026-Q4-L10.zip")
    assert zip_bytes is not None
    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        names = zf.namelist()
        assert "Guia-Estudo.pdf" in names
        assert all(".." not in n for n in names)
        assert any(n.startswith("Apresentacao-Aula") for n in names)
        assert not any(n.endswith((".mp4", ".mov")) for n in names)

    assert any(log.action == "import_drive_folder" for log in audit_repo.items)


def test_import_drive_folder_cleans_temp_file_even_on_storage_error(monkeypatch) -> None:
    drive = InMemoryDriveClient(
        folders={
            "1AbCdEfGhIjKlMnOpQr": [
                DriveFileMeta(
                    file_id="f-pdf",
                    name="Guia.pdf",
                    mime_type="application/pdf",
                    size_bytes=128,
                    content=b"%PDF-1.4 ok",
                )
            ]
        }
    )

    class FailingStorage(InMemoryStorageClient):
        async def upload_bytes(self, path: str, data: bytes, content_type: str) -> str:
            raise RuntimeError("storage outage")

    unlinked_paths: list[str] = []
    real_unlink = os.unlink

    def spy_unlink(path: str) -> None:
        unlinked_paths.append(str(path))
        real_unlink(path)

    monkeypatch.setattr(os, "unlink", spy_unlink)
    app, *_ = _build_app(drive_client=drive, storage_client=FailingStorage())
    client = TestClient(app)

    resp = client.post(
        "/admin/bundles/import-drive-folder",
        json={"folder_id": "1AbCdEfGhIjKlMnOpQr", "lesson_key": "2026-Q4-L11"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert resp.status_code == 502
    assert len(unlinked_paths) == 1
    assert not os.path.exists(unlinked_paths[0])


def test_articles_and_bundles_crud_sanitizes_nh3_enforces_rbac_and_logs_without_pii() -> None:
    app, _, _, store, audit_repo = _build_app()
    client = TestClient(app)

    # Editor cria artigo com HTML malicioso -> sanitizado com nh3
    create_art = client.post(
        "/admin/articles",
        json={
            "title": "Salmo 119",
            "summary": "Estudo da letra Lamed",
            "content": (
                '<p>Texto seguro</p><script>alert(1)</script>'
                '<a href="javascript:xss()">x</a>'
            ),
            "pillar": "exegese",
            "is_active": False,
        },
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert create_art.status_code == 201
    art_id = create_art.json()["id"]
    assert "<script" not in create_art.json()["content"]
    assert "javascript:" not in create_art.json()["content"]
    assert "<p>Texto seguro</p>" in create_art.json()["content"]

    # Editor edita artigo
    update_art = client.put(
        f"/admin/articles/{art_id}",
        json={"title": "Salmo 119:105", "content": "<h2>Luz</h2><img src=x onerror=alert(1)>"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert update_art.status_code == 200
    assert update_art.json()["title"] == "Salmo 119:105"
    assert "onerror" not in update_art.json()["content"]

    # Editor NÃO pode deletar artigo -> 403; Admin pode -> 200
    del_editor = client.delete(
        f"/admin/articles/{art_id}",
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert del_editor.status_code == 403

    del_admin = client.delete(
        f"/admin/articles/{art_id}",
        cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert del_admin.status_code == 200
    assert store.articles.get(art_id) is None

    # Bundles CRUD
    create_bnd = client.post(
        "/admin/bundles",
        json={
            "title": "Lição 01",
            "lesson_key": "2026-Q4-L01",
            "article_content": "<p>Resumo</p><script>bad()</script>",
        },
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert create_bnd.status_code == 201
    bnd_id = create_bnd.json()["id"]
    assert "<script" not in create_bnd.json()["article_content"]

    assert (
        client.put(
            f"/admin/bundles/{bnd_id}",
            json={"title": "Lição 01 Revisada"},
            cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
            headers=_csrf_headers(),
        ).status_code
        == 200
    )
    assert (
        client.delete(
            f"/admin/bundles/{bnd_id}",
            cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
            headers=_csrf_headers(),
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/admin/bundles/{bnd_id}",
            cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
            headers=_csrf_headers(),
        ).status_code
        == 200
    )

    # Audit logs existem e não vazam UID cru nem PII
    assert len(audit_repo.items) >= 6
    for entry in audit_repo.items:
        assert entry.actor_uid_hash in {hash_uid("ed-uid"), hash_uid("adm-uid")}
        serialized = entry.model_dump_json()
        assert "ed-uid" not in serialized
        assert "adm-uid" not in serialized


def test_youtube_sync_and_video_patch_rbac_and_chunking() -> None:
    videos_batch = [
        VideoItem(
            id=f"vid-{i:04d}",
            title=f"Vídeo {i}",
            is_short=(i % 5 == 0),
            is_active=True,
            published_at=datetime(2026, 10, 1, 12, 0, tzinfo=UTC),
            quarter_key="2026-Q4",
        )
        for i in range(450)
    ]
    yt = InMemoryYouTubeSyncClient(
        incremental_videos=videos_batch[:3],
        historical_videos=videos_batch,
    )
    app, _, _, store, _ = _build_app(youtube_client=yt)
    client = TestClient(app)

    # Editor pode rodar sync incremental
    inc = client.post(
        "/admin/sync-youtube",
        json={"mode": "incremental"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert inc.status_code == 200
    assert inc.json()["synced_count"] == 3

    # Editor NÃO pode rodar import histórico -> 403
    hist_ed = client.post(
        "/admin/sync-youtube",
        json={"mode": "historical"},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert hist_ed.status_code == 403

    # Admin roda import histórico em chunks <= 400 ops/batch
    hist_adm = client.post(
        "/admin/sync-youtube",
        json={"mode": "historical"},
        cookies={"__session": "admin-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert hist_adm.status_code == 200
    assert hist_adm.json()["synced_count"] == 450
    assert hist_adm.json()["batches"] == 2
    assert max(store.recorded_batch_sizes) <= 400

    # Editor vincula lesson_key em vídeo
    patch = client.patch(
        "/admin/videos/vid-0001",
        json={"lesson_key": "2026-Q4-L01", "is_active": True},
        cookies={"__session": "editor-cookie", "csrf_token": "csrf-ok"},
        headers=_csrf_headers(),
    )
    assert patch.status_code == 200
    assert patch.json()["lesson_key"] == "2026-Q4-L01"
