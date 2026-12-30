
from sqlalchemy.orm import Session

from app.models.orders import Order
from app.models.tracking_event import TrackingEvent
from app.models.invoice import Invoice


def detect_orphans_and_conflicts(db: Session):

    orders = {
        order.order_id: order
        for order in db.query(Order).all()
    }

    tracking_events = db.query(TrackingEvent).all()
    invoices = db.query(Invoice).all()

    exceptions = []

    for event in tracking_events:

        if event.order_id not in orders:

            exceptions.append({
                "exception_type": "ORPHAN_CONFLICT",
                "order_id": event.external_order_id,
                "record_id": event.event_id,
                "carrier": None,
                "severity": "HIGH",
                "description": "Tracking event has no matching ERP order",
                "financial_impact_cents": 0
            })


    for invoice in invoices:

        if invoice.order_id not in orders:

            exceptions.append({
                "exception_type": "ORPHAN_CONFLICT",
                "order_id": invoice.external_order_id,
                "record_id": invoice.invoice_id,
                "carrier": None,
                "severity": "HIGH",
                "description": "Invoice has no matching ERP order",
                "financial_impact_cents": invoice.amount_cents
            })


    for event in tracking_events:

        order = orders.get(event.order_id)

        if order is None:
            continue

        if (
            order.status.upper() == "CANCELLED"
            and event.event_type.upper() == "DELIVERED"
        ):

            exceptions.append({
                "exception_type": "ORPHAN_CONFLICT",
                "order_id": order.order_id,
                "record_id": event.event_id,
                "carrier": order.carrier,
                "severity": "HIGH",
                "description": (
                    "ERP says Cancelled but tracking says Delivered"
                ),
                "financial_impact_cents": 0
            })

    return exceptions
