# SwiftShip Logistics — Customer Handover Pack

**Prepared for:** VP of Operations, SwiftShip Logistics  
**Prepared by:** Forward Deployed Engineering Team  
**Date:** December 31, 2026  
**System:** Ship Happens — Logistics Reconciliation & Risk Platform  

---

## 1. Where the Money Is Going

We connected SwiftShip’s three disconnected systems — **ERP orders**, **carrier tracking webhooks**, and **billing invoices** — using fixed, auditable rules calculated directly in Python and SQL. No AI or LLM calculates any dollar amount.

Across the **84 orders, 250 tracking events, and 93 invoices** currently loaded in the system, reconciliation flagged **109 exceptions** and **4 quarantined records**:

| Category | Count | Dollar Exposure (USD) | Classification |
| --- | ---: | ---: | --- |
| **Confirmed billing exceptions** | 38 | **$3,830.00** | Verified overcharges, duplicates & cancelled-order bills |
| **Unmatched (orphan) invoices** | 14 | **$1,750.00** | Invoices with no matching ERP order |
| **Total monetized exposure** | **52** | **$5,580.00** | Direct cash at risk |
| SLA breaches (late / overdue) | 38 | — | Operational risk (no assumed penalty) |
| Stalled shipments (>48h no scan) | 16 | — | Operational risk |
| Orphan tracking / status conflicts | 3 | — | Data integrity risk |

> **Baseline transparency:** The original 60-order seed batch (60 orders, 168 tracking events, 65 invoices) accounts for **$4,230.00** ($2,980.00 confirmed billing + $1,250.00 unmatched invoices, 26 SLA breaches, and 10 stalled shipments). The remaining **$1,350.00** comes from two synthetic test batches loaded during live pipeline validation. All figures below reflect the full current database and are based on synthetic sample data, not yet confirmed monthly savings.

### Exposure by Carrier

| Carrier | Exceptions | Monetized Exposure |
| --- | ---: | ---: |
| **Unknown (unmatched ERP)** | 14 | **$1,750.00** |
| **DHL** | 28 | **$1,490.00** |
| **FedEx** | 28 | **$1,225.00** |
| **UPS** | 24 | **$670.00** |
| **BlueDart** | 15 | **$445.00** |
| **Total** | **109** | **$5,580.00** |

### SLA Breach Breakdown by Customer Tier

| Customer Tier | Total Orders | SLA Breaches | Delivered Late | Overdue Open | Breach Rate |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Enterprise** | 47 | 18 | 5 | 13 | **38.3%** |
| **Standard** | 37 | 20 | 7 | 13 | **54.1%** |

---

## 2. Top 3 Fixes Ranked by Dollar Impact

| Rank | Fix | Cases | Dollar Impact | Action |
| --- | --- | ---: | ---: | --- |
| **1** | **Stop paying invoices on cancelled orders** | 22 | **$3,050.00** | Hold payment until carriers provide proof of delivery; dispute confirmed cancellations (e.g., `ORD-065`/`INV-065`, `ORD-056`/`INV-056`, `ORD-044`/`INV-044`, `ORD-051`/`INV-051`). |
| **2** | **Block & reconcile unmatched (orphan) invoices** | 14 | **$1,750.00** | Require a valid ERP order ID before payment approval. Check whether missing orders failed ingestion or were billed under the wrong reference (e.g., `INV-ORPH-B203800-222` for `$320.00`). |
| **3** | **Recover rate overcharges & duplicate invoices** | 16 | **$780.00** | Claim back the **$505.00** billed above contracted rates (14 invoices) and **$275.00** in duplicate invoices (2 invoices). |

Together, these three fixes account for **100% ($5,580.00)** of the identified dollar exposure. *(Once connected to SwiftShip’s live production volume, compare recovered credits monthly against your estimated $18,000/month leakage baseline.)*

---

## 3. Day 1 and the Next 30 Days

