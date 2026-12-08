"""Casos de uso administrativos (Drive Import, CRUDs, YouTube, Abraços, Storage, Audit)."""

import csv
import io
import os
import re
import tempfile
import zipfile
from collections.abc import Callable, Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path, PurePosixPath
from typing import Literal
from uuid import uuid4

from fastapi import status

from app.core.auth import ProblemHTTPException, SessionUser, hash_uid
from app.core.cache import SingleFlightCache
from app.core.sanitizer import sanitize_rich_html
from app.modules.admin.repositories import (
    MAX_BATCH_OPS,
    AdminContentStore,
    AnalyticsProvider,
    AnalyticsUnavailableError,
    AuditLogRepository,
    DriveClient,
    DriveExportTooLargeError,
    DriveFileMeta,
    RoleManager,
    StorageClient,
    YouTubeSyncClient,
)
from app.modules.admin.schemas import (
    AdminArticleCreate,
    AdminArticleUpdate,
    AdminBundleCreate,
    AdminBundleUpdate,
    AdminVideoPatch,
    AnalyticsOverviewResponse,
    AnalyticsRealtimeResponse,
    AnalyticsStatusResponse,
    AnalyticsTopContentResponse,
    AnalyticsTrafficSourcesResponse,
    AuditLogEntry,
    AuditLogListResponse,
    CacheRebuildResponse,
    DeleteResultResponse,
    DriveImportRequest,
    DriveImportResponse,
    StorageFileInfo,
    StorageInventoryResponse,
    StorageOrphansDeleteResponse,
    TeenBaseImportRequest,
    TeenBaseImportResponse,
    TeenBaseImportRow,
    TeenBaseIncrementResponse,
    TeenBaseMergeResponse,
    UserRoleAssignResponse,
    YouTubeSyncResponse,
)
from app.modules.articles.schemas import ArticleRecord
from app.modules.bundles.schemas import BundleRecord, BundleResource
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.schemas import (
    BRAZILIAN_UFS,
    HUG_REQUEST_TTL_DAYS,
    HugRequestRecord,
    HugRequestStatus,
    TeenBasePublic,
)
from app.modules.videos.schemas import VideoItem

FOLDER_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{10,64}$")
LESSON_KEY_RE = re.compile(r"^\d{4}-Q[1-4]-L\d{2}$")

MAX_ZIP_BYTES = 80 * 1024 * 1024
SLIDES_MIME = "application/vnd.google-apps.presentation"
SLIDES_EXPORT_MIME = (
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
)
PROHIBITED_VIDEO_EXTENSIONS: frozenset[str] = frozenset({".mp4", ".mov"})
PROHIBITED_VIDEO_MIMES: frozenset[str] = frozenset({"video/mp4", "video/quicktime"})
ALLOWED_BUNDLE_EXTENSIONS: frozenset[str] = frozenset(
    {
        ".pdf",
        ".pptx",
        ".ppt",
        ".docx",
        ".doc",
        ".txt",
        ".md",
        ".csv",
        ".json",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
        ".svg",
        ".mp3",
        ".m4a",
        ".wav",
    }
)
IMAGE_EXTENSIONS: frozenset[str] = frozenset({".png", ".jpg", ".jpeg", ".webp"})
KNOWN_STORAGE_PREFIXES: tuple[str, ...] = ("covers/", "bundles-zips/", "about/")


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _chunked[T](items: Sequence[T], size: int = MAX_BATCH_OPS) -> list[list[T]]:
    return [list(items[idx : idx + size]) for idx in range(0, len(items), size)]


def _sanitize_filename(raw_name: str) -> str:
    normalized = raw_name.replace("\\", "/")
    base = os.path.basename(PurePosixPath(normalized).name).strip()
    if base in {"", ".", ".."}:
        return ""
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", base)
    return cleaned.lstrip(".")


def _parse_lesson_key(lesson_key: str) -> tuple[int, int, int]:
    year_str, quarter_str, week_str = lesson_key.split("-")
    return int(year_str), int(quarter_str[1:]), int(week_str[1:])


def _classify_resource_type(ext: str, filename: str) -> str:
    lower_name = filename.casefold()
    if ext == ".pdf":
        return "pdf"
    if ext in {".pptx", ".ppt"}:
        return "slides"
    if ext in {".mp3", ".m4a", ".wav"}:
        return "audio"
    if ext in IMAGE_EXTENSIONS:
        return "mindmap" if "mapa" in lower_name or "mind" in lower_name else "infographic"
    return "document"


