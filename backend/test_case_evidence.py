from app.database.connection import SessionLocal
from app.models.orders import Order
from app.models.invoice import Invoice
from app.models.tracking_event import TrackingEvent

db = SessionLocal()

order_ids = ["ORD-056", "ORD-044", "ORD-051"]

try:
    for order_id in order_ids:
        print("\n" + "=" * 40)
        print("ORDER:", order_id)

        order = db.query(Order).filter(
            Order.order_id == order_id
        ).first()

        print("Status:", order.status)
        print("Carrier:", order.carrier)
        print("Promised:", order.promised_at)

        invoice = db.query(Invoice).filter(
            Invoice.order_id == order_id
        ).first()

        print("Invoice ID:", invoice.invoice_id)
        print("Invoice date:", invoice.invoice_date)
        print("Contracted:", f"${order.contracted_amount_cents / 100:.2f}")
        print("Invoiced:", f"${invoice.amount_cents / 100:.2f}")

        events = (
            db.query(TrackingEvent)
            .filter(TrackingEvent.order_id == order_id)
            .order_by(TrackingEvent.occurred_at)
            .all()
        )

        print("Tracking events:")

        for event in events:
            print(event.event_type, event.occurred_at)

finally:
    db.close()