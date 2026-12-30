from datetime import datetime

from app.models.orders import Order
from app.models.detected_exception import DetectedException

from app.detectors.sla_detector import detect_sla_breaches
from app.detectors.billing_detector import detect_billing_overcharges
from app.detectors.stalled_detector import detect_stalled_shipments
from app.detectors.orphan_detector import detect_orphans_and_conflicts


def make_json_safe(data):
    """Convert datetime values into strings so JSON can store them."""
    safe_data = {}

    for key, value in data.items():
        if isinstance(value, datetime):
            safe_data[key] = value.isoformat()
        else:
            safe_data[key] = value

    return safe_data


def _exception_fingerprint(exception_type, order_id_or_ext, evidence, description):
    ref_id = ""
    if isinstance(evidence, dict):
        ref_id = str(evidence.get("invoice_id") or evidence.get("record_id") or "")
    return (
        str(exception_type or ""),
        str(order_id_or_ext or ""),
        ref_id,
        str(description or ""),
    )


def run_reconciliation(db):
    all_exceptions = []

    all_exceptions.extend(detect_sla_breaches(db))
    all_exceptions.extend(detect_billing_overcharges(db))
    all_exceptions.extend(detect_stalled_shipments(db))
    all_exceptions.extend(detect_orphans_and_conflicts(db))

    valid_order_ids = {
        order.order_id
        for order in db.query(Order).all()
    }

    existing_rows = db.query(DetectedException).all()
    existing_by_fp = {}
    for row in existing_rows:
        ext_id = row.order_id or (row.evidence or {}).get("external_order_id")
        fp = _exception_fingerprint(
            row.exception_type,
            ext_id,
            row.evidence,
            row.description,
        )
        # Keep the first match in case of duplicates
        if fp not in existing_by_fp:
            existing_by_fp[fp] = row

    seen_ids = set()

    for item in all_exceptions:
        original_order_id = item.get("order_id")

        if original_order_id in valid_order_ids:
            database_order_id = original_order_id
        else:
            database_order_id = None

        evidence = {
            key: value
            for key, value in item.items()
            if key not in [
                "exception_type",
                "order_id",
                "severity",
                "description",
                "financial_impact_cents",
                "currency"
            ]
        }

        if database_order_id is None and original_order_id:
            evidence["external_order_id"] = original_order_id

        evidence = make_json_safe(evidence)

        fp = _exception_fingerprint(
            item["exception_type"],
            database_order_id or original_order_id,
            evidence,
            item["description"],
        )

        existing = existing_by_fp.get(fp)
        if existing is not None:
            existing.order_id = database_order_id
            existing.severity = item["severity"]
            existing.description = item["description"]
            existing.financial_impact_cents = item.get("financial_impact_cents", 0)
            existing.currency = item.get("currency", "USD")
            existing.evidence = evidence
            seen_ids.add(existing.id)
        else:
            exception = DetectedException(
                order_id=database_order_id,
                exception_type=item["exception_type"],
                severity=item["severity"],
                description=item["description"],
                financial_impact_cents=item.get(
                    "financial_impact_cents", 0
                ),
                currency=item.get("currency", "USD"),
                evidence=evidence,
                status="OPEN"
            )
            db.add(exception)

    # Remove exceptions that are no longer detected (e.g., fixed via replay)
    for row in existing_rows:
        if row.id not in seen_ids:
            db.delete(row)

    db.commit()

    return len(all_exceptions)