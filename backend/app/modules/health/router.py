"""Rotas de liveness e readiness probes."""

import logging
from collections.abc import Awaitable, Callable

from fastapi import APIRouter, Response

from app.core.errors import problem_response

logger = logging.getLogger(__name__)

ReadinessCheck = Callable[[], Awaitable[bool]]


def create_health_router(readiness_check: ReadinessCheck | None = None) -> APIRouter:
    """Cria o router de healthcheck com sonda de readiness injetável."""
    router = APIRouter(tags=["health"])

    @router.get("/livez")
    async def livez() -> dict[str, str]:
        return {"status": "alive"}

    @router.get("/readyz", response_model=None)
    async def readyz() -> dict[str, str] | Response:
        if readiness_check is not None:
            try:
                healthy = await readiness_check()
            except Exception:
                logger.warning("Readiness check failed", exc_info=True)
                healthy = False
            if not healthy:
                return problem_response(
                    status=503,
                    title="Service Unavailable",
                    detail="Service dependencies are not ready.",
                    type_uri="https://lamed148.com.br/problems/service-unavailable",
                )
        return {"status": "ready"}

    return router
