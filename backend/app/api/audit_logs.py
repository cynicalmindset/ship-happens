from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.audit_log import AuditLog

router = APIRouter()


@router.get("/")
def get_audit_logs(
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    action: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    query = db.query(AuditLog)

    if entity_type and entity_type != "ALL":
        query = query.filter(AuditLog.entity_type == entity_type)
    if entity_id:
        query = query.filter(AuditLog.entity_id == str(entity_id))
    if action and action != "ALL":
        query = query.filter(AuditLog.action == action)
    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                AuditLog.entity_id.ilike(q),
                AuditLog.action.ilike(q),
                AuditLog.actor.ilike(q),
                AuditLog.comment.ilike(q),
                AuditLog.entity_type.ilike(q),
            )
        )

    total = query.count()
    items = (
        query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "items": [
            {
                "id": a.id,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "action": a.action,
                "actor": a.actor,
                "previous_status": a.previous_status,
                "new_status": a.new_status,
                "comment": a.comment,
                "details": a.details,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in items
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }
