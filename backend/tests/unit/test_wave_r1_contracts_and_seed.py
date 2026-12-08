"""Testes TDD da Onda R1.2/R1.3: contratos envelope, /admin/session, RFC 9457 global e dev seed."""

from fastapi.testclient import TestClient

from app.core.auth import SessionUser, require_editor
from app.core.config import Settings
from app.main import create_app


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


def test_dev_seed_populates_public_endpoints_in_development() -> None:
    app = create_app(Settings(env="development"))
    client = TestClient(app)

    home = client.get("/home/summary")
    assert home.status_code == 200
    assert home.json()["latest_bundle"] is not None

    articles = client.get("/articles/?limit=12")
    assert articles.status_code == 200
    assert isinstance(articles.json(), dict)
    assert len(articles.json()["items"]) >= 1
    assert articles.json()["total"] >= 1

    bundles = client.get("/bundles/?limit=12")
    assert bundles.status_code == 200
    assert isinstance(bundles.json(), dict)
    assert len(bundles.json()["items"]) >= 1

    ranking = client.get("/teen-bases/ranking?limit=100")
    assert ranking.status_code == 200
    assert isinstance(ranking.json(), dict)
    assert len(ranking.json()["items"]) >= 1

    books = client.get("/bible/books?version=blivre")
    assert books.status_code == 200
    assert len(books.json()) >= 1
