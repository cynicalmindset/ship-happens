
from app.database.connection import SessionLocal
from app.detectors.billing_detector import detect_billing_overcharges

db = SessionLocal()

try:
    exceptions = detect_billing_overcharges(db)

    print("Billing exceptions found:", len(exceptions))

    total_at_risk = sum(
        item["financial_impact_cents"]
        for item in exceptions
    )

    print(f"Total at risk: ${total_at_risk / 100:.2f}")

    for exception in exceptions:
        print(
            exception["order_id"],
            exception["invoice_id"],
            exception["description"],
            f"${exception['financial_impact_cents'] / 100:.2f}"
        )

finally:
    db.close()
