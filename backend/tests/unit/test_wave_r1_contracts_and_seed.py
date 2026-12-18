"""Testes da Onda R1/Firestore: contratos, /admin/session, RFC 9457 e Firestore repos."""

from fastapi.testclient import TestClient

from app.core.auth import SessionUser, require_editor
from app.core.config import Settings
from app.main import create_app
from app.modules.articles.repository import FirestoreArticleRepository
from app.modules.bible.repositories import FirestoreStudyTrailsRepository
from app.modules.bundles.repository import FirestoreBundleRepository
from app.modules.home.repository import FirestoreHomeRepository
from app.modules.seo.repository import FirestoreSeoDataRepository
from app.modules.teen_bases.repository import FirestoreTeenBasesRepository
from app.modules.videos.repositories import FirestoreVideoRepository


def test_public_routes_return_rfc9457_on_404_and_422() -> None:
    app = create_app(Settings(env="development"))
    client = TestClient(app)

    not_found = client.get("/rota-inexistente-r1")
    assert not_found.status_code == 404
    assert not_found.headers["content-type"].startswith("application/problem+json")
    assert not_found.json()["status"] == 404

    invalid_query = client.get("/articles/?limit=0")
    assert invalid_query.status_code == 422
    assert invalid_query.headers["content-type"].startswith("application/problem+json")
    assert invalid_query.json()["status"] == 422


def test_admin_session_get_requires_auth_and_returns_user_info() -> None:
    app = create_app(Settings(env="development"))
    client = TestClient(app)

    unauth = client.get("/admin/session")
    assert unauth.status_code == 401
    assert unauth.headers["content-type"].startswith("application/problem+json")

    app.dependency_overrides[require_editor] = lambda: SessionUser(
        uid="uid-admin-1",
        uid_hash="hash-admin-1",
        role="admin",
    )
    ok = client.get("/admin/session")
    assert ok.status_code == 200
    body = ok.json()
    assert body["uid"] == "uid-admin-1"
    assert body["role"] == "admin"


async def test_firestore_repositories_read_from_client() -> None:
    class FakeSnap:
        def __init__(self, doc_id: str, data: dict[str, object] | None) -> None:
            self.id = doc_id
            self._data = data
            self.exists = data is not None

        def to_dict(self) -> dict[str, object] | None:
            return dict(self._data) if self._data is not None else None

    class FakeCollection:
        def __init__(self, name: str) -> None:
            self._name = name

        def where(self, *_args: object, **_kwargs: object) -> "FakeCollection":
            return self

        def limit(self, _n: int) -> "FakeCollection":
            return self

        def stream(self) -> list[FakeSnap]:
            if self._name == "articles":
                return [
                    FakeSnap(
                        "a1",
                        {
                            "title": "Artigo Real",
                            "pillar": "exegese",
                            "is_active": True,
                            "published_at": "2026-12-01T10:00:00Z",
                            "content": "<p>Texto</p>",
                        },
                    )
                ]
            if self._name == "bundles":
                return [
                    FakeSnap(
                        "b1",
                        {"title": "Bundle Real", "year": 2026, "quarter": 4, "is_active": True},
                    )
                ]
            if self._name == "teen_bases":
                return [
                    FakeSnap(
                        "tb1",
                        {
                            "normalized_key": "base-sp",
                            "name": "Base SP",
                            "city": "Tatuí",
                            "state_code": "SP",
                            "country_code": "BR",
                            "hugs_count": 10,
                            "is_active": True,
                        },
                    )
                ]
            if self._name == "videos":
                return [
                    FakeSnap(
                        "vid1",
                        {
                            "title": "Vídeo Real",
                            "published_at": "2026-12-01T10:00:00Z",
                            "is_active": True,
                        },
                    )
                ]
            return []

        def document(self, doc_id: str) -> object:
            name = self._name

            class Ref:
                def get(self_ref) -> FakeSnap:
                    if name == "meta" and doc_id == "home_summary":
                        return FakeSnap(doc_id, {"latest_articles": []})
                    if name == "meta" and doc_id == "stats":
                        return FakeSnap(doc_id, {"total_articles": 1})
                    if name == "meta" and doc_id == "abracos_kpis":
                        return FakeSnap(doc_id, {"total_hugs": 10, "total_bases": 1})
                    if name == "articles" and doc_id == "a1":
                        return FakeSnap(
                            "a1",
                            {"title": "Artigo Real", "is_active": True, "content": "<p>Texto</p>"},
                        )
                    return FakeSnap(doc_id, None)

            return Ref()

    class FakeClient:
        def collection(self, name: str) -> FakeCollection:
            return FakeCollection(name)

    client = FakeClient()
    assert len(await FirestoreArticleRepository(client=client).list_published_index()) == 1
    assert (await FirestoreArticleRepository(client=client).get_by_id_or_slug("a1")) is not None
    assert len(await FirestoreBundleRepository(client=client).list_active_summaries()) == 1
    assert (await FirestoreBundleRepository(client=client).get_latest()) is not None
    assert (await FirestoreHomeRepository(client=client).get_stats()).total_articles == 1
    assert (await FirestoreTeenBasesRepository(client=client).get_kpis()).total_hugs == 10
    assert len(await FirestoreTeenBasesRepository(client=client).list_active_bases()) == 1
    assert len(await FirestoreVideoRepository(client=client).list_all()) == 1
    assert len(await FirestoreStudyTrailsRepository(client=client).list_study_articles()) == 1
    assert len(await FirestoreSeoDataRepository(client=client).list_active_articles()) == 1
    assert len(await FirestoreSeoDataRepository(client=client).list_active_bundles()) == 1