def _is_video_file(item: DriveFileMeta, ext: str) -> bool:
    return ext in PROHIBITED_VIDEO_EXTENSIONS or item.mime_type.lower() in PROHIBITED_VIDEO_MIMES


async def _record_audit(
    audit_repo: AuditLogRepository,
    *,
    actor: SessionUser,
    action: str,
    resource_type: str,
    resource_id: str,
    now: datetime,
    metadata: dict[str, str | int | bool] | None = None,
) -> None:
    entry = AuditLogEntry(
        id=f"aud-{uuid4().hex[:12]}",
        actor_uid_hash=actor.uid_hash,
        actor_role=actor.role,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        timestamp=now,
        metadata=metadata or {},
    )
    await audit_repo.append(entry)


def _invalidate_content_caches(cache: SingleFlightCache) -> None:
    for prefix in ("articles:", "bundles:", "videos:", "teen_bases:", "home:"):
        cache.invalidate_prefix(prefix)


def _extract_storage_path(url_or_path: str | None) -> str | None:
    if not url_or_path:
        return None
    cleaned = url_or_path.strip()
    for prefix in KNOWN_STORAGE_PREFIXES:
        idx = cleaned.find(prefix)
        if idx != -1:
            return cleaned[idx:]
    return cleaned if "/" in cleaned and not cleaned.startswith("http") else None


