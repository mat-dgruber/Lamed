"""Schemas Pydantic v2 do endpoint agregado da Home."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.modules.articles.schemas import ArticleSummary
from app.modules.bundles.schemas import BundleSummary
from app.modules.teen_bases.schemas import AbracosKpis


class HomeVideoSummary(BaseModel):
    """Projeção leve de vídeo/short exibida na Home."""

    model_config = ConfigDict(extra="ignore")

    id: str
    title: str
    video_id: str | None = None
    thumbnail_url: str | None = None
    is_short: bool = False
    quarter_key: str | None = None
    lesson_key: str | None = None
    published_at: datetime | None = None


class HomeStats(BaseModel):
    """Documento agregado leve meta/stats (~1 KB)."""

    model_config = ConfigDict(extra="ignore")

    total_articles: int = 0
    total_bundles: int = 0
    total_videos: int = 0
    total_shorts: int = 0
    updated_at: datetime | None = None


class HomeSummaryMeta(BaseModel):
    """Documento agregado leve meta/home_summary (~4 KB)."""

    model_config = ConfigDict(extra="ignore")

    latest_bundle: BundleSummary | None = None
    latest_articles: list[ArticleSummary] = Field(default_factory=list)
    latest_videos: list[HomeVideoSummary] = Field(default_factory=list)
    updated_at: datetime | None = None


class HomeSummaryResponse(BaseModel):
    """Payload consolidado da Home sem array top_bases nem corpos pesados."""

    model_config = ConfigDict(extra="ignore")

    latest_bundle: BundleSummary | None = None
    latest_articles: list[ArticleSummary] = Field(default_factory=list)
    latest_videos: list[HomeVideoSummary] = Field(default_factory=list)
    stats: HomeStats = Field(default_factory=HomeStats)
    abracos_kpis: AbracosKpis = Field(default_factory=AbracosKpis)
    updated_at: datetime | None = None
