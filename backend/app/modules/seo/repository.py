"""Repositório e protocolo de dados para sitemap.xml e rss.xml."""

from dataclasses import dataclass, field
from typing import Protocol


@dataclass(frozen=True)
class SeoArticleEntry:
    id: str
    title: str
    summary: str
    published_at: str
    updated_at: str
    slug: str | None = None


@dataclass(frozen=True)
class SeoBundleEntry:
    id: str
    updated_at: str


class SeoDataRepository(Protocol):
    async def list_active_articles(self) -> list[SeoArticleEntry]: ...
    async def list_active_bundles(self) -> list[SeoBundleEntry]: ...


@dataclass
class InMemorySeoDataRepository:
    articles: list[SeoArticleEntry] = field(default_factory=list)
    bundles: list[SeoBundleEntry] = field(default_factory=list)

    async def list_active_articles(self) -> list[SeoArticleEntry]:
        return list(self.articles)

    async def list_active_bundles(self) -> list[SeoBundleEntry]:
        return list(self.bundles)
