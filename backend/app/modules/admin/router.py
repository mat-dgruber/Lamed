"""Rotas administrativas (/admin/*) com Session Cookie __session, CSRF e RBAC."""

from collections.abc import Callable, Coroutine
from datetime import UTC, datetime
from typing import Annotated, Any, Literal
from uuid import uuid4

from fastapi import APIRouter, Body, Depends, Header, Query, Request, Response, status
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
from app.core.firestore_client import should_use_firestore
from app.core.vertical import Vertical
from app.modules.admin.firestore_store import FirestoreAdminContentStore
from app.modules.admin.integrations import (
    FirebaseRoleManager,
    FirebaseStorageClient,
    FirestoreAuditLogRepository,
    Ga4AnalyticsProvider,
    GoogleDriveClient,
    MultiChannelYouTubeSyncClient,
    UnavailableAnalyticsProvider,
    YouTubeApiSyncClient,
)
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
    StatusPatch,
    StorageInventoryResponse,
    StorageOrphansDeleteRequest,
    StorageOrphansDeleteResponse,
    StorageUploadResponse,
    TeenBaseImportRequest,
    TeenBaseImportResponse,
    TeenBaseIncrementRequest,
    TeenBaseIncrementResponse,
    TeenBaseMergeRequest,
    TeenBaseMergeResponse,
    UserRoleAssignAliasRequest,
    UserRoleAssignRequest,
    UserRoleAssignResponse,
    YouTubeSyncRequest,
    YouTubeSyncResponse,
)
from app.modules.admin.use_cases import (
    MAX_UPLOAD_BYTES,
    AdminAnalyticsUseCase,
    AdminArticlesUseCase,
    AdminBundlesUseCase,
    AdminStorageAndSettingsUseCase,
    AdminTeenBasesUseCase,
    AdminVideosUseCase,
    ImportDriveFolderUseCase,
    RegenerateBundleZipUseCase,
)
from app.modules.articles.schemas import ArticleRecord
from app.modules.bundles.schemas import BundleRecord
from app.modules.teen_bases.admin_store import (
    DEFAULT_IN_MEMORY_STORE,
    FirestoreTeenBasesAdminStore,
    TeenBasesAdminStore,
)
from app.modules.teen_bases.deps import get_teen_bases_cache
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
_default_firestore_teen_admin_store = FirestoreTeenBasesAdminStore()
_default_firestore_admin_store = FirestoreAdminContentStore()
# Produção: adaptadores reais (lazy). Dev/pytest: in-memory.
_real_storage = FirebaseStorageClient(_default_settings.storage_bucket)
_real_drive = GoogleDriveClient()
_real_analytics = (
    Ga4AnalyticsProvider(_default_settings.ga4_property_id)
    if _default_settings.ga4_property_id
    else UnavailableAnalyticsProvider()
)
_youtube_clients: list[YouTubeApiSyncClient] = [
    YouTubeApiSyncClient(
        api_key=_default_settings.youtube_api_key,
        channel=_default_settings.youtube_channel,
        vertical="adolescentes",
    )
]
if _default_settings.youtube_channel_exploradores.strip():
    _youtube_clients.append(
        YouTubeApiSyncClient(
            api_key=_default_settings.youtube_api_key,
            channel=_default_settings.youtube_channel_exploradores.strip(),
            vertical="exploradores",
        )
    )
_real_youtube = MultiChannelYouTubeSyncClient(_youtube_clients)
_real_role_manager = FirebaseRoleManager()
_real_audit_repo = FirestoreAuditLogRepository()


def get_teen_bases_admin_store() -> TeenBasesAdminStore:
    """Store admin de teen-bases: Firestore em produção; instância única em memória em dev."""
    if should_use_firestore():
        return _default_firestore_teen_admin_store
    return DEFAULT_IN_MEMORY_STORE


def get_admin_settings() -> Settings:
    """Provedor DI padrão das configurações do painel /admin."""
    return _default_settings


def get_admin_store() -> AdminContentStore:
    """Provedor DI padrão da camada de persistência administrativa."""
    if should_use_firestore():
        return _default_firestore_admin_store
    return _default_store


def get_storage_client() -> StorageClient:
    """Provedor DI padrão do StorageClient."""
    return _real_storage if should_use_firestore() else _default_storage


def get_drive_client() -> DriveClient:
    """Provedor DI padrão do DriveClient."""
    return _real_drive if should_use_firestore() else _default_drive


