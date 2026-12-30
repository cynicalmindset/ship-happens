from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.ingestion_batch import IngestionBatch

router = APIRouter()


@router.get("/")
def list_batches(db: Session = Depends(get_db)):
    batches = (
        db.query(IngestionBatch)
        .order_by(IngestionBatch.created_at.desc(), IngestionBatch.id.desc())
        .all()
    )
    return [
        {
            "id": b.id,
            "source_name": b.source_name,
            "batch_hash": b.batch_hash,
            "status": b.status,
            "records_read": b.records_read,
            "records_imported": b.records_imported,
            "records_skipped": b.records_skipped,
            "records_quarantined": b.records_quarantined,
            "created_at": b.created_at.isoformat() if b.created_at else None,
        }
        for b in batches
    ]
