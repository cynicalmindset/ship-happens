from app.database.connection import SessionLocal
from app.detectors.sla_detector import detect_sla_breaches

db = SessionLocal()

try:
    exceptions = detect_sla_breaches(db)

    print("SLA breaches found:", len(exceptions))

    for exception in exceptions:
        print(
            exception["order_id"],
            exception["customer_tier"],
            exception["description"]
        )

finally:
    db.close()