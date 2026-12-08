"""Utilitários de normalização canônica para chaves de bases teen."""

import unicodedata


def normalize_text(value: str | None) -> str:
    """Normaliza via NFKD sem acentos, lowercase e espaços colapsados."""
    if not value:
        return ""
    compat = unicodedata.normalize("NFKC", value)
    decomposed = unicodedata.normalize("NFKD", compat)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return " ".join(stripped.casefold().split())


def normalize_key(
    country_code: str,
    state_code: str | None,
    city: str,
    name: str,
) -> str:
    """Gera normalized_key determinística ``country|state|city|name``."""
    resolved_country = country_code if country_code and country_code.strip() else "BR"
    parts = [
        normalize_text(resolved_country),
        normalize_text(state_code),
        normalize_text(city),
        normalize_text(name),
    ]
    return "|".join(parts)
