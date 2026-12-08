"""Extração segura do IP do cliente considerando cadeia de proxies confiáveis."""

import ipaddress


def extract_client_ip(
    xff_header: str | None,
    fallback_host: str,
    trusted_proxy_count: int = 1,
) -> str:
    """Extrai o IP do cliente a partir de ``X-Forwarded-For`` pela direita.

    Conta ``trusted_proxy_count`` saltos confiáveis a partir do final do cabeçalho.
    Retorna ``fallback_host`` quando o cabeçalho está ausente, malformado ou possui
    menos saltos do que ``trusted_proxy_count``.
    """
    if not xff_header or trusted_proxy_count <= 0:
        return fallback_host

    parts = [part.strip() for part in xff_header.split(",") if part.strip()]
    if len(parts) < trusted_proxy_count:
        return fallback_host

    candidate = parts[-trusted_proxy_count]
    try:
        ipaddress.ip_address(candidate)
    except ValueError:
        return fallback_host
    return candidate
