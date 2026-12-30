from sqlalchemy.orm import Session
from app.models.audit_log import AuditLog


DEFAULT_ACTOR = "Ops Analyst (Demo)"


def record_audit_log(
    db: Session,
    entity_type: str,
    entity_id: str,
    action: str,
    actor: str | None = None,
    previous_status: str | None = None,
    new_status: str | None = None,
    comment: str | None = None,
    details: dict | None = None,
) -> AuditLog:
    entry = AuditLog(
        entity_type=entity_type,
        entity_id=str(entity_id),
        action=action,
        actor=(actor or DEFAULT_ACTOR).strip() or DEFAULT_ACTOR,
        previous_status=previous_status,
        new_status=new_status,
        comment=comment.strip() if isinstance(comment, str) and comment.strip() else None,
        details=details,
    )
    db.add(entry)
    db.flush()
    return entry
