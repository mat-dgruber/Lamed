"""Rotas públicas para KPIs, ranking de bases teen e pedidos anônimos de abraço."""

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status

from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.core.errors import problem_response
from app.core.firestore_client import should_use_firestore
from app.modules.teen_bases.repository import (
    FirestoreHugRequestsRepository,
    FirestoreTeenBasesRepository,
    HugRequestsRepository,
    InMemoryHugRequestsRepository,
    InMemoryTeenBasesRepository,
    TeenBasesReadRepository,
)
from app.modules.teen_bases.schemas import (
    AbracosKpis,
    HugRequestCreate,
    HugRequestRecord,
    TeenBaseRankingResponse,
)
from app.modules.teen_bases.security import (
    AppCheckError,
    AppCheckVerifier,
    FirebaseAppCheckVerifier,
    InMemoryAppCheckVerifier,
    InMemoryRateLimiter,
)
from app.modules.teen_bases.use_cases import (
    CreateHugRequest,
    GetAbracosKpis,
    HoneypotTriggeredError,
    HugRequestRateLimitError,
    HugRequestValidationError,
    ListTeenBasesRanking,
    TeenBasesRankingQuery,
)

CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"

_default_repository = InMemoryTeenBasesRepository()
_default_firestore_repository = FirestoreTeenBasesRepository()
_default_hug_requests_repository = InMemoryHugRequestsRepository()
_default_firestore_hug_requests_repository = FirestoreHugRequestsRepository()
_default_cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.1)
_default_app_check_verifier = InMemoryAppCheckVerifier(require_token=True)
_default_firebase_app_check_verifier = FirebaseAppCheckVerifier()
_default_rate_limiter = InMemoryRateLimiter(max_requests=5, window_seconds=60.0)
_default_settings = Settings()


def get_teen_bases_repository() -> TeenBasesReadRepository:
    """Provedor DI padrão do repositório de bases teen."""
    if should_use_firestore():
        return _default_firestore_repository
    return _default_repository


def get_hug_requests_repository() -> HugRequestsRepository:
    """Provedor DI padrão do repositório de pedidos de abraço."""
    if should_use_firestore():
        return _default_firestore_hug_requests_repository
    return _default_hug_requests_repository


def get_teen_bases_cache() -> SingleFlightCache:
    """Provedor DI padrão do cache Single-Flight de bases teen."""
    return _default_cache


def get_app_check_verifier() -> AppCheckVerifier:
    """Provedor DI padrão do verificador Firebase App Check (com replay protection)."""
    if _default_settings.env != "development":
        return _default_firebase_app_check_verifier
    return _default_app_check_verifier


def get_hug_request_rate_limiter() -> InMemoryRateLimiter:
    """Provedor DI padrão do rate limiter in-memory de pedidos de abraço."""
    return _default_rate_limiter


def get_teen_bases_settings() -> Settings:
    """Provedor DI padrão de configurações (TRUSTED_PROXY_COUNT)."""
    return _default_settings


router = APIRouter(prefix="/teen-bases", tags=["teen-bases"])


@router.get("/kpis", response_model=AbracosKpis)
async def get_kpis(
    response: Response,
    repository: Annotated[TeenBasesReadRepository, Depends(get_teen_bases_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
) -> AbracosKpis:
    """Retorna meta/abracos_kpis (~2 KB, sem ranking)."""
    result = await GetAbracosKpis(repository=repository, cache=cache).execute()
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return result


@router.get("/ranking", response_model=TeenBaseRankingResponse)
async def get_ranking(
    response: Response,
    repository: Annotated[TeenBasesReadRepository, Depends(get_teen_bases_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
    uf: Annotated[str | None, Query()] = None,
    country: Annotated[str | None, Query()] = None,
    country_code: Annotated[str | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> TeenBaseRankingResponse:
    """Lista ranking pesquisável de bases teen ativas (zero PII)."""
    query = TeenBasesRankingQuery(
        uf=uf,
        country=country or country_code,
        q=q,
        limit=limit,
    )
    items = await ListTeenBasesRanking(repository=repository, cache=cache).execute(query)
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return TeenBaseRankingResponse(items=items, total=len(items))


@router.post(
    "/requests",
    response_model=HugRequestRecord,
    status_code=status.HTTP_201_CREATED,
)
async def create_hug_request(
    request: Request,
    payload: HugRequestCreate,
    repository: Annotated[HugRequestsRepository, Depends(get_hug_requests_repository)],
    app_check_verifier: Annotated[AppCheckVerifier, Depends(get_app_check_verifier)],
    rate_limiter: Annotated[InMemoryRateLimiter, Depends(get_hug_request_rate_limiter)],
    settings: Annotated[Settings, Depends(get_teen_bases_settings)],
    x_firebase_appcheck: Annotated[str | None, Header(alias="X-Firebase-AppCheck")] = None,
) -> HugRequestRecord | Response:
    """Registra pedido anônimo de abraço protegido por App Check, Honeypot e Rate Limit."""
    try:
        await app_check_verifier.verify(x_firebase_appcheck, consume=True)
    except AppCheckError as exc:
        return problem_response(
            status=status.HTTP_401_UNAUTHORIZED,
            title="Unauthorized",
            detail=exc.detail,
            type_uri="https://lamed148.com.br/problems/app-check-invalid",
            instance="/teen-bases/requests",
        )

    fallback_host = request.client.host if request.client else "127.0.0.1"
    use_case = CreateHugRequest(
        repository=repository,
        rate_limiter=rate_limiter,
        trusted_proxy_count=settings.trusted_proxy_count,
    )

    try:
        return await use_case.execute(
            payload,
            xff_header=request.headers.get("x-forwarded-for"),
            fallback_host=fallback_host,
        )
    except HugRequestRateLimitError as exc:
        resp = problem_response(
            status=status.HTTP_429_TOO_MANY_REQUESTS,
            title="Too Many Requests",
            detail=str(exc),
            type_uri="https://lamed148.com.br/problems/rate-limit-exceeded",
            instance="/teen-bases/requests",
        )
        resp.headers["Retry-After"] = str(exc.retry_after_seconds)
        return resp
    except HoneypotTriggeredError:
        return problem_response(
            status=status.HTTP_422_UNPROCESSABLE_CONTENT,
            title="Unprocessable Content",
            detail="Não foi possível processar a solicitação.",
            type_uri="https://lamed148.com.br/problems/request-rejected",
            instance="/teen-bases/requests",
        )
    except HugRequestValidationError as exc:
        return problem_response(
            status=status.HTTP_422_UNPROCESSABLE_CONTENT,
            title="Unprocessable Content",
            detail=str(exc),
            type_uri="https://lamed148.com.br/problems/invalid-hug-request",
            instance="/teen-bases/requests",
        )
