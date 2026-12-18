"""Testes unitários AAA do módulo bible e study-trails (Onda 1B — TDD)."""

from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.modules.bible.repositories import InMemoryStudyTrailsRepository
from app.modules.bible.router import (
    create_bible_router,
    create_study_trails_router,
    router,
    router_trails,
)
from app.modules.bible.schemas import StudySourceArticle

EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"


def _build_bible_app(
    articles: list[StudySourceArticle] | None = None,
) -> FastAPI:
    app = FastAPI()
    app.include_router(create_bible_router())
    trails_repo = InMemoryStudyTrailsRepository(articles=articles)
    app.include_router(create_study_trails_router(repository=trails_repo))
    return app


def test_list_bible_books_returns_all_66_canonical_books() -> None:
    # Arrange
    app = FastAPI()
    app.include_router(router)
    client = TestClient(app)

    # Act
    resp = client.get("/bible/books")

    # Assert
    assert resp.status_code == 200
    assert resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    payload = resp.json()
    assert payload["total"] == 66
    books = payload["books"]
    assert len(books) == 66

    by_abbrev = {b["abbrev"]: b for b in books}
    assert by_abbrev["Gn"]["name"] == "Gênesis"
    assert by_abbrev["Gn"]["testament"] == "AT"
    assert by_abbrev["Gn"]["chapter_count"] == 50
    assert by_abbrev["Sl"]["chapter_count"] == 150
    assert by_abbrev["Dn"]["chapter_count"] == 12
    assert by_abbrev["Mc"]["chapter_count"] == 16
    assert by_abbrev["Jo"]["name"] == "João"
    assert by_abbrev["Jo"]["testament"] == "NT"
    assert by_abbrev["Jó"]["name"] == "Jó"
    assert by_abbrev["Jó"]["testament"] == "AT"
    assert by_abbrev["At"]["chapter_count"] == 28
    assert by_abbrev["Ap"]["chapter_count"] == 22


def test_get_bible_chapter_by_ptbr_abbreviation_returns_verses() -> None:
    # Arrange
    app = _build_bible_app()
    client = TestClient(app)

    # Act
    resp = client.get("/bible/chapter?book=Gn&chapter=1&version=blivre")

    # Assert
    assert resp.status_code == 200
    assert resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    body = resp.json()
    assert body["book"] == "Gênesis"
    assert body["abbrev"] == "Gn"
    assert body["chapter"] == 1
    assert body["version"] == "blivre"
    assert body["reference"] == "Gênesis 1"
    assert len(body["verses"]) == 31
    assert body["verses"][0]["number"] == 1
    assert "princípio" in body["verses"][0]["text"].lower()


def test_get_bible_verse_single_jo_3_16_and_range_mc_5_1_to_3() -> None:
    # Arrange
    app = _build_bible_app()
    client = TestClient(app)

    # Act
    jo_resp = client.get("/bible/verse?book=Jo&chapter=3&verse=16&version=blivre")
    mc_resp = client.get("/bible/verse?book=Mc&chapter=5&verse=1-3&version=blivre")

    # Assert
    assert jo_resp.status_code == 200
    assert jo_resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    jo_data = jo_resp.json()
    assert jo_data["book"] == "João"
    assert jo_data["abbrev"] == "Jo"
    assert jo_data["chapter"] == 3
    assert jo_data["verse"] == "16"
    assert jo_data["reference"] == "João 3:16"
    assert len(jo_data["verses"]) == 1
    assert jo_data["verses"][0]["number"] == 16
    assert "mundo" in jo_data["verses"][0]["text"].lower()

    assert mc_resp.status_code == 200
    mc_data = mc_resp.json()
    assert mc_data["book"] == "Marcos"
    assert mc_data["abbrev"] == "Mc"
    assert mc_data["reference"] == "Marcos 5:1-3"
    assert [v["number"] for v in mc_data["verses"]] == [1, 2, 3]


