"""Schemas Pydantic v2 do painel administrativo (/admin)."""

import re
from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import parse_qs, urlparse

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.core.auth import AdminRole
from app.core.vertical import DEFAULT_VERTICAL, Vertical
from app.modules.articles.schemas import ArticlePillar
from app.modules.bundles.schemas import BundleResource
from app.modules.teen_bases.schemas import AbracosKpis, HugRequestStatus, TeenBasePublic

_LESSON_KEY_PATTERN = r"^\d{4}-Q[1-4]-L\d{2}$"
_SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
# Título sem espaços nas pontas e nunca vazio (só espaços passava em min_length).
NonBlankTitle = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
]


def _safe_image_ref(value: str | None) -> str | None:
    """Capa: URL http(s) ou caminho absoluto do site (nunca ``javascript:``/``data:``)."""
    if value and not (
        value.lower().startswith(("http://", "https://"))
        or (value.startswith("/") and not value.startswith("//"))
    ):
        raise ValueError("a imagem deve ser um link http(s) ou caminho iniciado por /")
    return value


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
    authenticated: bool = True


class SessionInfoResponse(BaseModel):
    """Resposta de consulta à sessão administrativa ativa."""

    uid: str
    uid_hash: str
    role: AdminRole
    authenticated: bool = True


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


_DRIVE_FOLDER_PATH_RE = re.compile(r"/folders/([A-Za-z0-9_-]+)")


def _extract_drive_folder_id(raw: str) -> str:
    value = raw.strip()
    if value.startswith(("http://", "https://")):
        parsed = urlparse(value)
        path_match = _DRIVE_FOLDER_PATH_RE.search(parsed.path)
        if path_match:
            return path_match.group(1)
        query_id = parse_qs(parsed.query).get("id", [])
        if query_id and query_id[0].strip():
            return query_id[0].strip()
    return value


class DriveImportRequest(BaseModel):
    """Payload para importação da Pasta Mágica do Google Drive."""

    model_config = ConfigDict(extra="forbid")

    folder_id: str = Field(default="", max_length=512)
    folder_id_or_url: str | None = Field(default=None, max_length=512)
    lesson_key: str = Field(min_length=1, max_length=32)
    # Automação: cria o bundle como rascunho já preenchido (vincula vídeo pela lesson_key).
    create_draft: bool = False
    vertical: Vertical = DEFAULT_VERTICAL

    @model_validator(mode="after")
    def _normalize_folder_id(self) -> "DriveImportRequest":
        raw = (self.folder_id or self.folder_id_or_url or "").strip()
        extracted = _extract_drive_folder_id(raw) if raw else ""
        if not extracted:
            raise ValueError("folder_id ou folder_id_or_url é obrigatório.")
        self.folder_id = extracted
        return self


class DriveImportResponse(BaseModel):
    """Resultado do processamento da Pasta Mágica em rascunho."""

    status: Literal["draft"] = "draft"
    lesson_key: str
    vertical: Vertical = DEFAULT_VERTICAL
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
    bundle_id: str | None = None
    video_id: str | None = None
    video_title: str | None = None
    video_description: str | None = None


class AdminArticleCreate(BaseModel):
    """Payload de criação de artigo (conteúdo sanitizado via nh3)."""

    model_config = ConfigDict(extra="forbid")

    title: NonBlankTitle
    subtitle: str | None = None
    summary: str = ""
    content: str = ""
    cover_image: str | None = None
    tags: list[str] = Field(default_factory=list)
    author: str = ""
    slug: str | None = Field(default=None, max_length=120, pattern=_SLUG_PATTERN)
    reading_time_minutes: int | None = Field(default=None, ge=1)
    pillar: ArticlePillar | None = None
    books: list[str] = Field(default_factory=list)
    series_id: str | None = None
    lesson_key: str | None = Field(default=None, pattern=_LESSON_KEY_PATTERN)
    video_url: str | None = None
    highlights: list[str] = Field(default_factory=list)
    published_at: datetime | None = None
    is_active: bool = False
    vertical: Vertical = DEFAULT_VERTICAL

    @field_validator("cover_image")
    @classmethod
    def _cover_is_safe(cls, value: str | None) -> str | None:
        return _safe_image_ref(value)


class AdminArticleUpdate(BaseModel):
    """Payload de atualização de artigo (conteúdo sanitizado via nh3)."""

    model_config = ConfigDict(extra="forbid")

    title: NonBlankTitle | None = None
    subtitle: str | None = None
    summary: str | None = None
    content: str | None = None
    cover_image: str | None = None
    tags: list[str] | None = None
    author: str | None = None
    slug: str | None = Field(default=None, max_length=120, pattern=_SLUG_PATTERN)
    reading_time_minutes: int | None = Field(default=None, ge=1)
    pillar: ArticlePillar | None = None
    books: list[str] | None = None
    series_id: str | None = None
    lesson_key: str | None = Field(default=None, pattern=_LESSON_KEY_PATTERN)
    video_url: str | None = None
    highlights: list[str] | None = None
    published_at: datetime | None = None
    is_active: bool | None = None
    vertical: Vertical | None = None

    @field_validator("cover_image")
    @classmethod
    def _cover_is_safe(cls, value: str | None) -> str | None:
        return _safe_image_ref(value)


