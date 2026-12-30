from app.database.connection import SessionLocal
from app.services.reconciliation_service import run_reconciliation
from app.models.detected_exception import DetectedException

db = SessionLocal()

try:
    total = run_reconciliation(db)

    print("Reconciliation completed!")
    print("Total exceptions:", total)

    exceptions = db.query(DetectedException).all()

    print("\nException breakdown:")

    counts = {}

    for exception in exceptions:
        counts[exception.exception_type] = (
            counts.get(exception.exception_type, 0) + 1
        )

    for exception_type, count in counts.items():
        print(exception_type, count)

    total_risk = sum(
        exception.financial_impact_cents
        for exception in exceptions
    )

    print(f"\nTotal financial risk: ${total_risk / 100:.2f}")

finally:
    db.close()