def test_bible_returns_422_rfc9457_for_invalid_book_chapter_verse_or_version() -> None:
    # Arrange
    app = _build_bible_app()
    client = TestClient(app)

    invalid_urls = [
        "/bible/chapter?book=LivroInexistente&chapter=1&version=blivre",
        "/bible/chapter?book=Gn&chapter=99&version=blivre",
        "/bible/chapter?book=Gn&chapter=0&version=blivre",
        "/bible/chapter?book=Gn&chapter=1&version=nvi",
        "/bible/verse?book=Jo&chapter=3&verse=99&version=blivre",
        "/bible/verse?book=Mc&chapter=5&verse=5-2&version=blivre",
        "/bible/verse?book=Mc&chapter=5&verse=abc&version=blivre",
    ]

    # Act & Assert
    for url in invalid_urls:
        resp = client.get(url)
        assert resp.status_code == 422, f"Expected 422 for {url}, got {resp.status_code}"
        assert resp.headers["content-type"].startswith("application/problem+json")
        body = resp.json()
        assert body["status"] == 422
        assert "title" in body
        assert "detail" in body


def test_bible_returns_404_rfc9457_when_valid_canon_chapter_is_not_in_dataset() -> None:
    # Arrange
    app = _build_bible_app()
    client = TestClient(app)

    # Act
    chapter_resp = client.get("/bible/chapter?book=Gn&chapter=2&version=blivre")
    verse_resp = client.get("/bible/verse?book=Jó&chapter=1&verse=1&version=blivre")

    # Assert
    for resp in (chapter_resp, verse_resp):
        assert resp.status_code == 404
        assert resp.headers["content-type"].startswith("application/problem+json")
        body = resp.json()
        assert body["status"] == 404
        assert "title" in body
        assert "detail" in body


def test_study_trails_aggregates_by_series_id_pillar_and_books_from_injected_repo() -> None:
    # Arrange
    injected_articles = [
        StudySourceArticle(
            id="art-1",
            title="Profecias de Daniel 6",
            slug="profecias-daniel-6",
            pillar="escola-sabatina",
            series_id="serie-profecias",
            series_title="Série Profecias Bíblicas",
            books=["Dn"],
            lesson_key="2026-Q4-L01",
            bundle_id="bnd-1",
            reading_time_minutes=8,
            published_at=datetime(2026, 10, 1, tzinfo=UTC),
            is_active=True,
        ),
        StudySourceArticle(
            id="art-2",
            title="O Dragão e a Mulher em Apocalipse 12",
            slug="apocalipse-12",
            pillar="escola-sabatina",
            series_id="serie-profecias",
            series_title="Série Profecias Bíblicas",
            books=["Ap", "Dn"],
            lesson_key="2026-Q4-L02",
            bundle_id="bnd-2",
            reading_time_minutes=10,
            published_at=datetime(2026, 10, 8, tzinfo=UTC),
            is_active=True,
        ),
        StudySourceArticle(
            id="art-3",
            title="A Graça em João 3",
            slug="graca-joao-3",
            pillar="teologia",
            series_id=None,
            series_title=None,
            books=["Jo"],
            lesson_key=None,
            bundle_id=None,
            reading_time_minutes=6,
            published_at=datetime(2026, 9, 20, tzinfo=UTC),
            is_active=True,
        ),
        StudySourceArticle(
            id="art-inactive",
            title="Rascunho Inativo",
            slug="rascunho",
            pillar="teologia",
            series_id="serie-profecias",
            series_title="Série Profecias Bíblicas",
            books=["Rm"],
            lesson_key=None,
            bundle_id=None,
            reading_time_minutes=5,
            published_at=datetime(2026, 10, 12, tzinfo=UTC),
            is_active=False,
        ),
    ]
    app = _build_bible_app(articles=injected_articles)
    client = TestClient(app)

    # Act
    resp = client.get("/study-trails/")
    filtered_book_resp = client.get("/study-trails/?book=Ap")
    filtered_pillar_resp = client.get("/study-trails/?pillar=teologia")

    # Assert
    assert resp.status_code == 200
    assert resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    data = resp.json()
    assert data["total_trails"] == 2
    assert set(data["available_pillars"]) == {"escola-sabatina", "teologia"}
    assert set(data["available_books"]) == {"Dn", "Ap", "Jo"}

    series_trail = next(t for t in data["trails"] if t["series_id"] == "serie-profecias")
    assert series_trail["title"] == "Série Profecias Bíblicas"
    assert series_trail["pillar"] == "escola-sabatina"
    assert series_trail["books"] == ["Dn", "Ap"]
    assert series_trail["lesson_keys"] == ["2026-Q4-L01", "2026-Q4-L02"]
    assert series_trail["article_count"] == 2
    assert series_trail["total_reading_minutes"] == 18

    assert filtered_book_resp.status_code == 200
    assert len(filtered_book_resp.json()["trails"]) == 1
    assert filtered_book_resp.json()["trails"][0]["series_id"] == "serie-profecias"

    assert filtered_pillar_resp.status_code == 200
    assert len(filtered_pillar_resp.json()["trails"]) == 1
    assert filtered_pillar_resp.json()["trails"][0]["pillar"] == "teologia"


