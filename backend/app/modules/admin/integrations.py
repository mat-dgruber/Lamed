"""Adaptadores reais (Firebase/Google) dos contratos injetáveis do painel /admin.

Imports pesados são lazy e os clientes aceitam injeção para teste sem rede.
Em dev/pytest o router segue usando as implementações in-memory.
"""

import asyncio
import logging
import random
import re
from collections.abc import Callable, Sequence
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote
from uuid import uuid4

import httpx

from app.core.auth import VALID_ADMIN_ROLES, AdminRole
from app.core.vertical import DEFAULT_VERTICAL, Vertical
from app.modules.admin.repositories import (
    AnalyticsUnavailableError,
    DriveError,
    DriveExportTooLargeError,
    DriveFileMeta,
    RoleTargetNotFoundError,
    YouTubeSyncError,
)
from app.modules.admin.schemas import (
    AnalyticsOverviewResponse,
    AnalyticsRealtimeResponse,
    AnalyticsTopContentResponse,
    AnalyticsTrafficSourcesResponse,
    AuditLogEntry,
    StorageFileInfo,
)
from app.modules.videos.schemas import VideoItem

_RETRY_STATUS = frozenset({429, 500, 502, 503, 504})
_LESSON_IN_TEXT = re.compile(r"\d{4}-Q[1-4]-L\d{2}")


def _firebase_app() -> Any:
    from app.core.firestore_client import get_firebase_app

    return get_firebase_app()


# ── Storage ───────────────────────────────────────────────────────────────


class FirebaseStorageClient:
    """StorageClient real sobre o bucket do Firebase Storage (Admin SDK)."""

    def __init__(self, bucket_name: str, bucket_factory: Callable[[], Any] | None = None) -> None:
        self._name = bucket_name
        self._bucket_factory = bucket_factory

    def _bucket(self) -> Any:
        if self._bucket_factory is not None:
            return self._bucket_factory()
        from firebase_admin import storage

        return storage.bucket(self._name, app=_firebase_app())

    def public_url(self, path: str) -> str:
        # URL do Firebase obedece storage.rules (leitura pública só em covers/bundles-zips/about).
        base = f"https://firebasestorage.googleapis.com/v0/b/{self._name}/o"
        return f"{base}/{quote(path, safe='')}?alt=media"

    async def upload_bytes(self, path: str, data: bytes, content_type: str) -> str:
        token = str(uuid4())

        def _upload() -> None:
            blob = self._bucket().blob(path)
            blob.cache_control = "public, max-age=31536000, immutable"
            blob.metadata = {"firebaseStorageDownloadTokens": token}
            blob.upload_from_string(data, content_type=content_type)

        await asyncio.to_thread(_upload)
        return f"{self.public_url(path)}&token={token}"

    async def list_files(self) -> list[StorageFileInfo]:
        def _list() -> list[StorageFileInfo]:
            items: list[StorageFileInfo] = []
            for blob in self._bucket().list_blobs():
                if blob.name.endswith("/"):
                    continue
                folder = blob.name.split("/", 1)[0] + "/" if "/" in blob.name else "root/"
                items.append(
                    StorageFileInfo(
                        path=blob.name,
                        folder=folder,
                        size_bytes=int(blob.size or 0),
                        content_type=blob.content_type or "application/octet-stream",
                        updated_at=blob.updated,
                    )
                )
            return items

        return await asyncio.to_thread(_list)

    async def delete_files(self, paths: Any) -> list[str]:
        def _delete() -> list[str]:
            from google.api_core.exceptions import NotFound

            bucket = self._bucket()
            deleted: list[str] = []
            for path in paths:
                try:
                    bucket.blob(path).delete()
                except NotFound:
                    continue
                deleted.append(path)
            return deleted

        return await asyncio.to_thread(_delete)


# ── Firebase Auth (RBAC por custom claims) ────────────────────────────────


