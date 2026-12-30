from datetime import datetime, timezone
from sqlalchemy import String, Integer, DateTime
from sqlalchemy.orm import Mapped, mapped_column
from app.database.base import Base


class Order(Base):
    __tablename__ = "orders"

    order_id: Mapped[str] = mapped_column(String(50), primary_key=True)

    customer_tier: Mapped[str] = mapped_column(String(50), nullable=False)

    carrier: Mapped[str | None] = mapped_column(String(100), nullable=True)

    status: Mapped[str] = mapped_column(String(50), nullable=False)

    contracted_amount_cents: Mapped[int] = mapped_column(
        "amount", Integer, nullable=False
    )

    currency: Mapped[str] = mapped_column(
        String(3), default="USD", nullable=False
    )

    promised_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )