"""Script CLI one-shot idempotente de backfill e migração Lamed v2 (Expand & Contract)."""

from __future__ import annotations

import argparse
import csv
import io
import os
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from app.modules.teen_bases.normalization import normalize_key

MAX_BATCH_OPS = 400


class BackfillStore(Protocol):
    """Porta de persistência para execução em chunks <= 400 ops."""

    def list_articles(self) -> list[dict]: ...
    def list_bundles(self) -> list[dict]: ...
    def list_videos(self) -> list[dict]: ...
    def list_teen_bases(self) -> list[dict]: ...
    def commit_batch_updates(
        self, collection: str, operations: Sequence[tuple[str, dict]]
    ) -> int: ...
    def write_meta(self, doc_id: str, payload: dict) -> None: ...


@dataclass
class InMemoryBackfillStore:
    """Implementação in-memory determinística para testes e --dry-run."""

    articles: list[dict] = field(default_factory=list)
    bundles: list[dict] = field(default_factory=list)
    videos: list[dict] = field(default_factory=list)
    teen_bases: list[dict] = field(default_factory=list)
    meta: dict[str, dict] = field(default_factory=dict)
    batch_sizes: list[int] = field(default_factory=list)

    def list_articles(self) -> list[dict]:
        return list(self.articles)

    def list_bundles(self) -> list[dict]:
        return list(self.bundles)

    def list_videos(self) -> list[dict]:
        return list(self.videos)

    def list_teen_bases(self) -> list[dict]:
        return list(self.teen_bases)

    def commit_batch_updates(
        self, collection: str, operations: Sequence[tuple[str, dict]]
    ) -> int:
        if len(operations) > MAX_BATCH_OPS:
            raise ValueError(f"Batch exceeds {MAX_BATCH_OPS} operations")
        self.batch_sizes.append(len(operations))
        target = getattr(self, collection)
        by_id = {doc["id"]: doc for doc in target if "id" in doc}
        for doc_id, payload in operations:
            if doc_id in by_id:
                by_id[doc_id].update(payload)
            else:
                new_doc = {"id": doc_id, **payload}
                target.append(new_doc)
                by_id[doc_id] = new_doc
        return len(operations)

    def write_meta(self, doc_id: str, payload: dict) -> None:
        self.meta[doc_id] = payload


