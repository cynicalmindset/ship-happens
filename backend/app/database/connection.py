import os
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import NullPool

from app.config import settings

database_url = settings.DATABASE_URL
is_postgres = database_url.startswith(("postgresql://", "postgresql+"))
is_transaction_pooler = is_postgres and (
    bool(os.getenv("VERCEL")) or ":6543" in database_url
)

engine_kwargs = {}

if is_postgres:
    connect_args = {"connect_timeout": 5}
    if not database_url.startswith("postgresql+psycopg2"):
        connect_args["prepare_threshold"] = None
    engine_kwargs["connect_args"] = connect_args

if is_transaction_pooler:
    engine_kwargs["poolclass"] = NullPool
else:
    engine_kwargs["pool_pre_ping"] = True

engine = create_engine(database_url, **engine_kwargs)

SessionLocal = sessionmaker(
    bind = engine,
    autoflush=False,
    autocommit=False
)


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()

def test_connection():
    with engine.connect() as connection:
        result = connection.execute(text("SELECT 1"))
        return result.scalar()