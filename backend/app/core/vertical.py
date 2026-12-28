"""Definição canônica de verticais de conteúdo do ecossistema Lamed."""

from __future__ import annotations

from typing import Literal

Vertical = Literal["adolescentes", "exploradores"]

DEFAULT_VERTICAL: Vertical = "adolescentes"
VALID_VERTICALS: tuple[Vertical, ...] = ("adolescentes", "exploradores")


def normalize_vertical(value: str | None) -> Vertical:
    """Normaliza uma string de vertical para o domínio canônico ou retorna o padrão.

    Valores `None` ou string vazia (após strip) assumem `DEFAULT_VERTICAL`.
    Qualquer outro valor fora de `VALID_VERTICALS` levanta `ValueError`.
    """
    if value is None:
        return DEFAULT_VERTICAL
    if not isinstance(value, str):
        raise ValueError(f"Tipo inválido para vertical: {type(value).__name__}")

    normalized = value.strip().lower()
    if not normalized:
        return DEFAULT_VERTICAL
    if normalized == "adolescentes":
        return "adolescentes"
    if normalized == "exploradores":
        return "exploradores"
    raise ValueError(f"Vertical inválida: {value!r}. Esperado um de {VALID_VERTICALS}")
