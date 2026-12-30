
from app.database.connection import SessionLocal
from app.detectors.orphan_detector import detect_orphans_and_conflicts

db = SessionLocal()

try:
    exceptions = detect_orphans_and_conflicts(db)

    print("Orphan/conflict exceptions:", len(exceptions))

    for exception in exceptions:
        print(
            exception["order_id"],
            exception["record_id"],
            exception["description"],
            f"${exception['financial_impact_cents'] / 100:.2f}"
        )

finally:
    db.close()
