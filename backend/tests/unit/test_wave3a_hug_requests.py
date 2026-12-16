"""Testes unitários do módulo teen_bases write + proteções de borda (Onda 3A — TDD)."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.modules.teen_bases.admin_store import DEFAULT_IN_MEMORY_STORE
from app.modules.teen_bases.normalization import normalize_key
from app.modules.teen_bases.repository import (
    InMemoryHugRequestsRepository,
    InMemoryTeenBasesRepository,
)
from app.modules.teen_bases.router import (
    get_app_check_verifier,
    get_hug_request_rate_limiter,
    get_hug_requests_repository,
    get_teen_bases_repository,
    get_teen_bases_settings,
    router,
)
from app.modules.teen_bases.schemas import (
    BRAZILIAN_UFS,
    PII_ERROR,
    HugRequestCreate,
    HugRequestRecord,
    TeenBasePublic,
)
from app.modules.teen_bases.security import (
    AppCheckError,
    InMemoryAppCheckVerifier,
    InMemoryRateLimiter,
)
from app.modules.teen_bases.use_cases import (
    CreateHugRequest,
    HoneypotTriggeredError,
    HugRequestRateLimitError,
    HugRequestValidationError,
)


def _valid_payload(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "base_name": "Base Alfa",
        "church_or_district": "IASD Central",
        "city": "Campinas",
        "state_code": "SP",
        "country_code": "BR",
        "message": "Manda um abraço para a nossa base teen!",
        "honeypot": "",
    }
    base.update(overrides)
    return base


def _build_test_app(
    *,
    hug_repo: InMemoryHugRequestsRepository | None = None,
    read_repo: InMemoryTeenBasesRepository | None = None,
    app_check_verifier: InMemoryAppCheckVerifier | None = None,
    rate_limiter: InMemoryRateLimiter | None = None,
    settings: Settings | None = None,
) -> tuple[FastAPI, InMemoryHugRequestsRepository]:
    app = FastAPI()
    resolved_hug_repo = hug_repo or InMemoryHugRequestsRepository()
    resolved_read_repo = read_repo or InMemoryTeenBasesRepository()
    resolved_verifier = app_check_verifier or InMemoryAppCheckVerifier(require_token=True)
    resolved_limiter = rate_limiter or InMemoryRateLimiter(max_requests=5, window_seconds=60.0)
    resolved_settings = settings or Settings(trusted_proxy_count=1)

    app.dependency_overrides[get_hug_requests_repository] = lambda: resolved_hug_repo
    app.dependency_overrides[get_teen_bases_repository] = lambda: resolved_read_repo
    app.dependency_overrides[get_app_check_verifier] = lambda: resolved_verifier
    app.dependency_overrides[get_hug_request_rate_limiter] = lambda: resolved_limiter
    app.dependency_overrides[get_teen_bases_settings] = lambda: resolved_settings
    app.include_router(router)
    return app, resolved_hug_repo


def test_hug_request_create_schema_forbids_pii_and_limits_message() -> None:
    # Arrange & Act (válido)
    valid = HugRequestCreate(**_valid_payload())
    assert valid.base_name == "Base Alfa"
    assert valid.country_code == "BR"
    assert len(BRAZILIAN_UFS) == 27

    # Assert: zero PII permitido
    for pii_field in ("requester_name", "email", "phone", "whatsapp", "handle"):
        with pytest.raises(ValidationError):
            HugRequestCreate(**_valid_payload(**{pii_field: "dado pessoal"}))

    # Assert: mensagem > 300 chars rejeitada
    with pytest.raises(ValidationError):
        HugRequestCreate(**_valid_payload(message="a" * 301))


@pytest.mark.asyncio
async def test_create_hug_request_use_case_persists_with_90d_ttl() -> None:
    # Arrange
    repo = InMemoryHugRequestsRepository()
    fixed_now = datetime(2026, 12, 8, 19, 30, tzinfo=UTC)
    use_case = CreateHugRequest(
        repository=repo,
        rate_limiter=InMemoryRateLimiter(max_requests=5, window_seconds=60.0),
        trusted_proxy_count=1,
        clock=lambda: fixed_now,
    )
    payload = HugRequestCreate(**_valid_payload(state_code="sp", country_code="br"))

    # Act
    record = await use_case.execute(payload, xff_header="203.0.113.5", fallback_host="127.0.0.1")

    # Assert
    assert isinstance(record, HugRequestRecord)
    assert record.status == "pending"
    assert record.state_code == "SP"
    assert record.country_code == "BR"
    assert record.created_at == fixed_now
    assert record.expire_at == fixed_now + timedelta(days=90)
    saved = await repo.list_hug_requests()
    assert len(saved) == 1
    assert saved[0].id == record.id


@pytest.mark.asyncio
async def test_create_hug_request_use_case_rejects_honeypot_and_invalid_br_uf() -> None:
    # Arrange
    repo = InMemoryHugRequestsRepository()
    use_case = CreateHugRequest(
        repository=repo,
        rate_limiter=InMemoryRateLimiter(max_requests=10, window_seconds=60.0),
    )

    # Act & Assert: honeypot preenchido
    with pytest.raises(HoneypotTriggeredError):
        await use_case.execute(HugRequestCreate(**_valid_payload(honeypot="https://spam.example")))

    # Act & Assert: UF inválida no Brasil
    with pytest.raises(HugRequestValidationError):
        await use_case.execute(
            HugRequestCreate(**_valid_payload(country_code="BR", state_code="XX"))
        )

    # Act & Assert: UF ausente no Brasil
    with pytest.raises(HugRequestValidationError):
        await use_case.execute(
            HugRequestCreate(**_valid_payload(country_code="BR", state_code=None))
        )

    # Act: Internacional sem UF deve ser aceito
    intl = await use_case.execute(
        HugRequestCreate(
            **_valid_payload(
                country_code="PT",
                state_code=None,
                city="Lisboa",
                base_name="Base Tejo",
            )
        )
    )
    assert intl.country_code == "PT"
    assert intl.state_code is None


@pytest.mark.asyncio
async def test_create_hug_request_rate_limits_with_extract_client_ip_proxy_count() -> None:
    # Arrange: 2 proxies confiáveis -> IP real é o 2º a partir da direita
    repo = InMemoryHugRequestsRepository()
    limiter = InMemoryRateLimiter(max_requests=2, window_seconds=60.0)
    use_case = CreateHugRequest(
        repository=repo,
        rate_limiter=limiter,
        trusted_proxy_count=2,
    )
    payload = HugRequestCreate(**_valid_payload())

    # Act: 2 requisições do cliente 198.51.100.10 passam (mesmo com spoof à esquerda)
    await use_case.execute(
        payload, xff_header="1.1.1.1, 198.51.100.10, 10.0.0.1", fallback_host="127.0.0.1"
    )
    await use_case.execute(
        payload, xff_header="2.2.2.2, 198.51.100.10, 10.0.0.2", fallback_host="127.0.0.1"
    )

    # Assert: 3ª do mesmo cliente 198.51.100.10 bloqueada
    with pytest.raises(HugRequestRateLimitError):
        await use_case.execute(
            payload, xff_header="3.3.3.3, 198.51.100.10, 10.0.0.3", fallback_host="127.0.0.1"
        )

    # Outro cliente real atrás dos mesmos proxies passa
    other = await use_case.execute(
        payload, xff_header="198.51.100.99, 10.0.0.1", fallback_host="127.0.0.1"
    )
    assert other.status == "pending"


def test_post_hug_request_route_returns_201_and_enforces_app_check_replay_protection() -> None:
    # Arrange
    app, repo = _build_test_app()
    client = TestClient(app)

    # Act & Assert: sem App Check -> 401 RFC 9457
    no_token = client.post("/teen-bases/requests", json=_valid_payload())
    assert no_token.status_code == 401
    assert no_token.headers["content-type"].startswith("application/problem+json")

    # Act: token válido -> 201 Created
    created = client.post(
        "/teen-bases/requests",
        json=_valid_payload(),
        headers={"X-Firebase-AppCheck": "appcheck-tok-1"},
    )
    assert created.status_code == 201
    body = created.json()
    assert body["status"] == "pending"
    assert body["base_name"] == "Base Alfa"
    created_at = datetime.fromisoformat(body["created_at"])
    expire_at = datetime.fromisoformat(body["expire_at"])
    assert expire_at - created_at == timedelta(days=90)
    assert len(repo._records) == 1

    # Act & Assert: replay do mesmo token -> 401 RFC 9457
    replayed = client.post(
        "/teen-bases/requests",
        json=_valid_payload(),
        headers={"X-Firebase-AppCheck": "appcheck-tok-1"},
    )
    assert replayed.status_code == 401
    assert replayed.headers["content-type"].startswith("application/problem+json")


def test_post_hug_request_route_rejects_honeypot_invalid_uf_and_rate_limit_rfc9457() -> None:
    # Arrange
    app, repo = _build_test_app(
        rate_limiter=InMemoryRateLimiter(max_requests=2, window_seconds=60.0),
        settings=Settings(trusted_proxy_count=1),
    )
    client = TestClient(app)

    # Act & Assert: honeypot preenchido -> 422 RFC 9457 silencioso (sem expor "honeypot")
    hp_resp = client.post(
        "/teen-bases/requests",
        json=_valid_payload(honeypot="bot-fill"),
        headers={
            "X-Firebase-AppCheck": "tok-hp",
            "X-Forwarded-For": "203.0.113.10",
        },
    )
    assert hp_resp.status_code == 422
    assert hp_resp.headers["content-type"].startswith("application/problem+json")
    assert "honeypot" not in hp_resp.text.lower()

    # Act & Assert: UF inválida -> 422 RFC 9457
    uf_resp = client.post(
        "/teen-bases/requests",
        json=_valid_payload(country_code="BR", state_code="ZZ"),
        headers={
            "X-Firebase-AppCheck": "tok-uf",
            "X-Forwarded-For": "203.0.113.10",
        },
    )
    assert uf_resp.status_code == 422
    assert uf_resp.headers["content-type"].startswith("application/problem+json")

    # Note: requests acima já consumiram 2 slots do limiter para 203.0.113.10 -> próximo retorna 429
    rl_resp = client.post(
        "/teen-bases/requests",
        json=_valid_payload(),
        headers={
            "X-Firebase-AppCheck": "tok-rl",
            "X-Forwarded-For": "203.0.113.10",
        },
    )
    assert rl_resp.status_code == 429
    assert rl_resp.headers["content-type"].startswith("application/problem+json")
    assert int(rl_resp.headers["retry-after"]) >= 1
    assert len(repo._records) == 0


@pytest.mark.parametrize(
    "field,value",
    [
        ("base_name", "Base com email joao@x.com"),
        ("church_or_district", "Falar com 11987654321"),
        ("message", "Minha mae tem 912345678"),
    ],
)
def test_hug_request_create_rejects_pii_by_schema(field: str, value: str) -> None:
    with pytest.raises(ValidationError) as excinfo:
        HugRequestCreate(**_valid_payload(**{field: value}))
    assert PII_ERROR in str(excinfo.value)


def test_post_hug_request_route_rejects_pii_with_422_rfc9457() -> None:
    app, repo = _build_test_app()
    client = TestClient(app)

    resp = client.post(
        "/teen-bases/requests",
        json=_valid_payload(message="Meu email joao@exemplo.com"),
        headers={"X-Firebase-AppCheck": "tok-pii"},
    )

    assert resp.status_code == 422
    assert PII_ERROR in resp.text
    assert len(repo._records) == 0


def test_hug_request_create_accepts_clean_message_and_words_numbers() -> None:
    # "zero oito um" não é dígito — passa (a defesa é barata, não garantia).
    payload = _valid_payload(
        message="Meu nome e escrito por extenso: zero oito um, cinco nove dois"
    )
    assert HugRequestCreate(**payload).message.startswith("Meu nome")


@pytest.mark.parametrize(
    "message",
    [
        "Encontro de 2020 2021 na igreja",
        "Salmo 119:105-112 e 2025 2026",
        "Mais de 1000 2000 adolescentes",
    ],
)
def test_hug_request_create_allows_years_and_numbers_without_false_positive(message: str) -> None:
    payload = _valid_payload(message=message)
    assert HugRequestCreate(**payload).message == message


def test_get_ranking_accepts_country_code_alias_for_frontend_compatibility() -> None:
    read_repo = InMemoryTeenBasesRepository(
        bases=[
            TeenBasePublic(
                id="tb-pt",
                normalized_key=normalize_key("PT", None, "Lisboa", "Base Tejo"),
                name="Base Tejo",
                city="Lisboa",
                country_code="PT",
                hugs_count=8,
                is_active=True,
            ),
        ]
    )
    app, _ = _build_test_app(read_repo=read_repo)
    client = TestClient(app)

    resp = client.get("/teen-bases/ranking?country_code=pt")
    assert resp.status_code == 200
    assert [b["id"] for b in resp.json()["items"]] == ["tb-pt"]


@pytest.mark.asyncio
async def test_hug_request_edge_validations_security_and_default_di(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Schemas: espaços em branco e country_code inválido
    with pytest.raises(ValidationError):
        HugRequestCreate(**_valid_payload(base_name="   "))
    with pytest.raises(ValidationError):
        HugRequestCreate(**_valid_payload(country_code="1A"))

    # Security: AppCheckVerifier edge cases (require_token=False, validator, consume=False, TTL)
    import time as std_time

    now = 100.0
    monkeypatch.setattr(std_time, "monotonic", lambda: now)

    lenient = InMemoryAppCheckVerifier(require_token=False)
    await lenient.verify(None)

    custom = InMemoryAppCheckVerifier(
        require_token=True,
        validator=lambda tok: tok.startswith("ok-"),
        replay_ttl_seconds=10.0,
    )
    with pytest.raises(AppCheckError):
        await custom.verify("bad-tok")
    await custom.verify("ok-non-consume", consume=False)
    await custom.verify("ok-non-consume", consume=True)
    now = 115.0
    await custom.verify("ok-non-consume", consume=True)

    # RateLimiter: argumentos inválidos e expiração de janela
    with pytest.raises(ValueError):
        InMemoryRateLimiter(max_requests=0)
    with pytest.raises(ValueError):
        InMemoryRateLimiter(window_seconds=0)

    limiter = InMemoryRateLimiter(max_requests=1, window_seconds=5.0)
    assert await limiter.acquire("198.51.100.1") == (True, 0)
    allowed, retry = await limiter.acquire("198.51.100.1")
    assert not allowed and retry >= 1
    now = 121.0
    assert await limiter.acquire("198.51.100.1") == (True, 0)

    # Default DI providers
    assert get_hug_requests_repository() is DEFAULT_IN_MEMORY_STORE
    assert isinstance(get_app_check_verifier(), InMemoryAppCheckVerifier)
    assert isinstance(get_hug_request_rate_limiter(), InMemoryRateLimiter)
    assert isinstance(get_teen_bases_settings(), Settings)
