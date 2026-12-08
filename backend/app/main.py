"""Factory principal e instância global da aplicação FastAPI Lamed."""

from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.responses import HTMLResponse, PlainTextResponse

from app.core.config import Settings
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

_SCALAR_HTML = """<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Lamed API — Scalar</title>
  </head>
  <body>
    <script id="api-reference" data-url="/openapi.json"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>
"""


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
        return response

    @application.get("/robots.txt", response_class=PlainTextResponse, include_in_schema=False)
    async def robots_txt() -> str:
        return "User-agent: *\nDisallow: /\n"

    if not is_production:

        @application.get("/scalar", response_class=HTMLResponse, include_in_schema=False)
        async def scalar_docs() -> str:
            return _SCALAR_HTML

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
