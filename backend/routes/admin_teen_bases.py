import logging
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from google.cloud import firestore
from google.cloud.firestore import FieldFilter

from config import db
from api.dependencies import get_admin
from services.teen_bases_service import normalize_key

router = APIRouter()
TEEN_BASES_COLLECTION = "teen_bases"
HUG_REQUESTS_COLLECTION = "hug_requests"
logger = logging.getLogger(__name__)

class CreateManualBaseRequest(BaseModel):
    base_name: str = Field(..., min_length=1)
    city: str = Field(..., min_length=1)
    uf: str = Field(..., min_length=2, max_length=2)
    church: Optional[str] = None

class PatchBaseRequest(BaseModel):
    name: Optional[str] = None
    city: Optional[str] = None
    uf: Optional[str] = None
    church: Optional[str] = None
    hugs_count: Optional[int] = None
    active: Optional[bool] = None

@router.get("/requests")
def list_requests(
    request_status: str = Query("pending", alias="status"),
    admin: dict = Depends(get_admin),
):
    try:
        docs = (
            db.collection(HUG_REQUESTS_COLLECTION)
            .where(filter=FieldFilter("status", "==", request_status))
            .stream()
        )
        res = []
        for d in docs:
            data = d.to_dict()
            data["id"] = d.id
            res.append(data)
        return res
    except Exception as e:
        logger.error("Erro ao listar requests admin: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erro interno do servidor"
        )

@firestore.transactional
def _approve_transaction(transaction, req_ref, bases_collection, admin_uid: str):
    req_snap = req_ref.get(transaction=transaction)
    if not req_snap.exists:
        return "not_found"

    req_data = req_snap.to_dict()
    if req_data.get("status") != "pending":
        return "not_pending"

    key = normalize_key(
        req_data.get("base_name", ""),
        req_data.get("city", ""),
        req_data.get("uf", ""),
    )
    base_ref = bases_collection.document(key)
    now = datetime.now(timezone.utc)
    base_snap = base_ref.get(transaction=transaction)
    if base_snap.exists:
        curr_hugs = base_snap.to_dict().get("hugs_count", 0)
        transaction.update(base_ref, {
            "hugs_count": curr_hugs + 1,
            "last_hug_at": now
        })
    else:
        transaction.set(base_ref, {
            "normalized_key": key,
            "name": req_data.get("base_name"),
            "city": req_data.get("city"),
            "uf": req_data.get("uf"),
            "hugs_count": 1,
            "church": req_data.get("church"),
            "first_request_at": now,
            "last_hug_at": now,
            "active": True
        })

    transaction.update(req_ref, {
        "status": "approved",
        "resolved_at": now,
        "resolved_by": admin_uid
    })
    return "ok"

@firestore.transactional
def _reject_transaction(transaction, req_ref, admin_uid: str):
    req_snap = req_ref.get(transaction=transaction)
    if not req_snap.exists:
        return "not_found"
    if req_snap.to_dict().get("status") != "pending":
        return "not_pending"

    transaction.update(req_ref, {
        "status": "rejected",
        "resolved_at": datetime.now(timezone.utc),
        "resolved_by": admin_uid,
    })
    return "ok"

def _raise_transition_error(result: str) -> None:
    if result == "not_found":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Request not found",
        )
    if result == "not_pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Request is not pending",
        )

@router.post("/requests/{request_id}/approve")
def approve_request(request_id: str, admin: dict = Depends(get_admin)):
    req_ref = db.collection(HUG_REQUESTS_COLLECTION).document(request_id)
    transaction = db.transaction()
    result = _approve_transaction(
        transaction,
        req_ref,
        db.collection(TEEN_BASES_COLLECTION),
        admin.get("uid", "admin"),
    )
    _raise_transition_error(result)
    return {"message": "Approved successfully"}

@router.post("/requests/{request_id}/reject")
def reject_request(request_id: str, admin: dict = Depends(get_admin)):
    req_ref = db.collection(HUG_REQUESTS_COLLECTION).document(request_id)
    result = _reject_transaction(
        db.transaction(),
        req_ref,
        admin.get("uid", "admin"),
    )
    _raise_transition_error(result)
    return {"message": "Rejected successfully"}

@router.post("", status_code=status.HTTP_201_CREATED)
def create_manual_request(body: CreateManualBaseRequest, admin: dict = Depends(get_admin)):
    now = datetime.now(timezone.utc)
    data = {
        "base_name": body.base_name,
        "city": body.city,
        "uf": body.uf.upper(),
        "church": body.church,
        "origin": "manual",
        "status": "pending",
        "created_at": now,
        "created_by": admin.get("uid")
    }
    _, doc_ref = db.collection(HUG_REQUESTS_COLLECTION).add(data)
    return {"id": doc_ref.id, "message": "Manual request created"}

@router.patch("/{normalized_key}")
def update_base(normalized_key: str, body: PatchBaseRequest, admin: dict = Depends(get_admin)):
    base_ref = db.collection(TEEN_BASES_COLLECTION).document(normalized_key)
    if not base_ref.get().exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Base not found"
        )

    if body.hugs_count is not None and body.hugs_count < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="hugs_count cannot be negative"
        )

    updates = {}
    if body.name is not None:
        updates["name"] = body.name
    if body.city is not None:
        updates["city"] = body.city
    if body.uf is not None:
        updates["uf"] = body.uf.upper()
    if body.church is not None:
        updates["church"] = body.church
    if body.hugs_count is not None:
        updates["hugs_count"] = body.hugs_count
    if body.active is not None:
        updates["active"] = body.active

    if updates:
        updates["updated_at"] = datetime.now(timezone.utc)
        base_ref.update(updates)

    return {"message": "Base updated successfully"}

@router.post("/import-youtube")
def import_youtube_comments(admin: dict = Depends(get_admin)):
    from services.youtube_sync import fetch_hug_comments_from_youtube
    try:
        imported_count = fetch_hug_comments_from_youtube()
    except Exception as exc:
        logger.exception("Erro ao importar comentários do YouTube")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="YouTube comment import failed",
        ) from exc
    return {"imported": imported_count}
