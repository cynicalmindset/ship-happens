
import csv
import json
import random
from pathlib import Path
from datetime import datetime, timedelta, timezone


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

random.seed(42)

ROOT = Path(__file__).resolve().parents[3]
RAW_DIR = ROOT / "data" / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

CARRIERS = ["FedEx", "DHL", "UPS", "BlueDart"]
TIERS = ["Enterprise", "Standard"]

BASE_DATE = datetime(2026, 12, 20, tzinfo=timezone.utc)


# --------------------------------------------------
# HELPER: MIXED DATE FORMATS
# --------------------------------------------------

def format_date(date, index):
    if index % 3 == 0:
        return date.strftime("%Y-%m-%dT%H:%M:%SZ")

    elif index % 3 == 1:
        return date.strftime("%d/%m/%Y %H:%M")

    else:
        return date.strftime("%m-%d-%Y %H:%M")


# --------------------------------------------------
# 1. GENERATE ERP ORDERS
# --------------------------------------------------

def generate_orders():
    orders = []

    for i in range(1, 61):
        created = BASE_DATE + timedelta(days=i % 4)
        promised = created + timedelta(days=2)

        if i <= 20:
            status = "Delivered"
        elif i <= 40:
            status = "InTransit"
        else:
            status = "Cancelled"

        amount = random.choice([75, 100, 125, 150, 200])

        orders.append({
            "order_id": f"ORD-{i:03}",
            "customer_tier": random.choice(TIERS),
            "carrier": random.choice(CARRIERS),
            "status": status,
            "contracted_amount": amount,
            "currency": "USD",
            "promised_at": format_date(promised, i),
            "created_at": format_date(created, i + 1)
        })

    path = RAW_DIR / "erp_orders.csv"

    with open(path, "w", newline="") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=orders[0].keys()
        )
        writer.writeheader()
        writer.writerows(orders)

    print(f"Generated {len(orders)} ERP orders")


# --------------------------------------------------
# 2. GENERATE TRACKING EVENTS
# --------------------------------------------------

def generate_tracking():
    events = []

    for i in range(1, 61):
        order_id = f"ORD-{i:03}"
        created = BASE_DATE + timedelta(days=i % 4)

        # Delivered orders: 6 deliberately late.
        if i <= 20:
            promised = created + timedelta(days=2)
            late = (i % 3 == 0)

            if late:
                delivered = promised + timedelta(days=1)
            else:
                delivered = promised - timedelta(hours=6)

            event_times = [
                created + timedelta(hours=1),
                delivered - timedelta(hours=18),
                delivered - timedelta(hours=6),
                delivered
            ]

            event_types = [
                "PickedUp",
                "InTransit",
                "OutForDelivery",
                "Delivered"
            ]

        # In-transit orders: 10 stalled, 10 recent.
        elif i <= 40:
            if i <= 30:
                last_update = datetime(
                    2026, 12, 25,
                    tzinfo=timezone.utc
                )
            else:
                last_update = datetime(
                    2026, 12, 29,
                    tzinfo=timezone.utc
                )

            event_times = [
                created + timedelta(hours=1),
                last_update
            ]

            event_types = [
                "PickedUp",
                "InTransit"
            ]

        # Cancelled orders.
        else:
            event_times = [
                created + timedelta(hours=1),
                created + timedelta(hours=12)
            ]

            event_types = [
                "PickedUp",
                "InTransit"
            ]

            # Three deliberate status conflicts:
            # ERP says Cancelled, tracking says Delivered.
            if i <= 43:
                event_types.append("Delivered")
                event_times.append(
                    created + timedelta(days=1)
                )

        for j, event_type in enumerate(event_types):
            occurred = event_times[j]

            events.append({
                "event_id": f"EVT-{i:03}-{j:02}",
                "order_id": order_id,
                "event_type": event_type,
                "occurred_at": format_date(
                    occurred,
                    i + j
                ),
                "received_at": format_date(
                    occurred + timedelta(minutes=10),
                    i + j + 1
                )
            })

    # Five orphan tracking records.
    for i in range(1, 6):
        events.append({
            "event_id": f"EVT-ORPHAN-{i}",
            "order_id": f"ORD-UNKNOWN-{i}",
            "event_type": "InTransit",
            "occurred_at": "2026-12-28T10:00:00Z",
            "received_at": "2026-12-28T10:15:00Z"
        })

    # One duplicate webhook with the exact same event ID and payload.
    events.append(events[0].copy())

    # Randomize arrival order to simulate out-of-order webhooks.
    random.shuffle(events)

    path = RAW_DIR / "tracking_events.json"

    with open(path, "w") as file:
        json.dump(events, file, indent=2)

    print(f"Generated {len(events)} tracking events")


# --------------------------------------------------
# 3. GENERATE INVOICES
# --------------------------------------------------

def generate_invoices():
    invoices = []

    with open(RAW_DIR / "erp_orders.csv", newline="") as file:
        orders = list(csv.DictReader(file))

    for i, order in enumerate(orders, start=1):
        contracted_amount = float(
            order["contracted_amount"]
        )

        invoice_amount = contracted_amount

        # Every fifth invoice is overcharged by $35.
        if i % 5 == 0:
            invoice_amount += 35

        invoice_date = BASE_DATE + timedelta(days=i % 10)

        # Mix invoice amount formats.
        if i % 2 == 0:
            formatted_amount = f"${invoice_amount:.2f}"
        else:
            formatted_amount = f"{invoice_amount:.2f}"

        invoices.append({
            "invoice_id": f"INV-{i:03}",
            "order_id": order["order_id"],
            "amount": formatted_amount,
            "currency": "USD",
            "invoice_date": format_date(invoice_date, i)
        })

    # Five orphan invoices.
    for i in range(1, 6):
        invoices.append({
            "invoice_id": f"INV-ORPHAN-{i}",
            "order_id": f"ORD-UNKNOWN-{i}",
            "amount": "250.00",
            "currency": "USD",
            "invoice_date": "2026-12-28"
        })

    path = RAW_DIR / "invoices.csv"

    with open(path, "w", newline="") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=invoices[0].keys()
        )
        writer.writeheader()
        writer.writerows(invoices)

    print(f"Generated {len(invoices)} invoices")


# --------------------------------------------------
# MAIN
# --------------------------------------------------

if __name__ == "__main__":
    generate_orders()
    generate_tracking()
    generate_invoices()

    print("\nSeed data generated successfully!")
