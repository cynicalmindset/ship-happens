from app.database.connection import SessionLocal
from app.models.detected_exception import DetectedException

db = SessionLocal()

try:
    exceptions = (
        db.query(DetectedException)
        .filter(
            DetectedException.exception_type == "BILLING_OVERCHARGE"
        )
        .order_by(
            DetectedException.financial_impact_cents.desc()
        )
        .limit(5)
        .all()
    )

    for item in exceptions:
        print("\nOrder:", item.order_id)
        print("Description:", item.description)
        print("Impact:", f"${item.financial_impact_cents / 100:.2f}")
        print("Evidence:", item.evidence)

finally:
    db.close()