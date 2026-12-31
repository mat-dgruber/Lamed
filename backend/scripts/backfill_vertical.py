"""Script CLI one-shot idempotente de backfill do campo `vertical` (Expand & Contract)."""

from __future__ import annotations

import argparse
import logging
import os
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.core.vertical import DEFAULT_VERTICAL

logger = logging.getLogger(__name__)

MAX_BATCH_OPS = 400
TARGET_COLLECTIONS: tuple[str, ...] = ("articles", "bundles", "videos")


class VerticalBackfillStore(Protocol):
    """Porta de persistência para backfill de `vertical` em chunks <= 400 ops."""

    def list_collection(self, collection: str) -> list[dict[str, Any]]: ...

    def commit_batch_updates(
        self, collection: str, operations: Sequence[tuple[str, dict[str, Any]]]
    ) -> int: ...


@dataclass
class InMemoryVerticalBackfillStore:
    """Implementação in-memory determinística para testes e --dry-run."""

    articles: list[dict[str, Any]] = field(default_factory=list)
    bundles: list[dict[str, Any]] = field(default_factory=list)
    videos: list[dict[str, Any]] = field(default_factory=list)
    other_collections: dict[str, list[dict[str, Any]]] = field(default_factory=dict)
    batch_sizes: list[int] = field(default_factory=list)
    touched_collections: list[str] = field(default_factory=list)

    def _get_collection(self, collection: str) -> list[dict[str, Any]]:
        if collection in TARGET_COLLECTIONS:
            target: list[dict[str, Any]] = getattr(self, collection)
            return target
        return self.other_collections.setdefault(collection, [])

    def list_collection(self, collection: str) -> list[dict[str, Any]]:
        self.touched_collections.append(collection)
        return list(self._get_collection(collection))

    def commit_batch_updates(
        self, collection: str, operations: Sequence[tuple[str, dict[str, Any]]]
    ) -> int:
        if len(operations) > MAX_BATCH_OPS:
            raise ValueError(f"Batch exceeds {MAX_BATCH_OPS} operations")
        self.touched_collections.append(collection)
        self.batch_sizes.append(len(operations))
        target = self._get_collection(collection)
        by_id = {doc["id"]: doc for doc in target if "id" in doc}
        for doc_id, payload in operations:
            if doc_id in by_id:
                by_id[doc_id].update(payload)
            else:
                new_doc = {"id": doc_id, **payload}
                target.append(new_doc)
                by_id[doc_id] = new_doc
        return len(operations)


class FirestoreVerticalBackfillStore:
    """Implementação Cloud Firestore para backfill_vertical (chunks <= 400 ops)."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def list_collection(self, collection: str) -> list[dict[str, Any]]:
        docs = self._db().collection(collection).stream()
        return [{"id": doc.id, **(doc.to_dict() or {})} for doc in docs]

    def commit_batch_updates(
        self,
        collection: str,
        operations: Sequence[tuple[str, dict[str, Any]]],
    ) -> int:
        total = 0
        db = self._db()
        for chunk in chunked(list(operations), MAX_BATCH_OPS):
            batch = db.batch()
            for doc_id, data in chunk:
                batch.set(db.collection(collection).document(doc_id), data, merge=True)
            batch.commit()
            total += len(chunk)
        return total


def chunked[T](items: Sequence[T], size: int = MAX_BATCH_OPS) -> Iterable[Sequence[T]]:
    """Divide uma sequência em lotes de no máximo `size` itens (<= 400)."""
    if size <= 0 or size > MAX_BATCH_OPS:
        raise ValueError(f"Chunk size must be between 1 and {MAX_BATCH_OPS}")
    for idx in range(0, len(items), size):
        yield items[idx : idx + size]


def _has_vertical(doc: dict[str, Any]) -> bool:
    existing = doc.get("vertical")
    return isinstance(existing, str) and bool(existing.strip())


def backfill_vertical(
    store: VerticalBackfillStore, *, dry_run: bool = True
) -> dict[str, dict[str, int]]:
    """Preenche `vertical = 'adolescentes'` em documentos sem vertical nas coleções alvo."""
    summary: dict[str, dict[str, int]] = {}
    for collection in TARGET_COLLECTIONS:
        docs = store.list_collection(collection)
        ops: list[tuple[str, dict[str, Any]]] = []
        skipped = 0
        for doc in docs:
            if _has_vertical(doc):
                skipped += 1
                continue
            doc_id = doc.get("id")
            if not doc_id:
                continue
            ops.append((str(doc_id), {"vertical": DEFAULT_VERTICAL}))

        committed = 0
        if not dry_run and ops:
            for batch in chunked(ops, MAX_BATCH_OPS):
                committed += store.commit_batch_updates(collection, batch)

        logger.info(
            "backfill_vertical collection=%s dry_run=%s scanned=%d "
            "planned=%d skipped=%d committed=%d",
            collection,
            dry_run,
            len(docs),
            len(ops),
            skipped,
            committed,
        )
        summary[collection] = {
            "scanned": len(docs),
            "planned": len(ops),
            "skipped": skipped,
            "committed": committed,
        }
    return summary


def build_parser() -> argparse.ArgumentParser:
    """Constrói o parser CLI espelhando o padrão de `backfill_v2`."""
    parser = argparse.ArgumentParser(
        description="Backfill idempotente do campo `vertical` (Lamed)"
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--apply",
        action="store_true",
        help="Aplica mudanças (padrão é dry-run)",
    )
    mode.add_argument(
        "--dry-run",
        action="store_true",
        help="Simula alterações sem persistir (padrão)",
    )
    return parser


def main(
    argv: Sequence[str] | None = None, *, store: VerticalBackfillStore | None = None
) -> int:
    """Ponto de entrada CLI do script de backfill de vertical."""
    args = build_parser().parse_args(argv)
    dry_run = not args.apply
    resolved_store: VerticalBackfillStore = store or (
        InMemoryVerticalBackfillStore()
        if dry_run and not os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        else FirestoreVerticalBackfillStore()
    )

    summary = backfill_vertical(resolved_store, dry_run=dry_run)
    logger.info("backfill_vertical dry_run=%s summary=%s", dry_run, summary)
    print(f"backfill_vertical dry_run={dry_run} summary={summary}")
    return 0


if __name__ == "__main__":  # pragma: no cover
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    raise SystemExit(main())
