"""Protocolos injetáveis e implementações in-memory do módulo administrativo."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol
from uuid import uuid4

from app.core.auth import AdminRole
from app.core.vertical import DEFAULT_VERTICAL, VALID_VERTICALS, Vertical
from app.modules.admin.schemas import (
    AnalyticsOverviewResponse,
    AnalyticsRealtimeResponse,
    AnalyticsTopContentResponse,
    AnalyticsTrafficSourcesResponse,
    AuditLogEntry,
    StorageFileInfo,
    TopContentItem,
    TrafficSourceItem,
)
from app.modules.articles.schemas import ArticleRecord, ArticleSummary
from app.modules.bundles.schemas import BundleRecord, BundleSummary
from app.modules.home.schemas import HomeStats, HomeSummaryMeta, HomeVideoSummary
from app.modules.teen_bases.repository import compute_abracos_kpis
from app.modules.teen_bases.schemas import AbracosKpis, HugRequestRecord, TeenBasePublic
from app.modules.videos.schemas import VideoItem

MAX_BATCH_OPS = 400

_PII_BLOCKLIST_KEYS: frozenset[str] = frozenset(
    {
        "email",
        "e-mail",
        "name",
        "display_name",
        "requester_name",
        "phone",
        "telefone",
        "whatsapp",
        "handle",
        "uid",
        "token",
        "id_token",
        "password",
        "secret",
        "ip",
    }
)


class AnalyticsUnavailableError(Exception):
    """Erro disparado quando a API GA4 está indisponível ou não configurada."""


class DriveError(Exception):
    """Falha ao consultar o Google Drive (``status`` HTTP do upstream)."""

    def __init__(self, status: int, message: str, reason: str = "") -> None:
        super().__init__(message)
        self.status = status
        self.reason = reason


class YouTubeSyncError(Exception):
    """Falha ao consultar a YouTube Data API ou integração não configurada."""

    def __init__(self, message: str, *, configured: bool = True) -> None:
        super().__init__(message)
        self.configured = configured


class RoleTargetNotFoundError(LookupError):
    """UID/e-mail informado não corresponde a nenhum usuário do Firebase Auth."""


class DriveExportTooLargeError(Exception):
    """Erro disparado quando exportação Google Slides excede o limite de 10 MB."""


class StorageClient(Protocol):
    """Contrato injetável para operações no Firebase Storage."""

    async def upload_bytes(self, path: str, data: bytes, content_type: str) -> str:
        """Grava bytes no caminho especificado e retorna URL/caminho público."""
        ...

    async def list_files(self) -> list[StorageFileInfo]:
        """Lista todos os objetos do bucket."""
        ...

    async def delete_files(self, paths: Sequence[str]) -> list[str]:
        """Remove objetos pelo caminho relativo e retorna os removidos."""
        ...


class InMemoryStorageClient:
    """Implementação in-memory de StorageClient para testes unitários."""

    def __init__(self, files: dict[str, bytes] | None = None) -> None:
        self._files: dict[str, tuple[bytes, str]] = {}
        if files:
            for path, content in files.items():
                self._files[path] = (content, "application/octet-stream")

    @staticmethod
    def _folder_for(path: str) -> str:
        if "/" in path:
            return path.split("/", 1)[0] + "/"
        return "root/"

    async def upload_bytes(self, path: str, data: bytes, content_type: str) -> str:
        self._files[path] = (data, content_type)
        return f"https://storage.googleapis.com/lamed-148.appspot.com/{path}"

    async def list_files(self) -> list[StorageFileInfo]:
        return [
            StorageFileInfo(
                path=path,
                folder=self._folder_for(path),
                size_bytes=len(data),
                content_type=ctype,
            )
            for path, (data, ctype) in sorted(self._files.items())
        ]

    async def delete_files(self, paths: Sequence[str]) -> list[str]:
        deleted: list[str] = []
        for path in paths:
            if path in self._files:
                del self._files[path]
                deleted.append(path)
        return deleted

    def get_bytes(self, path: str) -> bytes | None:
        """Helper de inspeção para testes unitários."""
        entry = self._files.get(path)
        return entry[0] if entry is not None else None


@dataclass(frozen=True)
class DriveFileMeta:
    """Metadado de arquivo retornado pela listagem da pasta do Google Drive."""

    file_id: str
    name: str
    mime_type: str
    size_bytes: int
    web_view_link: str | None = None
    content: bytes = b""
    export_bytes: bytes | None = None
    export_too_large: bool = False


class DriveClient(Protocol):
    """Contrato injetável somente-leitura para Google Drive."""

    async def list_folder_files(self, folder_id: str) -> list[DriveFileMeta]:
        """Lista metadados dos arquivos de uma pasta do Drive."""
        ...

    async def download_file(self, file_id: str) -> bytes:
        """Baixa conteúdo binário de um arquivo comum do Drive."""
        ...

    async def export_file(self, file_id: str, mime_type: str) -> bytes:
        """Exporta arquivo Google Workspace (ex.: Google Slides) via files.export."""
        ...


class InMemoryDriveClient:
    """Implementação in-memory determinística de DriveClient."""

    def __init__(self, folders: dict[str, Sequence[DriveFileMeta]] | None = None) -> None:
        self._folders: dict[str, list[DriveFileMeta]] = {
            k: list(v) for k, v in (folders or {}).items()
        }
        self._by_id: dict[str, DriveFileMeta] = {
            item.file_id: item for items in self._folders.values() for item in items
        }

    async def list_folder_files(self, folder_id: str) -> list[DriveFileMeta]:
        return list(self._folders.get(folder_id, []))

    async def download_file(self, file_id: str) -> bytes:
        item = self._by_id.get(file_id)
        if item is None:
            raise FileNotFoundError(f"Drive file '{file_id}' not found")
        return item.content

    async def export_file(self, file_id: str, mime_type: str) -> bytes:
        item = self._by_id.get(file_id)
        if item is None:
            raise FileNotFoundError(f"Drive file '{file_id}' not found")
        if item.export_too_large:
            raise DriveExportTooLargeError("Google Slides export exceeds 10 MB limit")
        if item.export_bytes is not None:
            return item.export_bytes
        return item.content


class AnalyticsProvider(Protocol):
    """Contrato injetável para métricas GA4 do painel administrativo."""

    async def get_overview(self) -> AnalyticsOverviewResponse: ...

    async def get_realtime(self) -> AnalyticsRealtimeResponse: ...

    async def get_top_content(self) -> AnalyticsTopContentResponse: ...

    async def get_traffic_sources(self) -> AnalyticsTrafficSourcesResponse: ...


class InMemoryAnalyticsProvider:
    """Provedor in-memory de Analytics com suporte a simulação de indisponibilidade."""

    def __init__(self, *, available: bool = True) -> None:
        self.available = available

    async def get_overview(self) -> AnalyticsOverviewResponse:
        if not self.available:
            raise AnalyticsUnavailableError("GA4 indisponível")
        return AnalyticsOverviewResponse(
            visitors_30d=1240,
            pageviews_30d=4890,
            degraded=False,
            source="ga4",
        )

    async def get_realtime(self) -> AnalyticsRealtimeResponse:
        if not self.available:
            raise AnalyticsUnavailableError("GA4 indisponível")
        return AnalyticsRealtimeResponse(active_users=14, degraded=False, source="ga4")

    async def get_top_content(self) -> AnalyticsTopContentResponse:
        if not self.available:
            raise AnalyticsUnavailableError("GA4 indisponível")
        return AnalyticsTopContentResponse(
            items=[
                TopContentItem(path="/guia-de-estudos", title="Guia de Estudos", views=980),
                TopContentItem(path="/abracos", title="Abraços do Lamed", views=610),
            ],
            degraded=False,
            source="ga4",
        )

    async def get_traffic_sources(self) -> AnalyticsTrafficSourcesResponse:
        if not self.available:
            raise AnalyticsUnavailableError("GA4 indisponível")
        return AnalyticsTrafficSourcesResponse(
            items=[
                TrafficSourceItem(source="youtube", medium="video", sessions=540),
                TrafficSourceItem(source="google", medium="organic", sessions=410),
            ],
            degraded=False,
            source="ga4",
        )


class YouTubeSyncClient(Protocol):
    """Contrato injetável de sincronização incremental/histórica do YouTube."""

    async def fetch_videos(self, *, historical: bool) -> list[VideoItem]:
        """Retorna lista de vídeos para sincronização."""
        ...


class InMemoryYouTubeSyncClient:
    """Cliente in-memory de sincronização do YouTube."""

    def __init__(
        self,
        incremental_videos: Sequence[VideoItem] = (),
        historical_videos: Sequence[VideoItem] = (),
    ) -> None:
        self._incremental = list(incremental_videos)
        self._historical = list(historical_videos)

    async def fetch_videos(self, *, historical: bool) -> list[VideoItem]:
        return list(self._historical if historical else self._incremental)


class RoleManager(Protocol):
    """Contrato injetável para gestão de Custom Claims RBAC no Firebase Auth."""

    async def get_custom_claims(self, uid: str) -> dict[str, Any]: ...

    async def set_role(self, uid: str, role: AdminRole | None) -> dict[str, Any]:
        """Atribui ou revoga ``role`` preservando demais claims."""
        ...

    async def resolve_uid(self, target: str) -> str:
        """Resolve UID ou e-mail para UID (``RoleTargetNotFoundError`` se inexistente)."""
        ...

    async def list_roles(self) -> list[dict[str, Any]]:
        """Lista usuários com papel admin/editor (``uid``, ``role``, ``email``)."""
        ...


class InMemoryRoleManager:
    """Implementação in-memory de RoleManager com merge seguro de claims."""

    def __init__(self, initial_claims: dict[str, dict[str, Any]] | None = None) -> None:
        self._claims: dict[str, dict[str, Any]] = {
            uid: dict(claims) for uid, claims in (initial_claims or {}).items()
        }

    def get_claims_sync(self, uid: str) -> dict[str, Any]:
        """Helper síncrono de inspeção para testes unitários."""
        return dict(self._claims.get(uid, {}))

    async def get_custom_claims(self, uid: str) -> dict[str, Any]:
        return dict(self._claims.get(uid, {}))

    async def resolve_uid(self, target: str) -> str:
        return target.strip()

    async def list_roles(self) -> list[dict[str, Any]]:
        return [
            {"uid": uid, "role": claims["role"]}
            for uid, claims in self._claims.items()
            if claims.get("role") in ("admin", "editor")
        ]

    async def set_role(self, uid: str, role: AdminRole | None) -> dict[str, Any]:
        merged = dict(self._claims.get(uid, {}))
        if role is None:
            merged.pop("role", None)
        else:
            merged["role"] = role
        self._claims[uid] = merged
        return dict(merged)


class AuditLogRepository(Protocol):
    """Contrato imutável de gravação e consulta de audit_logs sem PII."""

    async def append(self, entry: AuditLogEntry) -> AuditLogEntry: ...

    async def list_logs(
        self,
        *,
        action: str | None = None,
        resource_type: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[AuditLogEntry], int]: ...


def _sanitize_audit_metadata(
    metadata: dict[str, str | int | bool] | None,
) -> dict[str, str | int | bool]:
    if not metadata:
        return {}
    return {
        key: value for key, value in metadata.items() if key.casefold() not in _PII_BLOCKLIST_KEYS
    }


class InMemoryAuditLogRepository:
    """Repositório in-memory de audit_logs com filtragem anti-PII."""

    def __init__(self) -> None:
        self.items: list[AuditLogEntry] = []

    async def append(self, entry: AuditLogEntry) -> AuditLogEntry:
        sanitized = entry.model_copy(update={"metadata": _sanitize_audit_metadata(entry.metadata)})
        self.items.append(sanitized)
        return sanitized

    async def list_logs(
        self,
        *,
        action: str | None = None,
        resource_type: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[AuditLogEntry], int]:
        filtered = list(self.items)
        if action:
            filtered = [item for item in filtered if item.action == action]
        if resource_type:
            filtered = [item for item in filtered if item.resource_type == resource_type]
        filtered.sort(key=lambda item: item.timestamp, reverse=True)
        total = len(filtered)
        return filtered[offset : offset + limit], total


class AdminContentStore(Protocol):
    """Contrato unificado de persistência administrativa e recálculo de meta/*."""

    async def create_article(self, record: ArticleRecord) -> ArticleRecord: ...

    async def get_article(self, article_id: str) -> ArticleRecord | None: ...

    async def save_article(self, record: ArticleRecord) -> ArticleRecord: ...

    async def delete_article(self, article_id: str) -> bool: ...

    async def list_articles(self) -> list[ArticleRecord]: ...

    async def create_bundle(self, record: BundleRecord) -> BundleRecord: ...

    async def get_bundle(self, bundle_id: str) -> BundleRecord | None: ...

    async def save_bundle(self, record: BundleRecord) -> BundleRecord: ...

    async def delete_bundle(self, bundle_id: str) -> bool: ...

    async def list_bundles(self) -> list[BundleRecord]: ...

    async def upsert_videos_chunk(self, chunk: Sequence[VideoItem]) -> int: ...

    async def get_video(self, video_id: str) -> VideoItem | None: ...

    async def save_video(self, video: VideoItem) -> VideoItem: ...

    async def list_videos(self) -> list[VideoItem]: ...

    async def get_teen_base(self, base_id: str) -> TeenBasePublic | None: ...

    async def save_teen_base(
        self,
        base: TeenBasePublic,
        *,
        first_hug_at: datetime | None = None,
    ) -> TeenBasePublic: ...

    async def get_first_hug_at(self, base_id: str) -> datetime | None: ...

    async def upsert_teen_bases_chunk(
        self,
        chunk: Sequence[TeenBasePublic],
    ) -> tuple[int, int]: ...

    async def list_teen_bases(self) -> list[TeenBasePublic]: ...

    async def list_hug_requests(
        self, status_filter: str | None = None
    ) -> list[HugRequestRecord]: ...

    async def get_hug_request(self, request_id: str) -> HugRequestRecord | None: ...

    async def save_hug_request(self, record: HugRequestRecord) -> HugRequestRecord: ...

    async def recalculate_abracos_kpis(self, now: datetime) -> AbracosKpis: ...

    async def recalculate_all_meta(
        self,
        now: datetime,
    ) -> tuple[HomeSummaryMeta, HomeStats, AbracosKpis]: ...

    async def mark_youtube_sync(self, synced_at: datetime) -> None: ...

    async def get_system_timestamps(self) -> tuple[datetime | None, datetime | None]: ...


def _dt_key(dt: datetime | None) -> float:
    if dt is None:
        return 0.0
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
    return aware.timestamp()


def compute_vertical_home_meta(
    articles: Sequence[ArticleRecord],
    bundles: Sequence[BundleRecord],
    videos: Sequence[VideoItem],
    *,
    vertical: Vertical,
    now: datetime,
) -> tuple[HomeSummaryMeta, HomeStats]:
    """Calcula ``HomeSummaryMeta`` e ``HomeStats`` segregados para uma vertical."""
    active_articles = [
        a for a in articles if a.is_active and getattr(a, "vertical", DEFAULT_VERTICAL) == vertical
    ]
    active_bundles = [
        b for b in bundles if b.is_active and getattr(b, "vertical", DEFAULT_VERTICAL) == vertical
    ]
    active_videos = [
        v for v in videos if v.is_active and getattr(v, "vertical", DEFAULT_VERTICAL) == vertical
    ]

    active_articles.sort(key=lambda a: (_dt_key(a.published_at), a.id), reverse=True)
    active_bundles.sort(
        key=lambda b: (b.year or 0, b.quarter or 0, b.week_number or 0, b.id),
        reverse=True,
    )
    active_videos.sort(key=lambda v: (_dt_key(v.published_at), v.id), reverse=True)

    latest_bundle = (
        BundleSummary.model_validate(active_bundles[0].model_dump()) if active_bundles else None
    )
    latest_articles = [ArticleSummary.model_validate(a.model_dump()) for a in active_articles[:5]]
    home_videos = [v for v in active_videos if not v.is_short][:3] + [
        v for v in active_videos if v.is_short
    ][:4]
    latest_videos = [
        HomeVideoSummary(
            id=v.id,
            title=v.title,
            video_id=v.id,
            thumbnail_url=v.thumbnail_url,
            is_short=v.is_short,
            quarter_key=v.quarter_key,
            lesson_key=v.lesson_key,
            published_at=v.published_at,
        )
        for v in home_videos
    ]

    summary = HomeSummaryMeta(
        latest_bundle=latest_bundle,
        latest_articles=latest_articles,
        latest_videos=latest_videos,
        updated_at=now,
    )
    stats = HomeStats(
        total_articles=len(active_articles),
        total_bundles=len(active_bundles),
        total_videos=sum(1 for v in active_videos if not v.is_short),
        total_shorts=sum(1 for v in active_videos if v.is_short),
        updated_at=now,
    )
    return summary, stats


class InMemoryAdminContentStore:
    """Store in-memory completo para operações administrativas e testes determinísticos."""

    def __init__(
        self,
        *,
        articles: Sequence[ArticleRecord] = (),
        bundles: Sequence[BundleRecord] = (),
        videos: Sequence[VideoItem] = (),
        teen_bases: Sequence[TeenBasePublic] = (),
        hug_requests: Sequence[HugRequestRecord] = (),
    ) -> None:
        self.articles: dict[str, ArticleRecord] = {item.id: item for item in articles}
        self.bundles: dict[str, BundleRecord] = {item.id: item for item in bundles}
        self.videos: dict[str, VideoItem] = {item.id: item for item in videos}
        self.teen_bases: dict[str, TeenBasePublic] = {item.id: item for item in teen_bases}
        self._teen_base_by_norm_key: dict[str, str] = {
            item.normalized_key: item.id for item in teen_bases
        }
        self._first_hug_at: dict[str, datetime] = {
            item.id: item.last_hug_at for item in teen_bases if item.last_hug_at is not None
        }
        self.hug_requests: dict[str, HugRequestRecord] = {item.id: item for item in hug_requests}
        self.abracos_kpis: AbracosKpis = compute_abracos_kpis(list(self.teen_bases.values()))
        self.home_stats: HomeStats = HomeStats()
        self.home_summary_meta: HomeSummaryMeta = HomeSummaryMeta()
        self.home_stats_by_vertical: dict[Vertical, HomeStats] = {
            v: HomeStats() for v in VALID_VERTICALS
        }
        self.home_summary_meta_by_vertical: dict[Vertical, HomeSummaryMeta] = {
            v: HomeSummaryMeta() for v in VALID_VERTICALS
        }
        self.recorded_batch_sizes: list[int] = []
        self.last_youtube_sync_at: datetime | None = None
        self.last_cache_rebuild_at: datetime | None = None

    async def create_article(self, record: ArticleRecord) -> ArticleRecord:
        self.articles[record.id] = record
        return record

    async def get_article(self, article_id: str) -> ArticleRecord | None:
        return self.articles.get(article_id)

    async def save_article(self, record: ArticleRecord) -> ArticleRecord:
        self.articles[record.id] = record
        return record

    async def delete_article(self, article_id: str) -> bool:
        return self.articles.pop(article_id, None) is not None

    async def list_articles(self) -> list[ArticleRecord]:
        return list(self.articles.values())

    async def create_bundle(self, record: BundleRecord) -> BundleRecord:
        self.bundles[record.id] = record
        return record

    async def get_bundle(self, bundle_id: str) -> BundleRecord | None:
        return self.bundles.get(bundle_id)

    async def save_bundle(self, record: BundleRecord) -> BundleRecord:
        self.bundles[record.id] = record
        return record

    async def delete_bundle(self, bundle_id: str) -> bool:
        return self.bundles.pop(bundle_id, None) is not None

    async def list_bundles(self) -> list[BundleRecord]:
        return list(self.bundles.values())

    async def upsert_videos_chunk(self, chunk: Sequence[VideoItem]) -> int:
        if len(chunk) > MAX_BATCH_OPS:
            raise ValueError(f"Batch size {len(chunk)} exceeds {MAX_BATCH_OPS}")
        self.recorded_batch_sizes.append(len(chunk))
        for item in chunk:
            self.videos[item.id] = item
        return len(chunk)

    async def get_video(self, video_id: str) -> VideoItem | None:
        return self.videos.get(video_id)

    async def save_video(self, video: VideoItem) -> VideoItem:
        self.videos[video.id] = video
        return video

    async def list_videos(self) -> list[VideoItem]:
        return list(self.videos.values())

    async def get_teen_base(self, base_id: str) -> TeenBasePublic | None:
        return self.teen_bases.get(base_id)

    async def save_teen_base(
        self,
        base: TeenBasePublic,
        *,
        first_hug_at: datetime | None = None,
    ) -> TeenBasePublic:
        self.teen_bases[base.id] = base
        self._teen_base_by_norm_key[base.normalized_key] = base.id
        if first_hug_at is not None:
            self._first_hug_at[base.id] = first_hug_at
        elif base.id not in self._first_hug_at and base.last_hug_at is not None:
            self._first_hug_at[base.id] = base.last_hug_at
        return base

    async def get_first_hug_at(self, base_id: str) -> datetime | None:
        return self._first_hug_at.get(base_id)

    async def upsert_teen_bases_chunk(
        self,
        chunk: Sequence[TeenBasePublic],
    ) -> tuple[int, int]:
        if len(chunk) > MAX_BATCH_OPS:
            raise ValueError(f"Batch size {len(chunk)} exceeds {MAX_BATCH_OPS}")
        self.recorded_batch_sizes.append(len(chunk))
        created = 0
        updated = 0
        for row in chunk:
            existing_id = self._teen_base_by_norm_key.get(row.normalized_key)
            if existing_id is not None and existing_id in self.teen_bases:
                updated_row = row.model_copy(update={"id": existing_id})
                self.teen_bases[existing_id] = updated_row
                updated += 1
            else:
                assigned_id = row.id or f"tb-{uuid4().hex[:12]}"
                saved = row.model_copy(update={"id": assigned_id})
                self.teen_bases[assigned_id] = saved
                self._teen_base_by_norm_key[saved.normalized_key] = assigned_id
                if saved.last_hug_at is not None:
                    self._first_hug_at[assigned_id] = saved.last_hug_at
                created += 1
        return created, updated

    async def list_teen_bases(self) -> list[TeenBasePublic]:
        return list(self.teen_bases.values())

    async def list_hug_requests(self, status_filter: str | None = None) -> list[HugRequestRecord]:
        items = list(self.hug_requests.values())
        if status_filter:
            items = [item for item in items if item.status == status_filter]
        items.sort(key=lambda item: item.created_at, reverse=True)
        return items

    async def get_hug_request(self, request_id: str) -> HugRequestRecord | None:
        return self.hug_requests.get(request_id)

    async def save_hug_request(self, record: HugRequestRecord) -> HugRequestRecord:
        self.hug_requests[record.id] = record
        return record

    async def recalculate_abracos_kpis(self, now: datetime) -> AbracosKpis:
        self.abracos_kpis = compute_abracos_kpis(
            list(self.teen_bases.values()),
            updated_at=now,
        )
        return self.abracos_kpis

    async def recalculate_all_meta(
        self,
        now: datetime,
    ) -> tuple[HomeSummaryMeta, HomeStats, AbracosKpis]:
        articles = list(self.articles.values())
        bundles = list(self.bundles.values())
        videos = list(self.videos.values())

        for vertical in VALID_VERTICALS:
            summary, stats = compute_vertical_home_meta(
                articles, bundles, videos, vertical=vertical, now=now
            )
            self.home_summary_meta_by_vertical[vertical] = summary
            self.home_stats_by_vertical[vertical] = stats

        self.home_summary_meta = self.home_summary_meta_by_vertical[DEFAULT_VERTICAL]
        self.home_stats = self.home_stats_by_vertical[DEFAULT_VERTICAL]
        self.abracos_kpis = await self.recalculate_abracos_kpis(now)
        self.last_cache_rebuild_at = now
        return self.home_summary_meta, self.home_stats, self.abracos_kpis

    async def mark_youtube_sync(self, synced_at: datetime) -> None:
        self.last_youtube_sync_at = synced_at

    async def get_system_timestamps(self) -> tuple[datetime | None, datetime | None]:
        return self.last_youtube_sync_at, self.last_cache_rebuild_at
