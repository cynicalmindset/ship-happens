from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.quarantine import QuarantineRecord
from app.models.ingestion_batch import IngestionBatch
from app.services.quarantine_replay_service import (
    validate_quarantine_payload,
    update_quarantine_record,
    replay_quarantine_record,
)

router = APIRouter()


class QuarantineEditRequest(BaseModel):
    raw_payload: dict
    actor: Optional[str] = "Ops Analyst (Demo)"
    comment: Optional[str] = None


class QuarantineReplayRequest(BaseModel):
    raw_payload: Optional[dict] = None
    actor: Optional[str] = "Ops Analyst (Demo)"
    comment: Optional[str] = None


def _serialize_quarantine(q: QuarantineRecord, batch_map: dict[int, IngestionBatch]) -> dict:
    batch = batch_map.get(q.batch_id) if q.batch_id else None
    return {
        "id": q.id,
        "batch_id": q.batch_id,
        "batch_source_name": batch.source_name if batch else None,
        "batch_created_at": batch.created_at.isoformat() if batch and batch.created_at else None,
        "source_name": q.source_name,
        "raw_payload": q.raw_payload,
        "original_payload": getattr(q, "original_payload", None) or q.raw_payload,
        "reason": q.reason,
        "original_reason": getattr(q, "original_reason", None) or q.reason,
        "status": getattr(q, "status", "QUARANTINED") or "QUARANTINED",
        "replay_attempts": getattr(q, "replay_attempts", 0) or 0,
        "last_error": getattr(q, "last_error", None),
        "replayed_at": q.replayed_at.isoformat() if getattr(q, "replayed_at", None) else None,
        "updated_at": q.updated_at.isoformat() if getattr(q, "updated_at", None) else None,
        "created_at": q.created_at.isoformat() if q.created_at else None,
    }


@router.get("/")
def get_quarantined_records(
    status: Optional[str] = None,
    source_name: Optional[str] = None,
    batch_id: Optional[int] = None,
    search: Optional[str] = None,
    page: Optional[int] = Query(default=None, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
):
    batch_map = {b.id: b for b in db.query(IngestionBatch).all()}
    query = db.query(QuarantineRecord)

    if status and status != "ALL":
        query = query.filter(QuarantineRecord.status == status)
    if source_name and source_name != "ALL":
        query = query.filter(QuarantineRecord.source_name == source_name)
    if batch_id is not None:
        query = query.filter(QuarantineRecord.batch_id == batch_id)
    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                QuarantineRecord.reason.ilike(q),
                QuarantineRecord.source_name.ilike(q),
            )
        )

    rows = query.order_by(QuarantineRecord.id.desc()).all()
    serialized = [_serialize_quarantine(r, batch_map) for r in rows]

    if search and search.strip():
        q_low = search.strip().lower()
        # Also include payload substring matches
        all_rows = db.query(QuarantineRecord).order_by(QuarantineRecord.id.desc()).all()
        if status and status != "ALL":
            all_rows = [r for r in all_rows if r.status == status]
        if source_name and source_name != "ALL":
            all_rows = [r for r in all_rows if r.source_name == source_name]
        if batch_id is not None:
            all_rows = [r for r in all_rows if r.batch_id == batch_id]
        serialized = [
            _serialize_quarantine(r, batch_map)
            for r in all_rows
            if q_low in (r.reason or "").lower()
            or q_low in (r.source_name or "").lower()
            or q_low in str(r.raw_payload).lower()
            or q_low in str(r.id)
        ]

    if page is None:
        return serialized

    total = len(serialized)
    start = (page - 1) * page_size
    return {
        "items": serialized[start:start + page_size],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/{record_id}")
def get_quarantined_record(record_id: int, db: Session = Depends(get_db)):
    record = db.query(QuarantineRecord).filter(QuarantineRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Quarantine record not found")
    batch_map = {b.id: b for b in db.query(IngestionBatch).all()}
    return _serialize_quarantine(record, batch_map)


@router.post("/{record_id}/validate")
def validate_record_payload(
    record_id: int,
    body: QuarantineEditRequest,
    db: Session = Depends(get_db),
):
    record = db.query(QuarantineRecord).filter(QuarantineRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Quarantine record not found")

    valid, errors = validate_quarantine_payload(record.source_name, body.raw_payload)
    return {"valid": valid, "errors": errors, "source_name": record.source_name}


@router.put("/{record_id}")
def edit_quarantine_record(
    record_id: int,
    body: QuarantineEditRequest,
    db: Session = Depends(get_db),
):
    try:
        result = update_quarantine_record(
            db=db,
            record_id=record_id,
            new_payload=body.raw_payload,
            actor=body.actor,
            comment=body.comment,
        )
    except ValueError as exc:
        msg = str(exc)
        raise HTTPException(status_code=404 if "not found" in msg.lower() else 400, detail=msg)

    batch_map = {b.id: b for b in db.query(IngestionBatch).all()}
    return {
        "record": _serialize_quarantine(result["record"], batch_map),
        "valid": result["valid"],
        "errors": result["errors"],
    }


@router.post("/{record_id}/replay")
def replay_record(
    record_id: int,
    body: QuarantineReplayRequest = QuarantineReplayRequest(),
    db: Session = Depends(get_db),
):
    try:
        result = replay_quarantine_record(
            db=db,
            record_id=record_id,
            override_payload=body.raw_payload,
            actor=body.actor,
            comment=body.comment,
        )
    except ValueError as exc:
        msg = str(exc)
        raise HTTPException(status_code=404 if "not found" in msg.lower() else 400, detail=msg)

    batch_map = {b.id: b for b in db.query(IngestionBatch).all()}
    result["record"] = _serialize_quarantine(result["record"], batch_map) if result.get("record") else None
    return result