class AdminBundleResource(BundleResource):
    """Material de bundle recebido do painel: links só http(s) (zero-trust)."""

    @field_validator("url", "preview_url")
    @classmethod
    def _http_only(cls, value: str | None) -> str | None:
        if value and not value.lower().startswith(("http://", "https://")):
            raise ValueError("o link deve começar com http:// ou https://")
        return value


class AdminBundleCreate(BaseModel):
    """Payload de criação de bundle semanal."""

    model_config = ConfigDict(extra="forbid")

    title: NonBlankTitle
    description: str = ""
    week_number: int | None = Field(default=None, ge=1, le=53)
    year: int | None = Field(default=None, ge=2020, le=2100)
    quarter: int | None = Field(default=None, ge=1, le=4)
    lesson_key: str | None = Field(default=None, pattern=_LESSON_KEY_PATTERN)
    author: str = ""
    video_id: str | None = None
    thumbnail_url: str | None = None
    zip_url: str | None = None
    resource_types: list[str] = Field(default_factory=list)
    article_content: str = ""
    article_url: str | None = None
    resources: list[AdminBundleResource] = Field(default_factory=list)
    related_video_urls: list[str] = Field(default_factory=list)
    published_at: datetime | None = None
    is_active: bool = False
    vertical: Vertical = DEFAULT_VERTICAL


class AdminBundleUpdate(BaseModel):
    """Payload de atualização de bundle semanal."""

    model_config = ConfigDict(extra="forbid")

    title: NonBlankTitle | None = None
    description: str | None = None
    week_number: int | None = Field(default=None, ge=1, le=53)
    year: int | None = Field(default=None, ge=2020, le=2100)
    quarter: int | None = Field(default=None, ge=1, le=4)
    lesson_key: str | None = Field(default=None, pattern=_LESSON_KEY_PATTERN)
    author: str | None = None
    video_id: str | None = None
    thumbnail_url: str | None = None
    zip_url: str | None = None
    resource_types: list[str] | None = None
    article_content: str | None = None
    article_url: str | None = None
    resources: list[AdminBundleResource] | None = None
    related_video_urls: list[str] | None = None
    published_at: datetime | None = None
    is_active: bool | None = None
    vertical: Vertical | None = None


class StatusPatch(BaseModel):
    """Alterna publicação (ativo/rascunho) de artigo ou bundle."""

    model_config = ConfigDict(extra="forbid")

    is_active: bool


class StorageUploadResponse(BaseModel):
    """Resultado do upload de imagem para o Storage."""

    url: str
    path: str
    content_type: str
    size_bytes: int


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
    linked_bundles: int = 0
    created_draft_bundles: int = 0


class AdminVideoPatch(BaseModel):
    """Atualização parcial de vínculo lesson_key / status de vídeo."""

    model_config = ConfigDict(extra="forbid")

    lesson_key: str | None = None
    is_active: bool | None = None
    quarter_key: str | None = None
    vertical: Vertical | None = None


class TeenBaseIncrementRequest(BaseModel):
    """Incremento rápido de abraços em uma base teen."""

    model_config = ConfigDict(extra="forbid")

    delta: int = Field(default=1, ge=1, le=100)
    idempotency_key: str | None = Field(default=None, min_length=1, max_length=128)


class TeenBaseIncrementResponse(BaseModel):
    """Resposta do incremento rápido com KPIs atualizados."""

    base: TeenBasePublic
    kpis: AbracosKpis


class TeenBaseImportRow(BaseModel):
    """Linha de importação em lote de base teen (sem PII)."""

    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
    city: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    state_code: str | None = Field(default=None, max_length=20)
    country_code: str = Field(default="BR", min_length=2, max_length=2)
    church_or_district: str | None = Field(default=None, max_length=150)
    # None = não mexer na contagem de uma base existente (nova começa em 1).
    hugs_count: int | None = Field(default=None, ge=0, le=100_000)
    is_active: bool = True


class TeenBaseImportRequest(BaseModel):
    """Importação em lote via JSON ou CSV."""

    model_config = ConfigDict(extra="forbid")

    items: list[TeenBaseImportRow] | None = Field(default=None, max_length=2000)
    csv_content: str | None = Field(default=None, max_length=1_000_000)
    dry_run: bool = False


class TeenBaseImportResponse(BaseModel):
    """Resultado da importação em lote (chunks <= 400 ops)."""

    imported_count: int
    created_count: int
    updated_count: int
    batches: int
    kpis: AbracosKpis | None = None
    dry_run: bool = False
    conflicts: list[str] = Field(default_factory=list)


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
    updated_at: datetime | None = None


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


class UserRoleAssignAliasRequest(BaseModel):
    """Alias PUT /admin/users/role aceitando uid ou target."""

    model_config = ConfigDict(extra="forbid")

    uid: str | None = None
    target: str | None = None
    role: AdminRole | None = None


class UserRoleAssignResponse(BaseModel):
    """Confirmação de atribuição/revogação de papel."""

    uid: str = ""
    uid_hash: str
    role: AdminRole | None
