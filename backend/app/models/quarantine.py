
from datetime import datetime, timezone

from sqlalchemy import String, Integer, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class QuarantineRecord(Base):
    __tablename__ = "quarantine_records"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True
    )

    batch_id: Mapped[int | None] = mapped_column(
        ForeignKey("ingestion_batches.id"),
        nullable=True
    )

    source_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    raw_payload: Mapped[dict] = mapped_column(
        JSON,
        nullable=False
    )

    original_payload: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True
    )

    reason: Mapped[str] = mapped_column(
        String(500),
        nullable=False
    )

    original_reason: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True
    )

    status: Mapped[str] = mapped_column(
        String(30),
        default="QUARANTINED",
        nullable=False
    )

    replay_attempts: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    last_error: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True
    )

    replayed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )
