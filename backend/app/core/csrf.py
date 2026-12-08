"""Proteção CSRF (Double-Submit + Origin/Referer) para mutações same-origin."""

import hmac
import secrets
from urllib.parse import urlsplit

from fastapi import Request, status

from app.core.auth import ProblemHTTPException

SESSION_COOKIE_NAME = "__session"
CSRF_COOKIE_NAME = "csrf_token"
CSRF_HEADER_NAME = "X-CSRF-Token"
SAFE_METHODS: frozenset[str] = frozenset({"GET", "HEAD", "OPTIONS"})


def generate_csrf_token() -> str:
    """Gera token CSRF aleatório criptograficamente seguro."""
    return secrets.token_urlsafe(32)


def _normalize_origin(raw_value: str | None) -> str | None:
    if not raw_value:
        return None
    stripped = raw_value.strip()
    if not stripped or stripped.lower() == "null":
        return None
    parsed = urlsplit(stripped)
    scheme = parsed.scheme.lower()
    netloc = parsed.netloc.lower()
    if scheme not in {"http", "https"} or not netloc:
        return None
    return f"{scheme}://{netloc}"


def _allowed_origins_set(allowed_origin: str) -> set[str]:
    origins: set[str] = set()
    for candidate in allowed_origin.split(","):
        normalized = _normalize_origin(candidate)
        if normalized is not None:
            origins.add(normalized)
    return origins


def verify_origin(request: Request, allowed_origin: str) -> None:
    """Valida estritamente ``Origin`` (ou ``Referer`` como fallback) em mutações."""
    if request.method.upper() in SAFE_METHODS:
        return

    allowed = _allowed_origins_set(allowed_origin)
    origin_header = request.headers.get("origin")
    if origin_header is not None:
        candidate = _normalize_origin(origin_header)
        if candidate is None or candidate not in allowed:
            raise ProblemHTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                title="Forbidden",
                detail="Origin da requisição não permitido.",
                type_uri="https://lamed148.com.br/problems/invalid-origin",
                instance=request.url.path,
            )
        return

    referer_header = request.headers.get("referer")
    candidate = _normalize_origin(referer_header)
    if candidate is None or candidate not in allowed:
        raise ProblemHTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            title="Forbidden",
            detail="Origin/Referer ausente ou não permitido.",
            type_uri="https://lamed148.com.br/problems/invalid-origin",
            instance=request.url.path,
        )


def verify_csrf_and_origin(request: Request, allowed_origin: str) -> None:
    """Valida ``Origin``/``Referer`` e Double-Submit ``csrf_token == X-CSRF-Token``."""
    if request.method.upper() in SAFE_METHODS:
        return

    verify_origin(request, allowed_origin)

    cookie_token = request.cookies.get(CSRF_COOKIE_NAME)
    header_token = request.headers.get(CSRF_HEADER_NAME)
    if (
        not cookie_token
        or not header_token
        or not hmac.compare_digest(cookie_token.strip(), header_token.strip())
    ):
        raise ProblemHTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            title="Forbidden",
            detail="Token CSRF ausente ou divergente.",
            type_uri="https://lamed148.com.br/problems/csrf-invalid",
            instance=request.url.path,
        )
