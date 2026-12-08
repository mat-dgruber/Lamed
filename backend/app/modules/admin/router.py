"""Rotas administrativas (/admin/*) com Session Cookie __session, CSRF e RBAC."""

from collections.abc import Callable, Coroutine
from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import uuid4

from fastapi import APIRouter, Body, Depends, Query, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from app.core.auth import (
    SESSION_MAX_AGE_SECONDS,
    AuthenticationError,
    AuthorizationError,
    ProblemHTTPException,
    SessionUser,
    SessionVerifier,
    get_session_verifier,
    require_admin,
    require_editor,
)
from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.core.csrf import (
    CSRF_COOKIE_NAME,
    SESSION_COOKIE_NAME,
    generate_csrf_token,
    verify_csrf_and_origin,
    verify_origin,
)
from app.core.errors import problem_response
from app.modules.admin.repositories import (
    AdminContentStore,
    AnalyticsProvider,
    AuditLogRepository,
    DriveClient,
    InMemoryAdminContentStore,
    InMemoryAnalyticsProvider,
    InMemoryAuditLogRepository,
    InMemoryDriveClient,
    InMemoryRoleManager,
    InMemoryStorageClient,
    InMemoryYouTubeSyncClient,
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
    HugRequestStatusPatch,
    SessionInfoResponse,
    SessionLoginRequest,
    SessionLoginResponse,
    SessionLogoutResponse,
    StorageInventoryResponse,
    StorageOrphansDeleteRequest,
    StorageOrphansDeleteResponse,
    TeenBaseImportRequest,
    TeenBaseImportResponse,
    TeenBaseIncrementRequest,
    TeenBaseIncrementResponse,
    TeenBaseMergeRequest,
    TeenBaseMergeResponse,
    UserRoleAssignRequest,
    UserRoleAssignResponse,
    YouTubeSyncRequest,
    YouTubeSyncResponse,
)
from app.modules.admin.use_cases import (
    AdminAnalyticsUseCase,
    AdminArticlesUseCase,
    AdminBundlesUseCase,
    AdminStorageAndSettingsUseCase,
    AdminTeenBasesUseCase,
    AdminVideosUseCase,
    ImportDriveFolderUseCase,
)
from app.modules.articles.schemas import ArticleRecord
from app.modules.bundles.schemas import BundleRecord
from app.modules.teen_bases.schemas import HugRequestRecord
from app.modules.videos.schemas import VideoItem


class AdminProblemRoute(APIRoute):
    """APIRoute que serializa erros de validação/autorização como RFC 9457."""

    def get_route_handler(self) -> Callable[[Request], Coroutine[Any, Any, Response]]:
        original_handler = super().get_route_handler()

        async def problem_route_handler(request: Request) -> Response:
            try:
                return await original_handler(request)
            except ProblemHTTPException as exc:
                resp: JSONResponse = problem_response(
                    status=exc.status_code,
                    title=exc.title,
                    detail=str(exc.detail),
                    type_uri=exc.type_uri,
                    instance=exc.instance or request.url.path,
                )
                if exc.headers:
                    for key, value in exc.headers.items():
                        resp.headers[key] = value
                return resp
            except RequestValidationError as exc:
                return problem_response(
                    status=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    title="Unprocessable Content",
                    detail=f"Dados de entrada inválidos ({len(exc.errors())} erro(s)).",
                    type_uri="https://lamed148.com.br/problems/validation-error",
                    instance=request.url.path,
                )

        return problem_route_handler


_default_settings = Settings()
_default_store = InMemoryAdminContentStore()
_default_storage = InMemoryStorageClient()
_default_drive = InMemoryDriveClient()
_default_analytics = InMemoryAnalyticsProvider()
_default_youtube = InMemoryYouTubeSyncClient()
_default_role_manager = InMemoryRoleManager()
_default_audit_repo = InMemoryAuditLogRepository()
_default_cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.1)


def get_admin_settings() -> Settings:
    """Provedor DI padrão das configurações do painel /admin."""
    return _default_settings


def get_admin_store() -> AdminContentStore:
    """Provedor DI padrão da camada de persistência administrativa."""
    return _default_store


def get_storage_client() -> StorageClient:
    """Provedor DI padrão do StorageClient."""
    return _default_storage


def get_drive_client() -> DriveClient:
    """Provedor DI padrão do DriveClient."""
    return _default_drive


def get_analytics_provider() -> AnalyticsProvider:
    """Provedor DI padrão do AnalyticsProvider."""
    return _default_analytics


def get_youtube_sync_client() -> YouTubeSyncClient:
    """Provedor DI padrão do YouTubeSyncClient."""
    return _default_youtube


