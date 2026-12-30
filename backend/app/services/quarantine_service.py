from app.models.quarantine import QuarantineRecord


def quarantine_record(db, source_name, raw_payload, reason, batch_id=None):
    record = QuarantineRecord(
        batch_id=batch_id,
        source_name=source_name,
        raw_payload=raw_payload,
        original_payload=raw_payload,
        reason=reason,
        original_reason=reason,
        status="QUARANTINED",
    )
    db.add(record)
    db.flush()
    return record
