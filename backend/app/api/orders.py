from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.orders import Order
from app.models.tracking_event import TrackingEvent
from app.models.invoice import Invoice

router = APIRouter()


@router.get("/")
def get_orders(
    search: Optional[str] = None,
    carrier: Optional[str] = None,
    tier: Optional[str] = None,
    status: Optional[str] = None,
    page: Optional[int] = Query(default=None, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
):
    query = db.query(Order)

    if carrier and carrier != "ALL":
        query = query.filter(Order.carrier == carrier)
    if tier and tier != "ALL":
        query = query.filter(Order.customer_tier == tier)
    if status and status != "ALL":
        query = query.filter(Order.status.ilike(status))
    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Order.order_id.ilike(q),
                Order.carrier.ilike(q),
                Order.status.ilike(q),
                Order.customer_tier.ilike(q),
            )
        )

    query = query.order_by(Order.created_at.desc(), Order.order_id.asc())

    if page is None:
        return query.all()

    total = query.count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/{order_id}")
def get_order(order_id: str, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.order_id == order_id).first()
    if not order:
        raise HTTPException(404, "Order not found")
    return order


@router.get("/{order_id}/tracking")
def get_order_tracking(order_id: str, db: Session = Depends(get_db)):
    return (
        db.query(TrackingEvent)
        .filter(TrackingEvent.order_id == order_id)
        .order_by(TrackingEvent.occurred_at.asc())
        .all()
    )


@router.get("/{order_id}/invoices")
def get_order_invoices(order_id: str, db: Session = Depends(get_db)):
    return (
        db.query(Invoice)
        .filter(Invoice.order_id == order_id)
        .order_by(Invoice.invoice_date.asc())
        .all()
    )
