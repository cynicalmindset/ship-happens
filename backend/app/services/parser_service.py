# this file will bascially just read the data

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
RAW_DIR = ROOT / "data" / "raw"

def load_orders():
    with open(RAW_DIR / "erp_orders.csv",newline="") as file:
        return list(csv.DictReader(file))

def load_tracking_events():
    with open(RAW_DIR / "tracking_events.json",newline="") as file:
        return json.load(file)

def load_invoices():
    with open(RAW_DIR / "invoices.csv", newline="") as file:
        return list(csv.DictReader(file))