"""Módulo Bíblico Estático (BLIVRE) e Trilhas de Estudo."""

from app.modules.bible.router import (
    create_bible_router,
    create_study_trails_router,
    router,
    router_trails,
)

__all__ = [
    "create_bible_router",
    "create_study_trails_router",
    "router",
    "router_trails",
]
