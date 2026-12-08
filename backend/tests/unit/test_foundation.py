"""Testes unitários da fundação do backend FastAPI (Onda 0 — TDD)."""

import asyncio

import pytest
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.core.ip import extract_client_ip
from app.core.resilience import CircuitBreaker, CircuitBreakerOpenError
from app.core.sanitizer import sanitize_rich_html
from app.main import create_app


def test_livez_returns_200_and_security_headers() -> None:
    app = create_app(Settings(env="development"))
    client = TestClient(app)

    response = client.get("/livez")

    assert response.status_code == 200
    assert response.json() == {"status": "alive"}
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"


def test_readyz_returns_200_when_healthy_and_503_problem_json_when_unhealthy() -> None:
    async def ok_check() -> bool:
        return True

    async def fail_check() -> bool:
        return False

    app_ok = create_app(Settings(env="development"), readiness_check=ok_check)
    resp_ok = TestClient(app_ok).get("/readyz")
    assert resp_ok.status_code == 200
    assert resp_ok.json() == {"status": "ready"}

    app_fail = create_app(Settings(env="development"), readiness_check=fail_check)
    resp_fail = TestClient(app_fail).get("/readyz")
    assert resp_fail.status_code == 503
    assert resp_fail.headers["content-type"].startswith("application/problem+json")
    body = resp_fail.json()
    assert body["status"] == 503
    assert body["title"] == "Service Unavailable"


def test_scalar_and_openapi_disabled_in_production() -> None:
    dev_client = TestClient(create_app(Settings(env="development")))
    assert dev_client.get("/openapi.json").status_code == 200
    assert dev_client.get("/scalar").status_code == 200

    prod_client = TestClient(create_app(Settings(env="production")))
    assert prod_client.get("/openapi.json").status_code == 404
    assert prod_client.get("/scalar").status_code == 404


def test_api_robots_txt_disallows_all() -> None:
    client = TestClient(create_app(Settings(env="production")))
    resp = client.get("/robots.txt")
    assert resp.status_code == 200
    assert "Disallow: /" in resp.text


@pytest.mark.asyncio
async def test_single_flight_cache_deduplicates_concurrent_loads() -> None:
    cache = SingleFlightCache(default_ttl_seconds=60, jitter_ratio=0.1)
    calls = 0

    async def loader() -> dict[str, int]:
        nonlocal calls
        calls += 1
        await asyncio.sleep(0.02)
        return {"count": 42}

    results = await asyncio.gather(
        cache.get_or_set("home:summary", loader),
        cache.get_or_set("home:summary", loader),
        cache.get_or_set("home:summary", loader),
    )

    assert calls == 1
    assert all(r == {"count": 42} for r in results)

    cache.invalidate_prefix("home:")
    await cache.get_or_set("home:summary", loader)
    assert calls == 2


def test_sanitize_rich_html_strips_xss_and_keeps_editorial_markup() -> None:
    dirty = (
        '<h2>Título</h2><p>Texto <strong>forte</strong> '
        '<script>alert("xss")</script>'
        '<img src="x" onerror="alert(1)">'
        '<a href="javascript:alert(1)">mau</a>'
        '<a href="https://lamed148.com.br/artigos">bom</a></p>'
        "<blockquote>João 3:16</blockquote>"
    )
    clean = sanitize_rich_html(dirty)

    assert "<script" not in clean
    assert "onerror" not in clean
    assert "javascript:" not in clean
    assert "<h2>Título</h2>" in clean
    assert "<strong>forte</strong>" in clean
    assert "<blockquote>João 3:16</blockquote>" in clean
    assert "https://lamed148.com.br/artigos" in clean


def test_extract_client_ip_respects_trusted_proxy_count() -> None:
    xff = "9.9.9.9, 203.0.113.10, 10.0.0.1"
    assert extract_client_ip(xff, fallback_host="127.0.0.1", trusted_proxy_count=1) == "10.0.0.1"
    assert (
        extract_client_ip(xff, fallback_host="127.0.0.1", trusted_proxy_count=2) == "203.0.113.10"
    )
    assert extract_client_ip(None, fallback_host="127.0.0.1", trusted_proxy_count=1) == "127.0.0.1"


@pytest.mark.asyncio
async def test_circuit_breaker_opens_after_threshold() -> None:
    cb = CircuitBreaker(failure_threshold=2, recovery_timeout_seconds=30.0)

    async def failing() -> None:
        raise RuntimeError("boom")

    with pytest.raises(RuntimeError):
        await cb.call(failing)
    with pytest.raises(RuntimeError):
        await cb.call(failing)

    with pytest.raises(CircuitBreakerOpenError):
        await cb.call(failing)
