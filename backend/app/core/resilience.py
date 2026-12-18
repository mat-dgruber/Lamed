"""Primitivas de resiliência defensiva (Circuit Breaker)."""

import time
from collections.abc import Awaitable, Callable
from typing import Literal, ParamSpec, TypeVar

P = ParamSpec("P")
T = TypeVar("T")


class CircuitBreakerOpenError(Exception):
    """Erro disparado quando o circuit breaker está aberto e rejeita chamadas."""


class CircuitBreaker:
    """Circuit breaker assíncrono simples baseado em limiar de falhas e janela monotonic."""

    def __init__(
        self,
        failure_threshold: int = 5,
        recovery_timeout_seconds: float = 30.0,
    ) -> None:
        if failure_threshold < 1:
            raise ValueError("failure_threshold must be >= 1")
        if recovery_timeout_seconds < 0:
            raise ValueError("recovery_timeout_seconds must be >= 0")
        self._failure_threshold = failure_threshold
        self._recovery_timeout_seconds = recovery_timeout_seconds
        self._failure_count = 0
        self._opened_at: float | None = None
        self._state: Literal["closed", "open", "half_open"] = "closed"

    @property
    def state(self) -> Literal["closed", "open", "half_open"]:
        """Retorna o estado atual do circuito."""
        if (
            self._state == "open"
            and self._opened_at is not None
            and (time.monotonic() - self._opened_at) >= self._recovery_timeout_seconds
        ):
            return "half_open"
        return self._state

    async def call(
        self,
        func: Callable[P, Awaitable[T]],
        *args: P.args,
        **kwargs: P.kwargs,
    ) -> T:
        """Executa ``func`` protegida pelo circuit breaker."""
        current_state = self.state
        if current_state == "open":
            raise CircuitBreakerOpenError("Circuit breaker is open")
        if current_state == "half_open":
            self._state = "half_open"

        try:
            result = await func(*args, **kwargs)
        except Exception:
            self._failure_count += 1
            if self._state == "half_open" or self._failure_count >= self._failure_threshold:
                self._state = "open"
                self._opened_at = time.monotonic()
            raise

        self._failure_count = 0
        self._state = "closed"
        self._opened_at = None
        return result
