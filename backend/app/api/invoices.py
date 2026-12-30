from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.invoice import Invoice
from app.models.orders import Order

router = APIRouter()


@router.get("/")
def get_invoices(
    search: Optional[str] = None,
    currency: Optional[str] = None,
    orphan_only: bool = False,
    overcharged_only: bool = False,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
):
    orders_map = {o.order_id: o for o in db.query(Order).all()}
    query = db.query(Invoice)

    if currency and currency != "ALL":
        query = query.filter(Invoice.currency == currency)
    if orphan_only:
        query = query.filter(Invoice.order_id.is_(None))
    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Invoice.invoice_id.ilike(q),
                Invoice.external_order_id.ilike(q),
                Invoice.order_id.ilike(q),
                Invoice.currency.ilike(q),
            )
        )

    rows = query.order_by(Invoice.invoice_date.desc(), Invoice.invoice_id.asc()).all()

    enriched = []
    for inv in rows:
        order = orders_map.get(inv.order_id) if inv.order_id else None
        contracted = order.contracted_amount_cents if order else None
        variance = (inv.amount_cents - contracted) if contracted is not None else None
        is_overcharged = (
            (order is not None and order.status.upper() == "CANCELLED")
            or (variance is not None and variance > 500)
        )
        if overcharged_only and not is_overcharged:
            continue
        enriched.append({
            "invoice_id": inv.invoice_id,
            "external_order_id": inv.external_order_id,
            "order_id": inv.order_id,
            "is_orphan": inv.order_id is None,
            "carrier": order.carrier if order else None,
            "order_status": order.status if order else None,
            "customer_tier": order.customer_tier if order else None,
            "contracted_amount_cents": contracted,
            "amount_cents": inv.amount_cents,
            "variance_cents": variance,
            "is_overcharged": is_overcharged,
            "currency": inv.currency,
            "invoice_date": inv.invoice_date.isoformat() if inv.invoice_date else None,
            "raw_payload": inv.raw_payload,
        })

    total = len(enriched)
    start = (page - 1) * page_size
    return {
        "items": enriched[start:start + page_size],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }
