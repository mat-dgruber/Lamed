import logging
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Response
from config import db
from models import TeenBaseSummary, HugRequestCreate, TeenBase
from services.teen_bases_service import VALID_UFS

router = APIRouter()
TEEN_BASES_COLLECTION = "teen_bases"
HUG_REQUESTS_COLLECTION = "hug_requests"
logger = logging.getLogger(__name__)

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
            top_bases=top_bases
        )
    except Exception as e:
        logger.error("Erro ao obter summary de teen bases: %s", e)
        raise HTTPException(status_code=500, detail="Erro interno do servidor")

@router.post("/requests", status_code=201)
def create_request(payload: HugRequestCreate):
    if payload.honeypot:
        return {"message": "Request received"}

    try:
        now = datetime.now(timezone.utc)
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
        ref = db.collection(HUG_REQUESTS_COLLECTION).add(doc_data)
        return {"id": ref[1].id, "message": "Request created successfully"}
    except Exception as e:
        logger.error("Erro ao criar request de abraço: %s", e)
        raise HTTPException(status_code=500, detail="Erro interno do servidor")
