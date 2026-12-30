from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models import Order, TrackingEvent, Invoice, QuarantineRecord
from app.services.validation_service import (
    validate_order,
    validate_tracking_event,
    validate_invoice,
)
from app.services.normalization_service import (
    normalize_date,
    normalize_money,
    normalize_status,
)
from app.services.reconciliation_service import run_reconciliation
from app.services.audit_service import record_audit_log


def _detect_source_kind(source_name: str) -> str:
    s = (source_name or "").upper()
    if "ERP" in s or "ORDER" in s:
        return "ERP"
    if "TRACK" in s or "CARRIER" in s or "WEBHOOK" in s:
        return "TRACKING"
    if "BILL" in s or "INVOICE" in s:
        return "BILLING"
    return s


def validate_quarantine_payload(source_name: str, payload: dict) -> tuple[bool, list[str]]:
    """Validate a candidate payload against the exact existing ingestion validator."""
    if not isinstance(payload, dict):
        return False, ["Payload must be a JSON object."]

    kind = _detect_source_kind(source_name)
    errors: list[str] = []

    try:
        if kind == "ERP":
            # Explicitly check for common renamed columns from messy ERP exports
            renamed_hints = {
                "shipment_id": "order_id",
                "id": "order_id",
                "tier": "customer_tier",
                "contract_value": "contracted_amount",
                "contract_amount": "contracted_amount",
                "amount": "contracted_amount",
                "promised_date": "promised_at",
                "eta": "promised_at",
            }
            for bad_key, expected_key in renamed_hints.items():
                if bad_key in payload and expected_key not in payload:
                    errors.append(
                        f"Renamed column detected: '{bad_key}' should be '{expected_key}'"
                    )
            validate_order(payload)
        elif kind == "TRACKING":
            validate_tracking_event(payload)
        elif kind == "BILLING":
            validate_invoice(payload)
        else:
            errors.append(f"Unknown source system: {source_name}")
    except Exception as exc:
        errors.append(str(exc))

    return len(errors) == 0, errors


def update_quarantine_record(
    db: Session,
    record_id: int,
    new_payload: dict,
    actor: str | None = None,
    comment: str | None = None,
) -> dict:
    record = db.query(QuarantineRecord).filter(QuarantineRecord.id == record_id).first()
    if not record:
        raise ValueError("Quarantine record not found")

    if record.status == "REPLAYED":
        raise ValueError("Record has already been replayed and cannot be edited")

    if not isinstance(new_payload, dict):
        raise ValueError("Payload must be a JSON object")

    valid, errors = validate_quarantine_payload(record.source_name, new_payload)
    previous_status = record.status
    if record.original_payload is None:
        record.original_payload = dict(record.raw_payload) if isinstance(record.raw_payload, dict) else record.raw_payload
    if record.original_reason is None:
        record.original_reason = record.reason
    record.raw_payload = new_payload
    record.updated_at = datetime.now(timezone.utc)
    if not valid and errors:
        record.last_error = "; ".join(errors)[:500]
    else:
        record.last_error = None

    record_audit_log(
        db=db,
        entity_type="QUARANTINE",
        entity_id=str(record.id),
        action="EDIT_QUARANTINE",
        actor=actor,
        previous_status=previous_status,
        new_status=record.status,
        comment=comment or ("Payload edited and validated cleanly" if valid else f"Payload edited with errors: {'; '.join(errors)[:200]}"),
        details={"valid": valid, "errors": errors, "source_name": record.source_name},
    )

    db.commit()
    db.refresh(record)
    return {"record": record, "valid": valid, "errors": errors}


