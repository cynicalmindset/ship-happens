import csv
import io
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models import Order, TrackingEvent, Invoice, QuarantineRecord, DetectedException
from app.services.financial_service import calculate_financial_summary, _serialize_exception_brief

router = APIRouter()


@router.get("/summary")
def get_report_summary(db: Session = Depends(get_db)):
    financial = calculate_financial_summary(db)
    total_orders = db.query(Order).count()
    total_tracking = db.query(TrackingEvent).count()
    total_invoices = db.query(Invoice).count()
    total_exceptions = db.query(DetectedException).count()
    total_quarantine = db.query(QuarantineRecord).count()

    orphan_tracking_count = db.query(TrackingEvent).filter(TrackingEvent.order_id.is_(None)).count()
    orphan_invoice_count = db.query(Invoice).filter(Invoice.order_id.is_(None)).count()

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "currency": "USD",
        "dataset_counts": {
            "orders": total_orders,
            "tracking_events": total_tracking,
            "invoices": total_invoices,
            "exceptions": total_exceptions,
            "quarantine_records": total_quarantine,
            "orphan_tracking_events": orphan_tracking_count,
            "orphan_invoices": orphan_invoice_count,
        },
        # Clear distinction: confirmed monetary exposure vs operational risks
        "exposure": {
            "total_monetized_exposure_cents": financial["total_risk_cents"],
            "confirmed_billing_exposure_cents": financial["confirmed_billing_exposure_cents"],
            "unmatched_invoice_exposure_cents": financial["unmatched_invoice_exposure_cents"],
            "operational_risk_count": financial["operational_risk_count"],
            "note": (
                "Confirmed billing exposure represents verified excess charges, duplicate invoices, "
                "and cancelled-shipment invoices backed by ERP orders. Unmatched invoice exposure "
                "represents orphan invoices lacking ERP records. SLA breaches and stalled shipments "
                "are tracked as operational risks without an assumed monetary value."
            ),
        },
        "by_carrier": financial["carrier_exposure_list"],
        "by_type": [
            {
                "exception_type": etype,
                "exposure_cents": financial["by_type"].get(etype, 0),
                "count": financial["counts"].get(etype, 0),
                "is_monetized": financial["by_type"].get(etype, 0) > 0,
            }
            for etype in sorted(
                set(list(financial["by_type"].keys()) + list(financial["counts"].keys())),
                key=lambda k: financial["by_type"].get(k, 0),
                reverse=True,
            )
        ],
        "top_fixes": financial["top_fixes_serialized"],
        "sla_stats": {
            "total_breaches": financial["counts"].get("SLA_BREACH", 0),
            "by_tier": financial["tier_sla_breakdown"],
        },
        "billing_stats": {
            "total_exceptions": financial["counts"].get("BILLING_OVERCHARGE", 0),
            "total_exposure_cents": financial["confirmed_billing_exposure_cents"],
            "breakdown": financial["billing_breakdown"],
        },
        "stalled_stats": {
            "total_stalled": financial["counts"].get("STALLED_SHIPMENT", 0),
        },
        "quarantine_stats": {
            "total": total_quarantine,
            "by_status": financial["quarantine_by_status"],
        },
        "status_counts": financial["status_counts"],
    }


