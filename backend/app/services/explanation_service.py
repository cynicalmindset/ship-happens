import json
import os
import re
from datetime import datetime, timezone
from typing import Any

import requests
from sqlalchemy.orm import Session

from app.config import settings
from app.models.detected_exception import DetectedException
from app.models.invoice import Invoice
from app.models.orders import Order
from app.models.tracking_event import TrackingEvent

GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"
KNOWN_CARRIERS = ["FedEx", "DHL", "UPS", "BlueDart"]
FALLBACK_MODELS = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
]


def _fmt_usd(cents: int | None, currency: str = "USD") -> str | None:
    if cents is None:
        return None
    val = cents / 100
    if currency.upper() == "USD":
        return f"${val:,.2f}"
    return f"{val:,.2f} {currency.upper()}"


def _fmt_dt(dt: datetime | None) -> str | None:
    if not dt:
        return None
    return dt.isoformat()


def _resolve_api_key() -> str | None:
    """Resolve Groq/LLM API key from Pydantic settings or env fallback."""
    if settings.llm_api_key:
        return settings.llm_api_key
    for env_name in ("GROQ_API_KEY", "API"):
        val = os.getenv(env_name)
        if val and val.strip():
            return val.strip().strip('"').strip("'")
    return None


def build_exception_context(db: Session, exception_id: int) -> dict[str, Any]:
    exception = (
        db.query(DetectedException)
        .filter(DetectedException.id == exception_id)
        .first()
    )
    if not exception:
        raise ValueError("Exception not found")

    evidence = exception.evidence or {}
    effective_order_id = exception.order_id or evidence.get("external_order_id")

    order = None
    if exception.order_id:
        order = db.query(Order).filter(Order.order_id == exception.order_id).first()

    if exception.order_id:
        tracking = (
            db.query(TrackingEvent)
            .filter(TrackingEvent.order_id == exception.order_id)
            .order_by(TrackingEvent.occurred_at.asc())
            .all()
        )
        invoices = (
            db.query(Invoice)
            .filter(Invoice.order_id == exception.order_id)
            .order_by(Invoice.invoice_date.asc())
            .all()
        )
    elif effective_order_id:
        tracking = (
            db.query(TrackingEvent)
            .filter(TrackingEvent.external_order_id == effective_order_id)
            .order_by(TrackingEvent.occurred_at.asc())
            .all()
        )
        invoices = (
            db.query(Invoice)
            .filter(Invoice.external_order_id == effective_order_id)
            .order_by(Invoice.invoice_date.asc())
            .all()
        )
    else:
        tracking = []
        invoices = []

    contracted_cents = (
        order.contracted_amount_cents
        if order
        else evidence.get("contracted_amount_cents")
    )
    invoiced_cents = evidence.get("invoiced_amount_cents")
    if invoiced_cents is None and invoices:
        invoiced_cents = sum(inv.amount_cents for inv in invoices)
    variance_cents = (
        invoiced_cents - contracted_cents
        if contracted_cents is not None and invoiced_cents is not None
        else None
    )

    carrier = (
        evidence.get("carrier")
        or (order.carrier if order else None)
        or "Unknown"
    )
    tier = (
        evidence.get("customer_tier")
        or (order.customer_tier if order else None)
        or "Unknown"
    )
    currency = exception.currency or "USD"

    context = {
        "exception": {
            "id": f"EXC-{exception.id}",
            "type": exception.exception_type,
            "severity": exception.severity,
            "status": exception.status,
            "description": exception.description,
            "financial_impact_cents": exception.financial_impact_cents,
            "financial_impact_formatted": _fmt_usd(exception.financial_impact_cents, currency),
            "has_confirmed_financial_impact": exception.financial_impact_cents > 0,
            "currency": currency,
            "carrier": carrier,
            "customer_tier": tier,
            "effective_order_id": effective_order_id,
            "evidence": evidence,
        },
        "order": (
            {
                "order_id": order.order_id,
                "carrier": order.carrier,
                "customer_tier": order.customer_tier,
                "status": order.status,
                "contracted_amount_formatted": _fmt_usd(order.contracted_amount_cents, order.currency),
                "contracted_amount_cents": order.contracted_amount_cents,
                "promised_at": _fmt_dt(order.promised_at),
                "created_at": _fmt_dt(order.created_at),
            }
            if order
            else None
        ),
        "tracking_events": [
            {
                "event_id": e.event_id,
                "event_type": e.event_type,
                "occurred_at": _fmt_dt(e.occurred_at),
                "received_at": _fmt_dt(e.received_at),
            }
            for e in tracking[:15]
        ],
        "invoices": [
            {
                "invoice_id": inv.invoice_id,
                "amount_cents": inv.amount_cents,
                "amount_formatted": _fmt_usd(inv.amount_cents, inv.currency),
                "currency": inv.currency,
                "invoice_date": _fmt_dt(inv.invoice_date),
            }
            for inv in invoices[:10]
        ],
        "financial_comparison": {
            "contracted_cents": contracted_cents,
            "contracted_formatted": _fmt_usd(contracted_cents, currency),
            "invoiced_cents": invoiced_cents,
            "invoiced_formatted": _fmt_usd(invoiced_cents, currency),
            "variance_cents": variance_cents,
            "variance_formatted": _fmt_usd(variance_cents, currency),
            "impact_cents": exception.financial_impact_cents,
            "impact_formatted": _fmt_usd(exception.financial_impact_cents, currency),
        },
    }

    # Build strict grounding allowlists directly from verified DB records
    allowed_ids: set[str] = {
        f"EXC-{exception.id}",
        str(exception.id),
    }
    if effective_order_id:
        allowed_ids.add(str(effective_order_id))
    if order:
        allowed_ids.add(order.order_id)
    for ev in tracking:
        allowed_ids.add(ev.event_id)
        if ev.external_order_id:
            allowed_ids.add(ev.external_order_id)
    for inv in invoices:
        allowed_ids.add(inv.invoice_id)
        if inv.external_order_id:
            allowed_ids.add(inv.external_order_id)
    for key in ("invoice_id", "record_id", "external_order_id", "order_id", "event_id"):
        if evidence.get(key):
            allowed_ids.add(str(evidence[key]))

    allowed_amounts: set[float] = {0.0}
    for cents in (
        exception.financial_impact_cents,
        contracted_cents,
        invoiced_cents,
        variance_cents,
    ):
        if cents is not None:
            allowed_amounts.add(round(abs(cents) / 100, 2))
            allowed_amounts.add(round(cents / 100, 2))
    for inv in invoices:
        allowed_amounts.add(round(inv.amount_cents / 100, 2))
    if len(invoices) > 1:
        allowed_amounts.add(round(sum(i.amount_cents for i in invoices) / 100, 2))
    # Also permit tolerance value ($5.00) if mentioned in billing overcharge reasoning
    if exception.exception_type == "BILLING_OVERCHARGE":
        allowed_amounts.add(5.0)
    # Include any *_cents field present in evidence
    for k, v in evidence.items():
        if k.endswith("_cents") and isinstance(v, (int, float)):
            allowed_amounts.add(round(abs(v) / 100, 2))

    allowed_carriers: set[str] = set()
    if carrier and carrier != "Unknown":
        allowed_carriers.add(carrier)
    if order and order.carrier:
        allowed_carriers.add(order.carrier)

    return {
        "context": context,
        "allowed_ids": allowed_ids,
        "allowed_amounts": allowed_amounts,
        "allowed_carriers": allowed_carriers,
    }


