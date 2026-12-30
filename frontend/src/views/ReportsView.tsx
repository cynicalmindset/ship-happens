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
  FileSpreadsheet,
  AlertTriangle,
  Package,
  ShieldAlert,
  BarChart3,
  Info,
} from "lucide-react"
import { api } from "@/lib/api"
import type { ReportSummary } from "@/types/api"
import { formatCurrency, formatDateTime, formatNumber, humanizeExceptionType } from "@/lib/utils"
import { Button, Card, ErrorBanner, Skeleton } from "@/components/ui/primitives"
import { IconTile } from "@/components/shared/Badges"
import { useLanguage } from "@/lib/i18n"

export function ReportsView({
  refreshKey,
  onExport,
}: {
  refreshKey: number
  onExport: (type: "exceptions" | "summary" | "orders" | "invoices" | "quarantine") => void
}) {
  const { t } = useLanguage()
  const [report, setReport] = React.useState<ReportSummary | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.reports.summary()
      setReport(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report summary")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    load()
  }, [load, refreshKey])

  const carrierChartData = React.useMemo(
    () =>
      (report?.by_carrier ?? []).map((c) => ({
        name: c.carrier,
        exposure: c.exposure_cents / 100,
        count: c.exception_count,
      })),
    [report]
  )

  const slaChartData = React.useMemo(
    () =>
      (report?.sla_stats.by_tier ?? []).map((t) => ({
        name: t.tier,
        rate: t.breach_rate_pct,
        breaches: t.sla_breaches,
        total: t.total_orders,
      })),
    [report]
  )

  const exports = [
    {
      type: "summary" as const,
      title: "Financial Risk Summary",
      desc: "Confirmed billing, unmatched orphan exposure, carrier & tier rollups.",
      icon: BarChart3,
    },
    {
      type: "exceptions" as const,
      title: "Exceptions Ledger",
      desc: "All detected exceptions with severity, status, impact & descriptions.",
      icon: AlertTriangle,
    },
    {
      type: "orders" as const,
      title: "ERP Orders Export",
      desc: "Contracted order rates, carriers, customer tiers & promised dates.",
      icon: Package,
    },
    {
      type: "invoices" as const,
      title: "Invoices Reconciliation",
      desc: "All carrier invoices with matched ERP order IDs and billed amounts.",
      icon: FileSpreadsheet,
    },
    {
      type: "quarantine" as const,
      title: "Quarantine Audit",
      desc: "Rejected payloads, replay attempts, status & timestamps.",
      icon: ShieldAlert,
    },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-foreground">
            {t("reports.title")}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {t("reports.subtitle")}
            {report ? ` · ${formatDateTime(report.generated_at)}` : ""}
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => onExport("summary")}>
          <Download className="h-3.5 w-3.5" />
          {t("nav.exportCsv")}
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* Exposure KPI strip */}
      {loading && !report ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Confirmed Billing Exposure
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-foreground tabular-nums">
                {formatCurrency(report.exposure.confirmed_billing_exposure_cents)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {report.billing_stats.total_exceptions} verified billing issues
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Unmatched Orphan Exposure
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-foreground tabular-nums">
                {formatCurrency(report.exposure.unmatched_invoice_exposure_cents)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {report.dataset_counts.orphan_invoices} orphan invoices
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Total Monetized Risk
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-foreground tabular-nums">
                {formatCurrency(report.exposure.total_monetized_exposure_cents)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                Combined USD exposure
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Operational Risks
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-foreground tabular-nums">
                {formatNumber(report.exposure.operational_risk_count)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {report.sla_stats.total_breaches} SLA · {report.stalled_stats.total_stalled} stalled
              </div>
            </Card>
          </div>

          {/* Methodology note */}
          <div className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-subtle/70 px-4 py-3 text-xs text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-foreground/70" />
            <p className="leading-relaxed">{report.exposure.note}</p>
          </div>

          {/* Two smooth flowing monochrome area charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-6">
              <div className="text-[13px] font-medium text-muted-foreground mb-5">
                Exposure by carrier
              </div>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={carrierChartData} margin={{ top: 10, right: 10, left: -4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="reportCarrierFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={0.12} />
                        <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} dy={10} />
                    <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11.5 }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${v}`)} width={56} />
                    <Tooltip
                      cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                      contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 14, fontSize: 12, backdropFilter: "blur(16px)" }}
                      formatter={(val: unknown) => [`$${Number(val ?? 0).toFixed(2)}`, "Exposure"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="exposure"
                      stroke="var(--chart-primary)"
                      strokeWidth={2}
                      fill="url(#reportCarrierFill)"
                      dot={false}
                      activeDot={{ r: 5, fill: "var(--chart-primary)", stroke: "var(--card)", strokeWidth: 2.5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-6">
              <div className="text-[13px] font-medium text-muted-foreground mb-5">
                SLA breach rate by tier
              </div>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={slaChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="reportSlaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity={0.12} />
                        <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} dy={10} />
                    <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11.5 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} width={44} />
                    <Tooltip
                      cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                      contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 14, fontSize: 12, backdropFilter: "blur(16px)" }}
                      formatter={(val: unknown) => [`${Number(val ?? 0)}%`, "Breach rate"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="rate"
                      stroke="var(--chart-primary)"
                      strokeWidth={2}
                      fill="url(#reportSlaFill)"
                      dot={{ r: 3.5, fill: "var(--chart-primary)", strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: "var(--chart-primary)", stroke: "var(--card)", strokeWidth: 2.5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Breakdown table by exception type */}
          <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Exposure by Exception Type
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-surface-subtle/50 text-[10.5px] uppercase tracking-wider text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-2.5 px-5">Type</th>
                    <th className="py-2.5 px-5 text-right">Count</th>
                    <th className="py-2.5 px-5">Classification</th>
                    <th className="py-2.5 px-5 text-right">Exposure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.by_type.map((row) => (
                    <tr key={row.exception_type}>
                      <td className="py-3 px-5 font-medium text-foreground">
                        {humanizeExceptionType(row.exception_type)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-muted-foreground">
                        {row.count}
                      </td>
                      <td className="py-3 px-5 text-xs text-muted-foreground">
                        {row.is_monetized ? "Monetized Exposure" : "Operational Risk"}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs font-semibold tabular-nums text-foreground">
                        {row.is_monetized ? formatCurrency(row.exposure_cents) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Export cards grid (mirrors Image 2 bottom card grid) */}
          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Download CSV Reports
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {exports.map((exp) => (
                <Card key={exp.type} className="p-4 flex flex-col justify-between gap-4">
                  <div>
                    <IconTile icon={exp.icon} />
                    <div className="mt-3 text-sm font-semibold text-foreground">{exp.title}</div>
                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{exp.desc}</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => onExport(exp.type)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </Button>
                </Card>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
