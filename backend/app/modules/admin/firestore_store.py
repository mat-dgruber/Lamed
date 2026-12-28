"""Implementação Firestore de AdminContentStore para o painel administrativo."""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Sequence
from datetime import UTC, datetime
from typing import Any, TypeVar, cast

from app.core.auth import ProblemHTTPException
from app.core.firestore_client import get_firestore_client
from app.core.vertical import DEFAULT_VERTICAL, VALID_VERTICALS, Vertical
from app.modules.admin.repositories import compute_vertical_home_meta
from app.modules.articles.schemas import ArticleRecord
from app.modules.bundles.schemas import BundleRecord
from app.modules.home.schemas import HomeStats, HomeSummaryMeta
from app.modules.teen_bases.repository import compute_abracos_kpis
from app.modules.teen_bases.schemas import AbracosKpis, HugRequestRecord, TeenBasePublic
from app.modules.videos.schemas import VideoItem

_T = TypeVar("_T")


def _dt_key(dt: datetime | None) -> float:
    if dt is None:
        return 0.0
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
    return aware.timestamp()


def _serialize_doc(model: Any) -> dict[str, Any]:
    return cast(dict[str, Any], model.model_dump(mode="python"))


class FirestoreAdminContentStore:
    """Persistência Firestore para artigos, bundles, vídeos, bases teen e meta/*."""

    def __init__(self, client_factory: Callable[[], Any] = get_firestore_client) -> None:
        self._client_factory = client_factory

    def _db(self) -> Any:
        try:
            return self._client_factory()
        except Exception as exc:
            raise ProblemHTTPException(
                status_code=503,
                title="Service Unavailable",
                detail="Firestore indisponível no momento.",
                type_uri="https://lamed148.com.br/problems/firestore-unavailable",
                instance="/admin",
            ) from exc

    async def _call(self, fn: Callable[..., _T], *args: Any) -> _T:
        try:
            return await asyncio.to_thread(fn, *args)
        except ProblemHTTPException:
            raise
        except Exception as exc:
            raise ProblemHTTPException(
                status_code=503,
                title="Service Unavailable",
                detail="Falha ao consultar o Firestore.",
                type_uri="https://lamed148.com.br/problems/firestore-unavailable",
                instance="/admin",
            ) from exc

    # ── Articles ──────────────────────────────────────────────────────────

    def _list_collection_sync(self, collection_name: str, model_cls: type[_T]) -> list[_T]:
        snaps = self._db().collection(collection_name).stream()
        items: list[_T] = []
        for snap in snaps:
            data = snap.to_dict() or {}
            data.setdefault("id", snap.id)
            items.append(model_cls.model_validate(data))  # type: ignore[attr-defined]
        return items

    def _get_doc_sync(self, collection_name: str, doc_id: str, model_cls: type[_T]) -> _T | None:
        snap = self._db().collection(collection_name).document(doc_id).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        data.setdefault("id", snap.id)
        return cast(_T, model_cls.model_validate(data))  # type: ignore[attr-defined]

    def _save_doc_sync(self, collection_name: str, doc_id: str, record: Any) -> Any:
        self._db().collection(collection_name).document(doc_id).set(_serialize_doc(record))
        return record

    def _delete_doc_sync(self, collection_name: str, doc_id: str) -> bool:
        ref = self._db().collection(collection_name).document(doc_id)
        if not ref.get().exists:
            return False
        ref.delete()
        return True

    async def create_article(self, record: ArticleRecord) -> ArticleRecord:
        return await self._call(self._save_doc_sync, "articles", record.id, record)

    async def get_article(self, article_id: str) -> ArticleRecord | None:
        return await self._call(self._get_doc_sync, "articles", article_id, ArticleRecord)

    async def save_article(self, record: ArticleRecord) -> ArticleRecord:
        return await self._call(self._save_doc_sync, "articles", record.id, record)

    async def delete_article(self, article_id: str) -> bool:
        return await self._call(self._delete_doc_sync, "articles", article_id)

    async def list_articles(self) -> list[ArticleRecord]:
        return await self._call(self._list_collection_sync, "articles", ArticleRecord)

    # ── Bundles ───────────────────────────────────────────────────────────

    async def create_bundle(self, record: BundleRecord) -> BundleRecord:
        return await self._call(self._save_doc_sync, "bundles", record.id, record)

    async def get_bundle(self, bundle_id: str) -> BundleRecord | None:
        return await self._call(self._get_doc_sync, "bundles", bundle_id, BundleRecord)

    async def save_bundle(self, record: BundleRecord) -> BundleRecord:
        return await self._call(self._save_doc_sync, "bundles", record.id, record)

    async def delete_bundle(self, bundle_id: str) -> bool:
        return await self._call(self._delete_doc_sync, "bundles", bundle_id)

    async def list_bundles(self) -> list[BundleRecord]:
        return await self._call(self._list_collection_sync, "bundles", BundleRecord)

    # ── Videos ────────────────────────────────────────────────────────────

    def _upsert_videos_sync(self, chunk: Sequence[VideoItem]) -> int:
        if not chunk:
            return 0
        db = self._db()
        batch = db.batch()
        for video in chunk:
            batch.set(db.collection("videos").document(video.id), _serialize_doc(video))
        batch.commit()
        return len(chunk)

    async def upsert_videos_chunk(self, chunk: Sequence[VideoItem]) -> int:
        return await self._call(self._upsert_videos_sync, chunk)

    async def get_video(self, video_id: str) -> VideoItem | None:
        return await self._call(self._get_doc_sync, "videos", video_id, VideoItem)

    async def save_video(self, video: VideoItem) -> VideoItem:
        return await self._call(self._save_doc_sync, "videos", video.id, video)

    async def list_videos(self) -> list[VideoItem]:
        return await self._call(self._list_collection_sync, "videos", VideoItem)

    # ── Teen Bases & Hug Requests ─────────────────────────────────────────

    async def get_teen_base(self, base_id: str) -> TeenBasePublic | None:
        return await self._call(self._get_doc_sync, "teen_bases", base_id, TeenBasePublic)

    def _save_teen_base_sync(
        self, base: TeenBasePublic, first_hug_at: datetime | None
    ) -> TeenBasePublic:
        payload = _serialize_doc(base)
        if first_hug_at is not None:
            payload["first_hug_at"] = first_hug_at
        self._db().collection("teen_bases").document(base.id).set(payload, merge=True)
        return base

    async def save_teen_base(
        self,
        base: TeenBasePublic,
        *,
        first_hug_at: datetime | None = None,
    ) -> TeenBasePublic:
        return await self._call(self._save_teen_base_sync, base, first_hug_at)

    def _get_first_hug_at_sync(self, base_id: str) -> datetime | None:
        snap = self._db().collection("teen_bases").document(base_id).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        val = data.get("first_hug_at")
        return val if isinstance(val, datetime) else None

    async def get_first_hug_at(self, base_id: str) -> datetime | None:
        return await self._call(self._get_first_hug_at_sync, base_id)

    def _upsert_teen_bases_sync(self, chunk: Sequence[TeenBasePublic]) -> tuple[int, int]:
        db = self._db()
        created = 0
        updated = 0
        batch = db.batch()
        for base in chunk:
            ref = db.collection("teen_bases").document(base.id)
            if ref.get().exists:
                updated += 1
            else:
                created += 1
            batch.set(ref, _serialize_doc(base), merge=True)
        if chunk:
            batch.commit()
        return created, updated

    async def upsert_teen_bases_chunk(self, chunk: Sequence[TeenBasePublic]) -> tuple[int, int]:
        return await self._call(self._upsert_teen_bases_sync, chunk)

    async def list_teen_bases(self) -> list[TeenBasePublic]:
        return await self._call(self._list_collection_sync, "teen_bases", TeenBasePublic)

    def _list_hug_requests_sync(self, status_filter: str | None) -> list[HugRequestRecord]:
        query: Any = self._db().collection("hug_requests")
        if status_filter:
            snaps = query.where("status", "==", status_filter).stream()
        else:
            snaps = query.stream()
        items = [HugRequestRecord.model_validate(snap.to_dict() or {}) for snap in snaps]
        items.sort(key=lambda r: _dt_key(r.created_at), reverse=True)
        return items

    async def list_hug_requests(self, status_filter: str | None = None) -> list[HugRequestRecord]:
        return await self._call(self._list_hug_requests_sync, status_filter)

    async def get_hug_request(self, request_id: str) -> HugRequestRecord | None:
        return await self._call(self._get_doc_sync, "hug_requests", request_id, HugRequestRecord)

    async def save_hug_request(self, record: HugRequestRecord) -> HugRequestRecord:
        return await self._call(self._save_doc_sync, "hug_requests", record.id, record)

    # ── Meta Summaries & System Timestamps ────────────────────────────────

    def _recalc_abracos_sync(self, now: datetime) -> AbracosKpis:
        bases = self._list_collection_sync("teen_bases", TeenBasePublic)
        kpis = compute_abracos_kpis(bases, updated_at=now)
        self._db().collection("meta").document("abracos_kpis").set(_serialize_doc(kpis))
        return kpis

    async def recalculate_abracos_kpis(self, now: datetime) -> AbracosKpis:
        return await self._call(self._recalc_abracos_sync, now)

    def _recalc_all_meta_sync(
        self, now: datetime
    ) -> tuple[HomeSummaryMeta, HomeStats, AbracosKpis]:
        articles = self._list_collection_sync("articles", ArticleRecord)
        bundles = self._list_collection_sync("bundles", BundleRecord)
        videos = self._list_collection_sync("videos", VideoItem)
        bases = self._list_collection_sync("teen_bases", TeenBasePublic)

        db = self._db()
        meta_coll = db.collection("meta")
        batch = db.batch()
        summaries_by_vertical: dict[Vertical, HomeSummaryMeta] = {}
        stats_by_vertical: dict[Vertical, HomeStats] = {}
        for vertical in VALID_VERTICALS:
            summary, stats = compute_vertical_home_meta(
                articles, bundles, videos, vertical=vertical, now=now
            )
            summaries_by_vertical[vertical] = summary
            stats_by_vertical[vertical] = stats
            batch.set(meta_coll.document(f"home_summary_{vertical}"), _serialize_doc(summary))
            batch.set(meta_coll.document(f"stats_{vertical}"), _serialize_doc(stats))

        home_summary = summaries_by_vertical[DEFAULT_VERTICAL]
        home_stats = stats_by_vertical[DEFAULT_VERTICAL]
        abracos_kpis = compute_abracos_kpis(bases, updated_at=now)

        batch.set(meta_coll.document("home_summary"), _serialize_doc(home_summary))
        batch.set(meta_coll.document("stats"), _serialize_doc(home_stats))
        batch.set(meta_coll.document("abracos_kpis"), _serialize_doc(abracos_kpis))
        batch.set(
            meta_coll.document("system_status"),
            {"last_cache_rebuild_at": now},
            merge=True,
        )
        batch.commit()
        return home_summary, home_stats, abracos_kpis

    async def recalculate_all_meta(
        self,
        now: datetime,
    ) -> tuple[HomeSummaryMeta, HomeStats, AbracosKpis]:
        return await self._call(self._recalc_all_meta_sync, now)

    def _mark_youtube_sync_sync(self, synced_at: datetime) -> None:
        self._db().collection("meta").document("system_status").set(
            {"last_youtube_sync_at": synced_at},
            merge=True,
        )

    async def mark_youtube_sync(self, synced_at: datetime) -> None:
        await self._call(self._mark_youtube_sync_sync, synced_at)

    def _get_system_timestamps_sync(self) -> tuple[datetime | None, datetime | None]:
        snap = self._db().collection("meta").document("system_status").get()
        if not snap.exists:
            return None, None
        data = snap.to_dict() or {}
        yt = data.get("last_youtube_sync_at")
        rebuild = data.get("last_cache_rebuild_at")
        return (
            yt if isinstance(yt, datetime) else None,
            rebuild if isinstance(rebuild, datetime) else None,
        )

    async def get_system_timestamps(self) -> tuple[datetime | None, datetime | None]:
        return await self._call(self._get_system_timestamps_sync)
