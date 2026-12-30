
from datetime import datetime, timezone

from app.database.connection import SessionLocal
from app.detectors.stalled_detector import detect_stalled_shipments

db = SessionLocal()

try:
    # Fixed reference time for our synthetic dataset.
    now = datetime(2026, 12, 30, 12, 0, tzinfo=timezone.utc)

    exceptions = detect_stalled_shipments(db, now=now)

    print("Stalled shipments found:", len(exceptions))

    for exception in exceptions:
        print(
            exception["order_id"],
            exception["description"]
        )

finally:
    db.close()
