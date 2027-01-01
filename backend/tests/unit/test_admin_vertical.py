"""Testes unitários TDD (Task 4): Admin multi-vertical, Storage namespace, sync_youtube e meta/*."""

from __future__ import annotations

import io
import json
import zipfile
from datetime import UTC, datetime

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.auth import InMemorySessionVerifier, get_session_verifier
from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.modules.admin.firestore_store import FirestoreAdminContentStore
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
from app.modules.admin.router import router as admin_router
from app.modules.admin.schemas import (
    AdminArticleCreate,
    AdminArticleUpdate,
    AdminBundleCreate,
    AdminBundleUpdate,
    AdminVideoPatch,
    DriveImportRequest,
    DriveImportResponse,
)
from app.modules.articles.schemas import ArticleRecord
from app.modules.bundles.schemas import BundleRecord
from app.modules.videos.schemas import VideoItem
from tests.unit.fake_firestore import FakeFirestore

_FOLDER = "1AbCdEfGhIjKlMnOpQr"
_EDITOR_COOKIES = {"__session": "editor-cookie", "csrf_token": "csrf-ok"}
_ADMIN_COOKIES = {"__session": "admin-cookie", "csrf_token": "csrf-ok"}
_CSRF_HEADERS = {"Origin": "https://lamed148.com.br", "X-CSRF-Token": "csrf-ok"}


def _build_app(
    *,
    drive_client: InMemoryDriveClient | None = None,
    storage_client: InMemoryStorageClient | None = None,
    youtube_client: InMemoryYouTubeSyncClient | None = None,
    store: InMemoryAdminContentStore | None = None,
) -> tuple[FastAPI, InMemoryStorageClient, InMemoryAdminContentStore]:
    verifier = InMemorySessionVerifier()
    verifier.register_cookie("editor-cookie", uid="ed-uid", role="editor")
    verifier.register_cookie("admin-cookie", uid="adm-uid", role="admin")

    resolved_storage = storage_client or InMemoryStorageClient()
    resolved_drive = drive_client or InMemoryDriveClient()
    resolved_youtube = youtube_client or InMemoryYouTubeSyncClient()
    resolved_store = store or InMemoryAdminContentStore()

    app = FastAPI()
    app.dependency_overrides[get_session_verifier] = lambda: verifier
    app.dependency_overrides[get_admin_settings] = lambda: Settings(
        allowed_origin="https://lamed148.com.br"
    )
    app.dependency_overrides[get_storage_client] = lambda: resolved_storage
    app.dependency_overrides[get_drive_client] = lambda: resolved_drive
    app.dependency_overrides[get_analytics_provider] = InMemoryAnalyticsProvider
    app.dependency_overrides[get_youtube_sync_client] = lambda: resolved_youtube
    app.dependency_overrides[get_admin_store] = lambda: resolved_store
    app.dependency_overrides[get_audit_log_repository] = InMemoryAuditLogRepository
    app.dependency_overrides[get_admin_cache] = SingleFlightCache
    app.include_router(admin_router)
    return app, resolved_storage, resolved_store


def _make_video(
    vid: str,
    *,
    vertical: str = "adolescentes",
    lesson_key: str | None = None,
    quarter_key: str | None = "2027-Q1",
    is_short: bool = False,
    is_active: bool = True,
) -> VideoItem:
    return VideoItem(
        id=vid,
        title=f"Vídeo {vid}",
        is_short=is_short,
        is_active=is_active,
        published_at=datetime(2027, 1, 2, tzinfo=UTC),
        quarter_key=quarter_key,
        lesson_key=lesson_key,
        vertical=vertical,  # type: ignore[arg-type]
    )