class ImportDriveFolderUseCase:
    """Importa Pasta Mágica do Google Drive, gera ZIP seguro <= 80 MB e salva no Storage."""

    def __init__(
        self,
        *,
        drive_client: DriveClient,
        storage_client: StorageClient,
        audit_repo: AuditLogRepository,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._drive = drive_client
        self._storage = storage_client
        self._audit = audit_repo
        self._clock = clock

    async def execute(
        self,
        payload: DriveImportRequest,
        *,
        actor: SessionUser,
        instance: str = "/admin/bundles/import-drive-folder",
    ) -> DriveImportResponse:
        if not FOLDER_ID_RE.fullmatch(payload.folder_id):
            raise ProblemHTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                title="Unprocessable Content",
                detail="folder_id inválido para Google Drive.",
                type_uri="https://lamed148.com.br/problems/invalid-folder-id",
                instance=instance,
            )
        if not LESSON_KEY_RE.fullmatch(payload.lesson_key):
            raise ProblemHTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                title="Unprocessable Content",
                detail="lesson_key deve seguir o formato YYYY-Q#-L##.",
                type_uri="https://lamed148.com.br/problems/invalid-lesson-key",
                instance=instance,
            )

        files = await self._drive.list_folder_files(payload.folder_id)

        eligible_non_video: list[tuple[DriveFileMeta, str, str]] = []
        related_video_urls: list[str] = []
        precheck_bytes = 0

        for item in files:
            safe_name = _sanitize_filename(item.name)
            if not safe_name:
                continue
            ext = Path(safe_name).suffix.casefold()
            if _is_video_file(item, ext):
                link = item.web_view_link or f"https://drive.google.com/file/d/{item.file_id}/view"
                related_video_urls.append(link)
                continue

            if item.mime_type == SLIDES_MIME and not ext:
                safe_name = f"{safe_name}.pptx"
                ext = ".pptx"

            if ext not in ALLOWED_BUNDLE_EXTENSIONS:
                continue

            precheck_bytes += max(0, item.size_bytes)
            eligible_non_video.append((item, safe_name, ext))

        if precheck_bytes > MAX_ZIP_BYTES:
            raise ProblemHTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                title="Payload Too Large",
                detail="Pacote do Drive excede o limite máximo de 80 MB.",
                type_uri="https://lamed148.com.br/problems/payload-too-large",
                instance=instance,
            )

        resources: list[BundleResource] = []
        resource_types: list[str] = []
        zip_entries: list[str] = []
        used_names: set[str] = set()
        thumbnail_url: str | None = None

        fd, tmp_path = tempfile.mkstemp(prefix="lamed_bundle_", suffix=".zip")
        os.close(fd)
        try:
            cumulative_bytes = 0
            with zipfile.ZipFile(tmp_path, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
                for item, safe_name, ext in eligible_non_video:
                    entry_name = safe_name
                    counter = 1
                    while entry_name in used_names:
                        stem = Path(safe_name).stem
                        entry_name = f"{stem}_{counter}{ext}"
                        counter += 1

                    if item.mime_type == SLIDES_MIME:
                        try:
                            content = await self._drive.export_file(
                                item.file_id, SLIDES_EXPORT_MIME
                            )
                        except DriveExportTooLargeError:
                            fallback_url = (
                                item.web_view_link
                                or f"https://drive.google.com/file/d/{item.file_id}/view"
                            )
                            resources.append(
                                BundleResource(
                                    title=Path(entry_name).stem,
                                    type="slides",
                                    url=fallback_url,
                                )
                            )
                            if "slides" not in resource_types:
                                resource_types.append("slides")
                            continue
                    else:
                        content = await self._drive.download_file(item.file_id)

                    cumulative_bytes += len(content)
                    if cumulative_bytes > MAX_ZIP_BYTES:
                        raise ProblemHTTPException(
                            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                            title="Payload Too Large",
                            detail="Conteúdo baixado excede o limite de 80 MB.",
                            type_uri="https://lamed148.com.br/problems/payload-too-large",
                            instance=instance,
                        )

                    used_names.add(entry_name)
                    zf.writestr(entry_name, content)
                    zip_entries.append(entry_name)

                    rtype = _classify_resource_type(ext, entry_name)
                    if rtype not in resource_types:
                        resource_types.append(rtype)

                    preview_url: str | None = None
                    if ext in IMAGE_EXTENSIONS:
                        mirror_path = f"covers/bundles/{payload.lesson_key}/{entry_name}"
                        try:
                            preview_url = await self._storage.upload_bytes(
                                mirror_path, content, item.mime_type or "image/webp"
                            )
                        except Exception as exc:
                            raise ProblemHTTPException(
                                status_code=status.HTTP_502_BAD_GATEWAY,
                                title="Bad Gateway",
                                detail="Falha ao espelhar imagem no Storage.",
                                type_uri="https://lamed148.com.br/problems/storage-error",
                                instance=instance,
                            ) from exc
                        if thumbnail_url is None:
                            thumbnail_url = preview_url

                    resources.append(
                        BundleResource(
                            title=Path(entry_name).stem,
                            type=rtype,
                            url=item.web_view_link
                            or f"https://drive.google.com/file/d/{item.file_id}/view",
                            preview_url=preview_url,
                        )
                    )

            zip_bytes = Path(tmp_path).read_bytes()
            if len(zip_bytes) > MAX_ZIP_BYTES:
                raise ProblemHTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    title="Payload Too Large",
                    detail="Arquivo ZIP gerado excede 80 MB.",
                    type_uri="https://lamed148.com.br/problems/payload-too-large",
                    instance=instance,
                )

            zip_path = f"bundles-zips/{payload.lesson_key}.zip"
            try:
                zip_url = await self._storage.upload_bytes(
                    zip_path, zip_bytes, "application/zip"
                )
            except Exception as exc:
                raise ProblemHTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    title="Bad Gateway",
                    detail="Falha ao gravar arquivo ZIP no Storage.",
                    type_uri="https://lamed148.com.br/problems/storage-error",
                    instance=instance,
                ) from exc
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

        year, quarter, week_number = _parse_lesson_key(payload.lesson_key)
        await _record_audit(
            self._audit,
            actor=actor,
            action="import_drive_folder",
            resource_type="bundle",
            resource_id=payload.lesson_key,
            now=self._clock(),
            metadata={
                "entries_count": len(zip_entries),
                "zip_size_bytes": len(zip_bytes),
            },
        )
        return DriveImportResponse(
            status="draft",
            lesson_key=payload.lesson_key,
            year=year,
            quarter=quarter,
            week_number=week_number,
            zip_path=zip_path,
            zip_url=zip_url,
            zip_size_bytes=len(zip_bytes),
            zip_entries=zip_entries,
            resource_types=resource_types,
            resources=resources,
            related_video_urls=related_video_urls,
            thumbnail_url=thumbnail_url,
        )


