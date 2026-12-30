
from collections import defaultdict

from sqlalchemy.orm import Session

from app.models.orders import Order
from app.models.invoice import Invoice


# Allow a $5 difference before flagging an overcharge.
TOLERANCE_CENTS = 500


def detect_billing_overcharges(db: Session):
    orders = {
        order.order_id: order
        for order in db.query(Order).all()
    }

    invoices = db.query(Invoice).all()

    invoices_by_order = defaultdict(list)

    for invoice in invoices:
        invoices_by_order[invoice.order_id].append(invoice)

    exceptions = []

    for invoice in invoices:

        order = orders.get(invoice.order_id)

        # Invoice has no matching ERP order.
        if order is None:
            continue  # Orphan detector handles this.

        # A cancelled shipment should not be billed.
        if order.status.upper() == "CANCELLED":
            exceptions.append({
                "exception_type": "BILLING_OVERCHARGE",
                "order_id": order.order_id,
                "invoice_id": invoice.invoice_id,
                "carrier": order.carrier,
                "severity": "HIGH",
                "description": "Invoice issued for cancelled shipment",
                "contracted_amount_cents": order.contracted_amount_cents,
                "invoiced_amount_cents": invoice.amount_cents,
                "financial_impact_cents": invoice.amount_cents
            })
            continue

        # Check duplicate invoices for the same shipment.
        order_invoices = invoices_by_order[order.order_id]

        if len(order_invoices) > 1:
            # First invoice is treated as the original.
            if invoice.invoice_id != order_invoices[0].invoice_id:
                exceptions.append({
                    "exception_type": "BILLING_OVERCHARGE",
                    "order_id": order.order_id,
                    "invoice_id": invoice.invoice_id,
                    "carrier": order.carrier,
                    "severity": "HIGH",
                    "description": "Duplicate invoice for shipment",
                    "contracted_amount_cents": order.contracted_amount_cents,
                    "invoiced_amount_cents": invoice.amount_cents,
                    "financial_impact_cents": invoice.amount_cents
                })
                continue

        # Check ordinary overcharges.
        difference = (
            invoice.amount_cents
            - order.contracted_amount_cents
        )

        if difference > TOLERANCE_CENTS:
            exceptions.append({
                "exception_type": "BILLING_OVERCHARGE",
                "order_id": order.order_id,
                "invoice_id": invoice.invoice_id,
                "carrier": order.carrier,
                "severity": "HIGH",
                "description": "Invoice exceeds contracted amount beyond tolerance",
                "contracted_amount_cents": order.contracted_amount_cents,
                "invoiced_amount_cents": invoice.amount_cents,
                "financial_impact_cents": (
                    difference - TOLERANCE_CENTS
                )
            })

    return exceptions
