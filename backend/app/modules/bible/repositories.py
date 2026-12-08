"""Repositórios do módulo Bíblico e Trilhas de Estudo."""

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Protocol

from app.modules.bible.loader import BibleDataset, load_blivre_dataset
from app.modules.bible.schemas import BibleBookInfo, BibleVerseItem, StudySourceArticle


class BibleRepository(Protocol):
    """Contrato de acesso read-only ao catálogo e capítulos bíblicos."""

    async def list_books(self) -> tuple[BibleBookInfo, ...]:
        """Lista os 66 livros canônicos."""
        ...

    async def get_chapter_verses(
        self,
        book_abbrev: str,
        chapter: int,
    ) -> tuple[BibleVerseItem, ...] | None:
        """Retorna os versículos de um capítulo ou ``None`` se ausente no dataset."""
        ...


class StaticBibleRepository:
    """Implementação sobre o dataset estático BLIVRE embarcado."""

    def __init__(self, dataset: BibleDataset | None = None) -> None:
        self._dataset = dataset or load_blivre_dataset()

    async def list_books(self) -> tuple[BibleBookInfo, ...]:
        """Retorna a tupla imutável dos 66 livros."""
        return self._dataset.books

    async def get_chapter_verses(
        self,
        book_abbrev: str,
        chapter: int,
    ) -> tuple[BibleVerseItem, ...] | None:
        """Consulta capítulo no snapshot imutável sem I/O externo."""
        book_chapters = self._dataset.chapters.get(book_abbrev)
        if book_chapters is None:
            return None
        return book_chapters.get(chapter)


class StudyTrailsRepository(Protocol):
    """Contrato injetável para leitura dos artigos-fonte de trilhas de estudo."""

    async def list_study_articles(self) -> list[StudySourceArticle]:
        """Retorna artigos para agregação das trilhas de estudo."""
        ...


def _default_study_articles() -> list[StudySourceArticle]:
    return [
        StudySourceArticle(
            id="lmd-art-gn1",
            title="No Princípio: A Teologia da Criação em Gênesis 1",
            slug="teologia-da-criacao-genesis-1",
            pillar="teologia",
            series_id="serie-origens",
            series_title="Origens & Aliança",
            books=["Gn"],
            lesson_key="2026-Q4-L01",
            bundle_id="bnd-2026-q4-l01",
            reading_time_minutes=9,
            published_at=datetime(2026, 10, 1, tzinfo=UTC),
            is_active=True,
        ),
        StudySourceArticle(
            id="lmd-art-sl23",
            title="O Bom Pastor em Salmos 23",
            slug="o-bom-pastor-salmos-23",
            pillar="vida-crista",
            series_id="serie-salmos",
            series_title="Devocionais nos Salmos",
            books=["Sl"],
            lesson_key=None,
            bundle_id=None,
            reading_time_minutes=6,
            published_at=datetime(2026, 9, 15, tzinfo=UTC),
            is_active=True,
        ),
        StudySourceArticle(
            id="lmd-art-dn6-ap12",
            title="Fidelidade no Tempo do Fim: Daniel 6 e Apocalipse 12",
            slug="fidelidade-daniel-6-apocalipse-12",
            pillar="escola-sabatina",
            series_id="serie-profecias",
            series_title="Profecias & Esperança",
            books=["Dn", "Ap"],
            lesson_key="2026-Q3-L05",
            bundle_id="bnd-2026-q3-l05",
            reading_time_minutes=11,
            published_at=datetime(2026, 8, 2, tzinfo=UTC),
            is_active=True,
        ),
        StudySourceArticle(
            id="lmd-art-jo3",
            title="O Novo Nascimento e João 3:16",
            slug="novo-nascimento-joao-3",
            pillar="exegese",
            series_id="serie-evangelho-joao",
            series_title="Estudos no Evangelho de João",
            books=["Jo"],
            lesson_key="2026-Q4-L02",
            bundle_id="bnd-2026-q4-l02",
            reading_time_minutes=8,
            published_at=datetime(2026, 10, 8, tzinfo=UTC),
            is_active=True,
        ),
    ]


class InMemoryStudyTrailsRepository:
    """Implementação in-memory injetável para fonte de trilhas de estudo."""

    def __init__(self, articles: Sequence[StudySourceArticle] | None = None) -> None:
        self._articles = (
            _default_study_articles() if articles is None else list(articles)
        )

    async def list_study_articles(self) -> list[StudySourceArticle]:
        """Retorna cópia dos artigos-fonte em memória."""
        return list(self._articles)
