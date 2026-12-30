export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface IngestionBatch {
  id: number
  source_name: string
  batch_hash?: string
  status: string
  records_read: number
  records_imported: number
  records_skipped: number
  records_quarantined: number
  created_at: string | null
}

export interface CarrierExposureItem {
  carrier: string
  exposure_cents: number
  exception_count: number
}

export interface TierSlaBreakdown {
  tier: string
  total_orders: number
  sla_breaches: number
  delivered_late: number
  overdue_not_delivered: number
  breach_rate_pct: number
}

export interface BillingBreakdown {
  cancelled_shipment_count: number
  cancelled_shipment_cents: number
  duplicate_invoice_count: number
  duplicate_invoice_cents: number
  overcharge_over_tolerance_count: number
  overcharge_over_tolerance_cents: number
}

export interface ExceptionBrief {
  id: number
  order_id: string | null
  effective_order_id: string
  exception_type: string
  severity: string
  description: string
  financial_impact_cents: number
  currency: string
  status: string
  carrier: string
  customer_tier: string
  evidence: Record<string, unknown>
  created_at: string | null
  has_confirmed_financial_impact: boolean
}

export interface DashboardSummary {
  total_exceptions: number
  total_risk_cents: number
  sla_breaches: number
  billing_exceptions: number
  quarantined_records: number
  by_type: Record<string, number>
  by_carrier: Record<string, number>
  open_quarantined_records: number
  stalled_shipments: number
  orphan_conflicts: number
  confirmed_billing_exposure_cents: number
  unmatched_invoice_exposure_cents: number
  operational_risk_count: number
  total_orders: number
  total_tracking_events: number
  total_invoices: number
  total_batches: number
  exception_counts_by_type: Record<string, number>
  status_counts: Record<string, number>
  carrier_exposure_list: CarrierExposureItem[]
  top_fixes: ExceptionBrief[]
  tier_sla_breakdown: TierSlaBreakdown[]
  billing_breakdown: BillingBreakdown
  quarantine_by_status: Record<string, number>
  recent_exceptions: ExceptionBrief[]
  last_sync_at: string | null
  last_batch: IngestionBatch | null
}

export interface OrderRecord {
  order_id: string
  customer_tier: string
  carrier: string | null
  status: string
  contracted_amount_cents: number
  currency: string
  promised_at: string | null
  created_at: string | null
}

export interface TrackingEventRecord {
  event_id: string
  external_order_id: string
  order_id: string | null
  is_orphan?: boolean
  event_type: string
  occurred_at: string | null
  received_at: string | null
  raw_payload: Record<string, unknown>
}

export interface InvoiceRecord {
  invoice_id: string
  external_order_id: string
  order_id: string | null
  is_orphan?: boolean
  carrier?: string | null
  order_status?: string | null
  customer_tier?: string | null
  contracted_amount_cents?: number | null
  amount_cents: number
  variance_cents?: number | null
  is_overcharged?: boolean
  currency: string
  invoice_date: string | null
  raw_payload: Record<string, unknown>
}

export interface AuditLogRecord {
  id: number
  entity_type: string
  entity_id: string
  action: string
  actor: string
  previous_status: string | null
  new_status: string | null
  comment: string | null
  details: Record<string, unknown> | null
  created_at: string | null
}

export interface ExceptionDetailResponse {
  exception: {
    id: number
    order_id: string | null
    exception_type: string
    severity: string
    description: string
    financial_impact_cents: number
    currency: string
    evidence: Record<string, unknown>
    status: string
    created_at: string | null
  }
  effective_order_id: string | null
  order: OrderRecord | null
  tracking: TrackingEventRecord[]
  invoices: InvoiceRecord[]
  financial_comparison: {
    contracted_amount_cents: number | null
    invoiced_amount_cents: number | null
    variance_cents: number | null
    financial_impact_cents: number
    has_confirmed_financial_impact: boolean
    currency: string
  }
  audit_logs: AuditLogRecord[]
}

export interface QuarantineRecord {
  id: number
  batch_id: number | null
  batch_source_name: string | null
  batch_created_at: string | null
  source_name: string
  raw_payload: Record<string, unknown>
  original_payload?: Record<string, unknown>
  reason: string
  original_reason?: string
  status: string
  replay_attempts: number
  last_error: string | null
  replayed_at: string | null
  updated_at: string | null
  created_at: string | null
}