def get_analytics_provider() -> AnalyticsProvider:
    """Provedor DI padrão do AnalyticsProvider."""
    return _real_analytics if should_use_firestore() else _default_analytics


def get_youtube_sync_client() -> YouTubeSyncClient:
    """Provedor DI padrão do YouTubeSyncClient."""
    return _real_youtube if should_use_firestore() else _default_youtube


def get_role_manager() -> RoleManager:
    """Provedor DI padrão do RoleManager."""
    return _real_role_manager if should_use_firestore() else _default_role_manager


def get_audit_log_repository() -> AuditLogRepository:
    """Provedor DI padrão do repositório de audit_logs."""
    return _real_audit_repo if should_use_firestore() else _default_audit_repo


def get_admin_cache() -> SingleFlightCache:
    """Provedor DI padrão do cache Single-Flight administrativo."""
    return _default_cache


async def require_csrf_protection(
    request: Request,
    settings: Annotated[Settings, Depends(get_admin_settings)],
) -> None:
    """Valida Origin/Referer e Double-Submit CSRF em mutações administrativas."""
    verify_csrf_and_origin(request, settings.allowed_origin)


_EPOCH = datetime.fromtimestamp(0, UTC)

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


@router.get("/health")
async def admin_health(
    _: Annotated[SessionUser, Depends(require_editor)],
    provider: Annotated[AnalyticsProvider, Depends(get_analytics_provider)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> dict[str, Any]:
    """Alias de saúde do sistema esperado pelo painel administrativo."""
    status_data = await AdminAnalyticsUseCase(provider=provider, store=store).status()
    return {
        "firestore_ok": status_data.firestore_ok,
        "drive_ok": status_data.drive_api_ok,
        "last_youtube_sync_at": status_data.last_youtube_sync_at,
        "last_cache_rebuild_at": status_data.last_cache_rebuild_at,
    }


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
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> DriveImportResponse:
    """Importa Pasta Mágica do Drive (ZIP <= 80 MB); com ``create_draft`` já cria o bundle."""
    return await ImportDriveFolderUseCase(
        drive_client=drive_client,
        storage_client=storage_client,
        audit_repo=audit_repo,
        store=store,
        cache=cache,
    ).execute(payload, actor=user)


def _matches_status(is_active: bool, status_filter: str) -> bool:
    if status_filter == "active":
        return is_active
    if status_filter == "draft":
        return not is_active
    return True


@router.get("/articles")
async def list_articles(
    _: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    q: Annotated[str | None, Query()] = None,
    pillar: Annotated[str | None, Query()] = None,
    vertical: Annotated[Vertical | None, Query()] = None,
    status_filter: Annotated[str, Query(alias="status")] = "all",
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, Any]:
    """Lista artigos do catálogo administrativo com busca e filtros."""
    items = sorted(
        await store.list_articles(),
        key=lambda a: (a.published_at or a.created_at or _EPOCH).timestamp(),
        reverse=True,
    )
    term = (q or "").strip().casefold()
    filtered = [
        item
        for item in items
        if _matches_status(bool(item.is_active), status_filter)
        and (vertical is None or item.vertical == vertical)
        and (not pillar or item.pillar == pillar)
        and (
            not term
            or term in item.title.casefold()
            or term in (item.subtitle or "").casefold()
            or term in (item.lesson_key or "").casefold()
            or term in (item.author or "").casefold()
        )
    ]
    return {"items": filtered[offset : offset + limit], "total": len(filtered)}


@router.get("/articles/{article_id}", response_model=ArticleRecord)
async def get_article(
    article_id: str,
    _: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> ArticleRecord:
    """Obtém detalhes de um artigo pelo ID."""
    record = await store.get_article(article_id)
    if record is None:
        raise ProblemHTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            title="Not Found",
            detail="Artigo não encontrado.",
            type_uri="https://lamed148.com.br/problems/article-not-found",
            instance=f"/admin/articles/{article_id}",
        )
    return record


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
    return await AdminArticlesUseCase(store=store, audit_repo=audit_repo, cache=cache).create(
        payload, actor=user
    )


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
    return await AdminArticlesUseCase(store=store, audit_repo=audit_repo, cache=cache).update(
        article_id, payload, actor=user
    )


@router.patch(
    "/articles/{article_id}",
    response_model=ArticleRecord,
    dependencies=[Depends(require_csrf_protection)],
)
async def patch_article_status(
    article_id: str,
    payload: StatusPatch,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> ArticleRecord:
    """Publica/despublica o artigo."""
    return await AdminArticlesUseCase(store=store, audit_repo=audit_repo, cache=cache).set_active(
        article_id, payload.is_active, actor=user
    )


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
    return await AdminArticlesUseCase(store=store, audit_repo=audit_repo, cache=cache).delete(
        article_id, actor=user
    )


@router.get("/bundles")
async def list_bundles(
    _: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    q: Annotated[str | None, Query()] = None,
    vertical: Annotated[Vertical | None, Query()] = None,
    status_filter: Annotated[str, Query(alias="status")] = "all",
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, Any]:
    """Lista materiais semanais (bundles) com busca e filtro de status."""
    # Mais recentes primeiro: AAAA-Q#-L## ordena por ano/trimestre/lição; sem código, por criação.
    items = sorted(
        await store.list_bundles(),
        key=lambda b: (
            b.lesson_key is not None,
            b.lesson_key or "",
            b.created_at.timestamp() if b.created_at else 0.0,
        ),
        reverse=True,
    )
    term = (q or "").strip().casefold()
    filtered = [
        item
        for item in items
        if _matches_status(bool(item.is_active), status_filter)
        and (vertical is None or item.vertical == vertical)
        and (
            not term
            or term in item.title.casefold()
            or term in (item.lesson_key or "").casefold()
            or term in (item.description or "").casefold()
        )
    ]
    return {"items": filtered[offset : offset + limit], "total": len(filtered)}


@router.get("/bundles/{bundle_id}", response_model=BundleRecord)
async def get_bundle(
    bundle_id: str,
    _: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> BundleRecord:
    """Obtém detalhes de um material semanal pelo ID."""
    record = await store.get_bundle(bundle_id)
    if record is None:
        raise ProblemHTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            title="Not Found",
            detail="Material não encontrado.",
            type_uri="https://lamed148.com.br/problems/bundle-not-found",
            instance=f"/admin/bundles/{bundle_id}",
        )
    return record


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
    return await AdminBundlesUseCase(store=store, audit_repo=audit_repo, cache=cache).create(
        payload, actor=user
    )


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
    return await AdminBundlesUseCase(store=store, audit_repo=audit_repo, cache=cache).update(
        bundle_id, payload, actor=user
    )


@router.patch(
    "/bundles/{bundle_id}",
    response_model=BundleRecord,
    dependencies=[Depends(require_csrf_protection)],
)
async def patch_bundle_status(
    bundle_id: str,
    payload: StatusPatch,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> BundleRecord:
    """Publica/despublica o material semanal."""
    return await AdminBundlesUseCase(store=store, audit_repo=audit_repo, cache=cache).set_active(
        bundle_id, payload.is_active, actor=user
    )


@router.post(
    "/bundles/{bundle_id}/regenerate-zip",
    response_model=BundleRecord,
    dependencies=[Depends(require_csrf_protection)],
)
async def regenerate_bundle_zip(
    bundle_id: str,
    user: Annotated[SessionUser, Depends(require_editor)],
    drive_client: Annotated[DriveClient, Depends(get_drive_client)],
    storage_client: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> BundleRecord:
    """Regera o arquivo .ZIP do material a partir dos recursos atuais."""
    return await RegenerateBundleZipUseCase(
        store=store,
        drive_client=drive_client,
        storage_client=storage_client,
        audit_repo=audit_repo,
        cache=cache,
    ).execute(bundle_id, actor=user)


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
    return await AdminBundlesUseCase(store=store, audit_repo=audit_repo, cache=cache).delete(
        bundle_id, actor=user
    )


@router.get("/videos")
async def list_admin_videos(
    _: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    q: Annotated[str | None, Query()] = None,
    quarter_key: Annotated[str | None, Query()] = None,
    lesson_key: Annotated[str | None, Query()] = None,
    is_short: Annotated[bool | None, Query()] = None,
    vertical: Annotated[Vertical | None, Query()] = None,
    start_after_id: Annotated[str | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 24,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, Any]:
    """Lista vídeos (mais recentes primeiro) com paginação por cursor ``start_after_id``."""
    items = sorted(await store.list_videos(), key=lambda v: (v.published_at, v.id), reverse=True)
    vertical_items = (
        items if vertical is None else [item for item in items if item.vertical == vertical]
    )
    quarters = sorted(
        {item.quarter_key for item in vertical_items if item.quarter_key}, reverse=True
    )
    term = (q or "").strip().casefold()
    filtered = [
        item
        for item in vertical_items
        if (not quarter_key or item.quarter_key == quarter_key)
        and (not lesson_key or item.lesson_key == lesson_key)
        and (is_short is None or item.is_short == is_short)
        and (
            not term
            or term in item.title.casefold()
            or term in (item.playlist_title or "").casefold()
            or term in (item.lesson_key or "").casefold()
        )
    ]
    start = offset
    if start_after_id:
        ids = [item.id for item in filtered]
        start = ids.index(start_after_id) + 1 if start_after_id in ids else len(filtered)
    page = filtered[start : start + limit]
    has_more = start + limit < len(filtered)
    return {
        "items": page,
        "total": len(filtered),
        "next_cursor": page[-1].id if page and has_more else None,
        "available_quarters": quarters,
    }


@router.get("/videos/{video_id}", response_model=VideoItem)
async def get_admin_video(
    video_id: str,
    _: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
) -> VideoItem:
    """Detalhe de um vídeo sincronizado (usado para vincular por link/ID)."""
    video = await store.get_video(video_id)
    if video is None:
        raise ProblemHTTPException(
            status_code=404,
            title="Not Found",
            detail="Vídeo não encontrado entre os sincronizados.",
            type_uri="https://lamed148.com.br/problems/video-not-found",
            instance=f"/admin/videos/{video_id}",
        )
    return video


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


@router.get("/teen-bases")
async def list_admin_teen_bases(
    _: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)],
    q: Annotated[str | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=5000)] = 2000,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, Any]:
    """Lista bases teen cadastradas para incremento rápido no painel."""
    items = await store.list_active_bases()
    term = (q or "").strip().casefold()
    filtered = [
        item
        for item in items
        if not term
        or term in item.name.casefold()
        or term in (item.church_or_district or "").casefold()
        or term in item.city.casefold()
    ]
    return {"items": filtered[offset : offset + limit], "total": len(filtered)}


@router.post(
    "/teen-bases/{base_id}/increment",
    response_model=TeenBaseIncrementResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def increment_teen_base(
    base_id: str,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
    payload: Annotated[TeenBaseIncrementRequest | None, Body()] = None,
    idempotency_key_header: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
) -> TeenBaseIncrementResponse:
    """Incrementa abraços (+1) de uma base teen e recalcula meta/abracos_kpis."""
    delta = payload.delta if payload is not None else 1
    idem_key = (
        payload.idempotency_key
        if payload is not None and payload.idempotency_key is not None
        else idempotency_key_header
    )
    return await AdminTeenBasesUseCase(store=store, audit_repo=audit_repo, cache=cache).increment(
        base_id, delta, actor=user, idempotency_key=idem_key
    )


@router.post(
    "/teen-bases/import",
    response_model=TeenBaseImportResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def import_teen_bases(
    payload: TeenBaseImportRequest,
    user: Annotated[SessionUser, Depends(require_admin)],
    store: Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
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
    store: Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
) -> TeenBaseMergeResponse:
    """Funde duas bases duplicadas preservando histórico e KPIs (admin)."""
    return await AdminTeenBasesUseCase(store=store, audit_repo=audit_repo, cache=cache).merge_bases(
        payload.source_id, payload.target_id, actor=user
    )


@router.get("/hug-requests")
async def list_hug_requests_wrapped(
    _: Annotated[SessionUser, Depends(require_admin)],
    store: Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
    status_filter: Annotated[str | None, Query(alias="status")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> dict[str, Any]:
    """Lista pedidos de abraço no formato paginado esperado pelo painel."""
    fetched = await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).list_requests(status_filter=status_filter, limit=limit + 1)
    items = fetched[:limit]
    return {"items": items, "total": len(items), "has_more": len(fetched) > limit}


@router.patch(
    "/hug-requests/{request_id}",
    response_model=HugRequestRecord,
    dependencies=[Depends(require_csrf_protection)],
)
async def update_hug_request_alias(
    request_id: str,
    payload: HugRequestStatusPatch,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
) -> HugRequestRecord:
    """Atualiza status de pedido de abraço."""
    return await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).update_request_status(request_id, payload.status, actor=user)


@router.get("/teen-bases/requests", response_model=list[HugRequestRecord])
async def list_teen_base_requests(
    _: Annotated[SessionUser, Depends(require_admin)],
    store: Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
    status_filter: Annotated[str | None, Query(alias="status")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> list[HugRequestRecord]:
    """Lista fila de pedidos de abraço (sem PII)."""
    return await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).list_requests(status_filter=status_filter, limit=limit)


@router.patch(
    "/teen-bases/requests/{request_id}",
    response_model=HugRequestRecord,
    dependencies=[Depends(require_csrf_protection)],
)
async def update_teen_base_request(
    request_id: str,
    payload: HugRequestStatusPatch,
    user: Annotated[SessionUser, Depends(require_editor)],
    store: Annotated[TeenBasesAdminStore, Depends(get_teen_bases_admin_store)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
) -> HugRequestRecord:
    """Atualiza status de pedido de abraço e ajusta TTL Firestore."""
    return await AdminTeenBasesUseCase(
        store=store, audit_repo=audit_repo, cache=cache
    ).update_request_status(request_id, payload.status, actor=user)


@router.post(
    "/storage/upload",
    response_model=StorageUploadResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf_protection)],
)
async def upload_storage_image(
    request: Request,
    user: Annotated[SessionUser, Depends(require_editor)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
    filename: Annotated[str, Query(min_length=1, max_length=120)],
    folder: Annotated[Literal["covers", "about"], Query()] = "covers",
) -> StorageUploadResponse:
    """Upload de imagem (corpo binário bruto: WebP/PNG/JPEG até 5 MB)."""
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_UPLOAD_BYTES:  # corta cedo, sem bufferizar corpo gigante
            break
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    return await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).upload_image(
        bytes(data), content_type=content_type, folder=folder, filename=filename, actor=user
    )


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
    "/storage/delete-orphans",
    response_model=StorageOrphansDeleteResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def delete_storage_orphans_post(
    user: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
    payload: Annotated[StorageOrphansDeleteRequest | None, Body()] = None,
) -> StorageOrphansDeleteResponse:
    """Alias POST para exclusão segura de órfãos no Storage."""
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


@router.post(
    "/cache/invalidate",
    dependencies=[Depends(require_csrf_protection)],
)
async def invalidate_cache_alias(
    user: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> dict[str, Any]:
    """Alias de invalidação de cache in-memory."""
    result = await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).rebuild_cache(actor=user)
    return {"invalidated": True, "rebuilt_at": result.rebuilt_at}


@router.post(
    "/cache/rebuild-summaries",
    dependencies=[Depends(require_csrf_protection)],
)
async def rebuild_summaries_alias(
    user: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
) -> dict[str, Any]:
    """Alias de recálculo de summaries para o painel administrativo."""
    result = await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).rebuild_cache(actor=user)
    return {
        "rebuilt": True,
        "summaries": ["home_summary", "stats", "abracos_kpis"],
        "updated_at": result.rebuilt_at,
    }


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


@router.get("/users")
async def list_admin_users(
    _: Annotated[SessionUser, Depends(require_admin)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
) -> dict[str, Any]:
    """Lista usuários com permissões administrativas atribuídas."""
    items = await role_manager.list_roles()
    return {"items": items, "total": len(items)}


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


@router.put(
    "/users/role",
    response_model=UserRoleAssignResponse,
    dependencies=[Depends(require_csrf_protection)],
)
async def assign_user_role_put_alias(
    user: Annotated[SessionUser, Depends(require_admin)],
    storage: Annotated[StorageClient, Depends(get_storage_client)],
    store: Annotated[AdminContentStore, Depends(get_admin_store)],
    role_manager: Annotated[RoleManager, Depends(get_role_manager)],
    audit_repo: Annotated[AuditLogRepository, Depends(get_audit_log_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_admin_cache)],
    payload: UserRoleAssignAliasRequest,
) -> UserRoleAssignResponse:
    """Alias PUT /users/role aceitando target ou uid."""
    uid = (payload.uid or payload.target or "").strip()
    role = payload.role
    return await AdminStorageAndSettingsUseCase(
        storage=storage,
        store=store,
        role_manager=role_manager,
        audit_repo=audit_repo,
        cache=cache,
    ).assign_user_role(uid, role, actor=user)
