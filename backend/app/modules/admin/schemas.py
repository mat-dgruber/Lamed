"""Schemas Pydantic v2 do painel administrativo (/admin)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.auth import AdminRole
from app.modules.articles.schemas import ArticlePillar
from app.modules.bundles.schemas import BundleResource
from app.modules.teen_bases.schemas import AbracosKpis, HugRequestStatus, TeenBasePublic


class SessionLoginRequest(BaseModel):
    """Payload de login trocando ID Token por Session Cookie __session."""

    model_config = ConfigDict(extra="forbid")

    id_token: str = Field(min_length=1)


class SessionLoginResponse(BaseModel):
    """Resposta de criação de sessão administrativa."""

    uid: str
    uid_hash: str
    role: AdminRole
    csrf_token: str


class SessionInfoResponse(BaseModel):
    """Resposta de consulta à sessão administrativa ativa."""

    uid: str
    uid_hash: str
    role: AdminRole


class SessionLogoutResponse(BaseModel):
    """Resposta de encerramento de sessão."""

    status: Literal["logged_out"] = "logged_out"


class AnalyticsOverviewResponse(BaseModel):
    """Métricas resumidas do painel /admin com suporte a fallback degradado."""

    visitors_30d: int = 0
    pageviews_30d: int = 0
    total_articles: int = 0
    total_bundles: int = 0
    total_bases: int = 0
    total_hugs: int = 0
    degraded: bool = False
    source: str = "ga4"


class AnalyticsRealtimeResponse(BaseModel):
    """Usuários ativos em tempo real."""

    active_users: int = 0
    degraded: bool = False
    source: str = "ga4"


class AnalyticsStatusResponse(BaseModel):
    """Status operacional das integrações externas e caches."""

    firestore_ok: bool = True
    drive_api_ok: bool = True
    ga4_ok: bool = True
    last_youtube_sync_at: datetime | None = None
    last_cache_rebuild_at: datetime | None = None
    degraded: bool = False


class TopContentItem(BaseModel):
    """Item de conteúdo mais acessado."""

    path: str
    title: str
    views: int


class AnalyticsTopContentResponse(BaseModel):
    """Lista de conteúdos mais acessados."""

    items: list[TopContentItem] = Field(default_factory=list)
    degraded: bool = False
    source: str = "ga4"


class TrafficSourceItem(BaseModel):
    """Item de origem de tráfego."""

    source: str
    medium: str
    sessions: int


class AnalyticsTrafficSourcesResponse(BaseModel):
    """Fontes de tráfego agregadas."""

    items: list[TrafficSourceItem] = Field(default_factory=list)
    degraded: bool = False
    source: str = "ga4"


class DriveImportRequest(BaseModel):
    """Payload para importação da Pasta Mágica do Google Drive."""

    model_config = ConfigDict(extra="forbid")

    folder_id: str = Field(min_length=1, max_length=128)
    lesson_key: str = Field(min_length=1, max_length=32)


class DriveImportResponse(BaseModel):
    """Resultado do processamento da Pasta Mágica em rascunho."""

    status: Literal["draft"] = "draft"
    lesson_key: str
    year: int
    quarter: int
    week_number: int
    zip_path: str
    zip_url: str
    zip_size_bytes: int
    zip_entries: list[str] = Field(default_factory=list)
    resource_types: list[str] = Field(default_factory=list)
    resources: list[BundleResource] = Field(default_factory=list)
    related_video_urls: list[str] = Field(default_factory=list)
    thumbnail_url: str | None = None


class AdminArticleCreate(BaseModel):
    """Payload de criação de artigo (conteúdo sanitizado via nh3)."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    subtitle: str | None = None
    summary: str = ""
    content: str = ""
    cover_image: str | None = None
    tags: list[str] = Field(default_factory=list)
    author: str = ""
    slug: str | None = None
    reading_time_minutes: int | None = Field(default=None, ge=1)
    pillar: ArticlePillar | None = None
    books: list[str] = Field(default_factory=list)
    series_id: str | None = None
    lesson_key: str | None = None
    highlights: list[str] = Field(default_factory=list)
    published_at: datetime | None = None
    is_active: bool = False


class AdminArticleUpdate(BaseModel):
    """Payload de atualização de artigo (conteúdo sanitizado via nh3)."""

    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    subtitle: str | None = None
    summary: str | None = None
    content: str | None = None
    cover_image: str | None = None
    tags: list[str] | None = None
    author: str | None = None
    slug: str | None = None
    reading_time_minutes: int | None = Field(default=None, ge=1)
    pillar: ArticlePillar | None = None
    books: list[str] | None = None
    series_id: str | None = None
    lesson_key: str | None = None
    highlights: list[str] | None = None
    published_at: datetime | None = None
    is_active: bool | None = None