class AdminArticlesUseCase:
    """CRUD administrativo de Artigos com sanitização nh3 e auditoria."""

    def __init__(
        self,
        *,
        store: AdminContentStore,
        audit_repo: AuditLogRepository,
        cache: SingleFlightCache,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._store = store
        self._audit = audit_repo
        self._cache = cache
        self._clock = clock

    async def create(self, payload: AdminArticleCreate, *, actor: SessionUser) -> ArticleRecord:
        now = self._clock()
        record = ArticleRecord(
            id=f"art-{uuid4().hex[:12]}",
            title=payload.title.strip(),
            subtitle=payload.subtitle,
            summary=payload.summary,
            content=sanitize_rich_html(payload.content),
            cover_image=payload.cover_image,
            tags=list(payload.tags),
            author=payload.author,
            slug=payload.slug,
            reading_time_minutes=payload.reading_time_minutes,
            pillar=payload.pillar,
            books=list(payload.books),
            series_id=payload.series_id,
            lesson_key=payload.lesson_key,
            highlights=list(payload.highlights),
            published_at=payload.published_at or (now if payload.is_active else None),
            is_active=payload.is_active,
            created_at=now,
            updated_at=now,
        )
        saved = await self._store.create_article(record)
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="create_article",
            resource_type="article",
            resource_id=saved.id,
            now=now,
            metadata={"is_active": saved.is_active},
        )
        return saved

    async def update(
        self,
        article_id: str,
        payload: AdminArticleUpdate,
        *,
        actor: SessionUser,
    ) -> ArticleRecord:
        existing = await self._store.get_article(article_id)
        if existing is None:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Article '{article_id}' not found.",
                type_uri="https://lamed148.com.br/problems/article-not-found",
                instance=f"/admin/articles/{article_id}",
            )
        updates = payload.model_dump(exclude_unset=True)
        if "content" in updates and updates["content"] is not None:
            updates["content"] = sanitize_rich_html(updates["content"])
        now = self._clock()
        updates["updated_at"] = now
        updated = existing.model_copy(update=updates)
        saved = await self._store.save_article(updated)
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="update_article",
            resource_type="article",
            resource_id=saved.id,
            now=now,
            metadata={"is_active": saved.is_active},
        )
        return saved

    async def delete(self, article_id: str, *, actor: SessionUser) -> DeleteResultResponse:
        deleted = await self._store.delete_article(article_id)
        if not deleted:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Article '{article_id}' not found.",
                type_uri="https://lamed148.com.br/problems/article-not-found",
                instance=f"/admin/articles/{article_id}",
            )
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="delete_article",
            resource_type="article",
            resource_id=article_id,
            now=self._clock(),
        )
        return DeleteResultResponse(deleted=True, id=article_id)


class AdminBundlesUseCase:
    """CRUD administrativo de Bundles com sanitização nh3 e auditoria."""

    def __init__(
        self,
        *,
        store: AdminContentStore,
        audit_repo: AuditLogRepository,
        cache: SingleFlightCache,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._store = store
        self._audit = audit_repo
        self._cache = cache
        self._clock = clock

    async def create(self, payload: AdminBundleCreate, *, actor: SessionUser) -> BundleRecord:
        now = self._clock()
        record = BundleRecord(
            id=f"bnd-{uuid4().hex[:12]}",
            title=payload.title.strip(),
            description=payload.description,
            week_number=payload.week_number,
            year=payload.year,
            quarter=payload.quarter,
            lesson_key=payload.lesson_key,
            author=payload.author,
            video_id=payload.video_id,
            thumbnail_url=payload.thumbnail_url,
            zip_url=payload.zip_url,
            resource_types=list(payload.resource_types),
            resources_count=len(payload.resources),
            published_at=payload.published_at or (now if payload.is_active else None),
            article_content=sanitize_rich_html(payload.article_content),
            article_url=payload.article_url,
            resources=list(payload.resources),
            related_video_urls=list(payload.related_video_urls),
            is_active=payload.is_active,
            created_at=now,
            updated_at=now,
        )
        saved = await self._store.create_bundle(record)
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="create_bundle",
            resource_type="bundle",
            resource_id=saved.id,
            now=now,
            metadata={"is_active": saved.is_active},
        )
        return saved

    async def update(
        self,
        bundle_id: str,
        payload: AdminBundleUpdate,
        *,
        actor: SessionUser,
    ) -> BundleRecord:
        existing = await self._store.get_bundle(bundle_id)
        if existing is None:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Bundle '{bundle_id}' not found.",
                type_uri="https://lamed148.com.br/problems/bundle-not-found",
                instance=f"/admin/bundles/{bundle_id}",
            )
        updates = payload.model_dump(exclude_unset=True)
        if "article_content" in updates and updates["article_content"] is not None:
            updates["article_content"] = sanitize_rich_html(updates["article_content"])
        if "resources" in updates and updates["resources"] is not None:
            updates["resources_count"] = len(updates["resources"])
        now = self._clock()
        updates["updated_at"] = now
        updated = existing.model_copy(update=updates)
        saved = await self._store.save_bundle(updated)
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="update_bundle",
            resource_type="bundle",
            resource_id=saved.id,
            now=now,
            metadata={"is_active": saved.is_active},
        )
        return saved

    async def delete(self, bundle_id: str, *, actor: SessionUser) -> DeleteResultResponse:
        deleted = await self._store.delete_bundle(bundle_id)
        if not deleted:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Bundle '{bundle_id}' not found.",
                type_uri="https://lamed148.com.br/problems/bundle-not-found",
                instance=f"/admin/bundles/{bundle_id}",
            )
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="delete_bundle",
            resource_type="bundle",
            resource_id=bundle_id,
            now=self._clock(),
        )
        return DeleteResultResponse(deleted=True, id=bundle_id)