def verify_grounding(
    explanation: dict[str, Any],
    allowed_ids: set[str],
    allowed_amounts: set[float],
    allowed_carriers: set[str],
    has_confirmed_financial_impact: bool,
) -> dict[str, Any]:
    """Check LLM explanation against verified DB entity IDs, dollar figures, and carriers."""
    parts = [
        str(explanation.get("summary") or ""),
        str(explanation.get("root_cause") or ""),
        str(explanation.get("recommended_action") or ""),
    ]
    for pt in explanation.get("evidence_points") or []:
        parts.append(str(pt))
    combined = " ".join(parts)

    ungrounded: list[str] = []
    checks: list[dict[str, Any]] = []

    # 1. Verify referenced entity IDs (ORD-*, INV-*, EVT-*, EXC-*)
    id_matches = set(re.findall(r"\b(?:ORD|INV|EVT|EXC)-[A-Za-z0-9_-]+\b", combined))
    bad_ids = sorted(m for m in id_matches if m not in allowed_ids)
    if bad_ids:
        ungrounded.extend([f"Unknown ID: {i}" for i in bad_ids])
    checks.append({
        "name": "Entity IDs verified",
        "passed": len(bad_ids) == 0,
        "detail": (
            f"All {len(id_matches)} referenced ID(s) match DB records"
            if not bad_ids
            else f"Unrecognized ID(s): {', '.join(bad_ids)}"
        ),
    })

    # 2. Verify referenced dollar amounts ($123.45, $1,250)
    raw_amounts = re.findall(r"\$([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)", combined)
    bad_amounts: list[str] = []
    for raw in raw_amounts:
        try:
            val = round(float(raw.replace(",", "")), 2)
        except ValueError:
            continue
        if not any(abs(val - allowed) <= 0.02 for allowed in allowed_amounts):
            bad_amounts.append(f"${raw}")
    if bad_amounts:
        ungrounded.extend([f"Unverified amount: {a}" for a in bad_amounts])
    checks.append({
        "name": "Monetary figures verified",
        "passed": len(bad_amounts) == 0,
        "detail": (
            (
                f"All {len(raw_amounts)} amount(s) match database records"
                if raw_amounts
                else "No unverified amounts cited"
            )
            if not bad_amounts
            else f"Unverified amount(s): {', '.join(sorted(set(bad_amounts)))}"
        ),
    })

    # 3. Verify carrier names
    mentioned_carriers = [
        c for c in KNOWN_CARRIERS if re.search(rf"\b{re.escape(c)}\b", combined, re.IGNORECASE)
    ]
    bad_carriers = [
        c for c in mentioned_carriers if c.lower() not in {a.lower() for a in allowed_carriers}
    ]
    if bad_carriers:
        ungrounded.extend([f"Wrong carrier: {c}" for c in bad_carriers])
    checks.append({
        "name": "Carrier attribution verified",
        "passed": len(bad_carriers) == 0,
        "detail": (
            f"Matches {', '.join(sorted(allowed_carriers))}"
            if (allowed_carriers and not bad_carriers)
            else (
                "No conflicting carriers cited"
                if not bad_carriers
                else f"Carrier mismatch: {', '.join(bad_carriers)}"
            )
        ),
    })

    # 4. Verify financial risk framing for non-monetized operational risks
    overcharge_claim = bool(
        not has_confirmed_financial_impact
        and raw_amounts
        and any(float(r.replace(",", "")) > 0 for r in raw_amounts)
    )
    if overcharge_claim:
        ungrounded.append("Cited non-zero dollar figure for non-monetized operational risk")
    checks.append({
        "name": "Risk classification consistent",
        "passed": not overcharge_claim,
        "detail": (
            "Consistent with confirmed monetary impact"
            if has_confirmed_financial_impact
            else (
                "Correctly framed as operational risk"
                if not overcharge_claim
                else "Operational risk cited non-zero dollar figure"
            )
        ),
    })

    passed_count = sum(1 for c in checks if c["passed"])
    score = round(passed_count / len(checks), 2)
    return {
        "passed": len(ungrounded) == 0,
        "score": score,
        "checks": checks,
        "ungrounded_claims": ungrounded,
    }


