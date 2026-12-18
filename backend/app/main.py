"""Factory principal e instância global da aplicação FastAPI Lamed."""

from collections.abc import Awaitable, Callable
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, PlainTextResponse
from scalar_fastapi import Layout, Theme, get_scalar_api_reference
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.auth import ProblemHTTPException
from app.core.config import Settings
from app.core.errors import problem_response
from app.modules.admin.router import router as admin_router
from app.modules.articles.router import router as articles_router
from app.modules.bible.router import router as bible_router
from app.modules.bible.router import router_trails as study_trails_router
from app.modules.bundles.router import router as bundles_router
from app.modules.health.router import ReadinessCheck, create_health_router
from app.modules.home.router import router as home_router
from app.modules.seo.router import router as seo_router
from app.modules.teen_bases.router import router as teen_bases_router
from app.modules.videos.router import router as videos_router

_SECURITY_SCHEMES: dict[str, Any] = {
    "sessionCookie": {
        "type": "apiKey",
        "in": "cookie",
        "name": "__session",
        "description": "Firebase Session Cookie (HttpOnly) usado nas rotas /admin.",
    },
    "csrfToken": {
        "type": "apiKey",
        "in": "header",
        "name": "X-CSRF-Token",
        "description": "Double-Submit CSRF: deve igualar o cookie csrf_token nas mutações.",
    },
}


def create_app(
    settings: Settings | None = None,
    readiness_check: ReadinessCheck | None = None,
) -> FastAPI:
    """Instancia e configura a aplicação FastAPI Lamed."""
    resolved_settings = settings or Settings()
    is_production = resolved_settings.env == "production"

    application = FastAPI(
        title="Lamed API",
        version="2.0.0",
        openapi_url=None if is_production else "/openapi.json",
        docs_url=None,
        redoc_url=None,
    )

    default_openapi = application.openapi

    def openapi_with_security() -> dict[str, Any]:
        schema = default_openapi()
        schema.setdefault("components", {})["securitySchemes"] = _SECURITY_SCHEMES
        return schema

    application.openapi = openapi_with_security  # type: ignore[method-assign]

    @application.middleware("http")
    async def add_security_headers(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        response = await call_next(request)
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
        )
        if is_production:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response

    @application.get("/robots.txt", response_class=PlainTextResponse, include_in_schema=False)
    async def robots_txt() -> str:
        return "User-agent: *\nDisallow: /\n"

    if not is_production:

        @application.get("/scalar", response_class=HTMLResponse, include_in_schema=False)
        async def scalar_docs() -> HTMLResponse:
            return get_scalar_api_reference(
                openapi_url=application.openapi_url or "/openapi.json",
                title="Lamed API — Scalar",
                layout=Layout.MODERN,
                theme=Theme.KEPLER,
                show_sidebar=True,
                persist_auth=False,
            )

    @application.exception_handler(ProblemHTTPException)
    async def handle_problem_exception(
        request: Request,
        exc: ProblemHTTPException,
    ) -> Response:
        resp = problem_response(
            status=exc.status_code,
            title=exc.title,
            detail=exc.detail,
            type_uri=exc.type_uri,
            instance=exc.instance or request.url.path,
        )
        if exc.headers:
            resp.headers.update(exc.headers)
        return resp

    @application.exception_handler(RequestValidationError)
    async def handle_validation_exception(
        request: Request,
        exc: RequestValidationError,
    ) -> Response:
        return problem_response(
            status=422,
            title="Unprocessable Content",
            detail=str(exc.errors()),
            type_uri="https://lamed148.com.br/problems/validation-error",
            instance=request.url.path,
        )

    @application.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        request: Request,
        exc: StarletteHTTPException,
    ) -> Response:
        return problem_response(
            status=exc.status_code,
            title="HTTP Error",
            detail=str(exc.detail),
            type_uri="https://lamed148.com.br/problems/http-error",
            instance=request.url.path,
        )

    @application.exception_handler(Exception)
    async def handle_unexpected_exception(
        request: Request,
        _exc: Exception,
    ) -> Response:
        return problem_response(
            status=500,
            title="Internal Server Error",
            detail="An unexpected internal error occurred.",
            type_uri="https://lamed148.com.br/problems/internal-error",
            instance=request.url.path,
        )

    application.include_router(create_health_router(readiness_check=readiness_check))
    application.include_router(articles_router)
    application.include_router(bundles_router)
    application.include_router(home_router)
    application.include_router(teen_bases_router)
    application.include_router(videos_router)
    application.include_router(bible_router)
    application.include_router(study_trails_router)
    application.include_router(admin_router)
    application.include_router(seo_router)
    return application


app = create_app()
