"""Cache assíncrono em memória com deduplicação single-flight e jitter de TTL."""

import asyncio
import secrets
import time
from collections.abc import Awaitable, Callable
from typing import TypeVar

T = TypeVar("T")

_RNG = secrets.SystemRandom()


class SingleFlightCache:
    """Cache em memória com lock por chave para evitar cache stampede."""

    def __init__(
        self,
        default_ttl_seconds: float = 60.0,
        jitter_ratio: float = 0.1,
    ) -> None:
        if default_ttl_seconds < 0:
            raise ValueError("default_ttl_seconds must be non-negative")
        if not 0.0 <= jitter_ratio < 1.0:
            raise ValueError("jitter_ratio must be in [0.0, 1.0)")
        self._default_ttl_seconds = default_ttl_seconds
        self._jitter_ratio = jitter_ratio
        self._entries: dict[str, tuple[object, float]] = {}
        self._locks: dict[str, asyncio.Lock] = {}

    def _get_lock(self, key: str) -> asyncio.Lock:
        lock = self._locks.get(key)
        if lock is None:
            lock = asyncio.Lock()
            self._locks[key] = lock
        return lock

    def _compute_ttl(self, base_ttl: float) -> float:
        if base_ttl <= 0 or self._jitter_ratio == 0.0:
            return max(0.0, base_ttl)
        factor = _RNG.uniform(-self._jitter_ratio, self._jitter_ratio)
        return max(0.0, base_ttl * (1.0 + factor))

    async def get_or_set(
        self,
        key: str,
        loader: Callable[[], Awaitable[T]],
        ttl: float | None = None,
    ) -> T:
        """Retorna o valor em cache válido ou executa ``loader`` uma única vez por chave."""
        now = time.monotonic()
        cached = self._entries.get(key)
        if cached is not None and now < cached[1]:
            return cached[0]  # type: ignore[return-value]

        async with self._get_lock(key):
            now = time.monotonic()
            cached = self._entries.get(key)
            if cached is not None and now < cached[1]:
                return cached[0]  # type: ignore[return-value]

            value = await loader()
            base_ttl = self._default_ttl_seconds if ttl is None else ttl
            if base_ttl < 0:
                raise ValueError("ttl must be non-negative")
            expires_at = time.monotonic() + self._compute_ttl(base_ttl)
            self._entries[key] = (value, expires_at)
            return value

    def invalidate(self, key: str) -> None:
        """Remove uma chave específica do cache."""
        self._entries.pop(key, None)

    def invalidate_prefix(self, prefix: str) -> None:
        """Remove todas as chaves iniciadas por ``prefix``."""
        for key in [k for k in self._entries if k.startswith(prefix)]:
            self._entries.pop(key, None)