def build_template_explanation(bundle: dict[str, Any]) -> dict[str, Any]:
    """Deterministic, 100% grounded template fallback explanation."""
    ctx = bundle["context"]
    exc = ctx["exception"]
    order = ctx["order"]
    fin = ctx["financial_comparison"]
    events = ctx["tracking_events"]
    invoices = ctx["invoices"]

    etype = exc["type"]
    oid = exc["effective_order_id"] or "Unknown order"
    carrier = exc["carrier"]
    impact = fin["impact_formatted"]
    evidence_points: list[str] = []

    if etype == "BILLING_OVERCHARGE":
        desc_low = (exc["description"] or "").lower()
        if "cancelled" in desc_low:
            root_cause = "Invoice billed on cancelled order"
            summary = (
                f"Exception {exc['id']} occurred because order {oid} ({carrier}) is marked "
                f"Cancelled in ERP, yet an invoice was still submitted totaling {fin['invoiced_formatted'] or impact}."
            )
            recommended = f"Reject or dispute the invoice with {carrier} referencing cancelled order {oid}."
        elif "duplicate" in desc_low:
            root_cause = "Duplicate invoice submission"
            summary = (
                f"Exception {exc['id']} flagged multiple invoices billed against order {oid} ({carrier}), "
                f"creating {impact} in duplicate exposure."
            )
            recommended = f"Approve dispute to withhold duplicate payment and verify invoice IDs with {carrier}."
        else:
            root_cause = "Rate exceeded contracted amount"
            summary = (
                f"Exception {exc['id']} occurred because {carrier} invoiced "
                f"{fin['invoiced_formatted'] or 'an amount'} against contracted rate "
                f"{fin['contracted_formatted'] or 'on file'} for order {oid}, resulting in {impact} exposure."
            )
            recommended = f"Approve dispute for {impact} and request a corrected invoice matching the contracted rate."

        if order:
            evidence_points.append(
                f"Order {order['order_id']} ({order['customer_tier']}, {order['status']}) contracted at {order['contracted_amount_formatted']}."
            )
        if invoices:
            inv_list = ", ".join(f"{i['invoice_id']} ({i['amount_formatted']})" for i in invoices[:3])
            evidence_points.append(f"Linked invoice(s): {inv_list}.")
        if fin["variance_formatted"]:
            evidence_points.append(f"Computed billing variance: {fin['variance_formatted']}.")

    elif etype == "SLA_BREACH":
        root_cause = "Delivery missed promised SLA window"
        delivered_ev = next((e for e in reversed(events) if "DELIVER" in e["event_type"].upper()), None)
        if delivered_ev and order and order.get("promised_at"):
            summary = (
                f"Exception {exc['id']} occurred because order {oid} ({carrier}) was delivered "
                f"after its promised timestamp ({order['promised_at']}). This is tracked as an operational risk."
            )
        else:
            summary = (
                f"Exception {exc['id']} occurred because order {oid} ({carrier}) exceeded its "
                f"promised delivery window without completing on-time delivery. This is tracked as an operational risk."
            )
        recommended = f"Review carrier SLA performance for {carrier} and escalate if customer tier is Enterprise."
        if order and order.get("promised_at"):
            evidence_points.append(f"Order {order['order_id']} ({order['customer_tier']}) promised at {order['promised_at']}.")
        if delivered_ev:
            evidence_points.append(f"Delivered event {delivered_ev['event_id']} occurred at {delivered_ev['occurred_at']}.")
        elif events:
            last_ev = events[-1]
            evidence_points.append(f"Latest scan {last_ev['event_id']} ({last_ev['event_type']}) at {last_ev['occurred_at']}.")

    elif etype == "STALLED_SHIPMENT":
        root_cause = "Shipment tracking updates went stale"
        summary = (
            f"Exception {exc['id']} was raised because in-transit order {oid} ({carrier}) "
            f"has not received a new tracking scan within the expected SLA threshold. Tracked as an operational risk."
        )
        recommended = f"Contact {carrier} operations to verify physical location and update shipment status."
        if events:
            last_ev = events[-1]
            evidence_points.append(
                f"Last recorded scan was {last_ev['event_id']} ({last_ev['event_type']}) at {last_ev['occurred_at']}."
            )
        if order:
            evidence_points.append(f"Order {order['order_id']} remains in status {order['status']}.")

    elif etype == "ORPHAN_CONFLICT":
        root_cause = "Unmatched ERP order or status conflict"
        if order is None:
            summary = (
                f"Exception {exc['id']} occurred because incoming records reference order ID {oid}, "
                f"which does not exist in the ERP orders table"
                + (f", exposing {impact} in unmatched invoices." if exc["has_confirmed_financial_impact"] else ".")
            )
            recommended = f"Verify whether order {oid} failed ERP ingestion or sits in Quarantine before approving payment."
        else:
            summary = (
                f"Exception {exc['id']} flagged a lifecycle conflict on order {oid} ({carrier}): "
                f"{exc['description']}"
            )
            recommended = f"Reconcile ERP status ({order['status']}) against carrier tracking scans and escalate if confirmed."
        if events:
            evidence_points.append(f"Orphan/conflicting tracking scan: {events[0]['event_id']} ({events[0]['event_type']}).")
        if invoices:
            evidence_points.append(f"Invoice(s) referencing {oid}: {', '.join(i['invoice_id'] + ' (' + (i['amount_formatted'] or '') + ')' for i in invoices[:3])}.")

    else:
        root_cause = exc["type"].replace("_", " ").title()
        summary = f"Exception {exc['id']} for order {oid}: {exc['description']}"
        recommended = "Inspect linked order, tracking events, and invoices to resolve or escalate."

    if not evidence_points:
        evidence_points.append(exc["description"])

    return {
        "summary": summary,
        "root_cause": root_cause,
        "evidence_points": evidence_points,
        "recommended_action": recommended,
        "confidence": "HIGH",
    }


