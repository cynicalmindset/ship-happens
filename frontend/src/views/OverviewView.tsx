import * as React from "react"
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts"
import {
  Download,
  Plus,
  Search,
  ChevronRight,
  Package,
  Radio,
  FileSpreadsheet,
  ShieldAlert,
} from "lucide-react"
import type { DashboardSummary, NavRoute } from "@/types/api"
import {
  cn,
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
  formatRelativeTime,
  humanizeExceptionType,
} from "@/lib/utils"
import { Button, Card, EmptyState, ErrorBanner, Input, Skeleton } from "@/components/ui/primitives"
import { StatusBadge, MiniSparkline } from "@/components/shared/Badges"
import { useLanguage } from "@/lib/i18n"

type ChartTab = "carrier" | "sla" | "type"

function CleanTooltip({
  active,
  payload,
  label,
  valueFormatter,
}: {
  active?: boolean
  payload?: { name?: string; value?: number; color?: string }[]
  label?: string
  valueFormatter: (value: number) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-2xl border border-border bg-popover apple-glass px-3.5 py-2.5 shadow-lg text-[12px]">
      <div className="font-semibold text-foreground mb-1">{label}</div>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: entry.color || "var(--chart-primary)" }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-foreground tabular-nums">
              {valueFormatter(entry.value ?? 0)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function OverviewView({
  summary,
  loading,
  error,
  onRetry,
  onNavigate,
  onSelectException,
  onExport,
  onOpenSimulator,
}: {
  summary: DashboardSummary | null
  loading: boolean
  error: string | null
  onRetry: () => void
  onNavigate: (route: NavRoute) => void
  onSelectException: (id: number) => void
  onExport: (type: "exceptions" | "summary" | "orders" | "invoices" | "quarantine") => void
  onOpenSimulator: () => void
}) {
  const { t } = useLanguage()
  const [chartTab, setChartTab] = React.useState<ChartTab>("carrier")
  const [tableQuery, setTableQuery] = React.useState("")

  const filteredRecent = React.useMemo(() => {
    const rows = summary?.recent_exceptions ?? []
    const q = tableQuery.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        String(r.id).includes(q) ||
        (r.effective_order_id ?? "").toLowerCase().includes(q) ||
        (r.carrier ?? "").toLowerCase().includes(q) ||
        (r.exception_type ?? "").toLowerCase().includes(q) ||
        (r.status ?? "").toLowerCase().includes(q)
    )
  }, [summary, tableQuery])

  const carrierData = React.useMemo(() => {
    const list = summary?.carrier_exposure_list ?? []
    const total = list.reduce((acc, item) => acc + item.exposure_cents / 100, 0)
    const avg = list.length ? total / list.length : 0
    return list.map((item) => ({
      name: item.carrier,
      Exposure: item.exposure_cents / 100,
      Average: Math.round(avg * 100) / 100,
    }))
  }, [summary])

  const slaData = React.useMemo(
    () =>
      (summary?.tier_sla_breakdown ?? []).map((t) => ({
        name: t.tier,
        "Delivered Late": t.delivered_late,
        "Overdue Open": t.overdue_not_delivered,
      })),
    [summary]
  )

  const typeData = React.useMemo(() => {
    const counts = summary?.exception_counts_by_type ?? {}
    return Object.keys(counts)
      .map((k) => ({
        name: humanizeExceptionType(k).replace(" Overcharge", "").replace(" Conflict", "").replace(" Shipment", ""),
        Cases: counts[k] ?? 0,
      }))
      .sort((a, b) => b.Cases - a.Cases)
  }, [summary])

  const breakdownRows = React.useMemo(() => {
    const b = summary?.billing_breakdown
    const rows = b
      ? [
          {
            label: "Cancelled shipments",
            cents: b.cancelled_shipment_cents,
            count: b.cancelled_shipment_count,
          },
          {
            label: "Duplicate invoices",
            cents: b.duplicate_invoice_cents,
            count: b.duplicate_invoice_count,
          },
          {
            label: "Rate overcharges",
            cents: b.overcharge_over_tolerance_cents,
            count: b.overcharge_over_tolerance_count,
          },
          {
            label: "Unmatched orphans",
            cents: summary?.unmatched_invoice_exposure_cents ?? 0,
            count: summary?.orphan_conflicts ?? 0,
          },
        ]
      : []
    const maxCents = Math.max(...rows.map((r) => r.cents), 1)
    return rows.map((r) => ({
      ...r,
      pct: r.cents > 0 ? Math.max(4, Math.round((r.cents / maxCents) * 100)) : 0,
    }))
  }, [summary])

  const billingPct =
    summary && summary.total_risk_cents > 0
      ? Math.round((summary.confirmed_billing_exposure_cents / summary.total_risk_cents) * 100)
      : 0

  const breachPct =
    summary && summary.total_orders > 0
      ? Math.round((summary.sla_breaches / summary.total_orders) * 100)
      : 0

  const resolvedCount =
    (summary?.status_counts?.RESOLVED ?? 0) + (summary?.status_counts?.DISPUTE_APPROVED ?? 0)

  const carrierSpark = React.useMemo(() => {
    const vals = (summary?.carrier_exposure_list ?? []).map((c) => Math.max(14, c.exposure_cents / 100))
    return vals.length >= 4 ? vals : [24, 48, 36, 92, 66, 40, 22]
  }, [summary])

  const excSpark = React.useMemo(() => {
    const vals = Object.values(summary?.exception_counts_by_type ?? {}).map((v) => Math.max(8, v))
    return vals.length >= 4 ? [...vals, 14, 22, 18] : [20, 44, 62, 85, 50, 34, 18]
  }, [summary])

  const chartHeadline =
    chartTab === "carrier"
      ? formatCurrency(summary?.total_risk_cents ?? 0)
      : chartTab === "sla"
        ? `${summary?.sla_breaches ?? 0} breaches`
        : `${summary?.total_exceptions ?? 0} exceptions`

  return (
    <div className="space-y-6">
      {/* Serene Apple Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground leading-tight">
            {t("overview.title")}
          </h1>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            {summary?.last_sync_at
              ? `${t("overview.updated")} ${formatRelativeTime(summary.last_sync_at)}`
              : t("overview.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={onOpenSimulator}>
            <Plus className="h-3.5 w-3.5" />
            {t("nav.generateData")}
          </Button>
          <Button variant="primary" onClick={() => onExport("summary")}>
            <Download className="h-3.5 w-3.5" />
            {t("overview.export")}
          </Button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={onRetry} />}

      {/* 4 Balanced KPI Cards — clean typography + subtle sparkline + quiet hairline footer */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading && !summary ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-3.5 w-20 mb-3" />
              <Skeleton className="h-8 w-28 mb-4" />
              <Skeleton className="h-3 w-24" />
            </Card>
          ))
        ) : (
          <>
            <Card className="overflow-hidden flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
                <div>
                  <div className="text-[12.5px] font-medium text-muted-foreground">{t("overview.kpi.totalRisk")}</div>
                  <div className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-foreground tabular-nums leading-none">
                    {formatCompactCurrency(summary?.total_risk_cents ?? 0)}
                  </div>
                </div>
                <MiniSparkline bars={carrierSpark} className="h-9 opacity-85" />
              </div>
              <div className="border-t border-border bg-surface-subtle/60 px-5 py-2.5 flex items-center justify-between text-[11.5px]">
                <span className="text-muted-foreground">{t("overview.kpi.confirmedBilling")}</span>
                <span className="font-semibold text-[var(--delta-positive)] tabular-nums">{billingPct}%</span>
              </div>
            </Card>

            <Card className="overflow-hidden flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
                <div>
                  <div className="text-[12.5px] font-medium text-muted-foreground">{t("overview.kpi.exceptions")}</div>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <span className="text-[28px] font-semibold tracking-[-0.03em] text-foreground tabular-nums leading-none">
                      {formatNumber(summary?.total_exceptions ?? 0)}
                    </span>
                    <span className="text-[12px] text-muted-foreground">{t("overview.kpi.cases")}</span>
                  </div>
                </div>
                <MiniSparkline bars={excSpark} className="h-9 opacity-85" />
              </div>
              <div className="border-t border-border bg-surface-subtle/60 px-5 py-2.5 flex items-center justify-between text-[11.5px]">
                <span className="text-muted-foreground">{t("overview.kpi.resolved")}</span>
                <span className="font-semibold text-[var(--delta-positive)] tabular-nums">{resolvedCount}</span>
              </div>
            </Card>

            <Card className="overflow-hidden flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
                <div>
                  <div className="text-[12.5px] font-medium text-muted-foreground">{t("overview.kpi.orders")}</div>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <span className="text-[28px] font-semibold tracking-[-0.03em] text-foreground tabular-nums leading-none">
                      {formatNumber(summary?.total_orders ?? 0)}
                    </span>
                    <span className="text-[12px] text-muted-foreground">{t("overview.kpi.tracked")}</span>
                  </div>
                </div>
                <MiniSparkline bars={[32, 54, 42, 74, 96, 62, 40]} className="h-9 opacity-85" />
              </div>
              <div className="border-t border-border bg-surface-subtle/60 px-5 py-2.5 flex items-center justify-between text-[11.5px]">
                <span className="text-muted-foreground">{t("overview.kpi.invoicesMatched")}</span>
                <span className="font-semibold text-foreground tabular-nums">{summary?.total_invoices ?? 0}</span>
              </div>
            </Card>

            <Card className="overflow-hidden flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
                <div>
                  <div className="text-[12.5px] font-medium text-muted-foreground">{t("overview.kpi.slaBreachRate")}</div>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <span className="text-[28px] font-semibold tracking-[-0.03em] text-foreground tabular-nums leading-none">
                      {breachPct}%
                    </span>
                    <span className="text-[12px] text-muted-foreground">{summary?.sla_breaches ?? 0} {t("overview.kpi.late")}</span>
                  </div>
                </div>
                <MiniSparkline bars={[22, 34, 48, 86, 60, 48, 28]} className="h-9 opacity-85" />
              </div>
              <div className="border-t border-border bg-surface-subtle/60 px-5 py-2.5 flex items-center justify-between text-[11.5px]">
                <span className="text-muted-foreground">{t("overview.kpi.openQuarantine")}</span>
                <span className="font-semibold text-foreground tabular-nums">{summary?.open_quarantined_records ?? 0}</span>
              </div>
            </Card>
          </>
        )}
      </div>

      {/* Main Analytics Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Smooth Flowing Area Chart */}
        <Card className="xl:col-span-8 p-4 sm:p-6 flex flex-col gap-5 sm:gap-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="text-[13px] font-medium text-muted-foreground">
                {chartTab === "carrier" && t("overview.chart.carrier")}
                {chartTab === "sla" && t("overview.chart.sla")}
                {chartTab === "type" && t("overview.chart.type")}
              </div>
              <div className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-foreground tabular-nums leading-none">
                {chartHeadline}
              </div>
            </div>

            {/* Apple segmented pill control */}
            <div className="inline-flex items-center rounded-full bg-secondary p-1 self-start sm:self-auto">
              {(
                [
                  { id: "carrier", label: t("overview.tab.carrier") },
                  { id: "sla", label: t("overview.tab.sla") },
                  { id: "type", label: t("overview.tab.type") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartTab(tab.id)}
                  className={cn(
                    "rounded-full px-3.5 py-1 text-[12px] font-medium transition-all cursor-pointer",
                    chartTab === tab.id
                      ? "bg-card text-foreground shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[220px] sm:h-[260px] w-full min-w-0">
            {loading && !summary ? (
              <Skeleton className="h-full w-full rounded-2xl" />
            ) : (
              <>
                {chartTab === "carrier" &&
                  (carrierData.length === 0 ? (
                    <EmptyState title="No carrier exposure data" />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={carrierData} margin={{ top: 10, right: 12, left: -6, bottom: 0 }}>
                        <defs>
                          <linearGradient id="appleAreaFade" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={0.12} />
                            <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--chart-grid)" />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                          dy={10}
                        />
                        <YAxis
                          tick={{ fill: "var(--muted-foreground)", fontSize: 11.5 }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => (v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${v}`)}
                          width={56}
                        />
                        <Tooltip
                          cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                          content={
                            <CleanTooltip
                              valueFormatter={(v) =>
                                `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                              }
                            />
                          }
                        />
                        <Area
                          type="monotone"
                          dataKey="Average"
                          stroke="var(--chart-secondary)"
                          strokeWidth={1.25}
                          strokeDasharray="4 4"
                          fill="transparent"
                          dot={false}
                          activeDot={{ r: 3.5, fill: "var(--chart-secondary)", stroke: "var(--card)", strokeWidth: 2 }}
                        />
                        <Area
                          type="monotone"
                          dataKey="Exposure"
                          stroke="var(--chart-primary)"
                          strokeWidth={2}
                          fill="url(#appleAreaFade)"
                          dot={false}
                          activeDot={{ r: 5, fill: "var(--chart-primary)", stroke: "var(--card)", strokeWidth: 2.5 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ))}

                {chartTab === "sla" &&
                  (slaData.length === 0 ? (
                    <EmptyState title="No SLA data" />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={slaData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="appleSlaFade" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={0.12} />
                            <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--chart-grid)" />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                          dy={10}
                        />
                        <YAxis
                          tick={{ fill: "var(--muted-foreground)", fontSize: 11.5 }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                          width={40}
                        />
                        <Tooltip
                          cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                          content={<CleanTooltip valueFormatter={(v) => `${v} orders`} />}
                        />
                        <Area
                          type="monotone"
                          dataKey="Overdue Open"
                          stroke="var(--chart-secondary)"
                          strokeWidth={1.5}
                          strokeDasharray="4 4"
                          fill="transparent"
                          dot={{ r: 3, fill: "var(--chart-secondary)", strokeWidth: 0 }}
                          activeDot={{ r: 4.5, fill: "var(--chart-secondary)", stroke: "var(--card)", strokeWidth: 2 }}
                        />
                        <Area
                          type="monotone"
                          dataKey="Delivered Late"
                          stroke="var(--chart-primary)"
                          strokeWidth={2}
                          fill="url(#appleSlaFade)"
                          dot={{ r: 3.5, fill: "var(--chart-primary)", strokeWidth: 0 }}
                          activeDot={{ r: 5, fill: "var(--chart-primary)", stroke: "var(--card)", strokeWidth: 2.5 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ))}

                {chartTab === "type" &&
                  (typeData.length === 0 ? (
                    <EmptyState title="No exceptions detected" />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={typeData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="appleTypeFade" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={0.12} />
                            <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--chart-grid)" />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                          dy={10}
                        />
                        <YAxis
                          tick={{ fill: "var(--muted-foreground)", fontSize: 11.5 }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                          width={40}
                        />
                        <Tooltip
                          cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                          content={<CleanTooltip valueFormatter={(v) => `${v} cases`} />}
                        />
                        <Area
                          type="monotone"
                          dataKey="Cases"
                          stroke="var(--chart-primary)"
                          strokeWidth={2}
                          fill="url(#appleTypeFade)"
                          dot={false}
                          activeDot={{ r: 5, fill: "var(--chart-primary)", stroke: "var(--card)", strokeWidth: 2.5 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ))}
              </>
            )}
          </div>
        </Card>

        {/* Breakdown Card */}
        <Card className="xl:col-span-4 p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="text-[13px] font-medium text-muted-foreground">{t("overview.breakdown.title")}</div>
            <div className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-foreground tabular-nums leading-none">
              {formatCurrency(summary?.confirmed_billing_exposure_cents ?? 0)}
            </div>
          </div>

          <div className="space-y-5 flex-1 flex flex-col justify-center">
            {loading && !summary
              ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)
              : breakdownRows.map((row, idx) => (
                  <div key={row.label} className="space-y-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13px] font-medium text-foreground truncate">
                        {row.label}
                      </span>
                      <span className="text-[13px] font-semibold text-foreground tabular-nums shrink-0">
                        {formatCurrency(row.cents)}
                      </span>
                    </div>
                    <div className="h-[5px] w-full rounded-full bg-[var(--chart-track)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--chart-primary)] transition-all duration-500"
                        style={{
                          width: `${row.pct}%`,
                          opacity: Math.max(0.32, 1 - idx * 0.2),
                        }}
                      />
                    </div>
                  </div>
                ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("reports")}
            className="flex items-center justify-between pt-3 border-t border-border text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <span>{t("overview.breakdown.viewReport")}</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </Card>
      </div>

      {/* Recent Exceptions Table */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-4 sm:px-6 py-4 border-b border-border">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
            {t("overview.recent.title")}
          </h2>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex-1 sm:flex-initial sm:w-52 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={tableQuery}
                onChange={(e) => setTableQuery(e.target.value)}
                placeholder={t("overview.recent.filter")}
                className="pl-8 h-8 rounded-full text-[12.5px]"
              />
            </div>
            <button
              type="button"
              onClick={() => onNavigate("exceptions")}
              className="text-[12.5px] font-medium text-muted-foreground hover:text-foreground whitespace-nowrap transition-colors cursor-pointer"
            >
              {t("overview.recent.seeAll")}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-border text-[11.5px] font-medium text-muted-foreground">
                <th className="py-3 px-6">{t("table.order")}</th>
                <th className="py-3 px-4">{t("table.type")}</th>
                <th className="py-3 px-4">{t("table.carrier")}</th>
                <th className="py-3 px-4">{t("table.status")}</th>
                <th className="py-3 px-4 text-right">{t("table.impact")}</th>
                <th className="py-3 px-6 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && !summary ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-6 py-3.5">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredRecent.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState title="No matching exceptions" />
                  </td>
                </tr>
              ) : (
                filteredRecent.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onSelectException(row.id)}
                    className="group hover:bg-muted/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <div className="font-mono text-[12.5px] font-medium text-foreground">
                        {row.effective_order_id}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-foreground whitespace-nowrap">
                      {humanizeExceptionType(row.exception_type)}
                    </td>
                    <td className="py-3.5 px-4 text-muted-foreground whitespace-nowrap">
                      {row.carrier}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-medium tabular-nums whitespace-nowrap text-foreground">
                      {row.financial_impact_cents > 0
                        ? formatCurrency(row.financial_impact_cents, row.currency)
                        : "—"}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-foreground inline transition-colors" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Quiet Pipeline Links */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { title: t("nav.orders"), count: summary?.total_orders ?? 0, icon: Package, route: "orders" as NavRoute },
          { title: t("nav.tracking"), count: summary?.total_tracking_events ?? 0, icon: Radio, route: "tracking" as NavRoute },
          { title: t("nav.invoices"), count: summary?.total_invoices ?? 0, icon: FileSpreadsheet, route: "invoices" as NavRoute },
          { title: t("nav.quarantine"), count: summary?.open_quarantined_records ?? 0, icon: ShieldAlert, route: "quarantine" as NavRoute },
        ].map((tile) => {
          const Icon = tile.icon
          return (
            <button
              key={tile.title}
              type="button"
              onClick={() => onNavigate(tile.route)}
              className="group flex items-center justify-between gap-4 rounded-[18px] card-elevated-surface px-5 py-4 text-left hover:scale-[1.008] transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Icon className="h-[18px] w-[18px] text-muted-foreground group-hover:text-foreground transition-colors shrink-0" strokeWidth={1.75} />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-foreground">{tile.title}</div>
                  <div className="text-[12px] text-muted-foreground tabular-nums">
                    {formatNumber(tile.count)} {t("overview.records")}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground/45 group-hover:text-foreground transition-colors shrink-0" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
