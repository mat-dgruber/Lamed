"""Casos de uso administrativos (Drive Import, CRUDs, YouTube, Abraços, Storage, Audit)."""

import asyncio
import csv
import io
import logging
import os
import re
import tempfile
import zipfile
from collections.abc import Awaitable, Callable, Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path, PurePosixPath
from typing import Any, Literal, TypeVar, overload
from urllib.parse import parse_qs, unquote, urlparse
from uuid import uuid4

import httpx
from fastapi import status
from pydantic import ValidationError

from app.core.auth import ProblemHTTPException, SessionUser, hash_uid
from app.core.cache import SingleFlightCache
from app.core.sanitizer import sanitize_rich_html
from app.core.vertical import DEFAULT_VERTICAL, Vertical
from app.modules.admin.repositories import (
    MAX_BATCH_OPS,
    AdminContentStore,
    AnalyticsProvider,
    AnalyticsUnavailableError,
    AuditLogRepository,
    DriveClient,
    DriveError,
    DriveExportTooLargeError,
    DriveFileMeta,
    RoleManager,
    RoleTargetNotFoundError,
    StorageClient,
    YouTubeSyncClient,
    YouTubeSyncError,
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
    StorageUploadResponse,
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
from app.modules.teen_bases.admin_store import (
    HugRequestNotFoundError,
    InvalidStatusTransitionError,
    StoreUnavailableError,
    TeenBaseInactiveError,
    TeenBaseNotFoundError,
    TeenBasesAdminStore,
    base_id_for_key,
)
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.schemas import (
    BRAZILIAN_UFS,
    AbracosKpis,
    HugRequestRecord,
    HugRequestStatus,
    TeenBasePublic,
    contains_pii,
)
from app.modules.videos.schemas import VideoItem

logger = logging.getLogger(__name__)

_T = TypeVar("_T")

# LGPD/D4: chaves de PII que nunca entram no audit log.
AUDIT_PII_KEYS: frozenset[str] = frozenset(
    {
        "address",
        "birth_date",
        "cep",
        "cpf",
        "email",
        "full_name",
        "message",
        "phone",
        "rg",
        "telefone",
        "whatsapp",
        "zip",
    }
)

FOLDER_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{10,64}$")
LESSON_KEY_RE = re.compile(r"^\d{4}-Q[1-4]-L\d{2}$")

MAX_ZIP_BYTES = 80 * 1024 * 1024
SLIDES_MIME = "application/vnd.google-apps.presentation"
SLIDES_EXPORT_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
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
_ALLOWED_ZIP_FETCH_HOSTS: frozenset[str] = frozenset(
    {"firebasestorage.googleapis.com", "storage.googleapis.com"}
)
_ALLOWED_DRIVE_HOSTS: frozenset[str] = frozenset({"drive.google.com", "docs.google.com"})
_DRIVE_PATH_ID_RE = re.compile(r"^/(?:file/d/|presentation/d/)([a-zA-Z0-9_-]{10,64})(?:/|$)")
_MAX_BUNDLE_RESOURCES = 50
_MAX_ZIP_STEM_LEN = 200
_REGENERATE_ZIP_DEADLINE_SECONDS = 150.0


def _extract_drive_resource_file_id(url: str) -> tuple[str | None, bool]:
    """Extrai (file_id, is_slides) validando scheme=https e hostname exato do Drive/Docs."""
    text = (url or "").strip()
    if not text:
        return None, False
    try:
        parsed = urlparse(text)
    except ValueError:
        return None, False
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or host not in _ALLOWED_DRIVE_HOSTS:
        return None, False
    if parsed.username is not None or parsed.password is not None:
        return None, False
    match = _DRIVE_PATH_ID_RE.match(parsed.path or "")
    if match:
        is_slides = host == "docs.google.com" or parsed.path.startswith("/presentation/d/")
        if host == "docs.google.com" and not parsed.path.startswith("/presentation/d/"):
            return None, False
        return match.group(1), is_slides
    if host == "drive.google.com":
        ids = parse_qs(parsed.query).get("id") or []
        if ids and FOLDER_ID_RE.fullmatch(ids[0]):
            return ids[0], False
    return None, False


def _default_ext_for_resource_type(resource_type: str) -> str:
    lower = (resource_type or "").casefold()
    if lower == "pdf":
        return ".pdf"
    if lower == "slides":
        return ".pptx"
    if lower == "audio":
        return ".mp3"
    if lower in {"infographic", "infografico", "mindmap", "image"}:
        return ".webp"
    return ".bin"


def _is_safe_storage_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    return (
        parsed.scheme == "https"
        and (parsed.hostname or "").lower() in _ALLOWED_ZIP_FETCH_HOSTS
        and parsed.port in (None, 443)
        and parsed.username is None
        and parsed.password is None
    )


def _truncate_zip_filename(safe_name: str, fallback_ext: str) -> str:
    suffix = Path(safe_name).suffix or fallback_ext
    stem = Path(safe_name).stem[:_MAX_ZIP_STEM_LEN] or "recurso"
    return f"{stem}{suffix}"


def _write_zip_entries_sync(tmp_path: str, entries: list[tuple[str, bytes]]) -> None:
    with zipfile.ZipFile(tmp_path, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for entry_name, content in entries:
            zf.writestr(entry_name, content)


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


def _scrub_pii_value(value: str | int | bool) -> str | int | bool:
    """LGPD/D4: mascara strings que parecem PII antes de gravar no audit log."""
    if isinstance(value, str) and contains_pii(value):
        return "***"
    return value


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
    safe_metadata = {
        key: _scrub_pii_value(value)
        for key, value in (metadata or {}).items()
        if key.casefold() not in AUDIT_PII_KEYS
    }
    entry = AuditLogEntry(
        id=f"aud-{uuid4().hex[:12]}",
        actor_uid_hash=actor.uid_hash,
        actor_role=actor.role,
        action=action,
        resource_type=resource_type,
        resource_id=str(_scrub_pii_value(resource_id)),
        timestamp=now,
        metadata=safe_metadata,
    )
    await audit_repo.append(entry)


def _invalidate_content_caches(cache: SingleFlightCache) -> None:
    for prefix in ("articles:", "bundles:", "videos:", "teen_bases:", "home:"):
        cache.invalidate_prefix(prefix)


async def _refresh_home_meta_and_cache(
    store: AdminContentStore | None,
    cache: SingleFlightCache | None,
    now: datetime,
) -> None:
    """Recalcula meta/* após mutações administrativas e invalida caches em memória."""
    if store is not None:
        try:
            await store.recalculate_all_meta(now)
        except Exception:
            logger.exception("Falha ao recalcular meta/* após escrita administrativa.")
    if cache is not None:
        _invalidate_content_caches(cache)


_STORAGE_REF_RE = re.compile(r"(?:covers|bundles-zips|about)/[^\s\"'<>?#)]+")
UPLOAD_ALLOWED: dict[str, tuple[str, bytes]] = {
    "image/webp": (".webp", b"RIFF"),
    "image/png": (".png", b"\x89PNG"),
    "image/jpeg": (".jpg", b"\xff\xd8\xff"),
}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
ORPHAN_GRACE = timedelta(hours=24)
_VALID_ROLES = frozenset({"admin", "editor"})
_DRIVE_CREDENTIAL_REASONS = frozenset(
    {
        "ACCESS_TOKEN_SCOPE_INSUFFICIENT",
        "insufficientPermissions",
        "SERVICE_DISABLED",
        "accessNotConfigured",
        "authError",
    }
)


def _problem(code: int, title: str, detail: str, slug: str, instance: str) -> ProblemHTTPException:
    return ProblemHTTPException(
        status_code=code,
        title=title,
        detail=detail,
        type_uri=f"https://lamed148.com.br/problems/{slug}",
        instance=instance,
    )


def _ensure_unique(
    items: Sequence[Any],
    attr: str,
    value: str | None,
    *,
    exclude_id: str | None,
    instance: str,
    vertical: Vertical | None = None,
) -> None:
    """409 se outro registro já usa ``attr == value`` (escopo opcional por ``vertical``)."""
    if not value:
        return
    for item in items:
        if item.id == exclude_id:
            continue
        if vertical is not None and getattr(item, "vertical", DEFAULT_VERTICAL) != vertical:
            continue
        if getattr(item, attr, None) == value:
            raise _problem(
                status.HTTP_409_CONFLICT,
                "Conflict",
                f"Já existe registro com {attr}='{value}'.",
                "duplicate-key",
                instance,
            )


def _reject_null_vertical(updates: dict[str, Any], instance: str) -> None:
    """Rejeita explicitamente ``{"vertical": null}`` em updates parciais (RFC 9457)."""
    if "vertical" in updates and updates["vertical"] is None:
        raise _problem(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Unprocessable Content",
            "Campo 'vertical' não pode ser nulo.",
            "validation-error",
            instance,
        )


def _merge_validated[M: Any](existing: M, updates: dict[str, Any], instance: str) -> M:
    """Aplica ``updates`` revalidando o modelo (``model_copy`` não valida)."""
    try:
        return type(existing).model_validate({**existing.model_dump(), **updates})  # type: ignore[attr-defined, no-any-return]
    except ValidationError as exc:
        raise _problem(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Unprocessable Content",
            f"Dados inválidos ({len(exc.errors())} erro(s)).",
            "validation-error",
            instance,
        ) from exc


def _extract_storage_path(url_or_path: str | None) -> str | None:
    if not url_or_path:
        return None
    cleaned = unquote(url_or_path.strip())
    for prefix in KNOWN_STORAGE_PREFIXES:
        idx = cleaned.find(prefix)
        if idx != -1:
            return cleaned[idx:]
    return cleaned if "/" in cleaned and not cleaned.startswith("http") else None


async def _video_for_lesson(
    store: AdminContentStore | None,
    lesson_key: str | None,
    *,
    vertical: Vertical = DEFAULT_VERTICAL,
) -> VideoItem | None:
    """Aula (não-Short, ativa) sincronizada com a mesma ``lesson_key`` e ``vertical``."""
    if store is None or not lesson_key:
        return None
    for video in await store.list_videos():
        if (
            video.lesson_key == lesson_key
            and not video.is_short
            and video.is_active
            and getattr(video, "vertical", DEFAULT_VERTICAL) == vertical
        ):
            return video
    return None


class ImportDriveFolderUseCase:
    """Importa Pasta Mágica do Google Drive, gera ZIP seguro <= 80 MB e salva no Storage."""

    def __init__(
        self,
        *,
        drive_client: DriveClient,
        storage_client: StorageClient,
        audit_repo: AuditLogRepository,
        store: AdminContentStore | None = None,
        cache: SingleFlightCache | None = None,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._drive = drive_client
        self._storage = storage_client
        self._audit = audit_repo
        self._store = store
        self._cache = cache
        self._clock = clock

    @staticmethod
    async def _drive_call(coro: Awaitable[_T], instance: str) -> _T:
        """Traduz falhas do Drive em Problem Details (403/404 = pasta não compartilhada)."""
        try:
            return await coro
        except DriveError as exc:
            logger.warning("Drive respondeu %s (%s) em %s", exc.status, exc.reason, instance)
            if exc.reason in _DRIVE_CREDENTIAL_REASONS:
                raise _problem(
                    status.HTTP_502_BAD_GATEWAY,
                    "Bad Gateway",
                    "Credenciais do backend sem acesso à API do Drive "
                    f"({exc.reason}): conceda o escopo drive.readonly e ative a Drive API.",
                    "drive-credentials",
                    instance,
                ) from exc
            if exc.status in (403, 404):
                raise _problem(
                    status.HTTP_404_NOT_FOUND,
                    "Not Found",
                    "Pasta/arquivo não encontrado ou não compartilhado com a conta de serviço.",
                    "drive-not-found",
                    instance,
                ) from exc
            raise _problem(
                status.HTTP_502_BAD_GATEWAY,
                "Bad Gateway",
                "Google Drive indisponível no momento.",
                "drive-error",
                instance,
            ) from exc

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

        if payload.create_draft and self._store is not None:
            _ensure_unique(
                await self._store.list_bundles(),
                "lesson_key",
                payload.lesson_key,
                exclude_id=None,
                instance=instance,
                vertical=payload.vertical,
            )

        # Lição já cadastrada na mesma vertical: grava em caminhos versionados para nunca tocar
        # nos arquivos publicados (e o cleanup de falha só apaga o que esta importação criou).
        has_bundle = self._store is not None and any(
            b.lesson_key == payload.lesson_key
            and getattr(b, "vertical", DEFAULT_VERTICAL) == payload.vertical
            for b in await self._store.list_bundles()
        )
        stamp = self._clock().strftime("%Y%m%d%H%M%S")
        cover_prefix = "exploradores/" if payload.vertical == "exploradores" else ""
        zip_prefix = "exploradores-" if payload.vertical == "exploradores" else ""
        cover_dir = (
            f"{cover_prefix}{payload.lesson_key}/{stamp}"
            if has_bundle
            else f"{cover_prefix}{payload.lesson_key}"
        )
        zip_path = (
            f"bundles-zips/{zip_prefix}{payload.lesson_key}-{stamp}.zip"
            if has_bundle
            else f"bundles-zips/{zip_prefix}{payload.lesson_key}.zip"
        )

        files = await self._drive_call(self._drive.list_folder_files(payload.folder_id), instance)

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
        mirrored: list[str] = []
        thumbnail_url: str | None = None

        fd, tmp_path = tempfile.mkstemp(prefix="lamed_bundle_", suffix=".zip")
        os.close(fd)
        try:
            cumulative_bytes = 0
            with zipfile.ZipFile(tmp_path, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
                for item, safe_name, ext in eligible_non_video:
                    entry_name = safe_name
                    counter = 1
                    while entry_name.casefold() in used_names:
                        stem = Path(safe_name).stem
                        entry_name = f"{stem}_{counter}{ext}"
                        counter += 1

                    if item.mime_type == SLIDES_MIME:
                        try:
                            content = await self._drive_call(
                                self._drive.export_file(item.file_id, SLIDES_EXPORT_MIME),
                                instance,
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
                                    file_name=entry_name,
                                )
                            )
                            if "slides" not in resource_types:
                                resource_types.append("slides")
                            continue
                    else:
                        content = await self._drive_call(
                            self._drive.download_file(item.file_id), instance
                        )

                    cumulative_bytes += len(content)
                    if cumulative_bytes > MAX_ZIP_BYTES:
                        raise ProblemHTTPException(
                            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                            title="Payload Too Large",
                            detail="Conteúdo baixado excede o limite de 80 MB.",
                            type_uri="https://lamed148.com.br/problems/payload-too-large",
                            instance=instance,
                        )

                    used_names.add(entry_name.casefold())
                    zf.writestr(entry_name, content)
                    zip_entries.append(entry_name)

                    rtype = _classify_resource_type(ext, entry_name)
                    if rtype not in resource_types:
                        resource_types.append(rtype)

                    preview_url: str | None = None
                    if ext in IMAGE_EXTENSIONS:
                        mirror_path = f"covers/bundles/{cover_dir}/{entry_name}"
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
                        mirrored.append(mirror_path)
                        if thumbnail_url is None:
                            thumbnail_url = preview_url

                    resources.append(
                        BundleResource(
                            title=Path(entry_name).stem,
                            type=rtype,
                            url=item.web_view_link
                            or f"https://drive.google.com/file/d/{item.file_id}/view",
                            preview_url=preview_url,
                            file_name=entry_name,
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

            try:
                zip_url = await self._storage.upload_bytes(zip_path, zip_bytes, "application/zip")
            except Exception as exc:
                raise ProblemHTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    title="Bad Gateway",
                    detail="Falha ao gravar arquivo ZIP no Storage.",
                    type_uri="https://lamed148.com.br/problems/storage-error",
                    instance=instance,
                ) from exc
        except Exception:
            if mirrored:  # não deixa imagens órfãs no Storage quando a importação falha
                try:
                    await self._storage.delete_files(mirrored)
                except Exception:
                    logger.warning("Falha ao limpar imagens espelhadas após erro de importação.")
            raise
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

        year, quarter, week_number = _parse_lesson_key(payload.lesson_key)
        bundle_id: str | None = None
        video = await _video_for_lesson(
            self._store, payload.lesson_key, vertical=payload.vertical
        )
        if payload.create_draft and self._store is not None:
            now = self._clock()
            video_id = video.id if video else None
            saved = await self._store.create_bundle(
                BundleRecord(
                    id=f"bnd-{uuid4().hex[:12]}",
                    title=f"Lição {payload.lesson_key}",
                    description="Pacote semanal importado do Google Drive.",
                    week_number=week_number,
                    year=year,
                    quarter=quarter,
                    lesson_key=payload.lesson_key,
                    vertical=payload.vertical,
                    video_id=video_id,
                    thumbnail_url=thumbnail_url,
                    zip_url=zip_url,
                    resource_types=resource_types,
                    resources_count=len(resources),
                    resources=resources,
                    related_video_urls=related_video_urls,
                    is_active=False,
                    created_at=now,
                    updated_at=now,
                )
            )
            bundle_id = saved.id
            await _refresh_home_meta_and_cache(self._store, self._cache, now)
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
                "draft_created": bundle_id is not None,
            },
        )
        return DriveImportResponse(
            status="draft",
            lesson_key=payload.lesson_key,
            vertical=payload.vertical,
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
            bundle_id=bundle_id,
            video_id=video.id if video else None,
            video_title=video.title if video else None,
            video_description=video.description if video else None,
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
        _ensure_unique(
            await self._store.list_articles(),
            "slug",
            payload.slug,
            exclude_id=None,
            instance="/admin/articles",
        )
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
            video_url=payload.video_url,
            highlights=list(payload.highlights),
            published_at=payload.published_at or (now if payload.is_active else None),
            is_active=payload.is_active,
            vertical=payload.vertical,
            created_at=now,
            updated_at=now,
        )
        saved = await self._store.create_article(record)
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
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
        instance = f"/admin/articles/{article_id}"
        _reject_null_vertical(updates, instance)
        _ensure_unique(
            await self._store.list_articles(),
            "slug",
            updates.get("slug"),
            exclude_id=article_id,
            instance=instance,
        )
        if "content" in updates and updates["content"] is not None:
            updates["content"] = sanitize_rich_html(updates["content"])
        now = self._clock()
        updates["updated_at"] = now
        if updates.get("is_active") and not (updates.get("published_at") or existing.published_at):
            updates["published_at"] = now
        updated = _merge_validated(existing, updates, instance)
        saved = await self._store.save_article(updated)
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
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

    async def set_active(
        self, article_id: str, is_active: bool, *, actor: SessionUser
    ) -> ArticleRecord:
        existing = await self._store.get_article(article_id)
        if existing is None:
            raise _problem(
                status.HTTP_404_NOT_FOUND,
                "Not Found",
                "Artigo não encontrado.",
                "article-not-found",
                f"/admin/articles/{article_id}",
            )
        now = self._clock()
        updated = existing.model_copy(
            update={
                "is_active": is_active,
                "updated_at": now,
                "published_at": existing.published_at or (now if is_active else None),
            }
        )
        saved = await self._store.save_article(updated)
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
        await _record_audit(
            self._audit,
            actor=actor,
            action="toggle_article",
            resource_type="article",
            resource_id=article_id,
            now=now,
            metadata={"is_active": is_active},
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
        now = self._clock()
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
        await _record_audit(
            self._audit,
            actor=actor,
            action="delete_article",
            resource_type="article",
            resource_id=article_id,
            now=now,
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
        _ensure_unique(
            await self._store.list_bundles(),
            "lesson_key",
            payload.lesson_key,
            exclude_id=None,
            instance="/admin/bundles",
            vertical=payload.vertical,
        )
        now = self._clock()
        if not payload.video_id:
            linked = await _video_for_lesson(
                self._store, payload.lesson_key, vertical=payload.vertical
            )
            payload = payload.model_copy(update={"video_id": linked.id if linked else None})
        record = BundleRecord(
            id=f"bnd-{uuid4().hex[:12]}",
            title=payload.title.strip(),
            description=payload.description,
            week_number=payload.week_number,
            year=payload.year,
            quarter=payload.quarter,
            lesson_key=payload.lesson_key,
            vertical=payload.vertical,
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
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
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
        instance = f"/admin/bundles/{bundle_id}"
        _reject_null_vertical(updates, instance)
        if "article_content" in updates and updates["article_content"] is not None:
            updates["article_content"] = sanitize_rich_html(updates["article_content"])
        effective_vertical = updates.get("vertical") or getattr(
            existing, "vertical", DEFAULT_VERTICAL
        )
        effective_lesson_key = (
            updates["lesson_key"] if "lesson_key" in updates else existing.lesson_key
        )
        _ensure_unique(
            await self._store.list_bundles(),
            "lesson_key",
            effective_lesson_key,
            exclude_id=bundle_id,
            instance=instance,
            vertical=effective_vertical,
        )
        if "resources" in updates and updates["resources"] is not None:
            updates["resources_count"] = len(updates["resources"])
        now = self._clock()
        updates["updated_at"] = now
        if updates.get("is_active") and not (updates.get("published_at") or existing.published_at):
            updates["published_at"] = now
        updated = _merge_validated(existing, updates, instance)
        if not updated.video_id:
            linked = await _video_for_lesson(
                self._store,
                updated.lesson_key,
                vertical=getattr(updated, "vertical", DEFAULT_VERTICAL),
            )
            if linked:
                updated = updated.model_copy(update={"video_id": linked.id})
        saved = await self._store.save_bundle(updated)
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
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

    async def set_active(
        self, bundle_id: str, is_active: bool, *, actor: SessionUser
    ) -> BundleRecord:
        existing = await self._store.get_bundle(bundle_id)
        if existing is None:
            raise _problem(
                status.HTTP_404_NOT_FOUND,
                "Not Found",
                "Material não encontrado.",
                "bundle-not-found",
                f"/admin/bundles/{bundle_id}",
            )
        now = self._clock()
        updated = existing.model_copy(
            update={
                "is_active": is_active,
                "updated_at": now,
                "published_at": existing.published_at or (now if is_active else None),
            }
        )
        saved = await self._store.save_bundle(updated)
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
        await _record_audit(
            self._audit,
            actor=actor,
            action="toggle_bundle",
            resource_type="bundle",
            resource_id=bundle_id,
            now=now,
            metadata={"is_active": is_active},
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
        now = self._clock()
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
        await _record_audit(
            self._audit,
            actor=actor,
            action="delete_bundle",
            resource_type="bundle",
            resource_id=bundle_id,
            now=now,
        )
        return DeleteResultResponse(deleted=True, id=bundle_id)


class RegenerateBundleZipUseCase:
    """Regera o arquivo .ZIP do bundle a partir da lista atual de recursos (Drive/Storage)."""

    def __init__(
        self,
        *,
        store: AdminContentStore,
        drive_client: DriveClient,
        storage_client: StorageClient,
        audit_repo: AuditLogRepository,
        cache: SingleFlightCache | None = None,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._store = store
        self._drive = drive_client
        self._storage = storage_client
        self._audit = audit_repo
        self._cache = cache
        self._clock = clock

    async def execute(self, bundle_id: str, *, actor: SessionUser) -> BundleRecord:
        instance = f"/admin/bundles/{bundle_id}/regenerate-zip"
        existing = await self._store.get_bundle(bundle_id)
        if existing is None:
            raise _problem(
                status.HTTP_404_NOT_FOUND,
                "Not Found",
                f"Bundle '{bundle_id}' not found.",
                "bundle-not-found",
                instance,
            )

        if len(existing.resources) > _MAX_BUNDLE_RESOURCES:
            raise _problem(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Unprocessable Content",
                f"Limite máximo de {_MAX_BUNDLE_RESOURCES} recursos por .ZIP excedido.",
                "too-many-resources",
                instance,
            )

        now = self._clock()
        stamp = now.strftime("%Y%m%d%H%M%S")
        vertical = getattr(existing, "vertical", DEFAULT_VERTICAL)
        zip_prefix = "exploradores-" if vertical == "exploradores" else ""
        raw_base_key = existing.lesson_key or existing.id
        base_key = re.sub(r"[^a-zA-Z0-9_-]", "_", raw_base_key).strip("_") or "bundle"
        zip_path = f"bundles-zips/{zip_prefix}{base_key}-{stamp}.zip"

        used_names: set[str] = set()
        zip_entries: list[tuple[str, bytes]] = []
        skipped_count = 0
        cumulative_bytes = 0

        fd, tmp_path = tempfile.mkstemp(prefix="lamed_regen_", suffix=".zip")
        os.close(fd)
        try:
            async with asyncio.timeout(_REGENERATE_ZIP_DEADLINE_SECONDS):
                async with httpx.AsyncClient(
                    timeout=httpx.Timeout(30.0, read=60.0), follow_redirects=False
                ) as http:
                    for resource in existing.resources:
                        if (resource.type or "").casefold() == "video":
                            continue
                        content: bytes | None = None
                        file_id, is_slides = _extract_drive_resource_file_id(resource.url)
                        if file_id:
                            try:
                                if is_slides:
                                    content = await self._drive.export_file(
                                        file_id, SLIDES_EXPORT_MIME
                                    )
                                else:
                                    content = await self._drive.download_file(file_id)
                            except (DriveExportTooLargeError, DriveError) as exc:
                                skipped_count += 1
                                logger.warning(
                                    "Pulando recurso Drive %s ao regerar ZIP de %s: %s",
                                    file_id,
                                    bundle_id,
                                    type(exc).__name__,
                                )
                                continue
                        else:
                            candidate = next(
                                (
                                    u
                                    for u in (resource.preview_url or "", resource.url or "")
                                    if _is_safe_storage_url(u)
                                ),
                                "",
                            )
                            if not candidate:
                                skipped_count += 1
                                continue
                            try:
                                async with http.stream("GET", candidate) as resp:
                                    if resp.status_code != 200:
                                        skipped_count += 1
                                        logger.warning(
                                            "Pulando recurso Storage HTTP %s ao regerar ZIP de %s",
                                            resp.status_code,
                                            bundle_id,
                                        )
                                        continue
                                    content_length = resp.headers.get("content-length")
                                    if content_length and content_length.isdigit():
                                        if cumulative_bytes + int(content_length) > MAX_ZIP_BYTES:
                                            raise _problem(
                                                status.HTTP_413_CONTENT_TOO_LARGE,
                                                "Payload Too Large",
                                                "Conteúdo dos recursos excede o limite de 80 MB.",
                                                "payload-too-large",
                                                instance,
                                            )
                                    chunks = bytearray()
                                    async for chunk in resp.aiter_bytes():
                                        next_size = cumulative_bytes + len(chunks) + len(chunk)
                                        if next_size > MAX_ZIP_BYTES:
                                            raise _problem(
                                                status.HTTP_413_CONTENT_TOO_LARGE,
                                                "Payload Too Large",
                                                "Conteúdo dos recursos excede o limite de 80 MB.",
                                                "payload-too-large",
                                                instance,
                                            )
                                        chunks.extend(chunk)
                                    content = bytes(chunks)
                            except httpx.HTTPError as exc:
                                skipped_count += 1
                                logger.warning(
                                    "Pulando recurso Storage ao regerar ZIP de %s: %s",
                                    bundle_id,
                                    type(exc).__name__,
                                )
                                continue

                        if not content:
                            skipped_count += 1
                            continue

                        cumulative_bytes += len(content)
                        if cumulative_bytes > MAX_ZIP_BYTES:
                            raise _problem(
                                status.HTTP_413_CONTENT_TOO_LARGE,
                                "Payload Too Large",
                                "Conteúdo dos recursos excede o limite de 80 MB.",
                                "payload-too-large",
                                instance,
                            )

                        raw_name = resource.file_name or resource.title or "recurso"
                        safe_name = _sanitize_filename(raw_name) or "recurso"
                        safe_name = _truncate_zip_filename(
                            safe_name, _default_ext_for_resource_type(resource.type)
                        )
                        entry_name = safe_name
                        stem = Path(safe_name).stem
                        ext = Path(safe_name).suffix
                        counter = 1
                        while entry_name.casefold() in used_names:
                            entry_name = f"{stem}_{counter}{ext}"
                            counter += 1
                        used_names.add(entry_name.casefold())
                        zip_entries.append((entry_name, content))

            if not zip_entries:
                raise _problem(
                    status.HTTP_422_UNPROCESSABLE_CONTENT,
                    "Unprocessable Content",
                    "Nenhum arquivo baixável (Drive/Storage) encontrado nos recursos "
                    "deste material.",
                    "no-zip-resources",
                    instance,
                )

            await asyncio.to_thread(_write_zip_entries_sync, tmp_path, zip_entries)
            zip_entries.clear()
            if os.path.getsize(tmp_path) > MAX_ZIP_BYTES:
                raise _problem(
                    status.HTTP_413_CONTENT_TOO_LARGE,
                    "Payload Too Large",
                    "Arquivo ZIP gerado excede 80 MB.",
                    "payload-too-large",
                    instance,
                )
            zip_bytes = await asyncio.to_thread(Path(tmp_path).read_bytes)

            try:
                zip_url = await self._storage.upload_bytes(zip_path, zip_bytes, "application/zip")
            except Exception as exc:
                raise _problem(
                    status.HTTP_502_BAD_GATEWAY,
                    "Bad Gateway",
                    "Falha ao gravar arquivo ZIP no Storage.",
                    "storage-error",
                    instance,
                ) from exc
        except TimeoutError as exc:
            raise _problem(
                status.HTTP_504_GATEWAY_TIMEOUT,
                "Gateway Timeout",
                "Tempo limite excedido ao regerar o arquivo .ZIP.",
                "zip-timeout",
                instance,
            ) from exc
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

        updated = existing.model_copy(update={"zip_url": zip_url, "updated_at": now})
        saved = await self._store.save_bundle(updated)
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
        await _record_audit(
            self._audit,
            actor=actor,
            action="regenerate_bundle_zip",
            resource_type="bundle",
            resource_id=bundle_id,
            now=now,
            metadata={
                "entries_count": len(used_names),
                "skipped_count": skipped_count,
                "zip_size_bytes": len(zip_bytes),
            },
        )
        return saved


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

        try:
            fetched = await self._yt.fetch_videos(historical=historical)
        except YouTubeSyncError as exc:
            raise _problem(
                status.HTTP_503_SERVICE_UNAVAILABLE
                if not exc.configured
                else status.HTTP_502_BAD_GATEWAY,
                "Service Unavailable" if not exc.configured else "Bad Gateway",
                str(exc),
                "youtube-unavailable",
                "/admin/sync-youtube",
            ) from exc
        # O sync não pode apagar vínculo/publicação/vertical feitos à mão no painel.
        known = {v.id: v for v in await self._store.list_videos()}
        videos = [
            v.model_copy(
                update={
                    "lesson_key": known[v.id].lesson_key or v.lesson_key,
                    "quarter_key": known[v.id].quarter_key or v.quarter_key,
                    "is_active": known[v.id].is_active,
                    "vertical": getattr(known[v.id], "vertical", DEFAULT_VERTICAL),
                }
            )
            if v.id in known
            else v
            for v in fetched
        ]
        chunks = _chunked(videos, MAX_BATCH_OPS)
        synced = 0
        for chunk in chunks:
            synced += await self._store.upsert_videos_chunk(chunk)

        now = self._clock()
        linked = await self._link_bundles(videos)
        created_drafts = (
            await self._create_draft_bundles_for_new_lessons(videos, now)
            if not historical
            else 0
        )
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
            metadata={
                "synced_count": synced,
                "batches": len(chunks),
                "linked_bundles": linked,
                "created_draft_bundles": created_drafts,
            },
        )
        resolved_mode: Literal["incremental", "historical"] = (
            "historical" if historical else "incremental"
        )
        return YouTubeSyncResponse(
            mode=resolved_mode,
            synced_count=synced,
            batches=len(chunks),
            updated_at=now,
            linked_bundles=linked,
            created_draft_bundles=created_drafts,
        )

    async def _link_bundles(self, videos: Sequence[VideoItem]) -> int:
        """Vincula bundles sem vídeo à aula (não-Short) de mesma ``(vertical, lesson_key)``."""
        by_lesson = {
            (getattr(v, "vertical", DEFAULT_VERTICAL), v.lesson_key): v.id
            for v in videos
            if v.lesson_key and not v.is_short and v.is_active
        }
        linked = 0
        for bundle in await self._store.list_bundles():
            if not bundle.lesson_key or bundle.video_id:
                continue
            vid = by_lesson.get((getattr(bundle, "vertical", DEFAULT_VERTICAL), bundle.lesson_key))
            if vid:
                await self._store.save_bundle(bundle.model_copy(update={"video_id": vid}))
                linked += 1
        return linked

    async def _create_draft_bundles_for_new_lessons(
        self, videos: Sequence[VideoItem], now: datetime
    ) -> int:
        """Cria um rascunho de material vinculado para cada aula ativa ainda sem bundle."""
        existing_bundles = await self._store.list_bundles()
        covered_video_ids = {b.video_id for b in existing_bundles if b.video_id}
        covered_lesson_keys = {
            (getattr(b, "vertical", DEFAULT_VERTICAL), b.lesson_key)
            for b in existing_bundles
            if b.lesson_key
        }

        created = 0
        for video in videos:
            if video.is_short or not video.is_active:
                continue
            if video.id in covered_video_ids:
                continue
            video_vertical = getattr(video, "vertical", DEFAULT_VERTICAL)
            if video.lesson_key and (video_vertical, video.lesson_key) in covered_lesson_keys:
                continue

            year: int | None = None
            quarter: int | None = None
            week_number: int | None = None
            if video.lesson_key and LESSON_KEY_RE.fullmatch(video.lesson_key):
                year, quarter, week_number = _parse_lesson_key(video.lesson_key)

            raw_desc = (video.description or "").strip()
            description = (
                f"{raw_desc[:277]}..."
                if len(raw_desc) > 280
                else (raw_desc or "Material semanal aguardando importação.")
            )

            draft = BundleRecord(
                id=f"bnd-{uuid4().hex[:12]}",
                title=video.title.strip() or f"Lição {video.lesson_key or video.id}",
                description=description,
                week_number=week_number,
                year=year,
                quarter=quarter,
                lesson_key=video.lesson_key,
                vertical=video_vertical,
                author="Equipe Lamed",
                video_id=video.id,
                thumbnail_url=f"https://i.ytimg.com/vi/{video.id}/hqdefault.jpg",
                resource_types=[],
                resources_count=0,
                resources=[],
                related_video_urls=[],
                published_at=video.published_at,
                is_active=False,
                created_at=now,
                updated_at=now,
            )
            await self._store.create_bundle(draft)
            covered_video_ids.add(video.id)
            if video.lesson_key:
                covered_lesson_keys.add((video_vertical, video.lesson_key))
            created += 1

        return created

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
        instance = f"/admin/videos/{video_id}"
        _reject_null_vertical(updates, instance)
        lesson_key = updates.get("lesson_key")
        if lesson_key is not None and not LESSON_KEY_RE.fullmatch(lesson_key):
            raise ProblemHTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                title="Unprocessable Content",
                detail="lesson_key inválido (esperado YYYY-Q#-L##).",
                type_uri="https://lamed148.com.br/problems/invalid-lesson-key",
                instance=f"/admin/videos/{video_id}",
            )

        if lesson_key and "quarter_key" not in updates:
            updates["quarter_key"] = lesson_key.rsplit("-", 1)[0]

        effective_vertical = updates.get("vertical") or getattr(
            existing, "vertical", DEFAULT_VERTICAL
        )
        effective_lesson_key = (
            updates["lesson_key"] if "lesson_key" in updates else existing.lesson_key
        )
        if effective_lesson_key and not existing.is_short:  # aula única por (vertical, código)
            _ensure_unique(
                [v for v in await self._store.list_videos() if not v.is_short],
                "lesson_key",
                effective_lesson_key,
                exclude_id=video_id,
                instance=f"/admin/videos/{video_id}",
                vertical=effective_vertical,
            )
        updated = _merge_validated(existing, updates, f"/admin/videos/{video_id}")
        saved = await self._store.save_video(updated)
        if saved.lesson_key and not saved.is_short and saved.is_active:
            await self._link_bundles([saved])
        now = self._clock()
        await _refresh_home_meta_and_cache(self._store, self._cache, now)
        await _record_audit(
            self._audit,
            actor=actor,
            action="patch_video",
            resource_type="video",
            resource_id=video_id,
            now=now,
            metadata={"is_active": saved.is_active},
        )
        return saved


class AdminTeenBasesUseCase:
    """Incremento +1, importação em chunks <= 400, merge anti-duplicata e fila."""

    def __init__(
        self,
        *,
        store: TeenBasesAdminStore,
        audit_repo: AuditLogRepository,
        cache: SingleFlightCache,
        clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._store: TeenBasesAdminStore = store
        self._audit = audit_repo
        self._cache = cache
        self._clock = clock

    async def _call(self, coro: Awaitable[_T], instance: str) -> _T:
        """Traduz erros de domínio do store em Problem Details (RFC 9457)."""
        try:
            return await coro
        except TeenBaseNotFoundError as exc:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Teen base '{exc.args[0]}' not found."
                if exc.args
                else "Teen base not found.",
                type_uri="https://lamed148.com.br/problems/teen-base-not-found",
                instance=instance,
            ) from exc
        except HugRequestNotFoundError as exc:
            raise ProblemHTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                title="Not Found",
                detail=f"Hug request '{exc.args[0]}' not found."
                if exc.args
                else "Hug request not found.",
                type_uri="https://lamed148.com.br/problems/hug-request-not-found",
                instance=instance,
            ) from exc
        except InvalidStatusTransitionError as exc:
            raise ProblemHTTPException(
                status_code=status.HTTP_409_CONFLICT,
                title="Conflict",
                detail=f"Transição {exc.current} → {exc.target} não permitida.",
                type_uri="https://lamed148.com.br/problems/invalid-status-transition",
                instance=instance,
            ) from exc
        except TeenBaseInactiveError as exc:
            raise ProblemHTTPException(
                status_code=status.HTTP_409_CONFLICT,
                title="Conflict",
                detail=f"Teen base '{exc.args[0]}' está inativa e não aceita esta operação."
                if exc.args
                else "Teen base inativa não aceita esta operação.",
                type_uri="https://lamed148.com.br/problems/teen-base-inactive",
                instance=instance,
            ) from exc
        except StoreUnavailableError as exc:
            raise ProblemHTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                title="Service Unavailable",
                detail=str(exc) or "Store temporariamente indisponível.",
                type_uri="https://lamed148.com.br/problems/store-unavailable",
                instance=instance,
                headers={"Retry-After": "30"},
            ) from exc

    @overload
    async def _refresh(
        self, now: datetime, *, required: Literal[True], instance: str
    ) -> AbracosKpis: ...

    @overload
    async def _refresh(
        self, now: datetime, *, required: Literal[False], instance: str
    ) -> AbracosKpis | None: ...

    async def _refresh(self, now: datetime, *, required: bool, instance: str) -> AbracosKpis | None:
        """Recalcula meta/abracos_kpis e invalida o cache (D5: falha nunca vira 500)."""
        try:
            kpis = await self._store.recalculate_abracos_kpis(now)
        except StoreUnavailableError:
            logger.exception("Falha ao recalcular abracos_kpis (instance=%s)", instance)
            _invalidate_content_caches(self._cache)
            if not required:
                return None
            raise ProblemHTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                title="Service Unavailable",
                detail="Escrita concluída, mas a recalculação de indicadores falhou.",
                type_uri="https://lamed148.com.br/problems/store-unavailable",
                instance=instance,
                headers={"Retry-After": "30"},
            ) from None
        _invalidate_content_caches(self._cache)
        return kpis

    async def increment(
        self,
        base_id: str,
        delta: int,
        *,
        actor: SessionUser,
        idempotency_key: str | None = None,
    ) -> TeenBaseIncrementResponse:
        now = self._clock()
        instance = f"/admin/teen-bases/{base_id}/increment"
        saved = await self._call(
            self._store.increment_base(base_id, delta, now, idempotency_key=idempotency_key),
            instance,
        )
        kpis = await self._refresh(now, required=True, instance=instance)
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
        known = {
            "name",
            "city",
            "state_code",
            "country_code",
            "church_or_district",
            "hugs_count",
            "is_active",
        }
        headers = {h.strip() for h in reader.fieldnames or [] if h}
        if not {"name", "city"} <= headers or headers - known:
            raise ProblemHTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                title="Unprocessable Content",
                detail=(
                    "Cabeçalho do CSV inválido: exige name e city; "
                    f"colunas desconhecidas: {sorted(headers - known) or 'nenhuma'}."
                ),
                type_uri="https://lamed148.com.br/problems/invalid-import",
                instance="/admin/teen-bases/import",
            )
        rows: list[TeenBaseImportRow] = []
        for idx, raw in enumerate(reader, start=1):
            try:
                rows.append(
                    TeenBaseImportRow(
                        name=(raw.get("name") or "").strip(),
                        city=(raw.get("city") or "").strip(),
                        state_code=(raw.get("state_code") or "").strip() or None,
                        country_code=(raw.get("country_code") or "BR").strip().upper(),
                        church_or_district=(raw.get("church_or_district") or "").strip() or None,
                        hugs_count=int(raw["hugs_count"]) if raw.get("hugs_count") else None,
                        is_active=str(raw.get("is_active") or "true").strip().lower()
                        not in {"0", "false", "no"},
                    )
                )
            except (ValueError, ValidationError) as exc:
                raise ProblemHTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    title="Unprocessable Content",
                    detail=f"Linha {idx} do CSV inválida: {exc}",
                    type_uri="https://lamed148.com.br/problems/invalid-import",
                    instance="/admin/teen-bases/import",
                ) from exc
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
        keep_count: set[str] = set()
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
            if row.hugs_count is None:
                keep_count.add(nkey)
            else:
                keep_count.discard(nkey)
            deduped[nkey] = TeenBasePublic(
                id="",
                normalized_key=nkey,
                name=row.name.strip(),
                church_or_district=row.church_or_district,
                city=row.city.strip(),
                state_code=state,
                country_code=country,
                hugs_count=row.hugs_count if row.hugs_count is not None else 1,
                last_hug_at=now,
                is_active=row.is_active,
            )
        # Linha sem hugs_count não pode zerar uma base ativa que já existe.
        for nkey in keep_count:
            found = await self._call(
                self._store.get_teen_base(base_id_for_key(nkey)), "/admin/teen-bases/import"
            )
            if found is not None and found.is_active:
                deduped[nkey] = deduped[nkey].model_copy(update={"hugs_count": found.hugs_count})

        if payload.dry_run:
            # ponytail: 1 leitura por linha; trocar por consulta em lote se importar milhares.
            existing = [
                await self._call(
                    self._store.get_teen_base(base_id_for_key(key)), "/admin/teen-bases/import"
                )
                for key in deduped
            ]
            conflicts = [
                f"{row.name} ({key}) já existe — será atualizada"
                + (
                    f" (abraços {found.hugs_count} → {row.hugs_count})"
                    if found.hugs_count != row.hugs_count
                    else ""
                )
                for (key, row), found in zip(deduped.items(), existing, strict=True)
                if found is not None
            ]
            return TeenBaseImportResponse(
                imported_count=len(deduped),
                created_count=len(deduped) - len(conflicts),
                updated_count=len(conflicts),
                batches=len(_chunked(list(deduped), MAX_BATCH_OPS)),
                dry_run=True,
                conflicts=conflicts,
            )

        chunks = _chunked(list(deduped.values()), MAX_BATCH_OPS)
        created_total = 0
        updated_total = 0
        for idx, chunk in enumerate(chunks):
            try:
                created, updated = await self._call(
                    self._store.upsert_teen_bases_chunk(chunk),
                    "/admin/teen-bases/import",
                )
            except ProblemHTTPException:
                if idx > 0:
                    logger.warning(
                        "Importação interrompida no chunk %d/%d (%d/%d aplicados).",
                        idx + 1,
                        len(chunks),
                        idx,
                        len(chunks),
                    )
                raise
            created_total += created
            updated_total += updated

        kpis = await self._refresh(now, required=True, instance="/admin/teen-bases/import")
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

        now = self._clock()
        saved_target = await self._call(
            self._store.merge_bases(source_id, target_id, now),
            "/admin/teen-bases/merge",
        )
        kpis = await self._refresh(now, required=True, instance="/admin/teen-bases/merge")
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

    async def list_requests(
        self, status_filter: str | None = None, limit: int = 100
    ) -> list[HugRequestRecord]:
        return await self._call(
            self._store.list_hug_requests(status_filter=status_filter, limit=limit),
            "/admin/teen-bases/requests",
        )

    async def update_request_status(
        self,
        request_id: str,
        new_status: HugRequestStatus,
        *,
        actor: SessionUser,
    ) -> HugRequestRecord:
        now = self._clock()
        instance = f"/admin/teen-bases/requests/{request_id}"
        saved, changed = await self._call(
            self._store.change_request_status(request_id, new_status, now), instance
        )
        if not changed:
            return saved

        await self._refresh(now, required=False, instance=instance)
        audit_metadata: dict[str, str | int | bool] = {
            "status": new_status,
            "delta": 1 if new_status == "used" else 0,
        }
        if saved.base_id:
            audit_metadata["base_id"] = saved.base_id
        await _record_audit(
            self._audit,
            actor=actor,
            action="update_hug_request_status",
            resource_type="hug_request",
            resource_id=request_id,
            now=now,
            metadata=audit_metadata,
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

        def add_text(text: str | None) -> None:
            if text:
                referenced.update(_STORAGE_REF_RE.findall(unquote(text)))

        for article in await self._store.list_articles():
            add_text(article.cover_image)
            add_text(article.content)  # imagens embutidas no corpo
        for bundle in await self._store.list_bundles():
            for candidate in (bundle.zip_url, bundle.thumbnail_url, bundle.article_content):
                add_text(candidate)
            for res in bundle.resources:
                add_text(res.preview_url)
                add_text(res.url)
        return referenced

    async def upload_image(
        self,
        data: bytes,
        *,
        content_type: str,
        folder: str,
        filename: str,
        actor: SessionUser,
    ) -> StorageUploadResponse:
        instance = "/admin/storage/upload"
        allowed = UPLOAD_ALLOWED.get(content_type)
        if allowed is None:
            raise _problem(
                status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                "Unsupported Media Type",
                "Envie imagem WebP, PNG ou JPEG.",
                "unsupported-media-type",
                instance,
            )
        ext, magic = allowed
        if not data or not data.startswith(magic) or (ext == ".webp" and data[8:12] != b"WEBP"):
            raise _problem(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Unprocessable Content",
                "Conteúdo não corresponde ao tipo de imagem informado.",
                "invalid-image",
                instance,
            )
        if len(data) > MAX_UPLOAD_BYTES:
            raise _problem(
                status.HTTP_413_CONTENT_TOO_LARGE,
                "Payload Too Large",
                "Imagem excede 5 MB.",
                "payload-too-large",
                instance,
            )
        stem = Path(_sanitize_filename(filename)).stem[:60] or "imagem"
        path = f"{folder}/{uuid4().hex[:12]}-{stem}{ext}"
        try:
            url = await self._storage.upload_bytes(path, data, content_type)
        except Exception as exc:
            raise _problem(
                status.HTTP_502_BAD_GATEWAY,
                "Bad Gateway",
                "Falha ao gravar imagem no Storage.",
                "storage-error",
                instance,
            ) from exc
        await _record_audit(
            self._audit,
            actor=actor,
            action="upload_image",
            resource_type="storage",
            resource_id=path,
            now=self._clock(),
            metadata={"size_bytes": len(data)},
        )
        return StorageUploadResponse(
            url=url, path=path, content_type=content_type, size_bytes=len(data)
        )

    async def inventory(self) -> StorageInventoryResponse:
        files = await self._storage.list_files()
        referenced = await self._collect_referenced_paths()

        by_folder: dict[str, list[StorageFileInfo]] = {}
        folder_bytes: dict[str, int] = {}
        orphans: list[str] = []
        total_bytes = 0
        now = self._clock()

        for item in files:
            total_bytes += item.size_bytes
            by_folder.setdefault(item.folder, []).append(item)
            folder_bytes[item.folder] = folder_bytes.get(item.folder, 0) + item.size_bytes
            # Uploads recentes ainda podem não ter sido salvos no artigo/bundle: carência de 24h.
            fresh = item.updated_at is not None and now - item.updated_at < ORPHAN_GRACE
            if item.folder != "about/" and item.path not in referenced and not fresh:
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
        instance = "/admin/users/role"
        if role is not None and role not in _VALID_ROLES:
            raise _problem(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Unprocessable Content",
                "Papel inválido (use 'admin', 'editor' ou null para revogar).",
                "invalid-role",
                instance,
            )
        if not uid.strip():
            raise _problem(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Unprocessable Content",
                "Informe o UID ou e-mail do usuário.",
                "invalid-role-target",
                instance,
            )
        resolved_role = role
        try:
            uid = await self._roles.resolve_uid(uid)
        except RoleTargetNotFoundError as exc:
            raise _problem(
                status.HTTP_404_NOT_FOUND,
                "Not Found",
                "Usuário não encontrado no Firebase Auth.",
                "user-not-found",
                instance,
            ) from exc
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
        return UserRoleAssignResponse(uid=uid, uid_hash=target_hash, role=resolved_role)  # type: ignore[arg-type]

    async def list_users(self) -> list[dict[str, Any]]:
        return await self._roles.list_roles()
