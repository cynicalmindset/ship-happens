from datetime import datetime
from sqlalchemy import String, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column
from app.database.base import Base


class TrackingEvent(Base):
    __tablename__ = "tracking_events"

    event_id: Mapped[str] = mapped_column(
        String(100), primary_key=True
    )

    external_order_id: Mapped[str] = mapped_column(
        String(100), nullable=False
    )

    order_id: Mapped[str | None] = mapped_column(
        ForeignKey("orders.order_id"), nullable=True
    )

    event_type: Mapped[str] = mapped_column(
        String(50), nullable=False
    )

    occurred_at: Mapped[datetime] = mapped_column(
        "occured_at", DateTime(timezone=True), nullable=False
    )

    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    raw_payload: Mapped[dict] = mapped_column(
        JSON, nullable=False
    )