def replay_quarantine_record(
    db: Session,
    record_id: int,
    override_payload: dict | None = None,
    actor: str | None = None,
    comment: str | None = None,
) -> dict:
    """
    Attempt to replay a quarantined record through the existing ingestion rules.
    Never silently discards a record: on failure, keeps it quarantined with the new error.
    """
    record = db.query(QuarantineRecord).filter(QuarantineRecord.id == record_id).first()
    if not record:
        raise ValueError("Quarantine record not found")

    if record.status == "REPLAYED":
        return {
            "success": False,
            "already_replayed": True,
            "record": record,
            "error": "This record was already replayed.",
            "errors": ["This record was already replayed."],
        }

    payload = override_payload if override_payload is not None else record.raw_payload
    previous_status = record.status
    now = datetime.now(timezone.utc)

    if record.original_payload is None:
        record.original_payload = dict(record.raw_payload) if isinstance(record.raw_payload, dict) else record.raw_payload
    if record.original_reason is None:
        record.original_reason = record.reason

    record.raw_payload = payload
    record.replay_attempts = (record.replay_attempts or 0) + 1
    record.updated_at = now

    valid, errors = validate_quarantine_payload(record.source_name, payload)
    if not valid:
        err_msg = "; ".join(errors)[:500]
        record.status = "FAILED_REPLAY"
        record.last_error = err_msg
        record_audit_log(
            db=db,
            entity_type="QUARANTINE",
            entity_id=str(record.id),
            action="REPLAY_FAILED",
            actor=actor,
            previous_status=previous_status,
            new_status="FAILED_REPLAY",
            comment=comment or f"Validation failed during replay: {err_msg}",
            details={"errors": errors, "attempt": record.replay_attempts, "source_name": record.source_name},
        )
        db.commit()
        db.refresh(record)
        return {
            "success": False,
            "record": record,
            "error": err_msg,
            "errors": errors,
        }

    kind = _detect_source_kind(record.source_name)
    relinked_events = 0
    relinked_invoices = 0

    try:
        if kind == "ERP":
            order_id = str(payload["order_id"]).strip()
            existing = db.query(Order).filter(Order.order_id == order_id).first()
            if existing:
                raise ValueError(f"Duplicate order_id already exists in orders table: {order_id}")

            order = Order(
                order_id=order_id,
                customer_tier=payload["customer_tier"],
                carrier=payload["carrier"],
                status=normalize_status(payload["status"]),
                contracted_amount_cents=normalize_money(payload["contracted_amount"]),
                currency=str(payload.get("currency") or "USD").upper()[:3],
                promised_at=normalize_date(payload["promised_at"]),
                created_at=(
                    normalize_date(payload["created_at"])
                    if payload.get("created_at")
                    else now
                ),
            )
            db.add(order)
            db.flush()

            # Re-link previously orphaned tracking events and invoices matching this order_id
            orphan_events = (
                db.query(TrackingEvent)
                .filter(
                    TrackingEvent.external_order_id == order_id,
                    TrackingEvent.order_id.is_(None),
                )
                .all()
            )
            for ev in orphan_events:
                ev.order_id = order_id
                relinked_events += 1

            orphan_invoices = (
                db.query(Invoice)
                .filter(
                    Invoice.external_order_id == order_id,
                    Invoice.order_id.is_(None),
                )
                .all()
            )
            for inv in orphan_invoices:
                inv.order_id = order_id
                relinked_invoices += 1

            imported_entity = {"type": "ORDER", "id": order_id}

        elif kind == "TRACKING":
            event_id = str(payload["event_id"]).strip()
            existing = db.query(TrackingEvent).filter(TrackingEvent.event_id == event_id).first()
            if existing:
                raise ValueError(f"Duplicate event_id already exists in tracking_events: {event_id}")

            external_id = str(payload["order_id"]).strip()
            order_exists = db.query(Order).filter(Order.order_id == external_id).first() is not None

            event = TrackingEvent(
                event_id=event_id,
                external_order_id=external_id,
                order_id=external_id if order_exists else None,
                event_type=normalize_status(payload["event_type"]),
                occurred_at=normalize_date(payload["occurred_at"]),
                received_at=normalize_date(payload["received_at"]),
                raw_payload=payload,
            )
            db.add(event)
            imported_entity = {"type": "TRACKING_EVENT", "id": event_id, "linked_order": order_exists}

        elif kind == "BILLING":
            invoice_id = str(payload["invoice_id"]).strip()
            existing = db.query(Invoice).filter(Invoice.invoice_id == invoice_id).first()
            if existing:
                raise ValueError(f"Duplicate invoice_id already exists in invoices: {invoice_id}")

            external_id = str(payload["order_id"]).strip()
            order_exists = db.query(Order).filter(Order.order_id == external_id).first() is not None

            invoice = Invoice(
                invoice_id=invoice_id,
                external_order_id=external_id,
                order_id=external_id if order_exists else None,
                amount_cents=normalize_money(payload["amount"]),
                currency=str(payload["currency"]).upper(),
                invoice_date=normalize_date(payload["invoice_date"]),
                raw_payload=payload,
            )
            db.add(invoice)
            imported_entity = {"type": "INVOICE", "id": invoice_id, "linked_order": order_exists}
        else:
            raise ValueError(f"Unsupported source system for replay: {record.source_name}")

        db.flush()

        record.status = "REPLAYED"
        record.replayed_at = now
        record.last_error = None
        record.updated_at = now

        exceptions_total = run_reconciliation(db)

        record_audit_log(
            db=db,
            entity_type="QUARANTINE",
            entity_id=str(record.id),
            action="REPLAY_RECORD",
            actor=actor,
            previous_status=previous_status,
            new_status="REPLAYED",
            comment=comment or f"Successfully replayed into {imported_entity['type']} ({imported_entity['id']})",
            details={
                "imported": imported_entity,
                "relinked_events": relinked_events,
                "relinked_invoices": relinked_invoices,
                "exceptions_total_after_reconciliation": exceptions_total,
                "attempt": record.replay_attempts,
            },
        )
        db.commit()
        db.refresh(record)

        return {
            "success": True,
            "record": record,
            "imported": imported_entity,
            "relinked_events": relinked_events,
            "relinked_invoices": relinked_invoices,
            "exceptions_total": exceptions_total,
        }

    except Exception as exc:
        db.rollback()
        # Re-fetch record after rollback so we never lose it and persist FAILED_REPLAY
        failed_record = db.query(QuarantineRecord).filter(QuarantineRecord.id == record_id).first()
        err_msg = str(exc)[:500]
        if failed_record:
            if failed_record.original_payload is None:
                failed_record.original_payload = (
                    dict(failed_record.raw_payload)
                    if isinstance(failed_record.raw_payload, dict)
                    else failed_record.raw_payload
                )
            if failed_record.original_reason is None:
                failed_record.original_reason = failed_record.reason
            failed_record.raw_payload = payload
            failed_record.status = "FAILED_REPLAY"
            failed_record.last_error = err_msg
            failed_record.replay_attempts = (failed_record.replay_attempts or 0) + 1
            failed_record.updated_at = datetime.now(timezone.utc)
            record_audit_log(
                db=db,
                entity_type="QUARANTINE",
                entity_id=str(failed_record.id),
                action="REPLAY_FAILED",
                actor=actor,
                previous_status=previous_status,
                new_status="FAILED_REPLAY",
                comment=comment or f"Pipeline rejected replay: {err_msg}",
                details={"error": err_msg, "attempt": failed_record.replay_attempts},
            )
            db.commit()
            db.refresh(failed_record)

        return {
            "success": False,
            "record": failed_record,
            "error": err_msg,
            "errors": [err_msg],
        }
