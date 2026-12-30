def deduplicate_records(records, id_field):
    unique_records = {}
    duplicates = []
    conflicts = []

    for record in records:
        record_id = record.get(id_field)

        if not record_id:
            conflicts.append({
                "record": record,
                "reason": f"Missing ID field: {id_field}"
            })
            continue

        if record_id not in unique_records:
            unique_records[record_id] = record

        elif unique_records[record_id] == record:
            duplicates.append(record)

        else:
            conflicts.append({
                "record": record,
                "reason": f"Conflicting duplicate ID: {record_id}"
            })

    return list(unique_records.values()), duplicates, conflicts