class AdminVideosUseCase:
    """Sincronização YouTube (incremental/histórica <= 400 ops) e vínculo lesson_key."""

    def __init__(
        self,
        *,
        store: AdminContentStore,
        youtube_client: YouTubeSyncClient,
        audit_repo: AuditLogRepository,
        cache: SingleFlightCache,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._store = store
        self._yt = youtube_client
        self._audit = audit_repo
        self._cache = cache
        self._clock = clock

    async def sync_youtube(
        self,
        *,
        mode: str,
        actor: SessionUser,
    ) -> YouTubeSyncResponse:
        historical = mode == "historical"
        if historical and actor.role != "admin":
            raise ProblemHTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                title="Forbidden",
                detail="Importação histórica do YouTube restrita a administradores.",
                type_uri="https://lamed148.com.br/problems/forbidden",
                instance="/admin/sync-youtube",
            )

        videos = await self._yt.fetch_videos(historical=historical)
        chunks = _chunked(videos, MAX_BATCH_OPS)
        synced = 0
        for chunk in chunks:
            synced += await self._store.upsert_videos_chunk(chunk)

        now = self._clock()
        await self._store.mark_youtube_sync(now)
        await self._store.recalculate_all_meta(now)
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action=f"sync_youtube_{mode}",
            resource_type="video",
            resource_id=mode,
            now=now,
            metadata={"synced_count": synced, "batches": len(chunks)},
        )
        resolved_mode: Literal["incremental", "historical"] = (
            "historical" if historical else "incremental"
        )
        return YouTubeSyncResponse(
            mode=resolved_mode,
            synced_count=synced,
            batches=len(chunks),
            updated_at=now,
        )

    async def patch_video(
        self,
        video_id: str,
        payload: AdminVideoPatch,
        *,
        actor: SessionUser,
    ) -> VideoItem:
        existing = await self._store.get_video(video_id)
        if existing is None:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Video '{video_id}' not found.",
                type_uri="https://lamed148.com.br/problems/video-not-found",
                instance=f"/admin/videos/{video_id}",
            )

        updates = payload.model_dump(exclude_unset=True)
        lesson_key = updates.get("lesson_key")
        if lesson_key is not None and not LESSON_KEY_RE.fullmatch(lesson_key):
            raise ProblemHTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                title="Unprocessable Content",
                detail="lesson_key inválido (esperado YYYY-Q#-L##).",
                type_uri="https://lamed148.com.br/problems/invalid-lesson-key",
                instance=f"/admin/videos/{video_id}",
            )

        updated = existing.model_copy(update=updates)
        saved = await self._store.save_video(updated)
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="patch_video",
            resource_type="video",
            resource_id=video_id,
            now=self._clock(),
            metadata={"is_active": saved.is_active},
        )
        return saved


