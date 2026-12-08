"""CLI seguro para bootstrap do primeiro papel role=admin via merge de Custom Claims."""

import argparse
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any, Protocol

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.auth import hash_uid  # noqa: E402


class ClaimsGateway(Protocol):
    """Contrato injetável para leitura e escrita de Custom Claims no Firebase Auth."""

    def get_custom_claims(self, uid: str) -> dict[str, Any] | None:
        """Lê os custom claims atuais do usuário."""
        ...

    def set_custom_claims(self, uid: str, claims: dict[str, Any]) -> None:
        """Persiste o dicionário completo de custom claims do usuário."""
        ...


class InMemoryClaimsGateway:
    """Gateway in-memory determinístico para testes unitários sem credenciais Firebase."""

    def __init__(self, initial_claims: dict[str, dict[str, Any]] | None = None) -> None:
        self._claims: dict[str, dict[str, Any]] = {
            uid: dict(claims) for uid, claims in (initial_claims or {}).items()
        }

    def get_custom_claims(self, uid: str) -> dict[str, Any] | None:
        claims = self._claims.get(uid)
        return dict(claims) if claims is not None else None

    def set_custom_claims(self, uid: str, claims: dict[str, Any]) -> None:
        self._claims[uid] = dict(claims)


class FirebaseClaimsGateway:
    """Gateway real via Firebase Admin SDK (ADC / 1Password CLI)."""

    def __init__(self, project_id: str | None = None) -> None:
        import firebase_admin  # type: ignore[import-not-found]
        from firebase_admin import auth as firebase_auth  # type: ignore[import-not-found]

        if not firebase_admin._apps:
            options = {"projectId": project_id} if project_id else None
            firebase_admin.initialize_app(options=options)
        self._auth = firebase_auth

    def get_custom_claims(self, uid: str) -> dict[str, Any] | None:
        user = self._auth.get_user(uid)
        claims = getattr(user, "custom_claims", None)
        return dict(claims) if claims else None

    def set_custom_claims(self, uid: str, claims: dict[str, Any]) -> None:
        self._auth.set_custom_user_claims(uid, claims)


def assign_admin_role(
    uid: str,
    gateway: ClaimsGateway,
    *,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Lê claims atuais e faz merge seguro adicionando ``role='admin'`` sem sobrescrever outras."""
    cleaned_uid = uid.strip()
    if not cleaned_uid:
        raise ValueError("uid não pode ser vazio.")

    current = gateway.get_custom_claims(cleaned_uid) or {}
    merged: dict[str, Any] = dict(current)
    merged["role"] = "admin"
    if not dry_run:
        gateway.set_custom_claims(cleaned_uid, merged)
    return merged


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Atribui role=admin fazendo merge seguro nas Custom Claims do Firebase Auth.",
    )
    parser.add_argument("--uid", required=True, help="UID do usuário no Firebase Auth.")
    parser.add_argument(
        "--project-id",
        default=None,
        help="Project ID do Firebase/GCP (opcional quando ADC já está configurado).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Mostra o resultado do merge sem gravar no Firebase Auth.",
    )
    return parser


def main(
    argv: Sequence[str] | None = None,
    *,
    gateway: ClaimsGateway | None = None,
) -> int:
    """Ponto de entrada CLI do bootstrap de administrador."""
    parser = _build_parser()
    args = parser.parse_args(list(argv) if argv is not None else None)
    resolved_gateway = gateway or FirebaseClaimsGateway(project_id=args.project_id)
    merged = assign_admin_role(args.uid, resolved_gateway, dry_run=args.dry_run)
    uid_digest = hash_uid(args.uid.strip())[:12]
    mode_label = "dry-run" if args.dry_run else "applied"
    print(f"[{mode_label}] uid_hash={uid_digest} claim_keys={sorted(merged.keys())} role=admin")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