def test_admin_schemas_vertical_defaults_validation_and_extra_forbid() -> None:
    req = DriveImportRequest(folder_id=_FOLDER, lesson_key="2027-Q1-L01")
    assert req.vertical == "adolescentes"
    assert (
        DriveImportRequest(
            folder_id=_FOLDER, lesson_key="2027-Q1-L01", vertical="exploradores"
        ).vertical
        == "exploradores"
    )

    art_create = AdminArticleCreate(title="Estudo 1")
    assert art_create.vertical == "adolescentes"
    assert AdminArticleCreate(title="Estudo 2", vertical="exploradores").vertical == "exploradores"

    bnd_create = AdminBundleCreate(title="Pacote 1")
    assert bnd_create.vertical == "adolescentes"
    assert AdminBundleCreate(title="Pacote 2", vertical="exploradores").vertical == "exploradores"

    assert AdminArticleUpdate().vertical is None
    assert AdminArticleUpdate(vertical="exploradores").vertical == "exploradores"
    assert AdminBundleUpdate().vertical is None
    assert AdminBundleUpdate(vertical="exploradores").vertical == "exploradores"
    assert AdminVideoPatch().vertical is None
    assert AdminVideoPatch(vertical="exploradores").vertical == "exploradores"

    resp_dto = DriveImportResponse(
        lesson_key="2027-Q1-L01",
        year=2027,
        quarter=1,
        week_number=1,
        zip_path="bundles-zips/2027-Q1-L01.zip",
        zip_url="https://storage.example/z.zip",
        zip_size_bytes=10,
    )
    assert resp_dto.vertical == "adolescentes"

    for bad_cls, kwargs in (
        (
            DriveImportRequest,
            {"folder_id": _FOLDER, "lesson_key": "2027-Q1-L01", "vertical": "kids"},
        ),
        (AdminArticleCreate, {"title": "A", "vertical": "kids"}),
        (AdminArticleUpdate, {"vertical": "kids"}),
        (AdminBundleCreate, {"title": "B", "vertical": "kids"}),
        (AdminBundleUpdate, {"vertical": "kids"}),
        (AdminVideoPatch, {"vertical": "kids"}),
        (AdminArticleCreate, {"title": "A", "unexpected": True}),
        (AdminBundleCreate, {"title": "B", "unexpected": True}),
        (AdminVideoPatch, {"unexpected": True}),
    ):
        with pytest.raises(ValidationError):
            bad_cls(**kwargs)  # type: ignore[arg-type]


def test_admin_router_list_filters_and_rejects_invalid_vertical() -> None:
    store = InMemoryAdminContentStore(
        articles=[
            ArticleRecord(id="a-ad", title="Art Teen", vertical="adolescentes"),  # type: ignore[arg-type]
            ArticleRecord(id="a-ex", title="Art Expl", vertical="exploradores"),  # type: ignore[arg-type]
        ],
        bundles=[
            BundleRecord(id="b-ad", title="Bnd Teen", vertical="adolescentes"),  # type: ignore[arg-type]
            BundleRecord(id="b-ex", title="Bnd Expl", vertical="exploradores"),  # type: ignore[arg-type]
        ],
        videos=[
            _make_video("v-ad", vertical="adolescentes", quarter_key="2026-Q4"),
            _make_video("v-ex", vertical="exploradores", quarter_key="2027-Q1"),
        ],
    )
    app, _, _ = _build_app(store=store)
    client = TestClient(app)

    for path in ("/admin/articles", "/admin/bundles", "/admin/videos"):
        all_resp = client.get(path, cookies=_EDITOR_COOKIES)
        assert all_resp.status_code == 200
        assert all_resp.json()["total"] == 2

        ex_resp = client.get(f"{path}?vertical=exploradores", cookies=_EDITOR_COOKIES)
        assert ex_resp.status_code == 200
        ex_data = ex_resp.json()
        assert ex_data["total"] == 1
        assert ex_data["items"][0]["id"].endswith("-ex")
        assert ex_data["items"][0]["vertical"] == "exploradores"

        ad_resp = client.get(f"{path}?vertical=adolescentes", cookies=_EDITOR_COOKIES)
        assert ad_resp.status_code == 200
        ad_data = ad_resp.json()
        assert ad_data["total"] == 1
        assert ad_data["items"][0]["id"].endswith("-ad")

        bad_resp = client.get(f"{path}?vertical=invalido", cookies=_EDITOR_COOKIES)
        assert bad_resp.status_code == 422
        assert bad_resp.headers["content-type"].startswith("application/problem+json")

    vids_ex = client.get("/admin/videos?vertical=exploradores", cookies=_EDITOR_COOKIES).json()
    assert vids_ex["available_quarters"] == ["2027-Q1"]