def get_role_manager() -> RoleManager:
    """Provedor DI padrão do RoleManager."""
    return _default_role_manager


def get_audit_log_repository() -> AuditLogRepository:
    """Provedor DI padrão do repositório de audit_logs."""
    return _default_audit_repo


def get_admin_cache() -> SingleFlightCache:
    """Provedor DI padrão do cache Single-Flight administrativo."""
    return _default_cache


async def require_csrf_protection(
    request: Request,
    settings: Annotated[Settings, Depends(get_admin_settings)],
) -> None:
    """Valida Origin/Referer e Double-Submit CSRF em mutações administrativas."""
    verify_csrf_and_origin(request, settings.allowed_origin)


router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    route_class=AdminProblemRoute,
)


@router.get("/session", response_model=SessionInfoResponse)
async def get_session(
    user: Annotated[SessionUser, Depends(require_editor)],
) -> SessionInfoResponse:
    """Retorna os dados da sessão administrativa autenticada via cookie ``__session``."""
    return SessionInfoResponse(
        uid=user.uid,
        uid_hash=user.uid_hash,
        role=user.role,
    )


@router.post("/session", response_model=SessionLoginResponse)
async def create_session(
    request: Request,
    response: Response,
    payload: SessionLoginRequest,
    settings: Annotated[Settings, Depends(get_admin_settings)],
    verifier: Annotated[SessionVerifier, Depends(get_session_verifier)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
) -> SessionLoginResponse:
    """Troca Firebase ID Token por cookie ``__session`` HttpOnly + ``csrf_token``."""
    verify_origin(request, settings.allowed_origin)
    try:
        session_cookie = await verifier.create_session_cookie(payload.id_token)
        user = await verifier.verify_session_cookie(session_cookie, check_revoked=False)
    except AuthenticationError as exc:
        raise ProblemHTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            title="Unauthorized",
            detail=str(exc),
            type_uri="https://lamed148.com.br/problems/unauthorized",
            instance=request.url.path,
        ) from exc
    except AuthorizationError as exc:
        raise ProblemHTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            title="Forbidden",
            detail=str(exc),
            type_uri="https://lamed148.com.br/problems/forbidden",
            instance=request.url.path,
        ) from exc

    csrf_token = generate_csrf_token()
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=session_cookie,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        secure=True,
        samesite="strict",
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=False,
        secure=True,
        samesite="strict",
        path="/",
    )
    await audit_repo.append(
        AuditLogEntry(
            id=f"aud-{uuid4().hex[:12]}",
            actor_uid_hash=user.uid_hash,
            actor_role=user.role,
            action="create_session",
            resource_type="session",
            resource_id=user.uid_hash,
            timestamp=datetime.now(UTC),
        )
    )
    return SessionLoginResponse(
        uid=user.uid,
        uid_hash=user.uid_hash,
        role=user.role,
        csrf_token=csrf_token,
    )


@router.delete(
    "/session",
    response_model=SessionLogoutResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def delete_session(
    request: Request,
    response: Response,
    user: Annotated[SessionUser, Depends(require_editor)],
    verifier: Annotated[SessionVerifier, Depends(get_session_verifier)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
) -> SessionLogoutResponse:
    """Revoga a sessão administrativa e limpa os cookies ``__session`` e ``csrf_token``."""
    raw_cookie = request.cookies.get(SESSION_COOKIE_NAME)
    revoke_cookie = getattr(verifier, "revoke_cookie", None)
    if callable(revoke_cookie) and raw_cookie:
        revoke_cookie(raw_cookie)
    revoke_tokens = getattr(verifier, "revoke_refresh_tokens", None)
    if callable(revoke_tokens):
        await revoke_tokens(user.uid)

    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        secure=True,
        httponly=True,
        samesite="strict",
    )
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        path="/",
        secure=True,
        httponly=False,
        samesite="strict",
    )
    await audit_repo.append(
        AuditLogEntry(
            id=f"aud-{uuid4().hex[:12]}",
            actor_uid_hash=user.uid_hash,
            actor_role=user.role,
            action="delete_session",
            resource_type="session",
            resource_id=user.uid_hash,
            timestamp=datetime.now(UTC),
        )
    )
    return SessionLogoutResponse()