class AdminTeenBasesUseCase:
    """Incremento +1, importação em chunks <= 400, merge anti-duplicata e fila."""

    def __init__(
        self,
        *,
        store: AdminContentStore,
        audit_repo: AuditLogRepository,
        cache: SingleFlightCache,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._store = store
        self._audit = audit_repo
        self._cache = cache
        self._clock = clock

    async def increment(
        self,
        base_id: str,
        delta: int,
        *,
        actor: SessionUser,
    ) -> TeenBaseIncrementResponse:
        existing = await self._store.get_teen_base(base_id)
        if existing is None:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Teen base '{base_id}' not found.",
                type_uri="https://lamed148.com.br/problems/teen-base-not-found",
                instance=f"/admin/teen-bases/{base_id}/increment",
            )
        now = self._clock()
        updated = existing.model_copy(
            update={
                "hugs_count": existing.hugs_count + delta,
                "last_hug_at": now,
            }
        )
        saved = await self._store.save_teen_base(updated)
        kpis = await self._store.recalculate_abracos_kpis(now)
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="increment_teen_base",
            resource_type="teen_base",
            resource_id=base_id,
            now=now,
            metadata={"delta": delta, "hugs_count": saved.hugs_count},
        )
        return TeenBaseIncrementResponse(base=saved, kpis=kpis)

    @staticmethod
    def _parse_csv_rows(csv_content: str) -> list[TeenBaseImportRow]:
        reader = csv.DictReader(io.StringIO(csv_content.strip()))
        rows: list[TeenBaseImportRow] = []
        for raw in reader:
            rows.append(
                TeenBaseImportRow(
                    name=(raw.get("name") or "").strip(),
                    city=(raw.get("city") or "").strip(),
                    state_code=(raw.get("state_code") or "").strip() or None,
                    country_code=(raw.get("country_code") or "BR").strip().upper(),
                    church_or_district=(raw.get("church_or_district") or "").strip() or None,
                    hugs_count=int(raw.get("hugs_count") or 1),
                    is_active=str(raw.get("is_active") or "true").strip().lower()
                    not in {"0", "false", "no"},
                )
            )
        return rows

    async def import_bases(
        self,
        payload: TeenBaseImportRequest,
        *,
        actor: SessionUser,
    ) -> TeenBaseImportResponse:
        raw_rows: list[TeenBaseImportRow] = list(payload.items or [])
        if payload.csv_content:
            raw_rows.extend(self._parse_csv_rows(payload.csv_content))

        if not raw_rows:
            raise ProblemHTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                title="Unprocessable Content",
                detail="Informe ao menos uma base em 'items' ou 'csv_content'.",
                type_uri="https://lamed148.com.br/problems/invalid-import",
                instance="/admin/teen-bases/import",
            )

        now = self._clock()
        deduped: dict[str, TeenBasePublic] = {}
        for row in raw_rows:
            country = row.country_code.upper()
            state = row.state_code.upper() if row.state_code else None
            if country == "BR" and (state is None or state not in BRAZILIAN_UFS):
                raise ProblemHTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    title="Unprocessable Content",
                    detail=f"UF brasileira inválida na importação: '{state}'.",
                    type_uri="https://lamed148.com.br/problems/invalid-uf",
                    instance="/admin/teen-bases/import",
                )
            nkey = normalize_key(country, state, row.city, row.name)
            deduped[nkey] = TeenBasePublic(
                id="",
                normalized_key=nkey,
                name=row.name.strip(),
                church_or_district=row.church_or_district,
                city=row.city.strip(),
                state_code=state,
                country_code=country,
                hugs_count=row.hugs_count,
                last_hug_at=now,
                is_active=row.is_active,
            )

        chunks = _chunked(list(deduped.values()), MAX_BATCH_OPS)
        created_total = 0
        updated_total = 0
        for chunk in chunks:
            created, updated = await self._store.upsert_teen_bases_chunk(chunk)
            created_total += created
            updated_total += updated

        kpis = await self._store.recalculate_abracos_kpis(now)
        _invalidate_content_caches(self._cache)
        imported_total = created_total + updated_total
        await _record_audit(
            self._audit,
            actor=actor,
            action="import_teen_bases",
            resource_type="teen_base",
            resource_id="batch",
            now=now,
            metadata={"imported_count": imported_total, "batches": len(chunks)},
        )
        return TeenBaseImportResponse(
            imported_count=imported_total,
            created_count=created_total,
            updated_count=updated_total,
            batches=len(chunks),
            kpis=kpis,
        )

    async def merge_bases(
        self,
        source_id: str,
        target_id: str,
        *,
        actor: SessionUser,
    ) -> TeenBaseMergeResponse:
        if source_id == target_id:
            raise ProblemHTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                title="Unprocessable Content",
                detail="source_id e target_id não podem ser iguais.",
                type_uri="https://lamed148.com.br/problems/invalid-merge",
                instance="/admin/teen-bases/merge",
            )

        source = await self._store.get_teen_base(source_id)
        target = await self._store.get_teen_base(target_id)
        if source is None or target is None:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail="Base de origem ou destino não encontrada para merge.",
                type_uri="https://lamed148.com.br/problems/teen-base-not-found",
                instance="/admin/teen-bases/merge",
            )

        now = self._clock()
        src_first = await self._store.get_first_hug_at(source_id)
        tgt_first = await self._store.get_first_hug_at(target_id)
        first_candidates = [dt for dt in (src_first, tgt_first) if dt is not None]
        earliest_first = min(first_candidates) if first_candidates else None

        last_candidates = [
            dt for dt in (source.last_hug_at, target.last_hug_at) if dt is not None
        ]
        latest_last = max(last_candidates) if last_candidates else None

        updated_target = target.model_copy(
            update={
                "hugs_count": target.hugs_count + source.hugs_count,
                "last_hug_at": latest_last,
                "is_active": True,
            }
        )
        updated_source = source.model_copy(update={"is_active": False})

        saved_target = await self._store.save_teen_base(
            updated_target, first_hug_at=earliest_first
        )
        await self._store.save_teen_base(updated_source)
        kpis = await self._store.recalculate_abracos_kpis(now)
        _invalidate_content_caches(self._cache)
        await _record_audit(
            self._audit,
            actor=actor,
            action="merge_teen_bases",
            resource_type="teen_base",
            resource_id=target_id,
            now=now,
            metadata={"source_id": source_id, "merged_hugs": saved_target.hugs_count},
        )
        return TeenBaseMergeResponse(
            source_id=source_id,
            target=saved_target,
            kpis=kpis,
        )

    async def list_requests(self, status_filter: str | None = None) -> list[HugRequestRecord]:
        return await self._store.list_hug_requests(status_filter=status_filter)

    async def update_request_status(
        self,
        request_id: str,
        new_status: HugRequestStatus,
        *,
        actor: SessionUser,
    ) -> HugRequestRecord:
        existing = await self._store.get_hug_request(request_id)
        if existing is None:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Hug request '{request_id}' not found.",
                type_uri="https://lamed148.com.br/problems/hug-request-not-found",
                instance=f"/admin/teen-bases/requests/{request_id}",
            )

        now = self._clock()
        if new_status in {"used", "archived"}:
            resolved_at: datetime | None = now
            expire_at = now + timedelta(days=30)
        else:
            resolved_at = None
            expire_at = now + timedelta(days=HUG_REQUEST_TTL_DAYS)

        updated = existing.model_copy(
            update={
                "status": new_status,
                "resolved_at": resolved_at,
                "expire_at": expire_at,
            }
        )
        saved = await self._store.save_hug_request(updated)
        await _record_audit(
            self._audit,
            actor=actor,
            action="update_hug_request_status",
            resource_type="hug_request",
            resource_id=request_id,
            now=now,
            metadata={"status": new_status},
        )
        return saved