class FirebaseRoleManager:
    """RoleManager real via Firebase Auth custom claims."""

    def __init__(self, auth_module: Any | None = None) -> None:
        self._auth_module = auth_module

    def _auth(self) -> Any:
        if self._auth_module is not None:
            return self._auth_module
        from firebase_admin import auth

        _firebase_app()
        return auth

    async def get_custom_claims(self, uid: str) -> dict[str, Any]:
        user = await asyncio.to_thread(self._auth().get_user, uid)
        return dict(user.custom_claims or {})

    async def set_role(self, uid: str, role: AdminRole | None) -> dict[str, Any]:
        auth = self._auth()

        def _set() -> dict[str, Any]:
            claims = dict(auth.get_user(uid).custom_claims or {})
            if role is None:
                claims.pop("role", None)
            else:
                claims["role"] = role
            auth.set_custom_user_claims(uid, claims or None)
            # Revoga refresh tokens para a mudança de papel valer na próxima verificação.
            auth.revoke_refresh_tokens(uid)
            return claims

        return await asyncio.to_thread(_set)

    async def resolve_uid(self, target: str) -> str:
        auth = self._auth()
        cleaned = target.strip()

        def _resolve() -> str:
            try:
                user = auth.get_user_by_email(cleaned) if "@" in cleaned else auth.get_user(cleaned)
            except auth.UserNotFoundError as exc:
                raise RoleTargetNotFoundError(cleaned) from exc
            return str(user.uid)

        return await asyncio.to_thread(_resolve)

    async def list_roles(self) -> list[dict[str, Any]]:
        auth = self._auth()

        def _list() -> list[dict[str, Any]]:
            items: list[dict[str, Any]] = []
            for user in auth.list_users().iterate_all():
                role = (user.custom_claims or {}).get("role")
                if role in VALID_ADMIN_ROLES:
                    items.append({"uid": user.uid, "role": role, "email": user.email})
            return items

        return await asyncio.to_thread(_list)


# ── Audit log (Firestore) ─────────────────────────────────────────────────


class FirestoreAuditLogRepository:
    """audit_logs persistidos no Firestore (sem PII; metadados já higienizados)."""

    # ponytail: lê as últimas 1000 entradas e filtra em memória; índice composto se crescer.
    _WINDOW = 1000

    def __init__(self, client_factory: Callable[[], Any] | None = None) -> None:
        self._client_factory = client_factory

    def _db(self) -> Any:
        if self._client_factory is not None:
            return self._client_factory()
        from app.core.firestore_client import get_firestore_client

        return get_firestore_client()

    async def append(self, entry: AuditLogEntry) -> AuditLogEntry:
        def _put() -> None:
            self._db().collection("audit_logs").document(entry.id).set(
                entry.model_dump(mode="python")
            )

        await asyncio.to_thread(_put)
        return entry

    async def list_logs(
        self,
        *,
        action: str | None = None,
        resource_type: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[AuditLogEntry], int]:
        def _fetch() -> list[AuditLogEntry]:
            from google.cloud.firestore_v1 import Query

            query = (
                self._db()
                .collection("audit_logs")
                .order_by("timestamp", direction=Query.DESCENDING)
                .limit(self._WINDOW)
            )
            return [AuditLogEntry.model_validate(snap.to_dict()) for snap in query.stream()]

        items = await asyncio.to_thread(_fetch)
        if action:
            items = [i for i in items if i.action == action]
        if resource_type:
            items = [i for i in items if i.resource_type == resource_type]
        return items[offset : offset + limit], len(items)


# ── Google Drive (REST + ADC) ─────────────────────────────────────────────

_DRIVE_API = "https://www.googleapis.com/drive/v3"
_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly"


async def _get_with_retry(
    client: httpx.AsyncClient, url: str, *, params: dict[str, Any], headers: dict[str, str]
) -> httpx.Response:
    """GET com retry apenas para falhas transitórias (backoff exponencial + full jitter)."""
    for attempt in range(3):
        try:
            resp = await client.get(url, params=params, headers=headers)
        except httpx.TransportError:
            if attempt == 2:
                raise
        else:
            if resp.status_code not in _RETRY_STATUS or attempt == 2:
                return resp
        await asyncio.sleep(random.uniform(0, min(8.0, 0.5 * 2**attempt)))  # noqa: S311
    raise AssertionError("unreachable")  # pragma: no cover


