# Ready-to-Send Customer & Carrier Emails

> All order IDs, invoice IDs, timestamps, and dollar amounts below match the live reconciliation database exactly (calculated in Python/SQL, verified before sending).

---

## 1. Carrier Dispute Notice (Cancelled Shipments With No Delivery Scan)

**To:** Carrier Billing & Claims Team  
**Subject:** Invoice Dispute — Cancelled Shipments With No Delivery Proof (`INV-065`, `INV-056`, `INV-044`, `INV-051` — `$810.00` Total)

Hello Billing Team,

During our automated reconciliation of ERP orders, carrier tracking scans, and submitted invoices, we flagged four invoices associated with shipments marked **Cancelled** in our ERP with no delivery confirmation on record:

| Order ID | Invoice ID | Carrier | Invoice Date (UTC) | Contracted | Invoiced | Last Scan (UTC) |
| --- | --- | --- | --- | ---: | ---: | --- |
| `ORD-065` | `INV-065` | DHL | 2026-12-27 | $125.00 | **$210.00** | `INTRANSIT` · 2026-12-26 14:00 |
| `ORD-056` | `INV-056` | FedEx | 2026-12-26 | $200.00 | **$200.00** | `INTRANSIT` · 2026-12-20 12:00 |
| `ORD-044` | `INV-044` | BlueDart | 2026-12-24 | $200.00 | **$200.00** | `INTRANSIT` · 2026-12-20 12:00 |
| `ORD-051` | `INV-051` | UPS | 2026-12-21 | $200.00 | **$200.00** | `INTRANSIT` · 2026-12-23 12:00 |
| **Total** | — | — | — | **$725.00** | **$810.00** | — |

Note that `INV-065` was also billed **$85.00 above** the contracted rate of **$125.00**.

Please place these invoices on review and send us either:
1. Signed proof of delivery / return-to-sender documentation supporting each charge, **or**
2. A credit note totaling **$810.00** (or individual credit notes per carrier account).

We will hold payment on these items until review is complete. Please reply within 5 business days with a claim reference number.

Thank you,  
SwiftShip Operations Team

---

## 2. Internal / Customer Executive Update

**To:** VP of Operations, SwiftShip Logistics  
**Subject:** Initial Reconciliation Complete — `$5,580.00` Exposure Identified & Action Plan

Hello,

We have completed reconciliation across SwiftShip’s ERP orders, carrier tracking events, and billing ledger (**84 orders, 250 tracking events, and 93 invoices** currently loaded; initial 60-order baseline accounts for `$4,230.00`).

### Key Findings
- **Total monetized exposure:** **$5,580.00**
  - **Confirmed billing exceptions:** **$3,830.00** across 38 cases — 22 cancelled-shipment invoices (`$3,050.00`), 14 rate overcharges above tolerance (`$505.00`), and 2 duplicate invoices (`$275.00`).
  - **Unmatched (orphan) invoices:** **$1,750.00** across 14 invoices with no matching ERP order (largest: `INV-ORPH-B203800-222` at `$320.00` and `INV-ORPHAN-1`–`INV-ORPHAN-5` at `$250.00` each).
- **Carrier breakdown:** Unknown (`$1,750.00`), DHL (`$1,490.00`), FedEx (`$1,225.00`), UPS (`$670.00`), BlueDart (`$445.00`).
- **Operational risks (non-monetized):** **38 SLA breaches** (Enterprise: `38.3%`, Standard: `54.1%`) and **16 shipments stalled >48 hours** with no new scan.
- **Data hygiene:** **4 malformed records** (2 invalid dates, 2 negative invoice amounts) are safely preserved in Quarantine for review and replay — nothing was silently dropped.

### What Happens Next
1. Carrier dispute notices are ready to send for the highest-value cancelled-shipment invoices (starting with `INV-065`, `INV-056`, `INV-044`, and `INV-051` totaling **`$810.00`**).
2. Unmatched invoices are being held pending ERP order verification with Finance and IT.
3. All exceptions, dispute approvals, and quarantine repairs are tracked live with a full audit trail in the dashboard.

Please let us know if you would like us to prioritize the Enterprise SLA breach review or carrier contract rate audit first.

Best regards,  
SwiftShip Operations Team
