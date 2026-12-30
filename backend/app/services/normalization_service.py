from datetime import datetime, timezone


def normalize_date(value: str) -> datetime:
    if not isinstance(value, str):
        raise ValueError(f"Invalid date format: {value}")

    formats = [
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%dT%H:%M:%S%z",
        "%d/%m/%Y %H:%M",
        "%m-%d-%Y %H:%M",
        "%Y-%m-%d",
    ]

    for date_format in formats:
        try:
            parsed = datetime.strptime(value.strip(), date_format)
            if parsed.tzinfo is None:
                return parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc)
        except ValueError:
            continue

    raise ValueError(f"Invalid date format: {value}")


def normalize_money(value) -> int:
    if value is None or isinstance(value, bool):
        raise ValueError(f"Invalid money value: {value}")

    if isinstance(value, (int, float)):
        amount = float(value)
    else:
        cleaned = str(value).replace("$", "").replace(",", "").strip()
        try:
            amount = float(cleaned)
        except ValueError:
            raise ValueError(f"Invalid money value: {value}")

    if amount < 0:
        raise ValueError(f"Money cannot be negative: {value}")

    return round(amount * 100)


def normalize_status(value: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"Unknown status: {value}")

    allowed = {
        "delivered",
        "intransit",
        "cancelled",
        "pickedup",
        "outfordelivery",
        "delayed",
    }

    normalized = value.strip().lower().replace(" ", "")

    if normalized not in allowed:
        raise ValueError(f"Unknown status: {value}")

    return normalized.upper()