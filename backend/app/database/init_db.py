from sqlalchemy import text
from app.database.base import Base
from app.database.connection import engine
from app import models  # noqa: F401


def ensure_schema_extensions():
    """Safely create new tables and add new columns without losing existing data."""
    Base.metadata.create_all(bind=engine)

    with engine.begin() as conn:
        dialect = engine.dialect.name
        if dialect == "postgresql":
            alter_statements = [
                "ALTER TABLE quarantine_records ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'QUARANTINED'",
                "ALTER TABLE quarantine_records ADD COLUMN IF NOT EXISTS replay_attempts INTEGER NOT NULL DEFAULT 0",
                "ALTER TABLE quarantine_records ADD COLUMN IF NOT EXISTS last_error VARCHAR(500)",
                "ALTER TABLE quarantine_records ADD COLUMN IF NOT EXISTS replayed_at TIMESTAMPTZ",
                "ALTER TABLE quarantine_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ",
                "ALTER TABLE quarantine_records ADD COLUMN IF NOT EXISTS original_payload JSON",
                "ALTER TABLE quarantine_records ADD COLUMN IF NOT EXISTS original_reason VARCHAR(500)",
            ]
            for stmt in alter_statements:
                conn.execute(text(stmt))
            conn.execute(text("UPDATE quarantine_records SET original_payload = raw_payload WHERE original_payload IS NULL"))
            conn.execute(text("UPDATE quarantine_records SET original_reason = reason WHERE original_reason IS NULL"))
        elif dialect == "sqlite":
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(quarantine_records)")).fetchall()
            }
            sqlite_alters = [
                ("status", "ALTER TABLE quarantine_records ADD COLUMN status VARCHAR(30) NOT NULL DEFAULT 'QUARANTINED'"),
                ("replay_attempts", "ALTER TABLE quarantine_records ADD COLUMN replay_attempts INTEGER NOT NULL DEFAULT 0"),
                ("last_error", "ALTER TABLE quarantine_records ADD COLUMN last_error VARCHAR(500)"),
                ("replayed_at", "ALTER TABLE quarantine_records ADD COLUMN replayed_at DATETIME"),
                ("updated_at", "ALTER TABLE quarantine_records ADD COLUMN updated_at DATETIME"),
                ("original_payload", "ALTER TABLE quarantine_records ADD COLUMN original_payload JSON"),
                ("original_reason", "ALTER TABLE quarantine_records ADD COLUMN original_reason VARCHAR(500)"),
            ]
            for col_name, stmt in sqlite_alters:
                if col_name not in cols:
                    conn.execute(text(stmt))
            conn.execute(text("UPDATE quarantine_records SET original_payload = raw_payload WHERE original_payload IS NULL"))
            conn.execute(text("UPDATE quarantine_records SET original_reason = reason WHERE original_reason IS NULL"))


def init_db():
    ensure_schema_extensions()
    print("All database tables created successfully!")
