"""Contratos e implementações in-memory de App Check (Replay Protection) e Rate Limit."""

import asyncio
import math
import time
from collections import deque
from collections.abc import Callable
from typing import Any, Protocol


class AppCheckError(Exception):
    """Erro de validação ou replay do token Firebase App Check."""

    def __init__(
        self,
        detail: str = "Token Firebase App Check ausente ou inválido.",
        *,
        is_replay: bool = False,
    ) -> None:
        super().__init__(detail)
        self.detail = detail
        self.is_replay = is_replay


class AppCheckVerifier(Protocol):
    """Contrato injetável para verificação de Firebase App Check com replay protection."""

    async def verify(self, token: str | None, *, consume: bool = True) -> None:
        """Valida ``X-Firebase-AppCheck`` e consome uso único quando ``consume=True``."""
        ...


class InMemoryAppCheckVerifier:
    """Verificador in-memory de App Check com replay protection por TTL."""

    def __init__(
        self,
        *,
        require_token: bool = True,
        validator: Callable[[str], bool] | None = None,
        replay_ttl_seconds: float = 300.0,
    ) -> None:
        self._require_token = require_token
        self._validator = validator
        self._replay_ttl_seconds = replay_ttl_seconds
        self._consumed_tokens: dict[str, float] = {}
        self._lock = asyncio.Lock()

    async def verify(self, token: str | None, *, consume: bool = True) -> None:
        cleaned = token.strip() if token else ""
        if not cleaned:
            if self._require_token:
                raise AppCheckError("Token Firebase App Check ausente.")
            return

        if self._validator is not None and not self._validator(cleaned):
            raise AppCheckError("Token Firebase App Check inválido.")

        if not consume:
            return

        now = time.monotonic()
        async with self._lock:
            expired = [k for k, exp in self._consumed_tokens.items() if now >= exp]
            for k in expired:
                self._consumed_tokens.pop(k, None)

            if cleaned in self._consumed_tokens:
                raise AppCheckError(
                    "Token Firebase App Check já utilizado.",
                    is_replay=True,
                )

            self._consumed_tokens[cleaned] = now + self._replay_ttl_seconds


class FirebaseAppCheckVerifier:
    """Verificador real de Firebase App Check com ``consume=True`` (lazy init)."""

    def __init__(self, *, app_check_module: Any | None = None) -> None:
        self._app_check_module = app_check_module

    def _app_check(self) -> Any:
        if self._app_check_module is not None:
            return self._app_check_module
        from firebase_admin import app_check

        from app.core.firestore_client import get_firebase_app

        get_firebase_app()
        return app_check

    async def verify(self, token: str | None, *, consume: bool = True) -> None:
        cleaned = token.strip() if token else ""
        if not cleaned:
            raise AppCheckError("Token Firebase App Check ausente.")
        try:
            self._app_check().verify_token(cleaned, consume=consume)
        except Exception as exc:
            message = str(exc).lower()
            is_replay = "replay" in message or "already" in message
            raise AppCheckError(
                "Token Firebase App Check já utilizado."
                if is_replay
                else "Token Firebase App Check inválido.",
                is_replay=is_replay,
            ) from exc


class InMemoryRateLimiter:
    """Rate limiter por janela deslizante em memória indexado por IP do cliente."""

    def __init__(self, max_requests: int = 5, window_seconds: float = 60.0) -> None:
        if max_requests <= 0:
            raise ValueError("max_requests must be positive")
        if window_seconds <= 0:
            raise ValueError("window_seconds must be positive")
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}
        self._lock = asyncio.Lock()

    async def acquire(self, client_key: str) -> tuple[bool, int]:
        """Registra tentativa e retorna ``(allowed, retry_after_seconds)``."""
        now = time.monotonic()
        cutoff = now - self._window_seconds

        async with self._lock:
            bucket = self._hits.setdefault(client_key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self._max_requests:
                oldest = bucket[0]
                retry_after = max(1, math.ceil(self._window_seconds - (now - oldest)))
                return False, retry_after

            bucket.append(now)
            return True, 0
