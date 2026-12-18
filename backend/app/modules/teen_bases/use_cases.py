"""Casos de uso de leitura de KPIs/ranking e criação de pedidos de abraços."""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.core.cache import SingleFlightCache
from app.core.ip import extract_client_ip
from app.modules.teen_bases.normalization import normalize_text
from app.modules.teen_bases.repository import (
    HugRequestsRepository,
    TeenBasesReadRepository,
)
from app.modules.teen_bases.schemas import (
    BRAZILIAN_UFS,
    HUG_REQUEST_TTL_DAYS,
    AbracosKpis,
    HugRequestCreate,
    HugRequestRecord,
    TeenBasePublic,
)
from app.modules.teen_bases.security import InMemoryRateLimiter

TEENS_KPIS_CACHE_KEY = "teen_bases:kpis"
TEENS_RANKING_CACHE_KEY = "teen_bases:ranking"


class HoneypotTriggeredError(Exception):
    """Disparado quando o campo anti-bot oculto é preenchido."""


class HugRequestValidationError(Exception):
    """Disparado quando os dados institucionais/geográficos do pedido são inválidos."""


class HugRequestRateLimitError(Exception):
    """Disparado quando o IP do cliente excede a cota configurada."""

    def __init__(self, retry_after_seconds: int) -> None:
        super().__init__(
            "Muitas solicitações enviadas em sequência. Aguarde antes de tentar novamente."
        )
        self.retry_after_seconds = retry_after_seconds


@dataclass(frozen=True)
class TeenBasesRankingQuery:
    """Parâmetros de filtragem e paginação do ranking de bases teen."""

    uf: str | None = None
    country: str | None = None
    q: str | None = None
    limit: int = 100
    offset: int = 0


def _matches_ranking_filters(base: TeenBasePublic, query: TeenBasesRankingQuery) -> bool:
    if query.uf and (base.state_code or "").strip().upper() != query.uf.strip().upper():
        return False
    if query.country and base.country_code.strip().upper() != query.country.strip().upper():
        return False
    if query.q and query.q.strip():
        tokens = normalize_text(query.q).split()
        haystack = normalize_text(
            " ".join(
                filter(
                    None,
                    [
                        base.name,
                        base.church_or_district,
                        base.city,
                        base.state_code,
                        base.country_code,
                        base.normalized_key,
                    ],
                )
            )
        )
        if not all(token in haystack for token in tokens):
            return False
    return True


class GetAbracosKpis:
    """Lê KPIs agregados (meta/abracos_kpis) com cache Single-Flight."""

    def __init__(self, repository: TeenBasesReadRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self) -> AbracosKpis:
        return await self._cache.get_or_set(
            TEENS_KPIS_CACHE_KEY,
            self._repository.get_kpis,
        )


class ListTeenBasesRanking:
    """Lista ranking de bases teen ativas sobre cache Single-Flight sem PII."""

    def __init__(self, repository: TeenBasesReadRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self, query: TeenBasesRankingQuery) -> tuple[list[TeenBasePublic], int]:
        bases = await self._cache.get_or_set(
            TEENS_RANKING_CACHE_KEY,
            self._repository.list_active_bases,
        )
        filtered = [base for base in bases if _matches_ranking_filters(base, query)]
        start = max(0, query.offset)
        return filtered[start : start + query.limit], len(filtered)


class CreateHugRequest:
    """Valida e grava um pedido anônimo de abraço com rate limit e TTL de 90 dias."""

    def __init__(
        self,
        repository: HugRequestsRepository,
        rate_limiter: InMemoryRateLimiter | None = None,
        trusted_proxy_count: int = 1,
        clock: Callable[[], datetime] | None = None,
    ) -> None:
        self._repository = repository
        self._rate_limiter = rate_limiter or InMemoryRateLimiter()
        self._trusted_proxy_count = trusted_proxy_count
        self._clock = clock or (lambda: datetime.now(UTC))

    async def execute(
        self,
        payload: HugRequestCreate,
        *,
        xff_header: str | None = None,
        fallback_host: str = "127.0.0.1",
    ) -> HugRequestRecord:
        client_ip = extract_client_ip(
            xff_header,
            fallback_host=fallback_host,
            trusted_proxy_count=self._trusted_proxy_count,
        )
        allowed, retry_after = await self._rate_limiter.acquire(client_ip)
        if not allowed:
            raise HugRequestRateLimitError(retry_after_seconds=retry_after)

        if payload.honeypot.strip():
            raise HoneypotTriggeredError("Não foi possível processar a solicitação.")

        country = payload.country_code.strip().upper()
        state = payload.state_code.strip().upper() if payload.state_code else None
        if country == "BR" and (not state or state not in BRAZILIAN_UFS):
            raise HugRequestValidationError("Informe uma UF brasileira válida (27 estados ou DF).")

        now = self._clock()
        record = HugRequestRecord(
            id=f"hr-{uuid.uuid4().hex[:12]}",
            status="pending",
            base_name=payload.base_name,
            church_or_district=payload.church_or_district,
            city=payload.city,
            state_code=state,
            country_code=country,
            message=payload.message,
            created_at=now,
            resolved_at=None,
            expire_at=now + timedelta(days=HUG_REQUEST_TTL_DAYS),
        )
        return await self._repository.create_hug_request(record)
