
from datetime import datetime
from sqlalchemy import String, Integer, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column
from app.database.base import Base


class Invoice(Base):
    __tablename__ = "invoices"

    invoice_id: Mapped[str] = mapped_column(
        String(100),
        primary_key=True
    )

    external_order_id: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )

    order_id: Mapped[str | None] = mapped_column(
        ForeignKey("orders.order_id"),
        nullable=True
    )

    amount_cents: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    currency: Mapped[str] = mapped_column(
        String(3),
        nullable=False
    )

    invoice_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False
    )

    raw_payload: Mapped[dict] = mapped_column(
        JSON,
        nullable=False
    )
