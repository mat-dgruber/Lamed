"""Helpers de resposta de erro padronizados segundo RFC 9457."""

from typing import Any

from fastapi.responses import JSONResponse


def problem_response(
    status: int,
    title: str,
    detail: str,
    type_uri: str = "about:blank",
    instance: str | None = None,
) -> JSONResponse:
    """Constrói uma resposta ``application/problem+json`` conforme RFC 9457."""
    payload: dict[str, Any] = {
        "type": type_uri,
        "title": title,
        "status": status,
        "detail": detail,
    }
    if instance is not None:
        payload["instance"] = instance
    return JSONResponse(
        status_code=status,
        content=payload,
        media_type="application/problem+json",
    )