class AdminBundleCreate(BaseModel):
    """Payload de criação de bundle semanal."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    week_number: int | None = Field(default=None, ge=1, le=53)
    year: int | None = Field(default=None, ge=2020, le=2100)
    quarter: int | None = Field(default=None, ge=1, le=4)
    lesson_key: str | None = None
    author: str = ""
    video_id: str | None = None
    thumbnail_url: str | None = None
    zip_url: str | None = None
    resource_types: list[str] = Field(default_factory=list)
    article_content: str = ""
    article_url: str | None = None
    resources: list[BundleResource] = Field(default_factory=list)
    related_video_urls: list[str] = Field(default_factory=list)
    published_at: datetime | None = None
    is_active: bool = False


class AdminBundleUpdate(BaseModel):
    """Payload de atualização de bundle semanal."""

    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    week_number: int | None = Field(default=None, ge=1, le=53)
    year: int | None = Field(default=None, ge=2020, le=2100)
    quarter: int | None = Field(default=None, ge=1, le=4)
    lesson_key: str | None = None
    author: str | None = None
    video_id: str | None = None
    thumbnail_url: str | None = None
    zip_url: str | None = None
    resource_types: list[str] | None = None
    article_content: str | None = None
    article_url: str | None = None
    resources: list[BundleResource] | None = None
    related_video_urls: list[str] | None = None
    published_at: datetime | None = None
    is_active: bool | None = None


class DeleteResultResponse(BaseModel):
    """Confirmação padronizada de exclusão."""

    deleted: bool = True
    id: str


class YouTubeSyncRequest(BaseModel):
    """Configuração de sincronização com YouTube Data API."""

    model_config = ConfigDict(extra="forbid")

    mode: Literal["incremental", "historical"] = "incremental"


class YouTubeSyncResponse(BaseModel):
    """Resultado da sincronização de vídeos do YouTube."""

    mode: Literal["incremental", "historical"]
    synced_count: int
    batches: int
    updated_at: datetime


class AdminVideoPatch(BaseModel):
    """Atualização parcial de vínculo lesson_key / status de vídeo."""

    model_config = ConfigDict(extra="forbid")

    lesson_key: str | None = None
    is_active: bool | None = None
    quarter_key: str | None = None
    title: str | None = None


class TeenBaseIncrementRequest(BaseModel):
    """Incremento rápido de abraços em uma base teen."""

    model_config = ConfigDict(extra="forbid")

    delta: int = Field(default=1, ge=1, le=100)


class TeenBaseIncrementResponse(BaseModel):
    """Resposta do incremento rápido com KPIs atualizados."""

    base: TeenBasePublic
    kpis: AbracosKpis


class TeenBaseImportRow(BaseModel):
    """Linha de importação em lote de base teen (sem PII)."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=150)
    city: str = Field(min_length=1, max_length=100)
    state_code: str | None = Field(default=None, max_length=20)
    country_code: str = Field(default="BR", min_length=2, max_length=2)
    church_or_district: str | None = Field(default=None, max_length=150)
    hugs_count: int = Field(default=1, ge=0)
    is_active: bool = True


class TeenBaseImportRequest(BaseModel):
    """Importação em lote via JSON ou CSV."""

    model_config = ConfigDict(extra="forbid")

    items: list[TeenBaseImportRow] | None = None
    csv_content: str | None = None


class TeenBaseImportResponse(BaseModel):
    """Resultado da importação em lote (chunks <= 400 ops)."""

    imported_count: int
    created_count: int
    updated_count: int
    batches: int
    kpis: AbracosKpis


class TeenBaseMergeRequest(BaseModel):
    """Merge anti-duplicata entre duas bases teen."""

    model_config = ConfigDict(extra="forbid")

    source_id: str = Field(min_length=1)
    target_id: str = Field(min_length=1)


class TeenBaseMergeResponse(BaseModel):
    """Resultado do merge atômico entre bases teen."""

    source_id: str
    target: TeenBasePublic
    kpis: AbracosKpis


class HugRequestStatusPatch(BaseModel):
    """Atualização de status na fila de pedidos de abraço."""

    model_config = ConfigDict(extra="forbid")

    status: HugRequestStatus


class StorageFileInfo(BaseModel):
    """Metadado de arquivo armazenado no Firebase Storage."""

    path: str
    folder: str
    size_bytes: int
    content_type: str = "application/octet-stream"


class StorageInventoryResponse(BaseModel):
    """Inventário do Storage com agrupamento por pasta e detecção de órfãos."""

    total_files: int
    total_bytes: int
    by_folder: dict[str, list[StorageFileInfo]]
    folder_bytes: dict[str, int]
    orphans: list[str]


class StorageOrphansDeleteRequest(BaseModel):
    """Solicitação opcional de paths órfãos específicos a remover."""

    model_config = ConfigDict(extra="forbid")

    paths: list[str] | None = None


class StorageOrphansDeleteResponse(BaseModel):
    """Resultado da limpeza de arquivos órfãos."""

    deleted_paths: list[str]
    skipped_referenced_paths: list[str]


class CacheRebuildResponse(BaseModel):
    """Resultado do recálculo determinístico de meta/* e invalidação de cache."""

    rebuilt_at: datetime
    total_articles: int
    total_bundles: int
    total_videos: int
    total_shorts: int
    total_hugs: int
    total_bases: int


class AuditLogEntry(BaseModel):
    """Registro imutável de auditoria sem PII."""

    id: str
    actor_uid_hash: str
    actor_role: AdminRole
    action: str
    resource_type: str
    resource_id: str
    timestamp: datetime
    metadata: dict[str, str | int | bool] = Field(default_factory=dict)


class AuditLogListResponse(BaseModel):
    """Listagem paginada de audit_logs."""

    items: list[AuditLogEntry]
    total: int
    limit: int
    offset: int


class UserRoleAssignRequest(BaseModel):
    """Atribuição ou revogação de papel RBAC sem expor PII."""

    model_config = ConfigDict(extra="forbid")

    uid: str = Field(min_length=1)
    role: AdminRole | None = None


class UserRoleAssignResponse(BaseModel):
    """Confirmação de atribuição/revogação de papel."""

    uid_hash: str
    role: AdminRole | None