def test_default_study_trails_router_serves_seeded_trails() -> None:
    # Arrange
    app = FastAPI()
    app.include_router(router_trails)
    client = TestClient(app)

    # Act
    resp = client.get("/study-trails/?series_id=&pillar=&book=")

    # Assert
    assert resp.status_code == 200
    assert resp.json()["total_trails"] >= 1


def test_all_lamed_canonical_sample_chapters_and_aliases_resolve() -> None:
    # Arrange
    app = _build_bible_app()
    client = TestClient(app)
    expected_chapters = [
        ("Gn", 1, 31),
        ("Sl", 23, 6),
        ("Dn", 6, 28),
        ("Mc", 5, 43),
        ("Jo", 1, 51),
        ("Jo", 3, 36),
        ("At", 7, 60),
        ("Ap", 12, 17),
    ]

    # Act & Assert
    for book_code, chapter_num, verse_count in expected_chapters:
        resp = client.get(f"/bible/chapter?book={book_code}&chapter={chapter_num}")
        assert resp.status_code == 200
        assert len(resp.json()["verses"]) == verse_count

    alias_resp = client.get("/bible/chapter?book=genesis&chapter=1")
    assert alias_resp.status_code == 200
    assert alias_resp.json()["abbrev"] == "Gn"


def test_bible_returns_422_for_missing_or_non_numeric_params() -> None:
    # Arrange
    app = _build_bible_app()
    client = TestClient(app)

    invalid_urls = [
        "/bible/chapter?book=&chapter=1",
        "/bible/chapter?book=Gn&chapter=",
        "/bible/chapter?book=Gn&chapter=abc",
        "/bible/verse?book=Jo&chapter=3&verse=",
    ]

    # Act & Assert
    for url in invalid_urls:
        resp = client.get(url)
        assert resp.status_code == 422
        assert resp.headers["content-type"].startswith("application/problem+json")


def test_study_trails_filter_by_series_id_and_cache_dedup() -> None:
    # Arrange
    class SpyTrailsRepo(InMemoryStudyTrailsRepository):
        def __init__(self) -> None:
            super().__init__()
            self.calls = 0

        async def list_study_articles(self) -> list[StudySourceArticle]:
            self.calls += 1
            return await super().list_study_articles()

    spy_repo = SpyTrailsRepo()
    app = FastAPI()
    app.include_router(create_study_trails_router(repository=spy_repo))
    client = TestClient(app)

    # Act
    r1 = client.get("/study-trails/?series_id=serie-profecias")
    r2 = client.get("/study-trails/?series_id=serie-profecias")

    # Assert
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json()["total_trails"] == 1
    assert r1.json()["trails"][0]["books"] == ["Dn", "Ap"]
    assert spy_repo.calls == 1

