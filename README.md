# Ship Happens — Logistics Reconciliation & Risk Platform

Connects **ERP orders**, **carrier tracking webhooks**, and **billing invoices** to catch revenue leakage safely, calculate exact dollar exposure in Python/SQL, explain root causes with grounded AI verification, and hand operations a workflow they can act on immediately.

Built for the **SwiftShip Logistics** Forward Deployed Engineer assignment.

**Live App:** https://ship-happens-ten.vercel.app/  
**Walkthrough Video:** [Google Drive](https://drive.google.com/file/d/1ARVv2nUjKXYrkTmT81mQO0MP8uXpLXcc/view?usp=sharing) · [Download/Watch MP4 (Repo)](docs/assets/demo.mp4)  
**Additional Initiative (Antbox Website):** https://antbox-woad.vercel.app/

---

## Features

### Core Reconciliation Pipeline
- **Safe, idempotent ingestion:** Parses mixed date and currency formats, deduplicates exact repeat webhooks, quarantines malformed records (never silently drops data), and blocks duplicate batch imports via SHA-256 `batch_hash`.
- **Exact dollar math in Python/SQL:** Zero LLM estimation for totals or variances.
- **4 exception detectors:**
  - `SLA_BREACH` (delivered late or overdue open, segmented by Enterprise vs Standard)
  - `BILLING_OVERCHARGE` (rate overcharges above tolerance, duplicate invoices, cancelled-order invoices)
  - `STALLED_SHIPMENT` (>48 hours in transit without a new scan)
  - `ORPHAN_CONFLICT` (tracking/invoice referencing unknown ERP orders or contradictory status)
- **Reports & CSV exports:** Financial risk summary, exceptions ledger, orders, invoices, and quarantine exports.

### Operations Dashboard (React + Vite + Tailwind + FastAPI)
- **Overview:** KPI cards with sparklines, smooth monochrome area charts (Carrier, SLA, Type), ranked exposure breakdown, searchable recent exceptions, and quick pipeline navigation.
- **Exceptions Investigation Drawer:** Side-by-side ERP order, tracking timeline, invoice comparison, audit trail, and resolution actions (**Approve Dispute**, **Mark Resolved**, **Escalate**, **Reopen**).
- **Grounded AI Explanations:** On-demand root-cause analysis powered by Groq (`openai/gpt-oss-120b` / `openai/gpt-oss-20b` / `qwen/qwen3.8-27b`) with **4 automated grounding checks** (entity IDs, dollar figures, carrier attribution, risk framing) and deterministic **template fallback** if the API is unavailable or fails verification.
- **Complete Quarantine Management:** Inspect immutable **Original Raw Payload** and **Original Rejection Reason**, edit corrected JSON, validate, replay safely into the ingestion pipeline, preserve failed replay attempts (`FAILED_REPLAY`) with error history, and view full edit/replay audit logs.
- **Generate Data (Live Simulator):** Configurable synthetic batch generator (defaults to `160` orders, `500+` tracking events, `160+` invoices) with optional seed, 8 scenario toggles (late deliveries, overcharges, cancelled invoices, stalled shipments, orphans, duplicate webhooks, out-of-order events, invalid/malformed records), **Dirty Carrier Feed preset** (with renamed ERP column `contract_value`), **Preview before importing**, and duplicate-batch protection.
- **Light & Dark Mode** + **`⌘K` Command Palette** + fully responsive mobile/desktop layout.

---

## Project Structure

```text
ship-happens/
├── backend/              # FastAPI, SQLAlchemy, detectors, ingestion & LLM services
│   ├── app/
│   │   ├── api/          # REST endpoints (dashboard, exceptions, orders, tracking, invoices, quarantine, reports, audit-logs, simulation)
│   │   ├── detectors/    # SLA, billing, stalled, orphan/conflict rules
│   │   ├── models/       # SQLAlchemy ORM models
│   │   └── services/     # Pipeline, financial math, quarantine replay, grounded LLM explanations
│   └── requirements.txt
├── frontend/             # React 19 + TypeScript + Vite + Tailwind v4 + Recharts
│   └── src/
├── data/raw/             # Messy seed dataset (60 orders, 168 tracking events, 65 invoices)
└── docs/
    ├── CUSTOMER_HANDOVER.md
    ├── ROOT_CAUSE_ANALYSIS.md
    └── CUSTOMER_EMAILS.md
```

---

## Local Setup

### 1. Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create `backend/.env`:
```env
APP_NAME=Ship Happens
DATABASE_URL=sqlite:///./ship_happens.db
DEBUG=true
# Optional — falls back to deterministic template explanations if unset
GROQ_API_KEY=your_groq_api_key_here
```

Start the API server:
```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
API docs are available at `http://127.0.0.1:8000/docs`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173/`. Vite automatically proxies `/api` and `/health` to `http://127.0.0.1:8000` (for production builds, set `VITE_API_BASE_URL` to your deployed backend URL).

---

## Deliverables
- [Customer Handover Pack (VP of Operations)](docs/CUSTOMER_HANDOVER.md)
- [Root Cause Analysis — Top 3 Exceptions](docs/ROOT_CAUSE_ANALYSIS.md)
- [Ready-to-Send Carrier & Customer Emails](docs/CUSTOMER_EMAILS.md)

## Demo Video

- **[Watch / Download Walkthrough Video (MP4, 3m53s)](docs/assets/demo.mp4)**
- **[Watch on Google Drive](https://drive.google.com/file/d/1ARVv2nUjKXYrkTmT81mQO0MP8uXpLXcc/view?usp=sharing)**

Covers the Dashboard overview, exception investigation drawer with grounded LLM root-cause explanation (`Explain why`), resolution workflow, Light/Dark mode, English/Hindi localization, Orders, Tracking Events, Invoices (raw JSON inspector), Quarantine, Reports & CSV exports, Audit Log, Generate Data simulator, and the Excalidraw system design.

## Screenshots

### Operations Dashboard
![Ship Happens Operations Dashboard](docs/assets/frontend-overview.png)

### System Design
![Ship Happens System Design](docs/assets/system-design.jpg)
