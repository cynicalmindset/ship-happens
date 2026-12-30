import hashlib

from app.database.connection import SessionLocal
from app.models import Order, TrackingEvent, Invoice, IngestionBatch
from app.models.quarantine import QuarantineRecord

from app.services.parser_service import (
    load_orders,
    load_tracking_events,
    load_invoices,
)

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

from app.services.deduplication_service import deduplicate_records


def ingest_data():
    db = SessionLocal()

    try:
        # 1. Read raw files
        orders = load_orders()
        events = load_tracking_events()
        invoices = load_invoices()

        # 2. Create a hash for this complete batch
        batch_content = str(orders) + str(events) + str(invoices)
        batch_hash = hashlib.sha256(
            batch_content.encode()
        ).hexdigest()

        existing_batch = db.query(IngestionBatch).filter_by(
            batch_hash=batch_hash
        ).first()

        if existing_batch:
            print("This batch was already imported. Skipping.")
            return

        # 3. Register ingestion batch
        batch = IngestionBatch(
            source_name="ERP + Tracking + Billing",
            batch_hash=batch_hash,
            status="PROCESSING"
        )

        db.add(batch)
        db.flush()

        imported = 0
        skipped = 0
        quarantined = 0

        # 4. Import orders
        for record in orders:
            try:
                validate_order(record)

                order = Order(
                    order_id=record["order_id"],
                    customer_tier=record["customer_tier"],
                    carrier=record["carrier"],
                    status=normalize_status(record["status"]),
                    contracted_amount_cents=normalize_money(
                        record["contracted_amount"]
                    ),
                    currency="USD",
                    promised_at=normalize_date(record["promised_at"])
                )

                db.add(order)
                imported += 1

            except Exception as error:
                db.add(QuarantineRecord(
                    batch_id=batch.id,
                    source_name="ERP",
                    raw_payload=record,
                    reason=str(error)
                ))
                quarantined += 1

        db.flush()

        # 5. Remove duplicate tracking events
        unique_events, duplicates, conflicts = deduplicate_records(
            events, "event_id"
        )

        skipped += len(duplicates)

        for conflict in conflicts:
            db.add(QuarantineRecord(
                batch_id=batch.id,
                source_name="TRACKING",
                raw_payload=conflict["record"],
                reason=conflict["reason"]
            ))
            quarantined += 1

        # 6. Import tracking events
        valid_order_ids = {
            order.order_id
            for order in db.query(Order).all()
        }

        for record in unique_events:
            try:
                validate_tracking_event(record)

                external_id = record["order_id"]

                event = TrackingEvent(
                    event_id=record["event_id"],
                    external_order_id=external_id,
                    order_id=(
                        external_id
                        if external_id in valid_order_ids
                        else None
                    ),
                    event_type=normalize_status(record["event_type"]),
                    occurred_at=normalize_date(record["occurred_at"]),
                    received_at=normalize_date(record["received_at"]),
                    raw_payload=record
                )

                db.add(event)
                imported += 1

            except Exception as error:
                db.add(QuarantineRecord(
                    batch_id=batch.id,
                    source_name="TRACKING",
                    raw_payload=record,
                    reason=str(error)
                ))
                quarantined += 1

        db.flush()

        # 7. Import invoices
        for record in invoices:
            try:
                validate_invoice(record)

                external_id = record["order_id"]

                invoice = Invoice(
                    invoice_id=record["invoice_id"],
                    external_order_id=external_id,
                    order_id=(
                        external_id
                        if external_id in valid_order_ids
                        else None
                    ),
                    amount_cents=normalize_money(record["amount"]),
                    currency=record["currency"].upper(),
                    invoice_date=normalize_date(record["invoice_date"]),
                    raw_payload=record
                )

                db.add(invoice)
                imported += 1

            except Exception as error:
                db.add(QuarantineRecord(
                    batch_id=batch.id,
                    source_name="BILLING",
                    raw_payload=record,
                    reason=str(error)
                ))
                quarantined += 1

        # 8. Save batch statistics
        batch.records_read = len(orders) + len(events) + len(invoices)
        batch.records_imported = imported
        batch.records_skipped = skipped
        batch.records_quarantined = quarantined
        batch.status = "COMPLETED"

        db.commit()

        print("Ingestion completed!")
        print("Imported:", imported)
        print("Skipped:", skipped)
        print("Quarantined:", quarantined)

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()