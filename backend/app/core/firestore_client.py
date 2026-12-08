"""Inicialização lazy de Firebase Admin SDK e Firestore Client (nunca no import time)."""

from typing import Any


def get_firebase_app() -> Any:
    """Inicializa ou retorna o app padrão do ``firebase_admin`` sob demanda."""
    import firebase_admin

    if not firebase_admin._apps:
        return firebase_admin.initialize_app()
    return firebase_admin.get_app()


def get_firestore_client() -> Any:
    """Retorna o cliente Cloud Firestore sob demanda."""
    from firebase_admin import firestore

    app = get_firebase_app()
    return firestore.client(app=app)
