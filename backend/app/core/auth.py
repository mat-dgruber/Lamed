"""Autenticação via Firebase Session Cookie (__session) e RBAC admin/editor."""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import timedelta
from typing import Annotated, Any, Literal, Protocol

from fastapi import Cookie, Depends, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict

from app.core.firestore_client import should_use_firestore

AdminRole = Literal["admin", "editor"]
VALID_ADMIN_ROLES: frozenset[str] = frozenset({"admin", "editor"})


def hash_uid(uid: str) -> str:
    """Retorna hash SHA-256 determinístico do UID para auditoria sem PII."""
    return hashlib.sha256(uid.encode("utf-8")).hexdigest()


class ProblemHTTPException(HTTPException):
    """HTTPException enriquecida com metadados RFC 9457 (application/problem+json)."""

    def __init__(
        self,
        *,
        status_code: int,
        title: str,
        detail: str,
        type_uri: str = "about:blank",
        instance: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(status_code=status_code, detail=detail, headers=headers)
        self.title = title
        self.type_uri = type_uri
        self.instance = instance


class AuthenticationError(Exception):
    """Erro de sessão ausente, expirada, inválida ou revogada."""


class AuthorizationError(Exception):
    """Erro de papel insuficiente para a operação solicitada."""


class SessionUser(BaseModel):
    """Identidade autenticada do painel /admin."""

    model_config = ConfigDict(frozen=True)

    uid: str
    uid_hash: str
    role: AdminRole


class SessionVerifier(Protocol):
    """Contrato injetável de criação e verificação de Firebase Session Cookies."""

    async def verify_session_cookie(
        self,
        cookie: str,
        check_revoked: bool = True,
    ) -> SessionUser:
        """Valida o cookie ``__session`` (com verificação de revogação por padrão)."""
        ...

    async def create_session_cookie(self, id_token: str) -> str:
        """Troca um Firebase ID Token por um Session Cookie ``__session``."""
        ...


@dataclass
class _TokenRecord:
    uid: str
    role: str


@dataclass
class _CookieRecord:
    uid: str
    role: str
    revoked: bool = False


class InMemorySessionVerifier:
    """Implementação in-memory determinística de SessionVerifier para testes sem rede."""

    def __init__(self) -> None:
        self._tokens: dict[str, _TokenRecord] = {}
        self._cookies: dict[str, _CookieRecord] = {}
        self._revoked_uids: set[str] = set()

    def register_token(self, id_token: str, uid: str, role: str) -> None:
        """Registra um ID Token sintético para testes de login."""
        self._tokens[id_token] = _TokenRecord(uid=uid, role=role)

    def register_cookie(
        self,
        cookie: str,
        uid: str,
        role: str,
        *,
        revoked: bool = False,
    ) -> None:
        """Registra um cookie ``__session`` sintético para testes RBAC."""
        self._cookies[cookie] = _CookieRecord(uid=uid, role=role, revoked=revoked)

    def revoke_user(self, uid: str) -> None:
        """Marca todos os cookies de um UID como revogados."""
        self._revoked_uids.add(uid)
        for record in self._cookies.values():
            if record.uid == uid:
                record.revoked = True

    def revoke_cookie(self, cookie: str) -> None:
        """Revoga um cookie específico."""
        record = self._cookies.get(cookie)
        if record is not None:
            record.revoked = True

    async def revoke_refresh_tokens(self, uid: str) -> None:
        """Revoga sessões ativas do usuário no logout."""
        self.revoke_user(uid)

    async def create_session_cookie(self, id_token: str) -> str:
        """Emite cookie de sessão para um ID Token válido com papel administrativo."""
        cleaned = id_token.strip()
        record = self._tokens.get(cleaned)
        if record is None:
            raise AuthenticationError("ID Token inválido ou expirado.")
        if record.role not in VALID_ADMIN_ROLES:
            raise AuthorizationError("Usuário sem permissão administrativa.")
        cookie_value = f"sess_{secrets.token_urlsafe(24)}"
        self._revoked_uids.discard(record.uid)
        self._cookies[cookie_value] = _CookieRecord(
            uid=record.uid,
            role=record.role,
            revoked=False,
        )
        return cookie_value

    async def verify_session_cookie(
        self,
        cookie: str,
        check_revoked: bool = True,
    ) -> SessionUser:
        """Verifica o cookie ``__session`` e retorna ``SessionUser``."""
        cleaned = cookie.strip()
        if not cleaned:
            raise AuthenticationError("Cookie de sessão ausente.")
        record = self._cookies.get(cleaned)
        if record is None:
            raise AuthenticationError("Cookie de sessão inválido.")
        if check_revoked and (record.revoked or record.uid in self._revoked_uids):
            raise AuthenticationError("Sessão revogada. Faça login novamente.")
        if record.role not in VALID_ADMIN_ROLES:
            raise AuthorizationError("Papel administrativo não atribuído.")
        role: AdminRole = "admin" if record.role == "admin" else "editor"
        return SessionUser(
            uid=record.uid,
            uid_hash=hash_uid(record.uid),
            role=role,
        )


SESSION_MAX_AGE_SECONDS = 5 * 24 * 60 * 60


class FirebaseSessionVerifier:
    """Verificador de sessão real via ``firebase_admin.auth`` (lazy init)."""

    def __init__(
        self,
        *,
        auth_module: Any | None = None,
        max_age_seconds: int = SESSION_MAX_AGE_SECONDS,
    ) -> None:
        self._auth_module = auth_module
        self._max_age = timedelta(seconds=max_age_seconds)

    def _auth(self) -> Any:
        if self._auth_module is not None:
            return self._auth_module
        from firebase_admin import auth

        from app.core.firestore_client import get_firebase_app

        get_firebase_app()
        return auth

    async def revoke_refresh_tokens(self, uid: str) -> None:
        self._auth().revoke_refresh_tokens(uid)

    async def create_session_cookie(self, id_token: str) -> str:
        cleaned = id_token.strip()
        if not cleaned:
            raise AuthenticationError("ID Token inválido ou expirado.")
        try:
            cookie: str = self._auth().create_session_cookie(cleaned, expires_in=self._max_age)
            return cookie
        except Exception as exc:
            raise AuthenticationError("ID Token inválido ou expirado.") from exc

    async def verify_session_cookie(
        self,
        cookie: str,
        check_revoked: bool = True,
    ) -> SessionUser:
        cleaned = cookie.strip()
        if not cleaned:
            raise AuthenticationError("Cookie de sessão ausente.")
        try:
            claims: dict[str, Any] = self._auth().verify_session_cookie(
                cleaned,
                check_revoked=check_revoked,
            )
        except Exception as exc:
            raise AuthenticationError("Cookie de sessão inválido ou revogado.") from exc
        role_claim = claims.get("role")
        if role_claim not in VALID_ADMIN_ROLES:
            raise AuthorizationError("Papel administrativo não atribuído.")
        uid = str(claims.get("uid") or claims.get("sub") or "")
        if not uid:
            raise AuthenticationError("UID ausente no cookie de sessão.")
        role: AdminRole = "admin" if role_claim == "admin" else "editor"
        return SessionUser(uid=uid, uid_hash=hash_uid(uid), role=role)


_default_session_verifier = InMemorySessionVerifier()
_default_firebase_session_verifier = FirebaseSessionVerifier()


def get_session_verifier() -> SessionVerifier:
    """Provedor DI padrão do verificador de Session Cookie."""
    if should_use_firestore():
        return _default_firebase_session_verifier
    return _default_session_verifier


async def get_current_session_user(
    request: Request,
    verifier: Annotated[SessionVerifier, Depends(get_session_verifier)],
    session_cookie: Annotated[str | None, Cookie(alias="__session")] = None,
) -> SessionUser:
    """Extrai e valida obrigatoriamente o cookie ``__session`` com ``check_revoked=True``."""
    raw_cookie = session_cookie or request.cookies.get("__session")
    if not raw_cookie or not raw_cookie.strip():
        raise ProblemHTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            title="Unauthorized",
            detail="Sessão administrativa ausente.",
            type_uri="https://lamed148.com.br/problems/unauthorized",
            instance=request.url.path,
        )

    try:
        return await verifier.verify_session_cookie(raw_cookie, check_revoked=True)
    except AuthenticationError as exc:
        raise ProblemHTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            title="Unauthorized",
            detail=str(exc),
            type_uri="https://lamed148.com.br/problems/unauthorized",
            instance=request.url.path,
        ) from exc
    except AuthorizationError as exc:
        raise ProblemHTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            title="Forbidden",
            detail=str(exc),
            type_uri="https://lamed148.com.br/problems/forbidden",
            instance=request.url.path,
        ) from exc


async def require_editor(
    request: Request,
    user: Annotated[SessionUser, Depends(get_current_session_user)],
) -> SessionUser:
    """Exige sessão válida com papel ``editor`` ou ``admin``."""
    if user.role not in VALID_ADMIN_ROLES:
        raise ProblemHTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            title="Forbidden",
            detail="Permissão de editor necessária.",
            type_uri="https://lamed148.com.br/problems/forbidden",
            instance=request.url.path,
        )
    return user


async def require_admin(
    request: Request,
    user: Annotated[SessionUser, Depends(get_current_session_user)],
) -> SessionUser:
    """Exige sessão válida com papel estrito ``admin``."""
    if user.role != "admin":
        raise ProblemHTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            title="Forbidden",
            detail="Operação restrita a administradores.",
            type_uri="https://lamed148.com.br/problems/forbidden",
            instance=request.url.path,
        )
    return user
