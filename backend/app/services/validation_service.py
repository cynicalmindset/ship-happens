from app.services.normalization_service import (
    normalize_date,
    normalize_money,
    normalize_status,
)

def validate_order(record):
    required=[ "order_id",
           "customer_tier",
           "carrier",
           "status",
           "contracted_amount",
           "promised_at",]

    for field in required:
        if not record.get(field):
            raise ValueError(f"Missing required field: {field}")

    
    if record["customer_tier"] not in ["Enterprise", "Standard"]:
        raise ValueError(f"Invalid customer tier: {record['customer_tier']}")
        

    normalize_status(record["status"])
    normalize_date(record["promised_at"])
    normalize_money(record["contracted_amount"])

    return True




def validate_tracking_event(record):
    required = [
        "event_id",
        "order_id",
        "event_type",
        "occurred_at",
        "received_at",
    ]

    for field in required:
        if not record.get(field):
            raise ValueError(f"Missing required field: {field}")

    normalize_status(record["event_type"])
    normalize_date(record["occurred_at"])
    normalize_date(record["received_at"])
    
    return True


def validate_invoice(record):
    required = [
        "invoice_id",
        "order_id",
        "amount",
        "currency",
        "invoice_date",
    ]

    for field in required:
        if not record.get(field):
            raise ValueError(f"Missing required field: {field}")

    normalize_money(record["amount"])
    normalize_date(record["invoice_date"])

    if len(record["currency"]) != 3:
        raise ValueError(f"Invalid currency: {record['currency']}")

    return True