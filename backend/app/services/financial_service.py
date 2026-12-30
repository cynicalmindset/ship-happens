from collections import defaultdict

from app.models.detected_exception import DetectedException
from app.models.orders import Order
from app.models.quarantine import QuarantineRecord


def _serialize_exception_brief(exception: DetectedException, orders_map: dict[str, Order]) -> dict:
    evidence = exception.evidence or {}
    order = orders_map.get(exception.order_id) if exception.order_id else None
    carrier = evidence.get("carrier") or (order.carrier if order else None) or "Unknown"
    customer_tier = evidence.get("customer_tier") or (order.customer_tier if order else None) or "Unknown"
    effective_order_id = exception.order_id or evidence.get("external_order_id") or "—"
    return {
        "id": exception.id,
        "order_id": exception.order_id,
        "effective_order_id": effective_order_id,
        "exception_type": exception.exception_type,
        "severity": exception.severity,
        "description": exception.description,
        "financial_impact_cents": exception.financial_impact_cents,
        "currency": exception.currency,
        "status": exception.status,
        "carrier": carrier,
        "customer_tier": customer_tier,
        "evidence": evidence,
        "created_at": exception.created_at.isoformat() if exception.created_at else None,
        "has_confirmed_financial_impact": exception.financial_impact_cents > 0,
    }


def calculate_financial_summary(db):
    exceptions = db.query(DetectedException).all()
    orders = db.query(Order).all()
    orders_map = {o.order_id: o for o in orders}

    by_type = defaultdict(int)
    by_carrier = defaultdict(int)
    counts = defaultdict(int)
    carrier_counts = defaultdict(int)

    confirmed_billing_exposure_cents = 0
    unmatched_invoice_exposure_cents = 0
    operational_risk_count = 0

    status_counts = defaultdict(int)
    billing_breakdown = {
        "cancelled_shipment_count": 0,
        "cancelled_shipment_cents": 0,
        "duplicate_invoice_count": 0,
        "duplicate_invoice_cents": 0,
        "overcharge_over_tolerance_count": 0,
        "overcharge_over_tolerance_cents": 0,
    }

    for exception in exceptions:
        amount = exception.financial_impact_cents
        exception_type = exception.exception_type
        evidence = exception.evidence or {}
        order = orders_map.get(exception.order_id) if exception.order_id else None
        carrier = evidence.get("carrier") or (order.carrier if order else None) or "Unknown"

        by_type[exception_type] += amount
        by_carrier[carrier] += amount
        counts[exception_type] += 1
        carrier_counts[carrier] += 1
        status_counts[exception.status] += 1

        if amount > 0:
            if exception_type == "BILLING_OVERCHARGE":
                confirmed_billing_exposure_cents += amount
            elif exception_type == "ORPHAN_CONFLICT":
                unmatched_invoice_exposure_cents += amount
        else:
            operational_risk_count += 1

        if exception_type == "BILLING_OVERCHARGE":
            desc = (exception.description or "").lower()
            if "cancelled" in desc:
                billing_breakdown["cancelled_shipment_count"] += 1
                billing_breakdown["cancelled_shipment_cents"] += amount
            elif "duplicate" in desc:
                billing_breakdown["duplicate_invoice_count"] += 1
                billing_breakdown["duplicate_invoice_cents"] += amount
            else:
                billing_breakdown["overcharge_over_tolerance_count"] += 1
                billing_breakdown["overcharge_over_tolerance_cents"] += amount

    top_fixes = sorted(
        exceptions,
        key=lambda item: (item.financial_impact_cents, 1 if item.severity == "HIGH" else 0),
        reverse=True
    )[:3]

    total_risk = sum(by_type.values())

    # Enterprise vs Standard SLA breakdown
    tier_totals = {"Enterprise": 0, "Standard": 0}
    for o in orders:
        if o.customer_tier in tier_totals:
            tier_totals[o.customer_tier] += 1

    tier_sla = {
        tier: {
            "tier": tier,
            "total_orders": tier_totals[tier],
            "sla_breaches": 0,
            "delivered_late": 0,
            "overdue_not_delivered": 0,
            "breach_rate_pct": 0.0,
        }
        for tier in ["Enterprise", "Standard"]
    }

    for exception in exceptions:
        if exception.exception_type != "SLA_BREACH":
            continue
        order = orders_map.get(exception.order_id) if exception.order_id else None
        tier = (exception.evidence or {}).get("customer_tier") or (order.customer_tier if order else None)
        if tier in tier_sla:
            tier_sla[tier]["sla_breaches"] += 1
            desc = (exception.description or "").lower()
            if "overdue" in desc:
                tier_sla[tier]["overdue_not_delivered"] += 1
            else:
                tier_sla[tier]["delivered_late"] += 1

    for tier, stats in tier_sla.items():
        if stats["total_orders"] > 0:
            stats["breach_rate_pct"] = round(
                (stats["sla_breaches"] / stats["total_orders"]) * 100, 1
            )

    carrier_exposure_list = sorted(
        [
            {
                "carrier": carrier,
                "exposure_cents": amount,
                "exception_count": carrier_counts[carrier],
            }
            for carrier, amount in by_carrier.items()
        ],
        key=lambda x: x["exposure_cents"],
        reverse=True,
    )

    quarantine_by_status = defaultdict(int)
    for q in db.query(QuarantineRecord).all():
        quarantine_by_status[getattr(q, "status", "QUARANTINED") or "QUARANTINED"] += 1

    return {
        "total_risk_cents": total_risk,
        "confirmed_billing_exposure_cents": confirmed_billing_exposure_cents,
        "unmatched_invoice_exposure_cents": unmatched_invoice_exposure_cents,
        "total_monetized_exposure_cents": total_risk,
        "operational_risk_count": operational_risk_count,
        "by_type": dict(by_type),
        "by_carrier": dict(by_carrier),
        "counts": dict(counts),
        "status_counts": dict(status_counts),
        "top_fixes": top_fixes,
        "top_fixes_serialized": [_serialize_exception_brief(e, orders_map) for e in top_fixes],
        "carrier_exposure_list": carrier_exposure_list,
        "tier_sla_breakdown": list(tier_sla.values()),
        "billing_breakdown": billing_breakdown,
        "quarantine_by_status": dict(quarantine_by_status),
    }
