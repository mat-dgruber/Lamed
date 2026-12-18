"""Dependências compartilhadas do módulo teen_bases (evita acoplamento entre routers)."""

from app.core.cache import SingleFlightCache

_default_cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.1)


def get_teen_bases_cache() -> SingleFlightCache:
    """Provedor DI padrão do cache Single-Flight de bases teen."""
    return _default_cache