def _call_groq_llm(api_key: str, context: dict[str, Any]) -> tuple[dict[str, Any], str]:
    system_prompt = (
        "You are a factual logistics reconciliation analyst. "
        "Explain WHY this exception happened using ONLY the exact verified facts in the provided JSON context. "
        "STRICT RULES:\n"
        "- Never invent or extrapolate order IDs, invoice IDs, event IDs, dates, carriers, or dollar amounts.\n"
        "- Every dollar figure you cite MUST appear verbatim in the JSON context.\n"
        "- If has_confirmed_financial_impact is false, state it is an operational risk with no dollar overcharge — do NOT cite any non-zero dollar figure.\n"
        "- Respond strictly with a JSON object containing keys: "
        '"summary" (1-2 concise sentences), '
        '"root_cause" (short phrase), '
        '"evidence_points" (array of 2-4 factual bullet strings citing exact IDs/dates/amounts from context), '
        '"recommended_action" (1 clear next step), '
        '"confidence" ("HIGH" | "MEDIUM" | "LOW").'
    )

    configured = settings.GROQ_MODEL.strip() if settings.GROQ_MODEL else FALLBACK_MODELS[0]
    models_to_try = [configured] + [m for m in FALLBACK_MODELS if m != configured]
    last_error = "Unknown LLM error"

    for model_name in models_to_try:
        try:
            resp = requests.post(
                GROQ_CHAT_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model_name,
                    "temperature": 0.1,
                    "max_tokens": 450,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": json.dumps(context, default=str)},
                    ],
                },
                timeout=settings.LLM_TIMEOUT_SECONDS,
            )
            if resp.status_code != 200:
                last_error = f"LLM API returned HTTP {resp.status_code}"
                continue

            body = resp.json()
            content = body["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            if not isinstance(parsed, dict) or not parsed.get("summary"):
                last_error = "LLM returned incomplete JSON response"
                continue

            return {
                "summary": str(parsed.get("summary", "")).strip(),
                "root_cause": str(parsed.get("root_cause", "Reconciliation exception")).strip(),
                "evidence_points": [str(x).strip() for x in (parsed.get("evidence_points") or []) if str(x).strip()][:5],
                "recommended_action": str(parsed.get("recommended_action", "")).strip(),
                "confidence": str(parsed.get("confidence", "MEDIUM")).upper(),
            }, model_name
        except requests.Timeout:
            last_error = "LLM API request timed out"
        except Exception as exc:
            last_error = f"LLM call failed: {type(exc).__name__}"

    raise RuntimeError(last_error)


def explain_exception(
    db: Session,
    exception_id: int,
    force_template: bool = False,
) -> dict[str, Any]:
    bundle = build_exception_context(db, exception_id)
    ctx = bundle["context"]
    generated_at = datetime.now(timezone.utc).isoformat()
    has_impact = bool(ctx["exception"]["has_confirmed_financial_impact"])

    api_key = _resolve_api_key()

    if force_template or not api_key:
        reason = "Template mode requested" if force_template else "No LLM API key configured in .env"
        explanation = build_template_explanation(bundle)
        grounding = verify_grounding(
            explanation,
            bundle["allowed_ids"],
            bundle["allowed_amounts"],
            bundle["allowed_carriers"],
            has_impact,
        )
        return {
            "exception_id": exception_id,
            "source": "template_fallback",
            "model": None,
            "fallback_reason": reason,
            "generated_at": generated_at,
            **explanation,
            "grounding": grounding,
        }

    try:
        llm_output, model_used = _call_groq_llm(api_key, ctx)
        grounding = verify_grounding(
            llm_output,
            bundle["allowed_ids"],
            bundle["allowed_amounts"],
            bundle["allowed_carriers"],
            has_impact,
        )
        if not grounding["passed"]:
            # Never surface ungrounded LLM claims — automatically fall back to verified template
            fallback = build_template_explanation(bundle)
            fallback_grounding = verify_grounding(
                fallback,
                bundle["allowed_ids"],
                bundle["allowed_amounts"],
                bundle["allowed_carriers"],
                has_impact,
            )
            return {
                "exception_id": exception_id,
                "source": "template_fallback",
                "model": model_used,
                "fallback_reason": (
                    f"LLM output failed grounding check ({'; '.join(grounding['ungrounded_claims'][:2])})"
                ),
                "generated_at": generated_at,
                **fallback,
                "grounding": fallback_grounding,
                "rejected_llm_checks": grounding["checks"],
            }

        return {
            "exception_id": exception_id,
            "source": "llm",
            "model": model_used,
            "fallback_reason": None,
            "generated_at": generated_at,
            **llm_output,
            "grounding": grounding,
        }

    except Exception as exc:
        fallback = build_template_explanation(bundle)
        grounding = verify_grounding(
            fallback,
            bundle["allowed_ids"],
            bundle["allowed_amounts"],
            bundle["allowed_carriers"],
            has_impact,
        )
        return {
            "exception_id": exception_id,
            "source": "template_fallback",
            "model": None,
            "fallback_reason": str(exc),
            "generated_at": generated_at,
            **fallback,
            "grounding": grounding,
        }
