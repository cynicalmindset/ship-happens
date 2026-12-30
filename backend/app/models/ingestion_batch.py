
from datetime import datetime, timezone

from sqlalchemy import String, Integer, DateTime
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class IngestionBatch(Base):
    __tablename__ = "ingestion_batches"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True
    )

    source_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    batch_hash: Mapped[str] = mapped_column(
        String(64),
        unique=True,
        nullable=False
    )

    status: Mapped[str] = mapped_column(
        String(30),
        default="PROCESSING",
        nullable=False
    )

    records_read: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    records_imported: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    records_skipped: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    records_quarantined: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )
