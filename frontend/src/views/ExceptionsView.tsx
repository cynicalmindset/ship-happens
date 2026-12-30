import * as React from "react"
import { Search, Download, RotateCcw, ArrowUpRight } from "lucide-react"
import { api } from "@/lib/api"
import type { ExceptionBrief } from "@/types/api"
import { formatCurrency, formatShortDate } from "@/lib/utils"
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Pagination,
  Select,
  Skeleton,
  Tray,
} from "@/components/ui/primitives"
import { ExceptionTypeBadge, SeverityBadge, StatusBadge } from "@/components/shared/Badges"
import { useLanguage } from "@/lib/i18n"

const PAGE_SIZE = 20

export function ExceptionsView({
  refreshKey,
  carriers,
  onSelectException,
  onExport,
}: {
  refreshKey: number
  carriers: string[]
  onSelectException: (id: number) => void
  onExport: () => void
}) {
  const { t } = useLanguage()
  const [items, setItems] = React.useState<ExceptionBrief[]>([])
  const [total, setTotal] = React.useState(0)
  const [totalPages, setTotalPages] = React.useState(1)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [search, setSearch] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")
  const [exceptionType, setExceptionType] = React.useState("ALL")
  const [carrier, setCarrier] = React.useState("ALL")
  const [tier, setTier] = React.useState("ALL")
  const [severity, setSeverity] = React.useState("ALL")
  const [status, setStatus] = React.useState("ALL")

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 250)
    return () => window.clearTimeout(t)
  }, [search])

  const load = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.exceptions.list({
        exception_type: exceptionType,
        carrier,
        tier,
        severity,
        status,
        search: debouncedSearch,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(res.items)
      setTotal(res.total)
      setTotalPages(res.total_pages)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load exceptions")
    } finally {
      setLoading(false)
    }
  }, [exceptionType, carrier, tier, severity, status, debouncedSearch, page])

  React.useEffect(() => {
    load()
  }, [load, refreshKey])

  const hasFilters =
    search !== "" ||
    exceptionType !== "ALL" ||
    carrier !== "ALL" ||
    tier !== "ALL" ||
    severity !== "ALL" ||
    status !== "ALL"

  const resetFilters = () => {
    setSearch("")
    setDebouncedSearch("")
    setExceptionType("ALL")
    setCarrier("ALL")
    setTier("ALL")
    setSeverity("ALL")
    setStatus("ALL")
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-foreground">{t("exceptions.title")}</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {t("exceptions.subtitle")}
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onExport}>
          <Download className="h-3.5 w-3.5" />
          {t("nav.exportCsv")}
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* Filter Toolbar */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, order, carrier, invoice..."
              className="pl-8"
            />
          </div>
          <Select value={exceptionType} onChange={(e) => { setExceptionType(e.target.value); setPage(1) }}>
            <option value="ALL">All Types</option>
            <option value="BILLING_OVERCHARGE">Billing Overcharge</option>
            <option value="SLA_BREACH">SLA Breach</option>
            <option value="STALLED_SHIPMENT">Stalled Shipment</option>
            <option value="ORPHAN_CONFLICT">Orphan Conflict</option>
          </Select>
          <Select value={carrier} onChange={(e) => { setCarrier(e.target.value); setPage(1) }}>
            <option value="ALL">All Carriers</option>
            {carriers.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <Select value={tier} onChange={(e) => { setTier(e.target.value); setPage(1) }}>
            <option value="ALL">All Tiers</option>
            <option value="Enterprise">Enterprise</option>
            <option value="Standard">Standard</option>
          </Select>
          <Select value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1) }}>
            <option value="ALL">All Severities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </Select>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="DISPUTE_APPROVED">Dispute Approved</option>
            <option value="ESCALATED">Escalated</option>
            <option value="RESOLVED">Resolved</option>
          </Select>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </Card>

      {/* Exceptions Table */}
      <Tray>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-border bg-surface-subtle/50 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Order</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Carrier</th>
                <th className="py-2.5 px-4">Tier</th>
                <th className="py-2.5 px-4">Severity</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Impact</th>
                <th className="py-2.5 px-4">Detected</th>
                <th className="py-2.5 px-4 w-9" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && items.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={10} className="px-4 py-3">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <EmptyState
                      title="No exceptions match your filters"
                      description="Try clearing filters or running a new simulation batch."
                    />
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onSelectException(row.id)}
                    className="group hover:bg-secondary/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      EXC-{row.id}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                      {row.effective_order_id}
                    </td>
                    <td className="py-3 px-4">
                      <ExceptionTypeBadge type={row.exception_type} />
                    </td>
                    <td className="py-3 px-4 text-xs text-foreground whitespace-nowrap">
                      {row.carrier}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                      {row.customer_tier}
                    </td>
                    <td className="py-3 px-4">
                      <SeverityBadge severity={row.severity} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap text-foreground">
                      {row.financial_impact_cents > 0 ? (
                        formatCurrency(row.financial_impact_cents, row.currency)
                      ) : (
                        <span className="font-normal text-muted-foreground">Ops Risk</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatShortDate(row.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground inline" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </Card>
      </Tray>
    </div>
  )
}
