from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.services.financial_service import calculate_financial_summary, _serialize_exception_brief
from app.models.detected_exception import DetectedException
from app.models.quarantine import QuarantineRecord
from app.models.orders import Order
from app.models.tracking_event import TrackingEvent
from app.models.invoice import Invoice
from app.models.ingestion_batch import IngestionBatch

router = APIRouter()


@router.get("/summary")
def dashboard_summary(db: Session = Depends(get_db)):
    financial = calculate_financial_summary(db)

    total_exceptions = db.query(DetectedException).count()
    quarantined = db.query(QuarantineRecord).count()
    open_quarantined = (
        db.query(QuarantineRecord)
        .filter(QuarantineRecord.status != "REPLAYED")
        .count()
    )

    sla_breaches = financial["counts"].get("SLA_BREACH", 0)
    billing_exceptions = financial["counts"].get("BILLING_OVERCHARGE", 0)
    stalled_shipments = financial["counts"].get("STALLED_SHIPMENT", 0)
    orphan_conflicts = financial["counts"].get("ORPHAN_CONFLICT", 0)

    total_orders = db.query(Order).count()
    total_tracking_events = db.query(TrackingEvent).count()
    total_invoices = db.query(Invoice).count()
    total_batches = db.query(IngestionBatch).count()

    last_batch = (
        db.query(IngestionBatch)
        .order_by(IngestionBatch.created_at.desc(), IngestionBatch.id.desc())
        .first()
    )

    orders_map = {o.order_id: o for o in db.query(Order).all()}
    recent_rows = (
        db.query(DetectedException)
        .order_by(DetectedException.created_at.desc(), DetectedException.financial_impact_cents.desc())
        .limit(8)
        .all()
    )

    status_counts = financial["status_counts"]

    return {
        # Original contract keys preserved
        "total_exceptions": total_exceptions,
        "total_risk_cents": financial["total_risk_cents"],
        "sla_breaches": sla_breaches,
        "billing_exceptions": billing_exceptions,
        "quarantined_records": quarantined,
        "by_type": financial["by_type"],
        "by_carrier": financial["by_carrier"],
        # Enriched live metrics
        "open_quarantined_records": open_quarantined,
        "stalled_shipments": stalled_shipments,
        "orphan_conflicts": orphan_conflicts,
        "confirmed_billing_exposure_cents": financial["confirmed_billing_exposure_cents"],
        "unmatched_invoice_exposure_cents": financial["unmatched_invoice_exposure_cents"],
        "operational_risk_count": financial["operational_risk_count"],
        "total_orders": total_orders,
        "total_tracking_events": total_tracking_events,
        "total_invoices": total_invoices,
        "total_batches": total_batches,
        "exception_counts_by_type": financial["counts"],
        "status_counts": status_counts,
        "carrier_exposure_list": financial["carrier_exposure_list"],
        "top_fixes": financial["top_fixes_serialized"],
        "tier_sla_breakdown": financial["tier_sla_breakdown"],
        "billing_breakdown": financial["billing_breakdown"],
        "quarantine_by_status": financial["quarantine_by_status"],
        "recent_exceptions": [_serialize_exception_brief(r, orders_map) for r in recent_rows],
        "last_sync_at": last_batch.created_at.isoformat() if last_batch and last_batch.created_at else None,
        "last_batch": (
            {
                "id": last_batch.id,
                "source_name": last_batch.source_name,
                "status": last_batch.status,
                "records_read": last_batch.records_read,
                "records_imported": last_batch.records_imported,
                "records_skipped": last_batch.records_skipped,
                "records_quarantined": last_batch.records_quarantined,
                "created_at": last_batch.created_at.isoformat() if last_batch.created_at else None,
            }
            if last_batch
            else None
        ),
    }