class FirestoreBackfillStore:
    """Implementação Cloud Firestore para backfill_v2 (chunks <= 400 ops)."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def _stream_collection(self, collection: str) -> list[dict[str, Any]]:
        docs = self._db().collection(collection).stream()
        return [{"id": doc.id, **(doc.to_dict() or {})} for doc in docs]

    def list_bundles(self) -> list[dict[str, Any]]:
        return self._stream_collection("bundles")

    def list_articles(self) -> list[dict[str, Any]]:
        return self._stream_collection("articles")

    def list_videos(self) -> list[dict[str, Any]]:
        return self._stream_collection("videos")

    def list_teen_bases(self) -> list[dict[str, Any]]:
        return self._stream_collection("teen_bases")

    def commit_batch_updates(
        self,
        collection: str,
        updates: Sequence[tuple[str, dict[str, Any]]],
    ) -> int:
        total = 0
        db = self._db()
        for chunk in chunked(list(updates), MAX_BATCH_OPS):
            batch = db.batch()
            for doc_id, data in chunk:
                batch.set(db.collection(collection).document(doc_id), data, merge=True)
            batch.commit()
            total += len(chunk)
        return total

    def write_meta(self, doc_id: str, payload: dict[str, Any]) -> None:
        self._db().collection("meta").document(doc_id).set(payload, merge=True)


def chunked[T](items: Sequence[T], size: int = MAX_BATCH_OPS) -> Iterable[Sequence[T]]:
    """Divide uma sequência em lotes de no máximo `size` itens (<= 400)."""
    if size <= 0 or size > MAX_BATCH_OPS:
        raise ValueError(f"Chunk size must be between 1 and {MAX_BATCH_OPS}")
    for idx in range(0, len(items), size):
        yield items[idx : idx + size]


def backfill_bundles_resource_types(
    store: BackfillStore, *, dry_run: bool = True
) -> dict[str, int]:
    """Deriva `resource_types[]` em bundles legados a partir de `resources[]`."""
    ops: list[tuple[str, dict]] = []
    for bundle in store.list_bundles():
        resources = bundle.get("resources") or []
        derived = sorted({str(r.get("type", "")).strip() for r in resources if r.get("type")})
        if bundle.get("resource_types") != derived:
            ops.append((bundle["id"], {"resource_types": derived}))

    committed = 0
    if not dry_run:
        for batch in chunked(ops, MAX_BATCH_OPS):
            committed += store.commit_batch_updates("bundles", batch)
    return {"planned": len(ops), "committed": committed}


def rebuild_meta_summaries(store: BackfillStore, *, dry_run: bool = True) -> dict[str, dict]:
    """Recalcula deterministicamente meta/home_summary, meta/stats e meta/abracos_kpis."""
    now_iso = datetime.now(UTC).isoformat()
    active_articles = sorted(
        [a for a in store.list_articles() if a.get("is_active", True)],
        key=lambda a: str(a.get("published_at", "")),
        reverse=True,
    )
    active_bundles = sorted(
        [b for b in store.list_bundles() if b.get("is_active", True)],
        key=lambda b: str(b.get("published_at", "")),
        reverse=True,
    )
    active_videos = sorted(
        [v for v in store.list_videos() if v.get("is_active", True)],
        key=lambda v: str(v.get("published_at", "")),
        reverse=True,
    )
    active_bases = [t for t in store.list_teen_bases() if t.get("is_active", True)]

    home_summary = {
        "latest_bundle_summary": active_bundles[0] if active_bundles else None,
        "latest_articles": active_articles[:5],
        "latest_videos": [v for v in active_videos if not v.get("is_short")][:3]
        + [v for v in active_videos if v.get("is_short")][:4],
        "updated_at": now_iso,
    }
    stats = {
        "articles_count": len(active_articles),
        "bundles_count": len(active_bundles),
        "videos_count": len(active_videos),
        "teen_bases_count": len(active_bases),
        "updated_at": now_iso,
    }

    uf_counts: dict[str, dict[str, int]] = {}
    intl_counts: dict[str, dict[str, int]] = {}
    total_hugs = 0
    for base in active_bases:
        hugs = int(base.get("hugs_count", 0))
        total_hugs += hugs
        country = str(base.get("country_code", "BR")).upper()
        if country == "BR":
            uf = str(base.get("state_code", "")).upper()
            if uf:
                entry = uf_counts.setdefault(uf, {"bases": 0, "hugs": 0})
                entry["bases"] += 1
                entry["hugs"] += hugs
        else:
            entry = intl_counts.setdefault(country, {"bases": 0, "hugs": 0})
            entry["bases"] += 1
            entry["hugs"] += hugs

    abracos_kpis = {
        "total_hugs": total_hugs,
        "total_bases": len(active_bases),
        "ufs_reached": len(uf_counts),
        "countries_reached": (1 if uf_counts else 0) + len(intl_counts),
        "uf_counts": uf_counts,
        "international_counts": [
            {"country_code": code, **vals} for code, vals in sorted(intl_counts.items())
        ],
        "updated_at": now_iso,
    }

    if not dry_run:
        store.write_meta("home_summary", home_summary)
        store.write_meta("stats", stats)
        store.write_meta("abracos_kpis", abracos_kpis)

    return {
        "home_summary": home_summary,
        "stats": stats,
        "abracos_kpis": abracos_kpis,
    }


def import_teen_bases_csv(
    store: BackfillStore, csv_content: str, *, dry_run: bool = True
) -> dict[str, int]:
    """Importa lista histórica de abraços em CSV de forma idempotente em lotes <= 400."""
    reader = csv.DictReader(io.StringIO(csv_content))
    existing_by_key = {
        b.get("normalized_key"): b for b in store.list_teen_bases() if b.get("normalized_key")
    }
    ops: list[tuple[str, dict]] = []
    now_iso = datetime.now(UTC).isoformat()

    for row in reader:
        name = (row.get("name") or "").strip()
        city = (row.get("city") or "").strip()
        state_code = (row.get("state_code") or "").strip().upper()
        country_code = (row.get("country_code") or "BR").strip().upper()
        church = (row.get("church_or_district") or "").strip() or None
        hugs = max(0, int(row.get("hugs_count") or 0))
        if not name or not city:
            continue

        norm_key = normalize_key(country_code, state_code, city, name)
        doc_id = existing_by_key[norm_key]["id"] if norm_key in existing_by_key else norm_key
        ops.append(
            (
                doc_id,
                {
                    "normalized_key": norm_key,
                    "name": name,
                    "church_or_district": church,
                    "city": city,
                    "state_code": state_code,
                    "country_code": country_code,
                    "hugs_count": hugs,
                    "is_active": True,
                    "last_hug_at": now_iso,
                },
            )
        )

    committed = 0
    if not dry_run:
        for batch in chunked(ops, MAX_BATCH_OPS):
            committed += store.commit_batch_updates("teen_bases", batch)
    return {"planned": len(ops), "committed": committed}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Backfill idempotente Lamed v2")
    parser.add_argument(
        "--task",
        choices=["all", "bundles", "summaries", "teen-bases"],
        default="all",
    )
    parser.add_argument("--teen-bases-csv", type=Path, default=None)
    parser.add_argument("--apply", action="store_true", help="Aplica mudanças (padrão é dry-run)")
    return parser


def main(argv: Sequence[str] | None = None, *, store: BackfillStore | None = None) -> int:
    args = build_parser().parse_args(argv)
    dry_run = not args.apply
    resolved_store: BackfillStore = store or (
        InMemoryBackfillStore()
        if dry_run and not os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        else FirestoreBackfillStore()
    )

    summary: dict[str, Any] = {}
    if args.task in ("all", "bundles"):
        summary["bundles"] = backfill_bundles_resource_types(resolved_store, dry_run=dry_run)
    if args.task in ("all", "teen-bases") and args.teen_bases_csv:
        csv_text = args.teen_bases_csv.read_text(encoding="utf-8")
        summary["teen_bases"] = import_teen_bases_csv(resolved_store, csv_text, dry_run=dry_run)
    if args.task in ("all", "summaries"):
        summary["summaries"] = rebuild_meta_summaries(resolved_store, dry_run=dry_run)
    print(f"backfill_v2 dry_run={dry_run} summary={summary}")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
