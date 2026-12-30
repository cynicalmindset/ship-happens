import type {
  AuditLogRecord,
  DashboardSummary,
  DirtyFeedBatch,
  ExceptionAction,
  ExceptionBrief,
  ExceptionDetailResponse,
  ExceptionExplanation,
  GenerateDataPayload,
  IngestionBatch,
  InvoiceRecord,
  OrderRecord,
  PaginatedResponse,
  QuarantineRecord,
  QuarantineReplayResult,
  ReportSummary,
  SimulationResult,
  SyntheticBatchPreview,
  TrackingEventRecord,
} from "@/types/api"

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "")

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    ...init,
  })

  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      if (body?.detail) detail = String(body.detail)
    } catch {
      // ignore json parse failure
    }
    throw new ApiError(detail, res.status)
  }

  return res.json() as Promise<T>
}

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      qs.set(key, String(value))
    }
  })
  const str = qs.toString()
  return str ? `?${str}` : ""
}

export const api = {
  health: () => request<{ status: string }>("/health"),

  dashboardSummary: () => request<DashboardSummary>("/api/dashboard/summary"),

  exceptions: {
    list: (params: {
      exception_type?: string
      carrier?: string
      tier?: string
      severity?: string
      status?: string
      search?: string
      page: number
      page_size?: number
    }) =>
      request<PaginatedResponse<ExceptionBrief>>(
        `/api/exceptions/${buildQuery({ ...params, page_size: params.page_size ?? 20 })}`
      ),

    detail: (id: number) => request<ExceptionDetailResponse>(`/api/exceptions/${id}`),

    explain: (id: number, force_template = false) =>
      request<ExceptionExplanation>(`/api/exceptions/${id}/explain`, {
        method: "POST",
        body: JSON.stringify({ force_template }),
      }),

    performAction: (id: number, action: ExceptionAction, comment?: string, actor = "Ops Analyst") =>
      request<{ exception: ExceptionDetailResponse["exception"]; audit_log: AuditLogRecord }>(
        `/api/exceptions/${id}/actions`,
        {
          method: "POST",
          body: JSON.stringify({ action, comment, actor }),
        }
      ),
  },

  orders: {
    list: (params: {
      search?: string
      carrier?: string
      tier?: string
      status?: string
      page: number
      page_size?: number
    }) =>
      request<PaginatedResponse<OrderRecord>>(
        `/api/orders/${buildQuery({ ...params, page_size: params.page_size ?? 20 })}`
      ),
    tracking: (orderId: string) =>
      request<TrackingEventRecord[]>(`/api/orders/${encodeURIComponent(orderId)}/tracking`),
    invoices: (orderId: string) =>
      request<InvoiceRecord[]>(`/api/orders/${encodeURIComponent(orderId)}/invoices`),
  },

  tracking: {
    list: (params: {
      search?: string
      event_type?: string
      orphan_only?: boolean
      order_id?: string
      page: number
      page_size?: number
    }) =>
      request<PaginatedResponse<TrackingEventRecord>>(
        `/api/tracking/${buildQuery({ ...params, page_size: params.page_size ?? 25 })}`
      ),
  },

  invoices: {
    list: (params: {
      search?: string
      currency?: string
      orphan_only?: boolean
      overcharged_only?: boolean
      page: number
      page_size?: number
    }) =>
      request<PaginatedResponse<InvoiceRecord>>(
        `/api/invoices/${buildQuery({ ...params, page_size: params.page_size ?? 25 })}`
      ),
  },

  quarantine: {
    list: (params: {
      status?: string
      source_name?: string
      search?: string
      page: number
      page_size?: number
    }) =>
      request<PaginatedResponse<QuarantineRecord>>(
        `/api/quarantine/${buildQuery({ ...params, page_size: params.page_size ?? 20 })}`
      ),
    validate: (id: number, raw_payload: Record<string, unknown>) =>
      request<{ valid: boolean; errors: string[]; source_name: string }>(
        `/api/quarantine/${id}/validate`,
        {
          method: "POST",
          body: JSON.stringify({ raw_payload }),
        }
      ),
    update: (id: number, raw_payload: Record<string, unknown>, comment?: string) =>
      request<{ record: QuarantineRecord; valid: boolean; errors: string[] }>(
        `/api/quarantine/${id}`,
        {
          method: "PUT",
          body: JSON.stringify({ raw_payload, comment, actor: "Ops Analyst" }),
        }
      ),
    replay: (id: number, raw_payload?: Record<string, unknown>, comment?: string) =>
      request<QuarantineReplayResult>(`/api/quarantine/${id}/replay`, {
        method: "POST",
        body: JSON.stringify({ raw_payload, comment, actor: "Ops Analyst" }),
      }),
  },

  reports: {
    summary: () => request<ReportSummary>("/api/reports/summary"),
    exportUrl: (reportType: "exceptions" | "summary" | "orders" | "invoices" | "quarantine") =>
      `${API_BASE}/api/reports/export?report_type=${reportType}`,
  },

  auditLogs: {
    list: (params: {
      entity_type?: string
      entity_id?: string
      action?: string
      search?: string
      page: number
      page_size?: number
    }) =>
      request<PaginatedResponse<AuditLogRecord>>(
        `/api/audit-logs/${buildQuery({ ...params, page_size: params.page_size ?? 30 })}`
      ),
  },

  batches: {
    list: () => request<IngestionBatch[]>("/api/batches/"),
  },

  simulation: {
    preview: (payload: GenerateDataPayload) =>
      request<SyntheticBatchPreview>("/api/simulation/preview", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    importBatch: (payload: {
      source_name: string
      orders: Record<string, unknown>[]
      tracking_events: Record<string, unknown>[]
      invoices: Record<string, unknown>[]
      actor?: string
    }) =>
      request<SimulationResult>("/api/simulation/import", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    generate: (payload: GenerateDataPayload) =>
      request<SimulationResult | SyntheticBatchPreview>("/api/simulation/generate", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    previewDirtyFeed: (seed?: number | null) =>
      request<DirtyFeedBatch>("/api/simulation/dirty-feed/preview", {
        method: "POST",
        body: JSON.stringify({ seed: seed ?? null }),
      }),
    importDirtyFeed: (payload: {
      seed?: number | null
      source_name?: string
      orders?: Record<string, unknown>[]
      tracking_events?: Record<string, unknown>[]
      invoices?: Record<string, unknown>[]
      actor?: string
    }) =>
      request<SimulationResult>("/api/simulation/dirty-feed/import", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  },
}