def _drive_error(resp: httpx.Response, message: str) -> DriveError:
    """Extrai o motivo do Google (ex.: ACCESS_TOKEN_SCOPE_INSUFFICIENT) sem vazar o corpo."""
    reason = ""
    try:
        err = resp.json().get("error", {})
        details = [d.get("reason", "") for d in err.get("details", []) if isinstance(d, dict)]
        reasons = [e.get("reason", "") for e in err.get("errors", []) if isinstance(e, dict)]
        reason = next((r for r in [*details, *reasons] if r), "")
    except ValueError:
        pass
    return DriveError(resp.status_code, message, reason)


class GoogleDriveClient:
    """DriveClient somente-leitura. A pasta deve estar compartilhada com a service account."""

    def __init__(
        self,
        *,
        token_provider: Callable[[], str] | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._token_provider = token_provider
        self._transport = transport
        self._creds: Any = None

    def _token(self) -> str:
        if self._token_provider is not None:
            return self._token_provider()
        import google.auth
        from google.auth.transport.requests import Request

        if self._creds is None:
            self._creds, _ = google.auth.default(scopes=[_DRIVE_SCOPE])
        if not self._creds.valid:
            self._creds.refresh(Request())
        return str(self._creds.token)

    async def _get(self, path: str, params: dict[str, Any]) -> httpx.Response:
        token = await asyncio.to_thread(self._token)
        timeout = httpx.Timeout(30.0, read=120.0)
        async with httpx.AsyncClient(timeout=timeout, transport=self._transport) as client:
            try:
                return await _get_with_retry(
                    client,
                    f"{_DRIVE_API}/{path}",
                    params=params,
                    headers={"Authorization": f"Bearer {token}"},
                )
            except httpx.TransportError as exc:
                raise DriveError(502, "Drive inacessível.") from exc

    async def list_folder_files(self, folder_id: str) -> list[DriveFileMeta]:
        items: list[DriveFileMeta] = []
        page_token: str | None = None
        for _ in range(20):
            params: dict[str, Any] = {
                "q": f"'{folder_id}' in parents and trashed=false",
                "fields": "nextPageToken,files(id,name,mimeType,size,webViewLink)",
                "pageSize": 200,
                "supportsAllDrives": "true",
                "includeItemsFromAllDrives": "true",
            }
            if page_token:
                params["pageToken"] = page_token
            resp = await self._get("files", params)
            if resp.status_code != 200:
                raise _drive_error(resp, "Falha ao listar a pasta do Drive.")
            body = resp.json()
            for f in body.get("files", []):
                items.append(
                    DriveFileMeta(
                        file_id=f["id"],
                        name=f.get("name", ""),
                        mime_type=f.get("mimeType", ""),
                        size_bytes=int(f.get("size") or 0),
                        web_view_link=f.get("webViewLink"),
                    )
                )
            page_token = body.get("nextPageToken")
            if not page_token:
                break
        return items

    async def download_file(self, file_id: str) -> bytes:
        resp = await self._get(
            f"files/{quote(file_id, safe='')}", {"alt": "media", "supportsAllDrives": "true"}
        )
        if resp.status_code != 200:
            raise _drive_error(resp, "Falha ao baixar arquivo do Drive.")
        return resp.content

    async def export_file(self, file_id: str, mime_type: str) -> bytes:
        resp = await self._get(f"files/{quote(file_id, safe='')}/export", {"mimeType": mime_type})
        if resp.status_code == 403 and "exportSizeLimitExceeded" in resp.text:
            raise DriveExportTooLargeError("Google Slides export exceeds 10 MB limit")
        if resp.status_code != 200:
            raise _drive_error(resp, "Falha ao exportar arquivo do Drive.")
        return resp.content


# ── YouTube Data API v3 ───────────────────────────────────────────────────

_YT_API = "https://www.googleapis.com/youtube/v3"
_DURATION = re.compile(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?")
_SHORT_MAX_SECONDS = 180
_MAX_PAGES = 40  # 2000 vídeos


def _duration_seconds(iso: str) -> int:
    m = _DURATION.fullmatch(iso or "")
    if not m:
        return 0
    h, mi, s = (int(g or 0) for g in m.groups())
    return h * 3600 + mi * 60 + s


def _quarter_key(dt: datetime) -> str:
    return f"{dt.year}-Q{(dt.month - 1) // 3 + 1}"


logger = logging.getLogger(__name__)


class YouTubeApiSyncClient:
    """Sincroniza vídeos/Shorts do canal via YouTube Data API v3 (chave de API)."""

    def __init__(
        self,
        *,
        api_key: str,
        channel: str,
        vertical: Vertical = DEFAULT_VERTICAL,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._key = api_key
        self._channel = channel
        self._vertical: Vertical = vertical
        self._transport = transport

    @property
    def channel(self) -> str:
        """Identificador do canal YouTube configurado."""
        return self._channel

    @property
    def vertical(self) -> Vertical:
        """Vertical associada aos vídeos retornados por este canal."""
        return self._vertical

    async def _get(self, client: httpx.AsyncClient, path: str, **params: Any) -> dict[str, Any]:
        resp = await _get_with_retry(
            client, f"{_YT_API}/{path}", params={**params, "key": self._key}, headers={}
        )
        if resp.status_code != 200:
            raise YouTubeSyncError(f"YouTube API respondeu {resp.status_code}.")
        data: dict[str, Any] = resp.json()
        return data

    async def _pages(
        self, client: httpx.AsyncClient, path: str, *, limit: int, **params: Any
    ) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        token: str | None = None
        for _ in range(limit):
            extra = {"pageToken": token} if token else {}
            body = await self._get(client, path, maxResults=50, **params, **extra)
            items.extend(body.get("items", []))
            token = body.get("nextPageToken")
            if not token:
                break
        return items

    async def fetch_videos(self, *, historical: bool) -> list[VideoItem]:
        if not self._key:
            raise YouTubeSyncError("YOUTUBE_API_KEY não configurada.", configured=False)
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(30.0), transport=self._transport
        ) as client:
            selector = (
                {"forHandle": self._channel}
                if self._channel.startswith("@")
                else {"id": self._channel}
            )
            chan = await self._get(client, "channels", part="contentDetails", **selector)
            if not chan.get("items"):
                raise YouTubeSyncError("Canal do YouTube não encontrado.")
            uploads = chan["items"][0]["contentDetails"]["relatedPlaylists"]["uploads"]

            entries = await self._pages(
                client,
                "playlistItems",
                limit=_MAX_PAGES if historical else 1,
                part="contentDetails",
                playlistId=uploads,
            )
            ids = [e["contentDetails"]["videoId"] for e in entries]

            playlist_of: dict[str, str] = {}
            if historical:
                playlists = await self._pages(
                    client, "playlists", limit=5, part="snippet", channelId=chan["items"][0]["id"]
                )
                for pl in playlists:
                    for e in await self._pages(
                        client,
                        "playlistItems",
                        limit=_MAX_PAGES,
                        part="contentDetails",
                        playlistId=pl["id"],
                    ):
                        playlist_of.setdefault(
                            e["contentDetails"]["videoId"], pl["snippet"]["title"]
                        )

            videos: list[VideoItem] = []
            for start in range(0, len(ids), 50):
                batch = ids[start : start + 50]
                body = await self._get(
                    client, "videos", part="snippet,contentDetails", id=",".join(batch)
                )
                for v in body.get("items", []):
                    published = datetime.fromisoformat(
                        v["snippet"]["publishedAt"].replace("Z", "+00:00")
                    )
                    title = v["snippet"]["title"]
                    playlist = playlist_of.get(v["id"])
                    found = _LESSON_IN_TEXT.search(f"{title} {playlist or ''}")
                    videos.append(
                        VideoItem(
                            id=v["id"],
                            title=title,
                            is_short=_duration_seconds(v["contentDetails"]["duration"])
                            <= _SHORT_MAX_SECONDS,
                            published_at=published.astimezone(UTC),
                            quarter_key=_quarter_key(published),
                            playlist_title=playlist,
                            lesson_key=found.group(0) if found else None,
                            description=(v["snippet"].get("description") or "")[:5000],
                            vertical=self._vertical,
                        )
                    )
            return videos


class MultiChannelYouTubeSyncClient:
    """Agrega múltiplos canais do YouTube (ex.: Adolescentes e Exploradores)."""

    def __init__(self, clients: Sequence[YouTubeApiSyncClient]) -> None:
        self._clients = list(clients)

    async def fetch_videos(self, *, historical: bool) -> list[VideoItem]:
        if not self._clients:
            return []
        merged: list[VideoItem] = []
        seen_ids: set[str] = set()
        errors: list[YouTubeSyncError] = []
        for client in self._clients:
            try:
                items = await client.fetch_videos(historical=historical)
            except YouTubeSyncError as exc:
                if not exc.configured:
                    raise
                logger.warning(
                    "Falha ao sincronizar canal %s (%s): %s",
                    client.channel,
                    client.vertical,
                    exc,
                )
                errors.append(exc)
                continue
            for item in items:
                if item.id in seen_ids:
                    continue
                seen_ids.add(item.id)
                merged.append(item)
        if errors and not merged and len(errors) == len(self._clients):
            raise errors[0]
        return merged


# ── GA4 ───────────────────────────────────────────────────────────────────

_GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly"
_GA4_DATA_API = "https://analyticsdata.googleapis.com/v1beta"
_GA4_PUBLIC_ONLY_FILTER: dict[str, Any] = {
    "notExpression": {
        "orGroup": {
            "expressions": [
                {
                    "filter": {
                        "fieldName": "pagePath",
                        "stringFilter": {"matchType": "BEGINS_WITH", "value": "/admin"},
                    }
                },
                {
                    "filter": {
                        "fieldName": "pagePath",
                        "stringFilter": {"matchType": "BEGINS_WITH", "value": "/exploradores"},
                    }
                },
            ]
        }
    }
}


class UnavailableAnalyticsProvider:
    """GA4 ainda não integrado: o painel opera em modo degradado, sem números inventados."""

    async def _fail(self) -> Any:
        raise AnalyticsUnavailableError("GA4 não integrado")

    async def get_overview(self) -> AnalyticsOverviewResponse:
        return await self._fail()  # type: ignore[no-any-return]

    async def get_realtime(self) -> AnalyticsRealtimeResponse:
        return await self._fail()  # type: ignore[no-any-return]

    async def get_top_content(self) -> AnalyticsTopContentResponse:
        return await self._fail()  # type: ignore[no-any-return]

    async def get_traffic_sources(self) -> AnalyticsTrafficSourcesResponse:
        return await self._fail()  # type: ignore[no-any-return]


class Ga4AnalyticsProvider:
    """Cliente leve para Google Analytics Data API v1beta (somente leitura)."""

    def __init__(
        self,
        property_id: str,
        *,
        token_provider: Callable[[], str] | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._property_id = property_id.strip()
        self._token_provider = token_provider
        self._transport = transport
        self._creds: Any = None

    def _token(self) -> str:
        if self._token_provider is not None:
            return self._token_provider()
        import google.auth
        from google.auth.transport.requests import Request

        if self._creds is None:
            self._creds, _ = google.auth.default(scopes=[_GA4_SCOPE])
        if not self._creds.valid:
            self._creds.refresh(Request())
        return str(self._creds.token)

    async def _run_report(self, endpoint: str, body: dict[str, Any]) -> dict[str, Any]:
        if not self._property_id:
            raise AnalyticsUnavailableError("GA4_PROPERTY_ID não configurado")
        try:
            token = await asyncio.to_thread(self._token)
        except Exception as exc:
            raise AnalyticsUnavailableError("Credenciais GA4 indisponíveis") from exc

        url = f"{_GA4_DATA_API}/properties/{self._property_id}:{endpoint}"
        timeout = httpx.Timeout(10.0, read=20.0)
        async with httpx.AsyncClient(timeout=timeout, transport=self._transport) as client:
            try:
                resp = await client.post(
                    url,
                    json=body,
                    headers={"Authorization": f"Bearer {token}"},
                )
            except httpx.TransportError as exc:
                raise AnalyticsUnavailableError("GA4 Data API inacessível") from exc

        if resp.status_code >= 400:
            raise AnalyticsUnavailableError(f"GA4 Data API retornou {resp.status_code}")

        try:
            data = resp.json()
        except ValueError as exc:
            raise AnalyticsUnavailableError("Resposta inválida do GA4") from exc
        if not isinstance(data, dict):
            raise AnalyticsUnavailableError("Resposta inválida do GA4")
        return data

    @staticmethod
    def _metric_int(row: dict[str, Any], index: int) -> int:
        values = row.get("metricValues") or []
        if index >= len(values):
            return 0
        try:
            return int(float(values[index].get("value", 0)))
        except (TypeError, ValueError):
            return 0

    @staticmethod
    def _dim_str(row: dict[str, Any], index: int, default: str = "") -> str:
        values = row.get("dimensionValues") or []
        if index >= len(values):
            return default
        return str(values[index].get("value") or default)

    async def get_overview(self) -> AnalyticsOverviewResponse:
        data = await self._run_report(
            "runReport",
            {
                "dateRanges": [{"startDate": "30daysAgo", "endDate": "today"}],
                "metrics": [{"name": "activeUsers"}, {"name": "screenPageViews"}],
                "dimensionFilter": _GA4_PUBLIC_ONLY_FILTER,
            },
        )
        rows = data.get("rows") or []
        first = rows[0] if rows else {}
        return AnalyticsOverviewResponse(
            visitors_30d=self._metric_int(first, 0),
            pageviews_30d=self._metric_int(first, 1),
            degraded=False,
            source="ga4",
        )

    async def get_realtime(self) -> AnalyticsRealtimeResponse:
        data = await self._run_report(
            "runRealtimeReport",
            {"metrics": [{"name": "activeUsers"}]},
        )
        rows = data.get("rows") or []
        first = rows[0] if rows else {}
        return AnalyticsRealtimeResponse(
            active_users=self._metric_int(first, 0),
            degraded=False,
            source="ga4",
        )

    async def get_top_content(self) -> AnalyticsTopContentResponse:
        from app.modules.admin.schemas import TopContentItem

        data = await self._run_report(
            "runReport",
            {
                "dateRanges": [{"startDate": "30daysAgo", "endDate": "today"}],
                "dimensions": [{"name": "pagePath"}, {"name": "pageTitle"}],
                "metrics": [{"name": "screenPageViews"}],
                "orderBys": [{"metric": {"metricName": "screenPageViews"}, "desc": True}],
                "dimensionFilter": _GA4_PUBLIC_ONLY_FILTER,
                "limit": 5,
            },
        )
        items = [
            TopContentItem(
                path=self._dim_str(row, 0, "/"),
                title=self._dim_str(row, 1, self._dim_str(row, 0, "/")),
                views=self._metric_int(row, 0),
            )
            for row in (data.get("rows") or [])
        ]
        return AnalyticsTopContentResponse(items=items, degraded=False, source="ga4")

    async def get_traffic_sources(self) -> AnalyticsTrafficSourcesResponse:
        from app.modules.admin.schemas import TrafficSourceItem

        data = await self._run_report(
            "runReport",
            {
                "dateRanges": [{"startDate": "30daysAgo", "endDate": "today"}],
                "dimensions": [{"name": "sessionSource"}, {"name": "sessionMedium"}],
                "metrics": [{"name": "sessions"}],
                "orderBys": [{"metric": {"metricName": "sessions"}, "desc": True}],
                "dimensionFilter": _GA4_PUBLIC_ONLY_FILTER,
                "limit": 6,
            },
        )
        items = [
            TrafficSourceItem(
                source=self._dim_str(row, 0, "(direct)"),
                medium=self._dim_str(row, 1, "(none)"),
                sessions=self._metric_int(row, 0),
            )
            for row in (data.get("rows") or [])
        ]
        return AnalyticsTrafficSourcesResponse(items=items, degraded=False, source="ga4")
