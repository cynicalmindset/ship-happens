from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.detected_exception import DetectedException
from app.models.orders import Order
from app.models.tracking_event import TrackingEvent
from app.models.invoice import Invoice
from app.models.audit_log import AuditLog
from app.services.audit_service import record_audit_log
from app.services.financial_service import _serialize_exception_brief
from app.services.explanation_service import explain_exception

router = APIRouter()

ACTION_TO_STATUS = {
    "APPROVE_DISPUTE": "DISPUTE_APPROVED",
    "MARK_RESOLVED": "RESOLVED",
    "ESCALATE": "ESCALATED",
    "REOPEN": "OPEN",
}


class ExceptionActionRequest(BaseModel):
    action: str
    actor: Optional[str] = "Ops Analyst (Demo)"
    comment: Optional[str] = None


class ExplainExceptionRequest(BaseModel):
    force_template: bool = False


@router.get("/")
def get_exceptions(
    exception_type: Optional[str] = None,
    carrier: Optional[str] = None,
    tier: Optional[str] = None,
    severity: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: Optional[int] = Query(default=None, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
):
    orders_map = {o.order_id: o for o in db.query(Order).all()}
    query = db.query(DetectedException)

    if exception_type and exception_type != "ALL":
        query = query.filter(DetectedException.exception_type == exception_type)

    if severity and severity != "ALL":
        query = query.filter(DetectedException.severity == severity)

    if status and status != "ALL":
        query = query.filter(DetectedException.status == status)

    if carrier and carrier != "ALL":
        if carrier == "Unknown":
            query = query.filter(
                or_(
                    DetectedException.evidence["carrier"].as_string().is_(None),
                    DetectedException.evidence["carrier"].as_string() == "",
                )
            )
        else:
            query = query.filter(
                DetectedException.evidence["carrier"].as_string() == carrier
            )

    if tier and tier != "ALL":
        query = query.outerjoin(
            Order, DetectedException.order_id == Order.order_id
        ).filter(
            or_(
                Order.customer_tier == tier,
                DetectedException.evidence["customer_tier"].as_string() == tier,
            )
        )

    rows = query.order_by(
        DetectedException.financial_impact_cents.desc(),
        DetectedException.created_at.desc(),
        DetectedException.id.desc(),
    ).all()

    serialized = [_serialize_exception_brief(r, orders_map) for r in rows]

    if search and search.strip():
        q = search.strip().lower()
        serialized = [
            item for item in serialized
            if q in str(item["id"]).lower()
            or q in f"exc-{item['id']}".lower()
            or q in (item["effective_order_id"] or "").lower()
            or q in (item["description"] or "").lower()
            or q in (item["carrier"] or "").lower()
            or q in (item["exception_type"] or "").lower()
            or q in str((item["evidence"] or {}).get("invoice_id") or "").lower()
            or q in str((item["evidence"] or {}).get("record_id") or "").lower()
        ]

    if page is None:
        return serialized

    total = len(serialized)
    start = (page - 1) * page_size
    end = start + page_size
    return {
        "items": serialized[start:end],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/{exception_id}")
def get_exception_detail(
    exception_id: int,
    db: Session = Depends(get_db),
):
    exception = db.query(DetectedException).filter(
        DetectedException.id == exception_id
    ).first()

    if not exception:
        raise HTTPException(status_code=404, detail="Exception not found")

    order = None
    tracking = []
    invoices = []
    evidence = exception.evidence or {}
    effective_order_id = exception.order_id or evidence.get("external_order_id")

    if exception.order_id:
        order = db.query(Order).filter(
            Order.order_id == exception.order_id
        ).first()

        tracking = (
            db.query(TrackingEvent)
            .filter(TrackingEvent.order_id == exception.order_id)
            .order_by(TrackingEvent.occurred_at.asc())
            .all()
        )

        invoices = (
            db.query(Invoice)
            .filter(Invoice.order_id == exception.order_id)
            .order_by(Invoice.invoice_date.asc())
            .all()
        )
    elif effective_order_id:
        # For orphan records, still pull matching tracking/invoices by external_order_id
        tracking = (
            db.query(TrackingEvent)
            .filter(TrackingEvent.external_order_id == effective_order_id)
            .order_by(TrackingEvent.occurred_at.asc())
            .all()
        )
        invoices = (
            db.query(Invoice)
            .filter(Invoice.external_order_id == effective_order_id)
            .order_by(Invoice.invoice_date.asc())
            .all()
        )

    contracted_cents = order.contracted_amount_cents if order else evidence.get("contracted_amount_cents")
    invoiced_cents = evidence.get("invoiced_amount_cents")
    if invoiced_cents is None and invoices:
        invoiced_cents = sum(inv.amount_cents for inv in invoices)

    variance_cents = None
    if contracted_cents is not None and invoiced_cents is not None:
        variance_cents = invoiced_cents - contracted_cents

    audit_logs = (
        db.query(AuditLog)
        .filter(
            AuditLog.entity_type == "EXCEPTION",
            AuditLog.entity_id == str(exception.id),
        )
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .all()
    )

    return {
        "exception": exception,
        "effective_order_id": effective_order_id,
        "order": order,
        "tracking": tracking,
        "invoices": invoices,
        "financial_comparison": {
            "contracted_amount_cents": contracted_cents,
            "invoiced_amount_cents": invoiced_cents,
            "variance_cents": variance_cents,
            "financial_impact_cents": exception.financial_impact_cents,
            "has_confirmed_financial_impact": exception.financial_impact_cents > 0,
            "currency": exception.currency,
        },
        "audit_logs": audit_logs,
    }


@router.patch("/{exception_id}/status")
@router.post("/{exception_id}/actions")
def perform_exception_action(
    exception_id: int,
    payload: ExceptionActionRequest,
    db: Session = Depends(get_db),
):
    action_key = (payload.action or "").strip().upper()
    if action_key not in ACTION_TO_STATUS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid action '{payload.action}'. Allowed: {list(ACTION_TO_STATUS.keys())}",
        )

    exception = db.query(DetectedException).filter(
        DetectedException.id == exception_id
    ).first()

    if not exception:
        raise HTTPException(status_code=404, detail="Exception not found")

    previous_status = exception.status
    new_status = ACTION_TO_STATUS[action_key]

    exception.status = new_status
    audit_entry = record_audit_log(
        db=db,
        entity_type="EXCEPTION",
        entity_id=str(exception.id),
        action=action_key,
        actor=payload.actor,
        previous_status=previous_status,
        new_status=new_status,
        comment=payload.comment,
        details={
            "order_id": exception.order_id or (exception.evidence or {}).get("external_order_id"),
            "exception_type": exception.exception_type,
            "financial_impact_cents": exception.financial_impact_cents,
        },
    )
    db.commit()
    db.refresh(exception)
    db.refresh(audit_entry)

    return {
        "exception": exception,
        "audit_log": audit_entry,
    }


@router.get("/{exception_id}/explain")
def explain_exception_get(
    exception_id: int,
    force_template: bool = False,
    db: Session = Depends(get_db),
):
    try:
        return explain_exception(db, exception_id, force_template=force_template)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/{exception_id}/explain")
def explain_exception_post(
    exception_id: int,
    payload: ExplainExceptionRequest = ExplainExceptionRequest(),
    db: Session = Depends(get_db),
):
    try:
        return explain_exception(db, exception_id, force_template=payload.force_template)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
