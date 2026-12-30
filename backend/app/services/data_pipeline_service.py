import hashlib
import json
import random
import re
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.models import Order, TrackingEvent, Invoice, IngestionBatch, QuarantineRecord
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
from app.services.reconciliation_service import run_reconciliation
from app.services.audit_service import record_audit_log


CARRIERS = ["FedEx", "DHL", "UPS", "BlueDart"]
TIERS = ["Enterprise", "Standard"]


def _format_mixed_date(dt: datetime, idx: int) -> str:
    if idx % 3 == 0:
        return dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    elif idx % 3 == 1:
        return dt.strftime("%d/%m/%Y %H:%M")
    return dt.strftime("%m-%d-%Y %H:%M")


def compute_batch_hash(orders: list, tracking_events: list, invoices: list) -> str:
    canonical = json.dumps(
        {
            "orders": orders,
            "tracking_events": tracking_events,
            "invoices": invoices,
        },
        sort_keys=True,
        default=str,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _next_order_sequence(db: Session) -> int:
    max_num = 0
    for (oid,) in db.query(Order.order_id).all():
        m = re.match(r"^ORD-(\d+)$", oid or "")
        if m:
            num = int(m.group(1))
            if num > max_num:
                max_num = num
    return max(max_num + 1, 61)


def _next_invoice_sequence(db: Session) -> int:
    max_num = 0
    for (iid,) in db.query(Invoice.invoice_id).all():
        m = re.match(r"^INV-(\d+)$", iid or "")
        if m:
            num = int(m.group(1))
            if num > max_num:
                max_num = num
    return max(max_num + 1, 61)


def _next_orphan_suffix(db: Session, prefix: str = "SIM") -> str:
    # Deterministic when seed is provided? Callers pass rng token for full reproducibility.
    return f"{prefix}"


def build_synthetic_batch(
    db: Session,
    orders_count: int = 160,
    include_sla_breaches: bool = True,
    include_billing_overcharges: bool = True,
    include_cancelled_invoices: bool = True,
    include_stalled: bool = True,
    include_orphans: bool = True,
    include_duplicates: bool = True,
    include_out_of_order: bool = True,
    include_invalid_records: bool = True,
    orphans_count: int | None = None,
    duplicates_count: int | None = None,
    invalid_records_count: int | None = None,
    seed: int | None = None,
) -> dict:
    """Build a synthetic ERP + Tracking + Billing batch without mutating the DB."""
    if orders_count < 1 or orders_count > 500:
        raise ValueError("orders_count must be between 1 and 500")

    effective_orphans = (
        0 if not include_orphans else (orphans_count if orphans_count is not None else 1)
    )
    effective_duplicates = (
        0 if not include_duplicates else (duplicates_count if duplicates_count is not None else 1)
    )
    effective_invalid = (
        0
        if not include_invalid_records
        else (invalid_records_count if invalid_records_count is not None else 2)
    )

    if effective_orphans < 0 or effective_orphans > 20:
        raise ValueError("orphans_count must be between 0 and 20")
    if effective_duplicates < 0 or effective_duplicates > 20:
        raise ValueError("duplicates_count must be between 0 and 20")
    if effective_invalid < 0 or effective_invalid > 20:
        raise ValueError("invalid_records_count must be between 0 and 20")

    rng = random.Random(seed)
    token = f"S{seed}" if seed is not None else f"B{datetime.now(timezone.utc).strftime('%H%M%S')}"
    # Fixed hour anchor so SLA/stalled detectors work realistically and same-seed retries hash identically
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    base_date = now - timedelta(days=5)

    start_order_num = _next_order_sequence(db)
    start_inv_num = _next_invoice_sequence(db)

    orders: list[dict] = []
    tracking_events: list[dict] = []
    invoices: list[dict] = []

    late_deliveries_count = 0
    overcharges_count = 0
    cancelled_invoices_count = 0
    stalled_count = 0
    duplicate_invoices_count = 0

    for offset in range(orders_count):
        seq = start_order_num + offset
        order_id = f"ORD-{seq:03d}" if seed is None else f"ORD-{token}-{seq:03d}"
        inv_seq = start_inv_num + offset
        inv_id = f"INV-{inv_seq:03d}" if seed is None else f"INV-{token}-{inv_seq:03d}"
        evt_prefix = f"EVT-{seq:03d}" if seed is None else f"EVT-{token}-{seq:03d}"

        carrier = rng.choice(CARRIERS)
        tier = rng.choice(TIERS)
        amount = rng.choice([75, 100, 125, 150, 200, 250])
        created = base_date + timedelta(hours=offset * 2)
        promised = created + timedelta(days=2)

        # Determine scenario
        if include_stalled and offset % 4 == 1:
            status = "InTransit"
            last_update = now - timedelta(hours=rng.randint(56, 110))
            ev_list = [
                ("PickedUp", created + timedelta(hours=2)),
                ("InTransit", last_update),
            ]
            stalled_count += 1
        elif include_cancelled_invoices and offset % 5 == 4:
            status = "Cancelled"
            ev_list = [
                ("PickedUp", created + timedelta(hours=1)),
                ("InTransit", created + timedelta(hours=10)),
            ]
            cancelled_invoices_count += 1
        else:
            status = "Delivered"
            if include_sla_breaches and offset % 3 == 0:
                delivered = promised + timedelta(hours=rng.randint(12, 36))
                late_deliveries_count += 1
            else:
                delivered = promised - timedelta(hours=rng.randint(3, 12))
            ev_list = [
                ("PickedUp", created + timedelta(hours=1)),
                ("InTransit", delivered - timedelta(hours=18)),
                ("OutForDelivery", delivered - timedelta(hours=5)),
                ("Delivered", delivered),
            ]

        orders.append({
            "order_id": order_id,
            "customer_tier": tier,
            "carrier": carrier,
            "status": status,
            "contracted_amount": str(amount),
            "currency": "USD",
            "promised_at": _format_mixed_date(promised, offset),
            "created_at": _format_mixed_date(created, offset + 1),
        })

        for j, (etype, occ) in enumerate(ev_list):
            tracking_events.append({
                "event_id": f"{evt_prefix}-{j:02d}",
                "order_id": order_id,
                "event_type": etype,
                "occurred_at": _format_mixed_date(occ, offset + j),
                "received_at": _format_mixed_date(occ + timedelta(minutes=8), offset + j + 1),
            })

        inv_amount = float(amount)
        if include_billing_overcharges and status != "Cancelled" and offset % 3 == 1:
            inv_amount += rng.choice([25, 40, 65, 85])
            overcharges_count += 1

        invoices.append({
            "invoice_id": inv_id,
            "order_id": order_id,
            "amount": f"${inv_amount:.2f}" if offset % 2 == 0 else f"{inv_amount:.2f}",
            "currency": "USD",
            "invoice_date": _format_mixed_date(created + timedelta(days=1), offset),
        })

        # Occasional duplicate invoice for same order
        if include_billing_overcharges and offset == 0 and orders_count >= 3:
            invoices.append({
                "invoice_id": f"{inv_id}-DUP",
                "order_id": order_id,
                "amount": f"{amount:.2f}",
                "currency": "USD",
                "invoice_date": _format_mixed_date(created + timedelta(days=2), offset + 1),
            })
            duplicate_invoices_count += 1

    orphan_records_count = 0
    for i in range(effective_orphans):
        orphan_code = f"{token}-{rng.randint(100, 999)}-{i + 1}"
        tracking_events.append({
            "event_id": f"EVT-ORPH-{orphan_code}",
            "order_id": f"ORD-GHOST-{orphan_code}",
            "event_type": "InTransit",
            "occurred_at": _format_mixed_date(now - timedelta(hours=20 + i), i),
            "received_at": _format_mixed_date(now - timedelta(hours=19 + i), i),
        })
        invoices.append({
            "invoice_id": f"INV-ORPH-{orphan_code}",
            "order_id": f"ORD-GHOST-{orphan_code}",
            "amount": f"{rng.choice([180, 240, 320]):.2f}",
            "currency": "USD",
            "invoice_date": _format_mixed_date(now - timedelta(days=1), i),
        })
        orphan_records_count += 2

    duplicate_webhooks_count = 0
    if effective_duplicates > 0 and tracking_events:
        base_events = list(tracking_events)
        for i in range(effective_duplicates):
            tracking_events.append(base_events[i % len(base_events)].copy())
            duplicate_webhooks_count += 1

    invalid_injected = 0
    for i in range(effective_invalid):
        bad_id = f"{token}-{rng.randint(10, 99)}-{i + 1}"
        kind = i % 3
        if kind == 0:
            # Invalid date on order
            orders.append({
                "order_id": f"ORD-BAD-{bad_id}",
                "customer_tier": "Enterprise",
                "carrier": rng.choice(CARRIERS),
                "status": "InTransit",
                "contracted_amount": "150.00",
                "currency": "USD",
                "promised_at": "32/13/2026 99:99",
                "created_at": _format_mixed_date(now - timedelta(days=2), i),
            })
        elif kind == 1:
            # Negative malformed invoice amount
            invoices.append({
                "invoice_id": f"INV-BAD-{bad_id}",
                "order_id": orders[0]["order_id"],
                "amount": f"-{rng.choice([45, 75, 110])}.00",
                "currency": "USD",
                "invoice_date": _format_mixed_date(now - timedelta(days=1), i),
            })
        else:
            # Malformed tracking event (missing event_type + bad date)
            tracking_events.append({
                "event_id": f"EVT-BAD-{bad_id}",
                "order_id": orders[0]["order_id"],
                "event_type": "",
                "occurred_at": "not-a-valid-date",
                "received_at": _format_mixed_date(now - timedelta(hours=2), i),
            })
        invalid_injected += 1

    out_of_order_active = include_out_of_order and len(tracking_events) > 1
    if out_of_order_active:
        rng.shuffle(tracking_events)

    batch_hash = compute_batch_hash(orders, tracking_events, invoices)
    existing_batch = db.query(IngestionBatch).filter_by(batch_hash=batch_hash).first()

    return {
        "source_name": f"Synthetic Batch ({token})",
        "seed": seed,
        "batch_hash": batch_hash,
        "already_imported": existing_batch is not None,
        "existing_batch_id": existing_batch.id if existing_batch else None,
        "orders": orders,
        "tracking_events": tracking_events,
        "invoices": invoices,
        "counts": {
            "orders": len(orders),
            "tracking_events": len(tracking_events),
            "invoices": len(invoices),
            "total": len(orders) + len(tracking_events) + len(invoices),
        },
        "scenario_summary": {
            "late_deliveries": late_deliveries_count,
            "overcharges": overcharges_count,
            "duplicate_invoices": duplicate_invoices_count,
            "cancelled_invoices": cancelled_invoices_count,
            "stalled_shipments": stalled_count,
            "orphan_records": orphan_records_count,
            "duplicate_webhooks": duplicate_webhooks_count,
            "out_of_order_events": len(tracking_events) if out_of_order_active else 0,
            "invalid_records": invalid_injected,
        },
        "issues_injected": {
            "sla_breaches": include_sla_breaches,
            "billing_overcharges": include_billing_overcharges,
            "cancelled_invoices": include_cancelled_invoices,
            "stalled_shipments": include_stalled,
            "orphans": effective_orphans > 0,
            "duplicate_webhooks": effective_duplicates > 0,
            "out_of_order_events": out_of_order_active,
            "invalid_records": invalid_injected > 0,
        },
    }


def build_dirty_feed_batch(db: Session, seed: int | None = None) -> dict:
    """
    Generate a realistic dirty-feed batch exhibiting real-world integration failures:
    - Duplicate event IDs (exact + conflicting payloads)
    - Unknown order IDs (orphans)
    - Conflicting statuses (ERP Cancelled vs Tracking Delivered)
    - Invalid invoice amounts (negative & non-numeric)
    - Mixed date formats
    - Missing required fields
    - ERP record with a renamed column ('contract_value' instead of 'contracted_amount')
    """
    rng = random.Random(seed)
    token = f"DF{seed}" if seed is not None else f"DF{datetime.now(timezone.utc).strftime('%H%M%S')}"
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    base = now - timedelta(days=4)

    seq = _next_order_sequence(db)
    inv_seq = _next_invoice_sequence(db)

    o_ok = f"ORD-{token}-{seq:03d}"
    o_conflict = f"ORD-{token}-{seq + 1:03d}"
    o_renamed = f"ORD-{token}-{seq + 2:03d}"
    o_missing = f"ORD-{token}-{seq + 3:03d}"

    orders = [
        # 1. Valid order with mixed date format
        {
            "order_id": o_ok,
            "customer_tier": rng.choice(TIERS),
            "carrier": rng.choice(CARRIERS),
            "status": "InTransit",
            "contracted_amount": "$180.00",
            "currency": "USD",
            "promised_at": (base + timedelta(days=2)).strftime("%d/%m/%Y %H:%M"),
            "created_at": base.strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        # 2. Cancelled order that tracking will contradict with Delivered
        {
            "order_id": o_conflict,
            "customer_tier": "Enterprise",
            "carrier": rng.choice(CARRIERS),
            "status": "Cancelled",
            "contracted_amount": "220.00",
            "currency": "USD",
            "promised_at": (base + timedelta(days=2)).strftime("%m-%d-%Y %H:%M"),
            "created_at": base.strftime("%Y-%m-%d"),
        },
        # 3. ERP record with a RENAMED COLUMN ('contract_value' instead of 'contracted_amount')
        {
            "order_id": o_renamed,
            "customer_tier": "Standard",
            "carrier": "UPS",
            "status": "Delivered",
            "contract_value": "145.00",
            "currency": "USD",
            "promised_at": (base + timedelta(days=3)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "created_at": base.strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        # 4. ERP record with missing required field ('carrier')
        {
            "order_id": o_missing,
            "customer_tier": "Enterprise",
            "carrier": "",
            "status": "InTransit",
            "contracted_amount": "195.00",
            "currency": "USD",
            "promised_at": (base + timedelta(days=2)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "created_at": base.strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
    ]

    dup_evt_id = f"EVT-{token}-DUP-01"
    conflict_evt_id = f"EVT-{token}-CNF-01"

    dup_event = {
        "event_id": dup_evt_id,
        "order_id": o_ok,
        "event_type": "PickedUp",
        "occurred_at": (base + timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "received_at": (base + timedelta(hours=2, minutes=5)).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }

    tracking_events = [
        # Valid event + exact duplicate webhook
        dup_event,
        dup_event.copy(),
        # Conflicting duplicate event ID (same ID, different status/timestamp -> quarantined!)
        {
            "event_id": conflict_evt_id,
            "order_id": o_ok,
            "event_type": "InTransit",
            "occurred_at": (base + timedelta(hours=10)).strftime("%d/%m/%Y %H:%M"),
            "received_at": (base + timedelta(hours=10, minutes=12)).strftime("%d/%m/%Y %H:%M"),
        },
        {
            "event_id": conflict_evt_id,
            "order_id": o_ok,
            "event_type": "Delivered",
            "occurred_at": (base + timedelta(hours=12)).strftime("%m-%d-%Y %H:%M"),
            "received_at": (base + timedelta(hours=12, minutes=15)).strftime("%m-%d-%Y %H:%M"),
        },
        # Status conflict with ERP (Cancelled order marked Delivered)
        {
            "event_id": f"EVT-{token}-STAT-01",
            "order_id": o_conflict,
            "event_type": "Delivered",
            "occurred_at": (base + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "received_at": (base + timedelta(days=1, minutes=10)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        # Orphan tracking event (unknown order ID)
        {
            "event_id": f"EVT-{token}-ORPH-01",
            "order_id": f"ORD-UNKNOWN-{token}",
            "event_type": "InTransit",
            "occurred_at": (now - timedelta(hours=14)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "received_at": (now - timedelta(hours=13, minutes=50)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        # Missing required field (event_type missing)
        {
            "event_id": f"EVT-{token}-BAD-01",
            "order_id": o_ok,
            "event_type": "",
            "occurred_at": (now - timedelta(hours=5)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "received_at": (now - timedelta(hours=4)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        # Invalid date format
        {
            "event_id": f"EVT-{token}-BADDATE-01",
            "order_id": o_ok,
            "event_type": "Delayed",
            "occurred_at": "2026/99/99 not-a-date",
            "received_at": (now - timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
    ]

    invoices = [
        # Valid overcharged invoice (mixed date + currency format)
        {
            "invoice_id": f"INV-{token}-{inv_seq:03d}",
            "order_id": o_ok,
            "amount": "$235.00",
            "currency": "USD",
            "invoice_date": (base + timedelta(days=1)).strftime("%d/%m/%Y %H:%M"),
        },
        # Cancelled order invoice (billing overcharge)
        {
            "invoice_id": f"INV-{token}-{inv_seq + 1:03d}",
            "order_id": o_conflict,
            "amount": "220.00",
            "currency": "USD",
            "invoice_date": (base + timedelta(days=1)).strftime("%m-%d-%Y %H:%M"),
        },
        # Orphan invoice (unknown order ID)
        {
            "invoice_id": f"INV-{token}-ORPH-01",
            "order_id": f"ORD-UNKNOWN-{token}",
            "amount": "310.00",
            "currency": "USD",
            "invoice_date": now.strftime("%Y-%m-%d"),
        },
        # Invalid invoice amount (non-numeric)
        {
            "invoice_id": f"INV-{token}-BADAMT-01",
            "order_id": o_ok,
            "amount": "N/A_PENDING",
            "currency": "USD",
            "invoice_date": now.strftime("%Y-%m-%d"),
        },
        # Invalid invoice amount (negative)
        {
            "invoice_id": f"INV-{token}-NEG-01",
            "order_id": o_ok,
            "amount": "-75.50",
            "currency": "USD",
            "invoice_date": now.strftime("%Y-%m-%d"),
        },
        # Missing invoice field (currency invalid/missing)
        {
            "invoice_id": f"INV-{token}-CUR-01",
            "order_id": o_ok,
            "amount": "120.00",
            "currency": "",
            "invoice_date": now.strftime("%Y-%m-%d"),
        },
    ]

    rng.shuffle(tracking_events)
    batch_hash = compute_batch_hash(orders, tracking_events, invoices)
    already_imported = (
        db.query(IngestionBatch).filter_by(batch_hash=batch_hash).first() is not None
    )

    return {
        "source_name": f"Dirty Feed Simulation ({token})",
        "seed": seed,
        "batch_hash": batch_hash,
        "already_imported": already_imported,
        "orders": orders,
        "tracking_events": tracking_events,
        "invoices": invoices,
        "counts": {
            "orders": len(orders),
            "tracking_events": len(tracking_events),
            "invoices": len(invoices),
            "total": len(orders) + len(tracking_events) + len(invoices),
        },
        "fault_catalog": [
            {"type": "Renamed ERP Column", "detail": f"{o_renamed} uses 'contract_value' instead of 'contracted_amount'"},
            {"type": "Missing Required Field", "detail": f"{o_missing} missing carrier; event missing event_type; invoice missing currency"},
            {"type": "Duplicate Event ID", "detail": f"{dup_evt_id} sent twice with identical payload (deduplicated)"},
            {"type": "Conflicting Duplicate Event", "detail": f"{conflict_evt_id} sent with InTransit vs Delivered (quarantined)"},
            {"type": "Status Conflict", "detail": f"{o_conflict} is Cancelled in ERP but Delivered in tracking"},
            {"type": "Unknown Order ID (Orphan)", "detail": f"ORD-UNKNOWN-{token} referenced in tracking & invoice"},
            {"type": "Invalid Invoice Amounts", "detail": "'N/A_PENDING' and '-75.50' (quarantined)"},
            {"type": "Invalid & Mixed Date Formats", "detail": "ISO, DD/MM/YYYY, MM-DD-YYYY, YYYY-MM-DD + malformed '2026/99/99 not-a-date'"},
        ],
    }


def ingest_batch_payload(
    db: Session,
    source_name: str,
    orders: list[dict],
    tracking_events: list[dict],
    invoices: list[dict],
    actor: str | None = None,
    action_name: str = "IMPORT_DIRTY_FEED",
) -> dict:
    """
    Run any ERP + Tracking + Billing batch through the real ingestion pipeline:
    1. Hash check to prevent duplicate batch imports
    2. Normalize & validate orders, quarantine invalid/renamed-column rows
    3. Deduplicate tracking events (skip exact dupes, quarantine conflicts)
    4. Normalize & validate tracking events & invoices
    5. Run reconciliation service
    6. Record ingestion batch stats & audit log
    """
    batch_hash = compute_batch_hash(orders, tracking_events, invoices)

    existing_batch = db.query(IngestionBatch).filter_by(batch_hash=batch_hash).first()
    if existing_batch:
        return {
            "duplicate_batch": True,
            "message": f"Batch already imported (Batch #{existing_batch.id}). Duplicate import prevented.",
            "batch_id": existing_batch.id,
            "batch_hash": batch_hash,
            "records_read": existing_batch.records_read,
            "records_imported": 0,
            "records_skipped": existing_batch.records_read,
            "records_rejected": 0,
            "records_quarantined": 0,
        }

    batch = IngestionBatch(
        source_name=source_name,
        batch_hash=batch_hash,
        status="PROCESSING",
    )
    db.add(batch)
    db.flush()

    imported = 0
    skipped = 0
    quarantined = 0
    rejected = 0
    quarantine_reasons: list[dict] = []

    def _add_quarantine(src: str, raw: dict, reason: str):
        nonlocal quarantined, rejected
        reason_str = str(reason)[:500]
        db.add(QuarantineRecord(
            batch_id=batch.id,
            source_name=src,
            raw_payload=raw,
            original_payload=raw,
            reason=reason_str,
            original_reason=reason_str,
            status="QUARANTINED",
        ))
        quarantined += 1
        rejected += 1
        quarantine_reasons.append({"source": src, "reason": str(reason)[:200]})

    # 1. Orders
    existing_order_ids = {oid for (oid,) in db.query(Order.order_id).all()}
    for record in orders:
        try:
            # Surface renamed ERP column error explicitly
            if "contract_value" in record and "contracted_amount" not in record:
                raise ValueError("Renamed column detected: 'contract_value' should be 'contracted_amount'")
            if "shipment_id" in record and "order_id" not in record:
                raise ValueError("Renamed column detected: 'shipment_id' should be 'order_id'")

            validate_order(record)
            oid = str(record["order_id"]).strip()
            if oid in existing_order_ids:
                skipped += 1
                continue

            order = Order(
                order_id=oid,
                customer_tier=record["customer_tier"],
                carrier=record["carrier"],
                status=normalize_status(record["status"]),
                contracted_amount_cents=normalize_money(record["contracted_amount"]),
                currency=str(record.get("currency") or "USD").upper()[:3],
                promised_at=normalize_date(record["promised_at"]),
                created_at=(
                    normalize_date(record["created_at"])
                    if record.get("created_at")
                    else datetime.now(timezone.utc)
                ),
            )
            db.add(order)
            existing_order_ids.add(oid)
            imported += 1
        except Exception as exc:
            _add_quarantine("ERP", record, str(exc))

    db.flush()

    # 2. Deduplicate tracking events
    unique_events, duplicates, conflicts = deduplicate_records(tracking_events, "event_id")
    skipped += len(duplicates)

    for conflict in conflicts:
        _add_quarantine("TRACKING", conflict["record"], conflict["reason"])

    # 3. Tracking events
    existing_event_ids = {eid for (eid,) in db.query(TrackingEvent.event_id).all()}
    for record in unique_events:
        try:
            validate_tracking_event(record)
            eid = str(record["event_id"]).strip()
            if eid in existing_event_ids:
                skipped += 1
                continue

            external_id = str(record["order_id"]).strip()
            event = TrackingEvent(
                event_id=eid,
                external_order_id=external_id,
                order_id=external_id if external_id in existing_order_ids else None,
                event_type=normalize_status(record["event_type"]),
                occurred_at=normalize_date(record["occurred_at"]),
                received_at=normalize_date(record["received_at"]),
                raw_payload=record,
            )
            db.add(event)
            existing_event_ids.add(eid)
            imported += 1
        except Exception as exc:
            _add_quarantine("TRACKING", record, str(exc))

    db.flush()

    # 4. Invoices
    existing_invoice_ids = {iid for (iid,) in db.query(Invoice.invoice_id).all()}
    for record in invoices:
        try:
            validate_invoice(record)
            iid = str(record["invoice_id"]).strip()
            if iid in existing_invoice_ids:
                skipped += 1
                continue

            external_id = str(record["order_id"]).strip()
            invoice = Invoice(
                invoice_id=iid,
                external_order_id=external_id,
                order_id=external_id if external_id in existing_order_ids else None,
                amount_cents=normalize_money(record["amount"]),
                currency=str(record["currency"]).upper()[:3],
                invoice_date=normalize_date(record["invoice_date"]),
                raw_payload=record,
            )
            db.add(invoice)
            existing_invoice_ids.add(iid)
            imported += 1
        except Exception as exc:
            _add_quarantine("BILLING", record, str(exc))

    total_read = len(orders) + len(tracking_events) + len(invoices)
    batch.records_read = total_read
    batch.records_imported = imported
    batch.records_skipped = skipped
    batch.records_quarantined = quarantined
    batch.status = "COMPLETED"
    db.flush()

    exceptions_total = run_reconciliation(db)

    record_audit_log(
        db=db,
        entity_type="INGESTION_BATCH",
        entity_id=str(batch.id),
        action=action_name,
        actor=actor,
        previous_status=None,
        new_status="COMPLETED",
        comment=f"{source_name}: imported {imported}, skipped {skipped}, quarantined {quarantined}. Reconciliation found {exceptions_total} exceptions.",
        details={
            "batch_hash": batch_hash[:16],
            "records_read": total_read,
            "records_imported": imported,
            "records_skipped": skipped,
            "records_quarantined": quarantined,
            "exceptions_total": exceptions_total,
        },
    )

    db.commit()

    return {
        "duplicate_batch": False,
        "batch_id": batch.id,
        "source_name": source_name,
        "batch_hash": batch_hash,
        "status": "COMPLETED",
        "records_read": total_read,
        "records_imported": imported,
        "records_skipped": skipped,
        "records_rejected": rejected,
        "records_quarantined": quarantined,
        "exceptions_total": exceptions_total,
        "quarantine_reasons": quarantine_reasons,
    }
