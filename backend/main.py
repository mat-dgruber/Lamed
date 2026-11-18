import os
import hmac
import logging
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from scalar_fastapi import Layout, Theme, get_scalar_api_reference
from config import settings
from routes import bundles, admin, articles, videos, seo, analytics, bible, teen_bases, admin_teen_bases
from api.dependencies import is_storage_configured

logger = logging.getLogger("uvicorn.error")

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json"
)


@app.get("/scalar", include_in_schema=False)
async def scalar_docs():
    return get_scalar_api_reference(
        openapi_url=app.openapi_url,
        title=f"{app.title} - Referência da API",
        layout=Layout.MODERN,
        theme=Theme.KEPLER,
        show_sidebar=True,
        persist_auth=True,
        scalar_proxy_url=None,
    )

# RFC 9457 (application/problem+json) is the target for new API versions. Preserve
# FastAPI's existing error envelope on current endpoints to avoid breaking clients.

# CORS Configuration
origins = [
    "http://localhost:4200",
    "http://localhost:8000",
    "https://lamed-148.web.app",
    "https://lamed-148.firebaseapp.com",
    "https://lamed148.com.br"
]

from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Trust proxy headers (X-Forwarded-Proto, etc.) for redirects
app.add_middleware(ProxyHeadersMiddleware, trusted_hosts="*")

# Security Headers Middleware
@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response

@app.get("/")
def read_root():
    return {"message": "Lamed Bundle API is running"}


@app.get("/healthz", include_in_schema=False)
@app.get("/livez", include_in_schema=False)
def healthz():
    """Liveness probe — process is up."""
    return JSONResponse({"status": "ok"})


@app.get("/readyz", include_in_schema=False)
@app.get("/ready", include_in_schema=False)
def readyz():
    """Readiness probe — Firestore reachable, Storage configured."""
    try:
        storage_ok = is_storage_configured()
    except Exception:
        logger.exception("Readiness probe failed")
        storage_ok = False
    status_code = 200 if storage_ok else 503
    return JSONResponse(
        {"status": "ready" if storage_ok else "not_ready"},
        status_code=status_code,
    )

app.include_router(bundles.router, prefix="/bundles", tags=["bundles"])
app.include_router(admin.router, prefix="/admin", tags=["admin"])
app.include_router(articles.router, prefix="/articles", tags=["articles"])
app.include_router(videos.router, prefix="/videos", tags=["videos"])
app.include_router(analytics.router, tags=["analytics"])
app.include_router(seo.router, tags=["seo"])
app.include_router(bible.router, prefix="/bible", tags=["bible"])
app.include_router(teen_bases.router, prefix="/teen-bases", tags=["teen-bases"])
app.include_router(admin_teen_bases.router, prefix="/admin/teen-bases", tags=["admin-teen-bases"])

@app.post("/api/sync-videos", tags=["system"])
def trigger_video_sync(x_sync_token: str = Header(None)):
    """
    Manually triggers YouTube video synchronization.
    Called by GitHub Actions Cron.
    """
    expected = os.getenv("SYNC_TOKEN")
    if not expected:
        # Fail-closed: if no token is configured, refuse all calls.
        # The previous version only checked when the env var was set,
        # silently accepting unauthenticated requests in prod.
        raise HTTPException(
            status_code=503,
            detail="sync disabled: SYNC_TOKEN environment variable is not configured",
        )
    # Constant-time compare to avoid timing leaks.
    if not hmac.compare_digest(x_sync_token or "", expected):
        raise HTTPException(status_code=403, detail="Invalid sync token")

    from services.youtube_sync import sync_videos
    return sync_videos()

@app.post("/api/check-pending-bundle", tags=["system"])
def trigger_check_pending_bundle(x_sync_token: str = Header(None)):
    """
    Checks if the current week bundle is published and sends an email reminder if missing.
    Called by GitHub Actions Cron or Cloud Scheduler.
    """
    expected = os.getenv("SYNC_TOKEN")
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="check-pending-bundle disabled: SYNC_TOKEN environment variable is not configured",
        )
    if not hmac.compare_digest(x_sync_token or "", expected):
        raise HTTPException(status_code=403, detail="Invalid sync token")

    from scripts.check_pending_bundle_email import check_and_notify_pending_bundle
    check_and_notify_pending_bundle()
    return {"status": "checked"}

if __name__ == "__main__":
    import uvicorn
    # Allow running directly with `python main.py` or `uv run main.py`
    print("🚀 Starting server via main.py...")
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
