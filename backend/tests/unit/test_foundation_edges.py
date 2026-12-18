"""Testes unitários complementares para bordas e cobertura da fundação (Onda 0)."""

import asyncio
import time

import pytest
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.core.errors import problem_response
from app.core.ip import extract_client_ip
from app.core.resilience import CircuitBreaker, CircuitBreakerOpenError
from app.main import create_app


def test_settings_defaults() -> None:
    settings = Settings()
    assert settings.env == "development"
    assert settings.trusted_proxy_count == 1
    assert settings.allowed_origin == "https://lamed148.com.br"


def test_problem_response_includes_instance_when_provided() -> None:
    resp = problem_response(
        status=404,
        title="Not Found",
        detail="Item missing",
        type_uri="https://lamed148.com.br/problems/not-found",
        instance="/api/v1/items/1",
    )
    assert resp.status_code == 404
    assert resp.media_type == "application/problem+json"
    assert b'"instance":"/api/v1/items/1"' in resp.body


def test_readyz_default_and_exception_handling() -> None:
    default_client = TestClient(create_app(Settings(env="staging")))
    resp_default = default_client.get("/readyz")
    assert resp_default.status_code == 200
    assert resp_default.json() == {"status": "ready"}
    assert (
        resp_default.headers["permissions-policy"]
        == "camera=(), microphone=(), geolocation=()"
    )

    async def exploding_check() -> bool:
        raise ConnectionError("db down")

    failing_client = TestClient(
        create_app(Settings(env="development"), readiness_check=exploding_check)
    )
    resp_fail = failing_client.get("/readyz")
    assert resp_fail.status_code == 503
    assert resp_fail.headers["content-type"].startswith("application/problem+json")


@pytest.mark.asyncio
async def test_single_flight_cache_invalidate_and_ttl_expiry() -> None:
    with pytest.raises(ValueError):
        SingleFlightCache(default_ttl_seconds=-1)
    with pytest.raises(ValueError):
        SingleFlightCache(jitter_ratio=1.0)

    cache = SingleFlightCache(default_ttl_seconds=0.05, jitter_ratio=0.0)
    calls = 0

    async def loader() -> str:
        nonlocal calls
        calls += 1
        return f"v{calls}"

    assert await cache.get_or_set("k1", loader) == "v1"
    assert await cache.get_or_set("k2", loader) == "v2"
    cache.invalidate("k1")
    assert await cache.get_or_set("k1", loader) == "v3"
    assert await cache.get_or_set("k2", loader) == "v2"

    await asyncio.sleep(0.06)
    assert await cache.get_or_set("k2", loader) == "v4"

    with pytest.raises(ValueError):
        await cache.get_or_set("k3", loader, ttl=-5)


def test_extract_client_ip_edge_cases() -> None:
    assert extract_client_ip("10.0.0.1", "127.0.0.1", trusted_proxy_count=0) == "127.0.0.1"
    assert extract_client_ip("10.0.0.1", "127.0.0.1", trusted_proxy_count=2) == "127.0.0.1"
    assert extract_client_ip("not-an-ip", "127.0.0.1", trusted_proxy_count=1) == "127.0.0.1"
    assert (
        extract_client_ip("2001:db8::1, 10.0.0.1", "127.0.0.1", trusted_proxy_count=2)
        == "2001:db8::1"
    )


@pytest.mark.asyncio
async def test_circuit_breaker_recovery_half_open_and_validation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with pytest.raises(ValueError):
        CircuitBreaker(failure_threshold=0)
    with pytest.raises(ValueError):
        CircuitBreaker(recovery_timeout_seconds=-1.0)

    now = 100.0
    monkeypatch.setattr(time, "monotonic", lambda: now)

    cb = CircuitBreaker(failure_threshold=1, recovery_timeout_seconds=10.0)

    async def fail() -> None:
        raise RuntimeError("boom")

    async def ok() -> str:
        return "recovered"

    with pytest.raises(RuntimeError):
        await cb.call(fail)
    assert cb.state == "open"

    with pytest.raises(CircuitBreakerOpenError):
        await cb.call(ok)

    now = 110.0
    assert cb.state == "half_open"
    with pytest.raises(RuntimeError):
        await cb.call(fail)
    assert cb.state == "open"

    now = 121.0
    assert await cb.call(ok) == "recovered"
    assert cb.state == "closed"
