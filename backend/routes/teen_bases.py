import hashlib
import hmac
import logging
import math
import os
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException, Request, Response, status
from google.cloud import firestore

from config import db
from models import HugRequestCreate, TeenBase, TeenBaseSummary
from services.teen_bases_service import VALID_UFS

router = APIRouter()
TEEN_BASES_COLLECTION = "teen_bases"
HUG_REQUESTS_COLLECTION = "hug_requests"
REQUEST_LIMITS_COLLECTION = "public_request_limits"
REQUEST_LIMIT = 5
REQUEST_WINDOW = timedelta(hours=1)
logger = logging.getLogger(__name__)


def _client_ip(request: Request) -> str:
    # No Cloud Run (K_SERVICE) o Google adiciona o IP real como ÚLTIMO item de
    # X-Forwarded-For; itens anteriores podem ser forjados pelo cliente.
    # Fora dele o header é ignorado (anti-spoof).
    if os.getenv("K_SERVICE"):
        last = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
        if last:
            return last
    return request.client.host if request.client else "unknown"


def _quota_id(client_ip: str) -> str:
    # HMAC (não SHA puro): IPv4 tem poucas possibilidades e SHA puro seria reversível.
    secret = os.getenv("QUOTA_HASH_SECRET", "").encode()
    return hmac.new(secret, client_ip.encode(), hashlib.sha256).hexdigest()


@firestore.transactional
def _create_request_with_quota(
    transaction, quota_ref, request_ref, doc_data, now: datetime
) -> tuple[bool, datetime]:
    snapshot = quota_ref.get(transaction=transaction)
    data = snapshot.to_dict() if snapshot.exists else {}
    window_started_at = data.get("window_started_at")
    if window_started_at and now - window_started_at < REQUEST_WINDOW:
        count = data.get("count", 0)
        if count >= REQUEST_LIMIT:
            return False, window_started_at
    else:
        window_started_at = now
        count = 0

    transaction.set(
        quota_ref,
        {
            "window_started_at": window_started_at,
            "count": count + 1,
            "expires_at": window_started_at + 2 * REQUEST_WINDOW,  # TTL policy no Firestore
        },
    )
    transaction.create(request_ref, doc_data)
    return True, window_started_at


@router.get("/summary", response_model=TeenBaseSummary)
def get_summary(response: Response):
    response.headers["Cache-Control"] = "public, max-age=300"
    try:
        docs = db.collection(TEEN_BASES_COLLECTION).where("active", "==", True).stream()
        uf_counts = {uf: 0 for uf in VALID_UFS}
        total_hugs = 0
        bases = []

        for doc in docs:
            d = doc.to_dict()
            uf = d.get("uf", "")
            hugs = d.get("hugs_count", 0)
            if uf in uf_counts:
                uf_counts[uf] += 1
            total_hugs += hugs
            bases.append(TeenBase(
                normalized_key=doc.id,
                name=d.get("name", ""),
                city=d.get("city", ""),
                uf=uf,
                hugs_count=hugs,
                church=d.get("church"),
                active=d.get("active", True),
                first_request_at=d.get("first_request_at"),
                last_hug_at=d.get("last_hug_at")
            ))

        bases.sort(key=lambda b: b.hugs_count, reverse=True)
        top_bases = bases[:10]

        return TeenBaseSummary(
            uf_counts=uf_counts,
            total_bases=len(bases),
            total_hugs=total_hugs,
            top_bases=top_bases,
            bases=bases,
        )
    except Exception as e:  # noqa: BLE001
        logger.error("Erro ao obter summary de teen bases: %s", e)
        raise HTTPException(status_code=500, detail="Erro interno do servidor")

@router.post(
    "/requests",
    status_code=201,
    responses={
        429: {
            "description": "Limite de pedidos excedido",
            "headers": {
                "Retry-After": {
                    "description": "Segundos até a quota permitir novo pedido",
                    "schema": {"type": "integer"},
                }
            },
        },
        500: {"description": "Erro interno do servidor"},
    },
)
def create_request(payload: HugRequestCreate, request: Request):
    if payload.honeypot:
        return {"message": "Request received"}

    try:
        now = datetime.now(UTC)
        quota_id = _quota_id(_client_ip(request))
        quota_ref = db.collection(REQUEST_LIMITS_COLLECTION).document(quota_id)
        request_ref = db.collection(HUG_REQUESTS_COLLECTION).document()
        doc_data = {
            "status": "pending",
            "origin": "site",
            "base_name": payload.base_name,
            "city": payload.city,
            "uf": payload.uf,
            "church": payload.church,
            "message": payload.message,
            "author_name": payload.author_name,
            "youtube_comment_id": None,
            "youtube_video_id": None,
            "created_at": now,
            "resolved_at": None,
            "resolved_by": None
        }
        allowed, window_started_at = _create_request_with_quota(
            db.transaction(), quota_ref, request_ref, doc_data, now
        )
        if not allowed:
            retry_after = max(
                1,
                math.ceil((window_started_at + REQUEST_WINDOW - now).total_seconds()),
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Limite de pedidos excedido. Tente novamente mais tarde.",
                headers={"Retry-After": str(retry_after)},
            )
        return {"id": request_ref.id, "message": "Request created successfully"}
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001
        logger.error("Erro ao criar request de abraço: %s", e)
        raise HTTPException(status_code=500, detail="Erro interno do servidor")
