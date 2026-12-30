
from app.database.connection import SessionLocal
from app.models import (
    DetectedException,
    Invoice,
    TrackingEvent,
    QuarantineRecord,
    Order,
    IngestionBatch,
)

db = SessionLocal()

try:
    # Delete dependent records first.
    db.query(DetectedException).delete(synchronize_session=False)
    db.query(Invoice).delete(synchronize_session=False)
    db.query(TrackingEvent).delete(synchronize_session=False)
    db.query(QuarantineRecord).delete(synchronize_session=False)
    db.query(Order).delete(synchronize_session=False)
    db.query(IngestionBatch).delete(synchronize_session=False)

    db.commit()
    print("Old synthetic data cleared successfully!")

except Exception:
    db.rollback()
    raise

finally:
    db.close()
