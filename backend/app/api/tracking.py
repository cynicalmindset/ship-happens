from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.tracking_event import TrackingEvent

router = APIRouter()


@router.get("/")
def get_tracking_events(
    search: Optional[str] = None,
    event_type: Optional[str] = None,
    orphan_only: bool = False,
    order_id: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
):
    query = db.query(TrackingEvent)

    if event_type and event_type != "ALL":
        query = query.filter(TrackingEvent.event_type.ilike(event_type))
    if orphan_only:
        query = query.filter(TrackingEvent.order_id.is_(None))
    if order_id:
        query = query.filter(
            or_(
                TrackingEvent.order_id == order_id,
                TrackingEvent.external_order_id == order_id,
            )
        )
    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                TrackingEvent.event_id.ilike(q),
                TrackingEvent.external_order_id.ilike(q),
                TrackingEvent.order_id.ilike(q),
                TrackingEvent.event_type.ilike(q),
            )
        )

    total = query.count()
    items = (
        query.order_by(TrackingEvent.occurred_at.desc(), TrackingEvent.event_id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "items": [
            {
                "event_id": e.event_id,
                "external_order_id": e.external_order_id,
                "order_id": e.order_id,
                "is_orphan": e.order_id is None,
                "event_type": e.event_type,
                "occurred_at": e.occurred_at.isoformat() if e.occurred_at else None,
                "received_at": e.received_at.isoformat() if e.received_at else None,
                "raw_payload": e.raw_payload,
            }
            for e in items
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }
