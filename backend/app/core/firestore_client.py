"""Inicialização lazy de Firebase Admin SDK e Firestore Client (nunca no import time)."""

import os
import sys
from typing import Any

from app.core.config import Settings


def should_use_firestore() -> bool:
    """Retorna True em runtime real; False sob pytest ou LAMED_USE_INMEMORY=1."""
    if os.getenv("LAMED_USE_INMEMORY") == "1":
        return False
    if "PYTEST_CURRENT_TEST" in os.environ or "pytest" in sys.modules:
        return False
    return True


def get_firebase_app() -> Any:
    """Inicializa ou retorna o app padrão do ``firebase_admin`` sob demanda."""
    import firebase_admin

    if not firebase_admin._apps:
        project_id = Settings().firebase_project_id
        return firebase_admin.initialize_app(options={"projectId": project_id})
    return firebase_admin.get_app()


def get_firestore_client() -> Any:
    """Retorna o cliente Cloud Firestore sob demanda."""
    from firebase_admin import firestore

    app = get_firebase_app()
    return firestore.client(app=app)
