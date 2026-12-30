
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.orders import Order
from app.models.tracking_event import TrackingEvent


def detect_sla_breaches(db: Session, now=None):
    if now is None:
        now = datetime.now(timezone.utc)

    orders = db.query(Order).all()
    exceptions = []

    for order in orders:
        if order.status.upper() == "CANCELLED":
            continue

        delivery_events = (
            db.query(TrackingEvent)
            .filter(
                TrackingEvent.order_id == order.order_id,
                TrackingEvent.event_type.ilike("DELIVERED")
            )
            .all()
        )

        if delivery_events:
           
            delivered_at = max(
                event.occurred_at for event in delivery_events
            )

            if delivered_at > order.promised_at:
                reason = "Delivered after promised date"
            else:
                continue

        else:
            delivered_at = None

          
            if now > order.promised_at:
                reason = "Shipment overdue and not delivered"
            else:
                continue

        exceptions.append({
            "exception_type": "SLA_BREACH",
            "order_id": order.order_id,
            "carrier": order.carrier,
            "customer_tier": order.customer_tier,
            "severity": (
                "HIGH"
                if order.customer_tier.upper() == "ENTERPRISE"
                else "MEDIUM"
            ),
            "description": reason,
            "promised_at": order.promised_at,
            "delivered_at": delivered_at,
            "financial_impact_cents": 0
        })

    return exceptions