class AdminAnalyticsUseCase:
    """Orquestra métricas de Analytics com fallback degradado quando GA4 indisponível."""

    def __init__(
        self,
        *,
        provider: AnalyticsProvider,
        store: AdminContentStore,
    ) -> None:
        self._provider = provider
        self._store = store

    async def overview(self) -> AnalyticsOverviewResponse:
        articles = await self._store.list_articles()
        bundles = await self._store.list_bundles()
        bases = await self._store.list_teen_bases()
        total_hugs = sum(b.hugs_count for b in bases if b.is_active)
        total_bases = sum(1 for b in bases if b.is_active)

        try:
            ga = await self._provider.get_overview()
            return ga.model_copy(
                update={
                    "total_articles": len(articles),
                    "total_bundles": len(bundles),
                    "total_bases": total_bases,
                    "total_hugs": total_hugs,
                }
            )
        except AnalyticsUnavailableError:
            return AnalyticsOverviewResponse(
                visitors_30d=0,
                pageviews_30d=0,
                total_articles=len(articles),
                total_bundles=len(bundles),
                total_bases=total_bases,
                total_hugs=total_hugs,
                degraded=True,
                source="fallback",
            )

    async def realtime(self) -> AnalyticsRealtimeResponse:
        try:
            return await self._provider.get_realtime()
        except AnalyticsUnavailableError:
            return AnalyticsRealtimeResponse(
                active_users=0,
                degraded=True,
                source="fallback",
            )

    async def status(self) -> AnalyticsStatusResponse:
        last_yt, last_cache = await self._store.get_system_timestamps()
        ga4_ok = True
        try:
            await self._provider.get_realtime()
        except AnalyticsUnavailableError:
            ga4_ok = False
        return AnalyticsStatusResponse(
            firestore_ok=True,
            drive_api_ok=True,
            ga4_ok=ga4_ok,
            last_youtube_sync_at=last_yt,
            last_cache_rebuild_at=last_cache,
            degraded=not ga4_ok,
        )

    async def top_content(self) -> AnalyticsTopContentResponse:
        try:
            return await self._provider.get_top_content()
        except AnalyticsUnavailableError:
            return AnalyticsTopContentResponse(items=[], degraded=True, source="fallback")

    async def traffic_sources(self) -> AnalyticsTrafficSourcesResponse:
        try:
            return await self._provider.get_traffic_sources()
        except AnalyticsUnavailableError:
            return AnalyticsTrafficSourcesResponse(items=[], degraded=True, source="fallback")