export interface QuarantineReplayResult {
  success: boolean
  already_replayed?: boolean
  error?: string
  errors?: string[]
  imported?: { type: string; id: string; linked_order?: boolean }
  relinked_events?: number
  relinked_invoices?: number
  exceptions_total?: number
  record: QuarantineRecord | null
}

export interface ReportTypeRow {
  exception_type: string
  exposure_cents: number
  count: number
  is_monetized: boolean
}

export interface ReportSummary {
  generated_at: string
  currency: string
  dataset_counts: {
    orders: number
    tracking_events: number
    invoices: number
    exceptions: number
    quarantine_records: number
    orphan_tracking_events: number
    orphan_invoices: number
  }
  exposure: {
    total_monetized_exposure_cents: number
    confirmed_billing_exposure_cents: number
    unmatched_invoice_exposure_cents: number
    operational_risk_count: number
    note: string
  }
  by_carrier: CarrierExposureItem[]
  by_type: ReportTypeRow[]
  top_fixes: ExceptionBrief[]
  sla_stats: {
    total_breaches: number
    by_tier: TierSlaBreakdown[]
  }
  billing_stats: {
    total_exceptions: number
    total_exposure_cents: number
    breakdown: BillingBreakdown
  }
  stalled_stats: {
    total_stalled: number
  }
  quarantine_stats: {
    total: number
    by_status: Record<string, number>
  }
  status_counts: Record<string, number>
}

export type ExceptionAction = "APPROVE_DISPUTE" | "MARK_RESOLVED" | "ESCALATE" | "REOPEN"

export interface GroundingCheck {
  name: string
  passed: boolean
  detail: string
}

export interface ExceptionExplanation {
  exception_id: number
  source: "llm" | "template_fallback"
  model: string | null
  fallback_reason: string | null
  generated_at: string
  summary: string
  root_cause: string
  evidence_points: string[]
  recommended_action: string
  confidence: string
  grounding: {
    passed: boolean
    score: number
    checks: GroundingCheck[]
    ungrounded_claims: string[]
  }
  rejected_llm_checks?: GroundingCheck[]
}

export interface GenerateDataPayload {
  orders_count: number
  include_sla_breaches: boolean
  include_billing_overcharges: boolean
  include_cancelled_invoices: boolean
  include_stalled: boolean
  include_orphans: boolean
  include_duplicates: boolean
  include_out_of_order: boolean
  include_invalid_records: boolean
  orphans_count?: number | null
  duplicates_count?: number | null
  invalid_records_count?: number | null
  seed?: number | null
  actor?: string
  preview_only?: boolean
}

export interface ScenarioSummary {
  late_deliveries: number
  overcharges: number
  duplicate_invoices: number
  cancelled_invoices: number
  stalled_shipments: number
  orphan_records: number
  duplicate_webhooks: number
  out_of_order_events: number
  invalid_records: number
}

export interface SyntheticBatchPreview {
  source_name: string
  seed: number | null
  batch_hash: string
  already_imported: boolean
  existing_batch_id?: number | null
  orders: Record<string, unknown>[]
  tracking_events: Record<string, unknown>[]
  invoices: Record<string, unknown>[]
  counts: {
    orders: number
    tracking_events: number
    invoices: number
    total: number
  }
  scenario_summary?: ScenarioSummary
  issues_injected?: Record<string, boolean>
  fault_catalog?: { type: string; detail: string }[]
}

export interface DirtyFeedBatch {
  source_name: string
  seed?: number | null
  batch_hash?: string
  already_imported?: boolean
  orders: Record<string, unknown>[]
  tracking_events: Record<string, unknown>[]
  invoices: Record<string, unknown>[]
  counts?: {
    orders: number
    tracking_events: number
    invoices: number
    total: number
  }
  fault_catalog?: { type: string; detail: string }[]
  summary?: Record<string, unknown>
}

export interface SimulationResult {
  batch_id?: number
  source_name?: string
  batch_hash?: string
  status?: string
  duplicate_batch?: boolean
  message?: string
  records_read?: number
  records_imported?: number
  records_skipped?: number
  records_rejected?: number
  records_quarantined?: number
  exceptions_total?: number
  quarantine_reasons?: { source: string; reason: string }[]
  [key: string]: unknown
}

export type NavRoute =
  | "overview"
  | "exceptions"
  | "orders"
  | "tracking"
  | "invoices"
  | "quarantine"
  | "reports"
  | "audit-log"
