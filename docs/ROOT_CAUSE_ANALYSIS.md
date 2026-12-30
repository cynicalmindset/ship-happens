# Root Cause Analysis — Top 3 Exceptions

**System:** Ship Happens Reconciliation Database  
**Scope:** Verified directly against live database records (`SQLite` / `SQLAlchemy`)  
**Rule:** Every ID, timestamp, and dollar figure below is pulled verbatim from the database.

---

## 1. Unmatched Orphan Invoice — `INV-ORPH-B203800-222` (`EXC-103`)

- **Order reference:** `ORD-GHOST-B203800-222` *(not found in ERP orders table)*
- **Carrier / Tier:** Unknown *(no matching ERP record)*
- **Invoice ID & Date:** `INV-ORPH-B203800-222` · `2026-12-29 20:00:00 UTC`
- **Contracted vs. Invoiced:** Not on file (missing ERP order) vs. **$320.00**
- **Dollar impact at risk:** **$320.00** (`HIGH` severity)
- **Status:** `OPEN`

### Plain-English Root Cause
A carrier invoice for **$320.00** arrived referencing order ID `ORD-GHOST-B203800-222`, which does not exist in SwiftShip’s ERP orders table. Because there is no ERP order, the platform cannot confirm the contracted shipping rate, whether the customer actually placed the order, or whether the shipment was cancelled. Paying this invoice without checking would create an unverified **$320.00** outflow.

### Next Action
Hold payment approval on `INV-ORPH-B203800-222`. Ask the billing team and carrier to confirm whether `ORD-GHOST-B203800-222` is a typo for an existing order ID or an ERP export failure (also check **Quarantine** for rejected ERP rows).

---

## 2. Cancelled Shipment Invoiced Above Contracted Rate — `ORD-065` / `INV-065` (`EXC-86`)

- **Order ID:** `ORD-065` (`Standard` tier · `DHL` · ERP Status: `CANCELLED`)
- **Order created:** `2026-12-26 04:00:00 UTC` · **Promised:** `2026-12-28 04:00:00 UTC`
- **Tracking scans:**
  - `EVT-065-00` (`PICKEDUP`) — `2026-12-26 05:00:00 UTC`
  - `EVT-065-01` (`INTRANSIT`) — `2026-12-26 14:00:00 UTC` *(no delivery scan)*
- **Invoice ID & Date:** `INV-065` · `2026-12-27 04:00:00 UTC`
- **Contracted vs. Invoiced:** **$125.00** vs. **$210.00** *(+$85.00 above contracted rate)*
- **Dollar impact at risk:** **$210.00** *(full invoice flagged because order is cancelled)* (`HIGH` severity)
- **Status:** `OPEN`

### Plain-English Root Cause
Order `ORD-065` was picked up by **DHL** on `2026-12-26` at `05:00 UTC` and scanned in transit at `14:00 UTC`, but no delivery confirmation was ever recorded and the order is marked `CANCELLED` in ERP. Despite the cancellation, DHL billed `INV-065` for **$210.00** on `2026-12-27` — **$85.00 more** than the **$125.00** contracted rate. SwiftShip faces two stacked failures on the same shipment: billing after cancellation and a rate overcharge.

### Next Action
Click **Approve Dispute** on `EXC-86`, withhold payment on `INV-065`, and ask DHL to provide proof of delivery or issue a **$210.00** credit note. Confirm internally whether cancellation happened after carrier pickup.

---

## 3. Cancelled Shipment Invoiced Without Delivery — `ORD-056` / `INV-056` (`EXC-50`)

- **Order ID:** `ORD-056` (`Enterprise` tier · `FedEx` · ERP Status: `CANCELLED`)
- **Promised:** `2026-12-22 00:00:00 UTC`
- **Tracking scans:**
  - `EVT-056-00` (`PICKEDUP`) — `2026-12-20 01:00:00 UTC`
  - `EVT-056-01` (`INTRANSIT`) — `2026-12-20 12:00:00 UTC` *(no delivery scan)*
- **Invoice ID & Date:** `INV-056` · `2026-12-26 00:00:00 UTC`
- **Contracted vs. Invoiced:** **$200.00** vs. **$200.00**
- **Dollar impact at risk:** **$200.00** (`HIGH` severity)
- **Status:** `OPEN`

### Plain-English Root Cause
Enterprise order `ORD-056` was picked up by **FedEx** on `2026-12-20` at `01:00 UTC` and scanned in transit at `12:00 UTC`, after which tracking stopped with no delivery scan. The order is marked `CANCELLED` in ERP, yet FedEx issued invoice `INV-056` for **$200.00** six days later (`2026-12-26`). Two other cancelled base-seed orders show the exact same pattern: `ORD-044` / `INV-044` (**BlueDart**, **$200.00**, invoiced `2026-12-24`) and `ORD-051` / `INV-051` (**UPS**, **$200.00**, invoiced `2026-12-21`).

### Next Action
Send the carrier dispute notice requesting proof of delivery or a **$200.00** credit for `INV-056` (and matching notices for `INV-044` and `INV-051`). Update ERP-to-carrier cancellation notifications so cancellations stop after pickup only when return-to-sender is confirmed.

---

## Summary Pattern Across the Dataset
- **Cancelled shipments billed anyway:** 22 invoices totaling **$3,050.00** (54.7% of total exposure).
- **Orphan invoices without ERP orders:** 14 invoices totaling **$1,750.00** (31.4% of total exposure — including `INV-ORPH-B203800-222` at `$320.00` and `INV-ORPHAN-1` through `INV-ORPHAN-5` at `$250.00` each).
- **Rate overcharges & duplicate invoices:** 16 cases totaling **$780.00** (14.0% of total exposure).
