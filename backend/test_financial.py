from app.database.connection import SessionLocal
from app.services.financial_service import calculate_financial_summary

db = SessionLocal()

try:
    result = calculate_financial_summary(db)

    print("\nTOTAL FINANCIAL RISK")
    print(f"${result['total_risk_cents'] / 100:.2f}")

    print("\nBREAKDOWN BY EXCEPTION TYPE")

    for name, amount in result["by_type"].items():
        print(f"{name}: ${amount / 100:.2f}")

    print("\nBREAKDOWN BY CARRIER")

    for name, amount in result["by_carrier"].items():
        print(f"{name}: ${amount / 100:.2f}")

    print("\nTOP 3 FIXES")

    for exception in result["top_fixes"]:
        print(
            exception.order_id or exception.evidence.get("external_order_id"),
            exception.description,
            f"${exception.financial_impact_cents / 100:.2f}"
        )

finally:
    db.close()