def test_articles_slug_remains_globally_unique_across_verticals() -> None:
    app, _, _ = _build_app()
    client = TestClient(app)

    r1 = client.post(
        "/admin/articles",
        json={"title": "Artigo Teen", "slug": "graca-que-salva", "vertical": "adolescentes"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert r1.status_code == 201
    assert r1.json()["vertical"] == "adolescentes"

    r_conflict = client.post(
        "/admin/articles",
        json={"title": "Artigo Expl", "slug": "graca-que-salva", "vertical": "exploradores"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert r_conflict.status_code == 409

    r2 = client.post(
        "/admin/articles",
        json={"title": "Artigo Expl 2", "slug": "mapa-da-graca", "vertical": "exploradores"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert r2.status_code == 201
    assert r2.json()["vertical"] == "exploradores"

    r_update_conflict = client.put(
        f"/admin/articles/{r2.json()['id']}",
        json={"slug": "graca-que-salva"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert r_update_conflict.status_code == 409


def test_bundles_lesson_key_uniqueness_scoped_by_vertical_including_vertical_change() -> None:
    app, _, _ = _build_app()
    client = TestClient(app)

    b_ad = client.post(
        "/admin/bundles",
        json={"title": "L01 Teen", "lesson_key": "2027-Q1-L01", "vertical": "adolescentes"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert b_ad.status_code == 201
    assert b_ad.json()["vertical"] == "adolescentes"

    # Mesma lesson_key em vertical distinta é permitida
    b_ex = client.post(
        "/admin/bundles",
        json={"title": "L01 Expl", "lesson_key": "2027-Q1-L01", "vertical": "exploradores"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert b_ex.status_code == 201
    assert b_ex.json()["vertical"] == "exploradores"

    # Duplicada na mesma vertical -> 409
    b_ex_dup = client.post(
        "/admin/bundles",
        json={"title": "L01 Expl Dup", "lesson_key": "2027-Q1-L01", "vertical": "exploradores"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert b_ex_dup.status_code == 409

    # Mudar vertical de b_ex para adolescentes SEM reenviar lesson_key deve detectar conflito -> 409
    b_move_conflict = client.put(
        f"/admin/bundles/{b_ex.json()['id']}",
        json={"vertical": "adolescentes"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert b_move_conflict.status_code == 409

    # Mudar outro bundle (sem conflito de lesson_key) de vertical -> 200
    b_ex2 = client.post(
        "/admin/bundles",
        json={"title": "L02 Expl", "lesson_key": "2027-Q1-L02", "vertical": "exploradores"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert b_ex2.status_code == 201
    b_move_ok = client.put(
        f"/admin/bundles/{b_ex2.json()['id']}",
        json={"vertical": "adolescentes"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert b_move_ok.status_code == 200
    assert b_move_ok.json()["vertical"] == "adolescentes"
    assert b_move_ok.json()["lesson_key"] == "2027-Q1-L02"


def test_patch_video_lesson_key_uniqueness_scoped_by_vertical_including_vertical_change() -> None:
    store = InMemoryAdminContentStore(
        videos=[
            _make_video("vid-ad", vertical="adolescentes"),
            _make_video("vid-ex1", vertical="exploradores"),
            _make_video("vid-ex2", vertical="exploradores"),
            _make_video("short-1", vertical="adolescentes", is_short=True),
        ]
    )
    app, _, _ = _build_app(store=store)
    client = TestClient(app)

    p_ad = client.patch(
        "/admin/videos/vid-ad",
        json={"lesson_key": "2027-Q1-L01"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert p_ad.status_code == 200

    # Mesma lesson_key em exploradores -> 200
    p_ex1 = client.patch(
        "/admin/videos/vid-ex1",
        json={"lesson_key": "2027-Q1-L01"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert p_ex1.status_code == 200
    assert p_ex1.json()["vertical"] == "exploradores"

    # Mesma lesson_key em outro vídeo de exploradores -> 409
    p_ex2_dup = client.patch(
        "/admin/videos/vid-ex2",
        json={"lesson_key": "2027-Q1-L01"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert p_ex2_dup.status_code == 409

    # Mudar vertical de vid-ex1 para adolescentes sem reenviar lesson_key -> 409
    p_move_conflict = client.patch(
        "/admin/videos/vid-ex1",
        json={"vertical": "adolescentes"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert p_move_conflict.status_code == 409

    # Mudar vertical + lesson_key livre simultaneamente -> 200
    p_move_ok = client.patch(
        "/admin/videos/vid-ex2",
        json={"vertical": "adolescentes", "lesson_key": "2027-Q1-L03"},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert p_move_ok.status_code == 200
    assert p_move_ok.json()["vertical"] == "adolescentes"
    assert p_move_ok.json()["lesson_key"] == "2027-Q1-L03"


def test_drive_import_isolates_storage_namespace_and_links_only_same_vertical() -> None:
    drive = InMemoryDriveClient(
        folders={
            _FOLDER: [
                DriveFileMeta(
                    file_id="f-pdf",
                    name="Guia.pdf",
                    mime_type="application/pdf",
                    size_bytes=128,
                    content=b"%PDF-1.4 sample",
                ),
                DriveFileMeta(
                    file_id="f-img",
                    name="mapa.png",
                    mime_type="image/png",
                    size_bytes=64,
                    content=b"\x89PNG\r\n\x1a\n",
                ),
            ]
        }
    )
    store = InMemoryAdminContentStore(
        videos=[
            _make_video("vid-ad-l01", vertical="adolescentes", lesson_key="2027-Q1-L01"),
            _make_video("vid-ex-l01", vertical="exploradores", lesson_key="2027-Q1-L01"),
        ]
    )
    app, storage, _ = _build_app(drive_client=drive, store=store)
    client = TestClient(app)

    # 1. Importa Adolescentes com create_draft=True
    ad_resp = client.post(
        "/admin/bundles/import-drive-folder",
        json={
            "folder_id": _FOLDER,
            "lesson_key": "2027-Q1-L01",
            "create_draft": True,
            "vertical": "adolescentes",
        },
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert ad_resp.status_code == 200
    ad_data = ad_resp.json()
    assert ad_data["vertical"] == "adolescentes"
    assert ad_data["zip_path"] == "bundles-zips/2027-Q1-L01.zip"
    assert ad_data["video_id"] == "vid-ad-l01"
    assert storage.get_bytes("covers/bundles/2027-Q1-L01/mapa.png") is not None

    # 2. Importa Exploradores com a MESMA lesson_key -> permitido, namespace isolado, sem stamp
    ex_resp = client.post(
        "/admin/bundles/import-drive-folder",
        json={
            "folder_id": _FOLDER,
            "lesson_key": "2027-Q1-L01",
            "create_draft": True,
            "vertical": "exploradores",
        },
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert ex_resp.status_code == 200
    ex_data = ex_resp.json()
    assert ex_data["vertical"] == "exploradores"
    assert ex_data["zip_path"] == "bundles-zips/exploradores-2027-Q1-L01.zip"
    assert ex_data["video_id"] == "vid-ex-l01"
    assert ex_data["thumbnail_url"].endswith("covers/bundles/exploradores/2027-Q1-L01/mapa.png")
    assert storage.get_bytes("covers/bundles/exploradores/2027-Q1-L01/mapa.png") is not None
    # Arquivo original de adolescentes preservado
    assert storage.get_bytes("bundles-zips/2027-Q1-L01.zip") is not None
    ex_zip = storage.get_bytes("bundles-zips/exploradores-2027-Q1-L01.zip") or b""
    with zipfile.ZipFile(io.BytesIO(ex_zip)) as zf:
        assert "Guia.pdf" in zf.namelist()

    created_bundle = store.bundles[ex_data["bundle_id"]]
    assert created_bundle.vertical == "exploradores"
    assert created_bundle.video_id == "vid-ex-l01"

    # 3. Novo import create_draft=True em exploradores na mesma lesson_key -> 409
    ex_dup = client.post(
        "/admin/bundles/import-drive-folder",
        json={
            "folder_id": _FOLDER,
            "lesson_key": "2027-Q1-L01",
            "create_draft": True,
            "vertical": "exploradores",
        },
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert ex_dup.status_code == 409

    # 4. Reimport sem create_draft com bundle exploradores existente -> path versionado exploradores
    ex_reimport = client.post(
        "/admin/bundles/import-drive-folder",
        json={
            "folder_id": _FOLDER,
            "lesson_key": "2027-Q1-L01",
            "create_draft": False,
            "vertical": "exploradores",
        },
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert ex_reimport.status_code == 200
    assert ex_reimport.json()["zip_path"].startswith("bundles-zips/exploradores-2027-Q1-L01-")
    assert "/covers/bundles/exploradores/2027-Q1-L01/" in ex_reimport.json()["thumbnail_url"]


def test_sync_youtube_preserves_vertical_links_and_creates_draft_with_vertical() -> None:
    store = InMemoryAdminContentStore(
        videos=[
            _make_video(
                "vid-ex-known",
                vertical="exploradores",
                lesson_key="2027-Q1-L01",
                is_active=False,
            ),
        ],
        bundles=[
            # Bundle adolescentes já existe para 2027-Q1-L01 e NÃO tem vídeo ainda
            BundleRecord(
                id="bnd-ad-l01",
                title="Pacote Teen L01",
                lesson_key="2027-Q1-L01",
                vertical="adolescentes",  # type: ignore[arg-type]
                is_active=True,
            ),
            # Bundle exploradores sem vídeo para 2027-Q1-L02
            BundleRecord(
                id="bnd-ex-l02",
                title="Pacote Expl L02",
                lesson_key="2027-Q1-L02",
                vertical="exploradores",  # type: ignore[arg-type]
                is_active=True,
            ),
        ],
    )
    yt = InMemoryYouTubeSyncClient(
        incremental_videos=[
            # YouTube retorna vid-ex-known sem lesson_key -> sync deve preservar exploradores
            _make_video("vid-ex-known", vertical="adolescentes", lesson_key=None, is_active=True),
            # Vídeo exploradores novo (2027-Q1-L02) deve vincular bnd-ex-l02
            _make_video(
                "vid-ex-l02", vertical="exploradores", lesson_key="2027-Q1-L02", is_active=True
            ),
            # Vídeo exploradores novo (2027-Q1-L03) sem bundle -> cria rascunho em exploradores
            _make_video(
                "vid-ex-l03", vertical="exploradores", lesson_key="2027-Q1-L03", is_active=True
            ),
        ]
    )
    app, _, _ = _build_app(store=store, youtube_client=yt)
    client = TestClient(app)

    resp = client.post(
        "/admin/sync-youtube",
        json={"mode": "incremental"},
        cookies=_ADMIN_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["linked_bundles"] == 1
    assert data["created_draft_bundles"] == 1

    # Preserva vertical, lesson_key e is_active do vídeo conhecido
    known = store.videos["vid-ex-known"]
    assert known.vertical == "exploradores"
    assert known.lesson_key == "2027-Q1-L01"
    assert known.is_active is False

    # Não vinculou vídeo exploradores no bundle adolescentes
    assert store.bundles["bnd-ad-l01"].video_id is None
    # Vinculou vídeo exploradores no bundle exploradores
    assert store.bundles["bnd-ex-l02"].video_id == "vid-ex-l02"

    # Rascunho criado para vid-ex-l03 herda vertical="exploradores"
    drafts = [b for b in store.bundles.values() if b.video_id == "vid-ex-l03"]
    assert len(drafts) == 1
    assert drafts[0].vertical == "exploradores"
    assert drafts[0].lesson_key == "2027-Q1-L03"


async def test_recalculate_all_meta_segregates_verticals_in_memory_and_firestore() -> None:
    now = datetime(2027, 1, 10, 12, 0, tzinfo=UTC)
    articles = [
        ArticleRecord(
            id="art-ad",
            title="Artigo Teen",
            vertical="adolescentes",  # type: ignore[arg-type]
            is_active=True,
            published_at=now,
        ),
        ArticleRecord(
            id="art-ex",
            title="Artigo Exploradores",
            vertical="exploradores",  # type: ignore[arg-type]
            is_active=True,
            published_at=now,
        ),
    ]
    bundles = [
        BundleRecord(
            id="bnd-ad",
            title="Pacote Teen",
            year=2027,
            quarter=1,
            week_number=1,
            vertical="adolescentes",  # type: ignore[arg-type]
            is_active=True,
        ),
        BundleRecord(
            id="bnd-ex",
            title="Pacote Exploradores",
            year=2027,
            quarter=1,
            week_number=2,
            vertical="exploradores",  # type: ignore[arg-type]
            is_active=True,
        ),
    ]
    videos = [
        _make_video("vid-ad", vertical="adolescentes"),
        _make_video("vid-ex", vertical="exploradores"),
        _make_video("sht-ex", vertical="exploradores", is_short=True),
    ]

    # 1. InMemoryAdminContentStore
    mem_store = InMemoryAdminContentStore(articles=articles, bundles=bundles, videos=videos)
    summary, stats, _ = await mem_store.recalculate_all_meta(now)

    assert summary.latest_bundle is not None and summary.latest_bundle.id == "bnd-ad"
    assert [a.id for a in summary.latest_articles] == ["art-ad"]
    assert [v.id for v in summary.latest_videos] == ["vid-ad"]
    assert stats.total_articles == 1
    assert stats.total_bundles == 1
    assert stats.total_videos == 1
    assert stats.total_shorts == 0

    ex_summary = mem_store.home_summary_meta_by_vertical["exploradores"]
    ex_stats = mem_store.home_stats_by_vertical["exploradores"]
    assert ex_summary.latest_bundle is not None and ex_summary.latest_bundle.id == "bnd-ex"
    assert [a.id for a in ex_summary.latest_articles] == ["art-ex"]
    assert {v.id for v in ex_summary.latest_videos} == {"vid-ex", "sht-ex"}
    assert ex_stats.total_articles == 1
    assert ex_stats.total_bundles == 1
    assert ex_stats.total_videos == 1
    assert ex_stats.total_shorts == 1

    # 2. FirestoreAdminContentStore
    fake_db = FakeFirestore()
    fs_store = FirestoreAdminContentStore(client_factory=lambda: fake_db)
    for art in articles:
        await fs_store.create_article(art)
    for bnd in bundles:
        await fs_store.create_bundle(bnd)
    await fs_store.upsert_videos_chunk(videos)

    fs_summary, fs_stats, _ = await fs_store.recalculate_all_meta(now)
    assert fs_summary.latest_bundle is not None and fs_summary.latest_bundle.id == "bnd-ad"
    assert fs_stats.total_articles == 1

    meta_docs = fake_db._collections["meta"]
    assert "home_summary" in meta_docs
    assert "stats" in meta_docs
    assert "home_summary_adolescentes" in meta_docs
    assert "stats_adolescentes" in meta_docs
    assert "home_summary_exploradores" in meta_docs
    assert "stats_exploradores" in meta_docs

    assert meta_docs["home_summary"] == meta_docs["home_summary_adolescentes"]
    assert meta_docs["stats"] == meta_docs["stats_adolescentes"]
    assert meta_docs["home_summary_exploradores"]["latest_bundle"]["id"] == "bnd-ex"
    assert meta_docs["stats_exploradores"]["total_shorts"] == 1
    assert meta_docs["stats"]["total_shorts"] == 0
    assert fake_db.batch_sizes[-1] == 8


def test_update_rejects_explicit_null_vertical_with_422_rfc9457() -> None:
    store = InMemoryAdminContentStore(
        articles=[
            ArticleRecord(id="art-1", title="Art", slug="art-1", vertical="exploradores")  # type: ignore[arg-type]
        ],
        bundles=[
            BundleRecord(
                id="bnd-1",
                title="Bnd",
                lesson_key="2027-Q1-L01",
                vertical="exploradores",  # type: ignore[arg-type]
            )
        ],
        videos=[_make_video("vid-1", vertical="exploradores", lesson_key="2027-Q1-L01")],
    )
    app, _, _ = _build_app(store=store)
    client = TestClient(app)

    for method, path in (
        ("put", "/admin/articles/art-1"),
        ("put", "/admin/bundles/bnd-1"),
        ("patch", "/admin/videos/vid-1"),
    ):
        resp = getattr(client, method)(
            path,
            json={"vertical": None},
            cookies=_EDITOR_COOKIES,
            headers=_CSRF_HEADERS,
        )
        assert resp.status_code == 422, f"{method.upper()} {path} -> {resp.status_code} {resp.text}"

    assert store.articles["art-1"].vertical == "exploradores"
    assert store.bundles["bnd-1"].vertical == "exploradores"
    assert store.videos["vid-1"].vertical == "exploradores"


async def test_ga4_public_only_filter_excludes_admin_and_exploradores() -> None:
    from app.modules.admin.integrations import Ga4AnalyticsProvider

    captured_payloads: list[dict[str, object]] = []

    def _handler(request: httpx.Request) -> httpx.Response:
        captured_payloads.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(
            200,
            json={"rows": [{"metricValues": [{"value": "10"}, {"value": "25"}]}]},
        )

    provider = Ga4AnalyticsProvider(
        "123456",
        token_provider=lambda: "fake-token",
        transport=httpx.MockTransport(_handler),
    )
    await provider.get_overview()

    assert len(captured_payloads) == 1
    dim_filter = captured_payloads[0]["dimensionFilter"]
    assert isinstance(dim_filter, dict)
    expressions = dim_filter["notExpression"]["orGroup"]["expressions"]  # type: ignore[index]
    excluded_prefixes = {
        expr["filter"]["stringFilter"]["value"]
        for expr in expressions
        if expr["filter"]["fieldName"] == "pagePath"
        and expr["filter"]["stringFilter"]["matchType"] == "BEGINS_WITH"
    }
    assert excluded_prefixes == {"/admin", "/exploradores"}


async def test_youtube_channel_exploradores_default_and_multi_channel_sync() -> None:
    import httpx

    from app.core.config import Settings
    from app.modules.admin.integrations import (
        MultiChannelYouTubeSyncClient,
        YouTubeApiSyncClient,
    )
    from app.modules.admin.repositories import YouTubeSyncError

    assert Settings().youtube_channel_exploradores == "UCphTth3I6CuchoKcXHSkUNA"

    def _yt_transport(channel_id: str, video_id: str, title: str) -> httpx.MockTransport:
        def _handler(request: httpx.Request) -> httpx.Response:
            path = request.url.path
            if path.endswith("/channels"):
                return httpx.Response(
                    200,
                    json={
                        "items": [
                            {
                                "id": channel_id,
                                "contentDetails": {
                                    "relatedPlaylists": {"uploads": f"UU-{video_id}"}
                                },
                            }
                        ]
                    },
                )
            if path.endswith("/playlistItems"):
                return httpx.Response(
                    200,
                    json={"items": [{"contentDetails": {"videoId": video_id}}]},
                )
            if path.endswith("/videos"):
                return httpx.Response(
                    200,
                    json={
                        "items": [
                            {
                                "id": video_id,
                                "snippet": {
                                    "title": title,
                                    "publishedAt": "2027-01-02T10:00:00Z",
                                    "description": "",
                                },
                                "contentDetails": {"duration": "PT8M00S"},
                            }
                        ]
                    },
                )
            return httpx.Response(404)

        return httpx.MockTransport(_handler)

    teen_client = YouTubeApiSyncClient(
        api_key="test-key",
        channel="@Lamed148",
        vertical="adolescentes",
        transport=_yt_transport("UC-TEEN", "vid-teen-1", "Aula Teen 2027-Q1-L01"),
    )
    exp_client = YouTubeApiSyncClient(
        api_key="test-key",
        channel="UCphTth3I6CuchoKcXHSkUNA",
        vertical="exploradores",
        transport=_yt_transport(
            "UCphTth3I6CuchoKcXHSkUNA", "vid-exp-1", "Aula Exploradores 2027-Q1-L01"
        ),
    )

    # Deduplica e preserva a vertical correta de cada canal
    multi = MultiChannelYouTubeSyncClient([teen_client, exp_client])
    items = await multi.fetch_videos(historical=False)
    by_id = {v.id: v for v in items}
    assert set(by_id.keys()) == {"vid-teen-1", "vid-exp-1"}
    assert by_id["vid-teen-1"].vertical == "adolescentes"
    assert by_id["vid-exp-1"].vertical == "exploradores"

    # Falha transitória em um canal não derruba a sincronização do outro
    class _FailingClient(YouTubeApiSyncClient):
        async def fetch_videos(self, *, historical: bool) -> list[VideoItem]:
            raise YouTubeSyncError("YouTube API respondeu 500.")

    failing = _FailingClient(api_key="test-key", channel="UC-FAIL", vertical="exploradores")
    partial = await MultiChannelYouTubeSyncClient([teen_client, failing]).fetch_videos(
        historical=False
    )
    assert [v.id for v in partial] == ["vid-teen-1"]


def test_bundle_mutations_automatically_recalculate_home_meta() -> None:
    store = InMemoryAdminContentStore(
        bundles=[
            BundleRecord(
                id="bnd-old",
                title="Lição 12 2026",
                lesson_key="2026-Q4-L12",
                year=2026,
                quarter=4,
                week_number=12,
                vertical="adolescentes",
                is_active=True,
            ),
        ]
    )
    app, _, _ = _build_app(store=store)
    client = TestClient(app)

    created = client.post(
        "/admin/bundles",
        json={
            "title": "Lição 1 2027",
            "lesson_key": "2027-Q1-L01",
            "year": 2027,
            "quarter": 1,
            "week_number": 1,
            "vertical": "adolescentes",
            "is_active": True,
        },
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert created.status_code == 201
    new_id = created.json()["id"]
    summary = store.home_summary_meta_by_vertical["adolescentes"]
    assert summary.latest_bundle is not None
    assert summary.latest_bundle.id == new_id
    assert summary.latest_bundle.lesson_key == "2027-Q1-L01"

    # Desativar o bundle mais novo deve reverter automaticamente meta/home_summary para L12
    deactivated = client.patch(
        f"/admin/bundles/{new_id}",
        json={"is_active": False},
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert deactivated.status_code == 200
    summary_after = store.home_summary_meta_by_vertical["adolescentes"]
    assert summary_after.latest_bundle is not None
    assert summary_after.latest_bundle.id == "bnd-old"


def test_regenerate_bundle_zip_rebuilds_zip_and_handles_errors() -> None:
    drive = InMemoryDriveClient(
        folders={
            _FOLDER: [
                DriveFileMeta(
                    file_id="1AbCdEfGhIjKlMnOpQrStUv",
                    name="guia.pdf",
                    mime_type="application/pdf",
                    size_bytes=15,
                    content=b"%PDF-1.4 manual",
                ),
            ]
        }
    )
    storage = InMemoryStorageClient()
    store = InMemoryAdminContentStore(
        bundles=[
            BundleRecord(
                id="bnd-regen",
                title="Lição 1",
                lesson_key="2027-Q1-L01",
                vertical="exploradores",
                is_active=True,
                resources=[
                    {
                        "title": "Guia PDF",
                        "type": "pdf",
                        "url": "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view",
                        "file_name": "guia.pdf",
                    },
                    {
                        "title": "Video Aula",
                        "type": "video",
                        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                    },
                ],
            ),
            BundleRecord(
                id="bnd-empty",
                title="Somente video",
                lesson_key="2027-Q1-L02",
                vertical="adolescentes",
                is_active=False,
                resources=[
                    {
                        "title": "Video",
                        "type": "video",
                        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                    }
                ],
            ),
        ]
    )
    app, resolved_storage, _ = _build_app(drive_client=drive, storage_client=storage, store=store)
    client = TestClient(app)

    ok = client.post(
        "/admin/bundles/bnd-regen/regenerate-zip",
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["zip_url"] is not None
    assert "exploradores-2027-Q1-L01-" in body["zip_url"]
    assert any(
        path.startswith("bundles-zips/exploradores-2027-Q1-L01-")
        for path in resolved_storage._files
    )

    empty = client.post(
        "/admin/bundles/bnd-empty/regenerate-zip",
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert empty.status_code == 422

    missing = client.post(
        "/admin/bundles/nao-existe/regenerate-zip",
        cookies=_EDITOR_COOKIES,
        headers=_CSRF_HEADERS,
    )
    assert missing.status_code == 404


def test_regenerate_zip_url_and_filename_hardening() -> None:
    from app.modules.admin.use_cases import (
        _extract_drive_resource_file_id,
        _is_safe_storage_url,
        _truncate_zip_filename,
    )

    # Host spoofing / confused deputy must be rejected
    assert _extract_drive_resource_file_id(
        "https://evil.example/drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view"
    ) == (None, False)
    assert _extract_drive_resource_file_id(
        "http://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view"
    ) == (None, False)
    assert _extract_drive_resource_file_id(
        "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?ref=/presentation/"
    ) == ("1AbCdEfGhIjKlMnOpQrStUv", False)
    assert _extract_drive_resource_file_id(
        "https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUv/edit"
    ) == ("1AbCdEfGhIjKlMnOpQrStUv", True)

    # Storage URL allowlist rejects http, custom port, userinfo, and foreign hosts
    assert _is_safe_storage_url("https://firebasestorage.googleapis.com/v0/b/lamed/o/a.pdf")
    assert not _is_safe_storage_url("http://firebasestorage.googleapis.com/v0/b/lamed/o/a.pdf")
    assert not _is_safe_storage_url("https://storage.googleapis.com:8443/b/a.pdf")
    assert not _is_safe_storage_url("https://user:pass@storage.googleapis.com/b/a.pdf")
    assert not _is_safe_storage_url("https://169.254.169.254/computeMetadata/v1/")

    # Long filenames are truncated while preserving extension
    long_name = _truncate_zip_filename(f"{'a' * 260}.pdf", ".bin")
    assert long_name.endswith(".pdf")
    assert len(long_name) == 204