@router.get("/analytics/overview", response_model=AnalyticsOverviewResponse)
async def analytics_overview(
    _: Annotated[SessionUser, Depends(require_editor)],
    provider: Annotated[AnalyticsProvider, Depends(get_analytics_provider)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> AnalyticsOverviewResponse:
    """Visão geral de métricas com fallback degradado se GA4 estiver fora."""
    return await AdminAnalyticsUseCase(provider=provider, store=store).overview()


@router.get("/analytics/realtime", response_model=AnalyticsRealtimeResponse)
async def analytics_realtime(
    _: Annotated[SessionUser, Depends(require_editor)],
    provider: Annotated[AnalyticsProvider, Depends(get_analytics_provider)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> AnalyticsRealtimeResponse:
    """Usuários ativos em tempo real (fallback degradado se GA4 indisponível)."""
    return await AdminAnalyticsUseCase(provider=provider, store=store).realtime()


@router.get("/analytics/status", response_model=AnalyticsStatusResponse)
async def analytics_status(
    _: Annotated[SessionUser, Depends(require_editor)],
    provider: Annotated[AnalyticsProvider, Depends(get_analytics_provider)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> AnalyticsStatusResponse:
    """Saúde do Firestore, Drive, GA4, último sync YouTube e rebuild de cache."""
    return await AdminAnalyticsUseCase(provider=provider, store=store).status()


@router.get("/analytics/top-content", response_model=AnalyticsTopContentResponse)
async def analytics_top_content(
    _: Annotated[SessionUser, Depends(require_editor)],
    provider: Annotated[AnalyticsProvider, Depends(get_analytics_provider)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> AnalyticsTopContentResponse:
    """Top conteúdos com fallback degradado."""
    return await AdminAnalyticsUseCase(provider=provider, store=store).top_content()


@router.get("/analytics/traffic-sources", response_model=AnalyticsTrafficSourcesResponse)
async def analytics_traffic_sources(
    _: Annotated[SessionUser, Depends(require_editor)],
    provider: Annotated[AnalyticsProvider, Depends(get_analytics_provider)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> AnalyticsTrafficSourcesResponse:
    """Fontes de tráfego com fallback degradado."""
    return await AdminAnalyticsUseCase(provider=provider, store=store).traffic_sources()


@router.post(
    "/bundles/import-drive-folder",
    response_model=DriveImportResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def import_drive_folder(
    payload: DriveImportRequest,
    user: Annotated[SessionUser, Depends(require_editor)],
    drive_client: Annotated[DriveClient, Depends(get_drive_client)],
    storage_client: Annotated[StorageClient, Depends(get_storage_client)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
) -> DriveImportResponse:
    """Importa Pasta Mágica do Google Drive e gera ZIP único <= 80 MB."""
    return await ImportDriveFolderUseCase(
        drive_client=drive_client,
        storage_client=storage_client,
        audit_repo=audit_repo,
    ).execute(payload, actor=user)


@router.post(
    "/articles",
    response_model=ArticleRecord,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf_protection)],
)
async def create_article(
    payload: AdminArticleCreate,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> ArticleRecord:
    """Cria artigo sanitizado via nh3."""
    return await AdminArticlesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).create(payload, actor=user)


@router.put(
    "/articles/{article_id}",
    response_model=ArticleRecord,
    dependencies=[Depends(require_csrf_protection)],
)
async def update_article(
    article_id: str,
    payload: AdminArticleUpdate,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> ArticleRecord:
    """Atualiza artigo existente com sanitização nh3."""
    return await AdminArticlesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).update(article_id, payload, actor=user)


@router.delete(
    "/articles/{article_id}",
    response_model=DeleteResultResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def delete_article(
    article_id: str,
    user: Annotated[SessionUser, Depends(require_admin)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> DeleteResultResponse:
    """Exclui artigo permanentemente (restrito a admin)."""
    return await AdminArticlesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).delete(article_id, actor=user)


@router.post(
    "/bundles",
    response_model=BundleRecord,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf_protection)],
)
async def create_bundle(
    payload: AdminBundleCreate,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> BundleRecord:
    """Cria bundle semanal com sanitização nh3."""
    return await AdminBundlesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).create(payload, actor=user)


@router.put(
    "/bundles/{bundle_id}",
    response_model=BundleRecord,
    dependencies=[Depends(require_csrf_protection)],
)
async def update_bundle(
    bundle_id: str,
    payload: AdminBundleUpdate,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> BundleRecord:
    """Atualiza bundle existente."""
    return await AdminBundlesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).update(bundle_id, payload, actor=user)


@router.delete(
    "/bundles/{bundle_id}",
    response_model=DeleteResultResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def delete_bundle(
    bundle_id: str,
    user: Annotated[SessionUser, Depends(require_admin)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> DeleteResultResponse:
    """Exclui bundle permanentemente (restrito a admin)."""
    return await AdminBundlesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).delete(bundle_id, actor=user)


@router.post(
    "/sync-youtube",
    response_model=YouTubeSyncResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def sync_youtube(
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    youtube_client: Annotated[YouTubeSyncClient, Depends(get_youtube_sync_client)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
    payload: Annotated[YouTubeSyncRequest | None, Body()] = None,
) -> YouTubeSyncResponse:
    """Sincroniza vídeos (incremental para editor; histórico 27 playlists só admin)."""
    mode = payload.mode if payload is not None else "incremental"
    return await AdminVideosUseCase(
        store=store,
        youtube_client=youtube_client,
        audit_repo=audit_repo,
        cache=cache,
    ).sync_youtube(mode=mode, actor=user)


@router.patch(
    "/videos/{video_id}",
    response_model=VideoItem,
    dependencies=[Depends(require_csrf_protection)],
)
async def patch_video(
    video_id: str,
    payload: AdminVideoPatch,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    youtube_client: Annotated[YouTubeSyncClient, Depends(get_youtube_sync_client)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> VideoItem:
    """Atualiza vínculo lesson_key e status ativo do vídeo."""
    return await AdminVideosUseCase(
        store=store,
        youtube_client=youtube_client,
        audit_repo=audit_repo,
        cache=cache,
    ).patch_video(video_id, payload, actor=user)


@router.post(
    "/teen-bases/{base_id}/increment",
    response_model=TeenBaseIncrementResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def increment_teen_base(
    base_id: str,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
    payload: Annotated[TeenBaseIncrementRequest | None, Body()] = None,
) -> TeenBaseIncrementResponse:
    """Incrementa abraços (+1) de uma base teen e recalcula meta/abracos_kpis."""
    delta = payload.delta if payload is not None else 1
    return await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).increment(base_id, delta, actor=user)


@router.post(
    "/teen-bases/import",
    response_model=TeenBaseImportResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def import_teen_bases(
    payload: TeenBaseImportRequest,
    user: Annotated[SessionUser, Depends(require_admin)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> TeenBaseImportResponse:
    """Importa lote CSV/JSON idempotente em chunks <= 400 ops/batch (admin)."""
    return await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).import_bases(payload, actor=user)


@router.post(
    "/teen-bases/merge",
    response_model=TeenBaseMergeResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def merge_teen_bases(
    payload: TeenBaseMergeRequest,
    user: Annotated[SessionUser, Depends(require_admin)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> TeenBaseMergeResponse:
    """Funde duas bases duplicadas preservando histórico e KPIs (admin)."""
    return await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).merge_bases(payload.source_id, payload.target_id, actor=user)


@router.get("/teen-bases/requests", response_model=list[HugRequestRecord])
async def list_teen_base_requests(
    _: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
    status_filter: Annotated[str | None, Query(alias="status")] = None,
) -> list[HugRequestRecord]:
    """Lista fila de pedidos de abraço (sem PII)."""
    return await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).list_requests(status_filter=status_filter)


@router.patch(
    "/teen-bases/requests/{request_id}",
    response_model=HugRequestRecord,
    dependencies=[Depends(require_csrf_protection)],
)
async def update_teen_base_request(
    request_id: str,
    payload: HugRequestStatusPatch,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> HugRequestRecord:
    """Atualiza status de pedido de abraço e ajusta TTL Firestore."""
    return await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).update_request_status(request_id, payload.status, actor=user)


@router.get("/storage/inventory", response_model=StorageInventoryResponse)
async def storage_inventory(
    _: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> StorageInventoryResponse:
    """Lista arquivos do Storage por pasta e detecta órfãos (admin)."""
    return await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).inventory()


@router.delete(
    "/storage/orphans",
    response_model=StorageOrphansDeleteResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def delete_storage_orphans(
    user: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
    payload: Annotated[StorageOrphansDeleteRequest | None, Body()] = None,
) -> StorageOrphansDeleteResponse:
    """Remove exclusivamente arquivos órfãos confirmados no Storage (admin)."""
    paths = payload.paths if payload is not None else None
    return await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).delete_orphans(paths, actor=user)


@router.post(
    "/cache/rebuild",
    response_model=CacheRebuildResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def rebuild_cache(
    user: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> CacheRebuildResponse:
    """Invalida caches in-memory e recalcula meta/home_summary, stats e abracos_kpis."""
    return await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).rebuild_cache(actor=user)


@router.get("/audit-logs", response_model=AuditLogListResponse)
async def list_audit_logs(
    _: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
    action: Annotated[str | None, Query()] = None,
    resource_type: Annotated[str | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> AuditLogListResponse:
    """Lista eventos de auditoria administrativa sem PII (admin)."""
    return await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).list_audit_logs(
        action=action,
        resource_type=resource_type,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/users/roles",
    response_model=UserRoleAssignResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def assign_user_role(
    payload: UserRoleAssignRequest,
    user: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> UserRoleAssignResponse:
    """Atribui ou revoga papel RBAC (admin/editor) preservando outras claims."""
    return await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).assign_user_role(payload.uid, payload.role, actor=user)