@router.get("/export")
def export_report_csv(
    report_type: str = Query(default="exceptions"),
    db: Session = Depends(get_db),
):
    buf = io.StringIO()
    writer = csv.writer(buf)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")

    if report_type == "exceptions":
        orders_map = {o.order_id: o for o in db.query(Order).all()}
        rows = (
            db.query(DetectedException)
            .order_by(DetectedException.financial_impact_cents.desc(), DetectedException.id.asc())
            .all()
        )
        writer.writerow([
            "Exception ID", "Order ID", "Exception Type", "Carrier", "Customer Tier",
            "Severity", "Status", "Financial Impact (USD)", "Confirmed Monetary Value",
            "Description", "Detected At",
        ])
        for r in rows:
            item = _serialize_exception_brief(r, orders_map)
            writer.writerow([
                f"EXC-{item['id']}",
                item["effective_order_id"],
                item["exception_type"],
                item["carrier"],
                item["customer_tier"],
                item["severity"],
                item["status"],
                f"{item['financial_impact_cents'] / 100:.2f}",
                "Yes" if item["has_confirmed_financial_impact"] else "No (Operational Risk)",
                item["description"],
                item["created_at"] or "",
            ])
        filename = f"ship_happens_exceptions_{timestamp}.csv"

    elif report_type == "summary":
        financial = calculate_financial_summary(db)
        writer.writerow(["Section", "Metric", "Count", "Exposure (USD)", "Category"])
        writer.writerow(["Overview", "Confirmed Billing Exposure", financial["counts"].get("BILLING_OVERCHARGE", 0), f"{financial['confirmed_billing_exposure_cents'] / 100:.2f}", "Confirmed Monetary"])
        writer.writerow(["Overview", "Unmatched Orphan Invoice Exposure", "", f"{financial['unmatched_invoice_exposure_cents'] / 100:.2f}", "Unmatched Invoice"])
        writer.writerow(["Overview", "Total Monetized Exposure", "", f"{financial['total_risk_cents'] / 100:.2f}", "Total Monetized"])
        writer.writerow(["Overview", "Operational Risk Exceptions", financial["operational_risk_count"], "0.00", "Non-Monetized Risk"])
        for c in financial["carrier_exposure_list"]:
            writer.writerow(["Carrier", c["carrier"], c["exception_count"], f"{c['exposure_cents'] / 100:.2f}", "By Carrier"])
        for etype, cnt in financial["counts"].items():
            amt = financial["by_type"].get(etype, 0)
            writer.writerow(["Exception Type", etype, cnt, f"{amt / 100:.2f}", "Monetized" if amt > 0 else "Operational Risk"])
        for tier_row in financial["tier_sla_breakdown"]:
            writer.writerow(["SLA by Tier", f"{tier_row['tier']} ({tier_row['breach_rate_pct']}% breach rate)", tier_row["sla_breaches"], "0.00", f"{tier_row['total_orders']} total orders"])
        filename = f"ship_happens_financial_report_{timestamp}.csv"

    elif report_type == "orders":
        rows = db.query(Order).order_by(Order.order_id.asc()).all()
        writer.writerow(["Order ID", "Customer Tier", "Carrier", "Status", "Contracted Amount (USD)", "Currency", "Promised At", "Created At"])
        for o in rows:
            writer.writerow([
                o.order_id, o.customer_tier, o.carrier or "", o.status,
                f"{o.contracted_amount_cents / 100:.2f}", o.currency,
                o.promised_at.isoformat() if o.promised_at else "",
                o.created_at.isoformat() if o.created_at else "",
            ])
        filename = f"ship_happens_orders_{timestamp}.csv"

    elif report_type == "invoices":
        rows = db.query(Invoice).order_by(Invoice.invoice_id.asc()).all()
        writer.writerow(["Invoice ID", "External Order ID", "Matched Order ID", "Amount (USD)", "Currency", "Invoice Date"])
        for inv in rows:
            writer.writerow([
                inv.invoice_id, inv.external_order_id, inv.order_id or "UNMATCHED",
                f"{inv.amount_cents / 100:.2f}", inv.currency,
                inv.invoice_date.isoformat() if inv.invoice_date else "",
            ])
        filename = f"ship_happens_invoices_{timestamp}.csv"

    elif report_type == "quarantine":
        rows = db.query(QuarantineRecord).order_by(QuarantineRecord.id.desc()).all()
        writer.writerow(["Quarantine ID", "Batch ID", "Source System", "Status", "Replay Attempts", "Reason", "Received At", "Replayed At"])
        for q in rows:
            writer.writerow([
                q.id, q.batch_id or "", q.source_name, q.status, q.replay_attempts,
                q.reason, q.created_at.isoformat() if q.created_at else "",
                q.replayed_at.isoformat() if q.replayed_at else "",
            ])
        filename = f"ship_happens_quarantine_{timestamp}.csv"

    else:
        raise HTTPException(status_code=400, detail="Invalid report_type. Choose exceptions, summary, orders, invoices, or quarantine.")

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