class AdminStorageAndSettingsUseCase:
    """Inventário do Storage, limpeza de órfãos, rebuild de cache, auditoria e papéis."""

    def __init__(
        self,
        *,
        storage: StorageClient,
        store: AdminContentStore,
        role_manager: RoleManager,
        audit_repo: AuditLogRepository,
        cache: SingleFlightCache,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._storage = storage
        self._store = store
        self._roles = role_manager
        self._audit = audit_repo
        self._cache = cache
        self._clock = clock

    async def _collect_referenced_paths(self) -> set[str]:
        referenced: set[str] = set()
        for article in await self._store.list_articles():
            path = _extract_storage_path(article.cover_image)
            if path:
                referenced.add(path)
        for bundle in await self._store.list_bundles():
            for candidate in (bundle.zip_url, bundle.thumbnail_url):
                path = _extract_storage_path(candidate)
                if path:
                    referenced.add(path)
            for res in bundle.resources:
                path = _extract_storage_path(res.preview_url)
                if path:
                    referenced.add(path)
        return referenced

    async def inventory(self) -> StorageInventoryResponse:
        files = await self._storage.list_files()
        referenced = await self._collect_referenced_paths()

        by_folder: dict[str, list[StorageFileInfo]] = {}
        folder_bytes: dict[str, int] = {}
        orphans: list[str] = []
        total_bytes = 0

        for item in files:
            total_bytes += item.size_bytes
            by_folder.setdefault(item.folder, []).append(item)
            folder_bytes[item.folder] = folder_bytes.get(item.folder, 0) + item.size_bytes
            if item.folder != "about/" and item.path not in referenced:
                orphans.append(item.path)

        return StorageInventoryResponse(
            total_files=len(files),
            total_bytes=total_bytes,
            by_folder=by_folder,
            folder_bytes=folder_bytes,
            orphans=orphans,
        )

    async def delete_orphans(
        self,
        requested_paths: list[str] | None,
        *,
        actor: SessionUser,
    ) -> StorageOrphansDeleteResponse:
        inv = await self.inventory()
        orphan_set = set(inv.orphans)
        if requested_paths is None:
            targets = list(inv.orphans)
            skipped: list[str] = []
        else:
            targets = [p for p in requested_paths if p in orphan_set]
            skipped = [p for p in requested_paths if p not in orphan_set]

        deleted = await self._storage.delete_files(targets)
        await _record_audit(
            self._audit,
            actor=actor,
            action="delete_storage_orphans",
            resource_type="storage",
            resource_id="orphans",
            now=self._clock(),
            metadata={"deleted_count": len(deleted), "skipped_count": len(skipped)},
        )
        return StorageOrphansDeleteResponse(
            deleted_paths=deleted,
            skipped_referenced_paths=skipped,
        )

    async def rebuild_cache(self, *, actor: SessionUser) -> CacheRebuildResponse:
        now = self._clock()
        _invalidate_content_caches(self._cache)
        _, stats, kpis = await self._store.recalculate_all_meta(now)
        await _record_audit(
            self._audit,
            actor=actor,
            action="rebuild_cache",
            resource_type="cache",
            resource_id="meta",
            now=now,
            metadata={
                "total_articles": stats.total_articles,
                "total_bundles": stats.total_bundles,
            },
        )
        return CacheRebuildResponse(
            rebuilt_at=now,
            total_articles=stats.total_articles,
            total_bundles=stats.total_bundles,
            total_videos=stats.total_videos,
            total_shorts=stats.total_shorts,
            total_hugs=kpis.total_hugs,
            total_bases=kpis.total_bases,
        )

    async def list_audit_logs(
        self,
        *,
        action: str | None = None,
        resource_type: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> AuditLogListResponse:
        items, total = await self._audit.list_logs(
            action=action,
            resource_type=resource_type,
            limit=limit,
            offset=offset,
        )
        return AuditLogListResponse(items=items, total=total, limit=limit, offset=offset)

    async def assign_user_role(
        self,
        uid: str,
        role: str | None,
        *,
        actor: SessionUser,
    ) -> UserRoleAssignResponse:
        resolved_role = role if role in {"admin", "editor"} else None
        if uid == actor.uid and resolved_role != "admin":
            raise ProblemHTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                title="Bad Request",
                detail="Não é permitido revogar ou rebaixar o próprio papel admin.",
                type_uri="https://lamed148.com.br/problems/self-role-revocation",
            )
        await self._roles.set_role(uid, resolved_role)  # type: ignore[arg-type]
        target_hash = hash_uid(uid)
        await _record_audit(
            self._audit,
            actor=actor,
            action="assign_user_role",
            resource_type="user_role",
            resource_id=target_hash,
            now=self._clock(),
            metadata={"role": resolved_role or "revoked"},
        )
        return UserRoleAssignResponse(uid_hash=target_hash, role=resolved_role)  # type: ignore[arg-type]