### What Works Today (Day 1)
- Automated ingestion with deduplication, mixed date/currency parsing, and a permanent quarantine queue (**nothing is dropped or duplicated**).
- Automated reconciliation across all four exception types with exact SQL/Python dollar math.
- Live dashboard with carrier, tier, type, severity, and status filters; side-by-side ERP, tracking, and invoice inspection; CSV exports.
- Action workflow (**Approve Dispute**, **Mark Resolved**, **Escalate**, **Reopen**) saved to an immutable audit log.
- Quarantine repair editor with dry-run validation, safe replay, preserved original payloads, and full replay history.
- Grounded AI root-cause explanations with automated fact checks and instant template fallback.

### Weeks 2–4 (Requires SwiftShip IT, Finance & Carrier Access)
1. **ERP integration (IT):** Read-only API or scheduled daily CSV/SFTP export of orders, contracted rates, cancellation timestamps, and customer tiers.
2. **Carrier feeds (IT + Carrier Ops):** Live webhook credentials or scheduled exports for FedEx, DHL, UPS, and BlueDart, plus agreed event naming maps.
3. **Billing rules (Finance):** Official rate cards, acceptable rounding tolerance (currently `$5.00`), credit-note format, and ERP approval hold rule for orphan invoices.
4. **Automated alerting & scheduling:** Run ingestion and reconciliation hourly or daily and route `HIGH` severity Enterprise breaches and billing holds directly to owners.

---

## 4. Operational Runbook

### When a Carrier Tracking Feed Goes Down
1. Check the **Sync status** indicator in the dashboard sidebar and review the latest `INGESTION_BATCH` timestamp in **Audit Log**.
2. Identify the affected carrier(s) and check whether **Stalled shipments (>48h)** are spiking for that carrier only.
3. Keep all existing database records intact — do not wipe or re-key shipments manually.
4. Notify the carrier operations contact and request a backfill export covering the outage window.
5. Once restored, import the backfill export through the ingestion pipeline (duplicate webhooks are automatically skipped by event ID and batch hash).
6. Confirm reconciliation completes and review any newly surfaced SLA breaches or resolved stalled shipments.

### When Quarantined Records Pile Up
1. Open **Quarantine** in the dashboard and filter by **Quarantined** or **Failed Replay**.
2. Group failures by **Source** (`ERP`, `TRACKING`, `BILLING`) and **Original rejection reason** (for example: invalid dates like `32/13/2026 99:99` on `Q-1`/`Q-3`, or negative invoice amounts like `-45.00` / `-75.00` on `Q-2`/`Q-4`).
3. If the same error repeats across many rows, stop manual edits and fix the upstream column mapping or carrier export format with IT.
4. For individual records: open the drawer, compare against the read-only **Original Raw Payload**, fix the JSON under **Edit Corrected Payload**, click **Validate Only**, then click **Validate & Replay**.
5. Verify the replay status switches to **Replayed** and check the audit history. Records that still fail remain preserved as **Failed Replay** with the exact error — never deleted.

---

## 5. 30-Day KPIs (Proving the Money Is Coming Back)

| Metric | Current Snapshot | 30-Day Target |
| --- | ---: | ---: |
| Cancelled-order & duplicate invoices reviewed/disputed | 0% (all `OPEN`) | **100%** within 5 business days |
| Unmatched (orphan) invoices with an assigned owner | 0 / 14 | **100%** assigned & resolved before payment |
| Enterprise SLA breach rate | 38.3% | Track weekly; reduce vs live baseline |
| Standard SLA breach rate | 54.1% | Track weekly; reduce vs live baseline |
| Shipments stalled >48h investigated | 0 / 16 | **100%** contacted within 24h |
| Quarantine records cleared or escalated | 0 / 4 | **< 48h** median time in quarantine |
| Duplicate imports created by scheduled runs | 0 | **0** (enforced by batch hashing) |
| **Dollars recovered (credits issued by carriers)** | **$0.00** (pre-dispute) | Track actual credited USD monthly |
