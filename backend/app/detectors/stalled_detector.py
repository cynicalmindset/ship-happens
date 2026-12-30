
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.orders import Order
from app.models.tracking_event import TrackingEvent


def detect_stalled_shipments(db: Session, now=None):

    if now is None:
        now = datetime.now(timezone.utc)

    orders = (
        db.query(Order)
        .filter(Order.status.ilike("InTransit"))
        .all()
    )

    exceptions = []

    for order in orders:

        events = (
            db.query(TrackingEvent)
            .filter(
                TrackingEvent.order_id == order.order_id
            )
            .all()
        )

        if not events:
            continue

        latest_event = max(
            events,
            key=lambda event: event.occurred_at
        )

        hours_since_update = (
            now - latest_event.occurred_at
        ).total_seconds() / 3600

        if hours_since_update > 48:

            exceptions.append({
                "exception_type": "STALLED_SHIPMENT",
                "order_id": order.order_id,
                "carrier": order.carrier,
                "severity": "HIGH",
                "description": (
                    f"No tracking update for "
                    f"{hours_since_update:.1f} hours"
                ),
                "last_tracking_update": latest_event.occurred_at,
                "hours_since_update": round(
                    hours_since_update, 2
                ),
                "financial_impact_cents": 0
            })

    return exceptions
