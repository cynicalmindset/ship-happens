import * as React from "react"
import { Search, Download, RotateCcw, Code2 } from "lucide-react"
import { api } from "@/lib/api"
import type { InvoiceRecord } from "@/types/api"
import { cn, formatCurrency, formatShortDate } from "@/lib/utils"
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Pagination,
  Skeleton,
  Tray,
} from "@/components/ui/primitives"
import { JsonModal } from "@/components/shared/JsonViewer"
import { useLanguage } from "@/lib/i18n"

const PAGE_SIZE = 25

export function InvoicesView({
  refreshKey,
  onExport,
}: {
  refreshKey: number
  onExport: () => void
}) {
  const { t } = useLanguage()
  const [items, setItems] = React.useState<InvoiceRecord[]>([])
  const [total, setTotal] = React.useState(0)
  const [totalPages, setTotalPages] = React.useState(1)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [search, setSearch] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")
  const [orphanOnly, setOrphanOnly] = React.useState(false)
  const [overchargedOnly, setOverchargedOnly] = React.useState(false)
  const [inspecting, setInspecting] = React.useState<InvoiceRecord | null>(null)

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
      const res = await api.invoices.list({
        search: debouncedSearch,
        orphan_only: orphanOnly,
        overcharged_only: overchargedOnly,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(res.items)
      setTotal(res.total)
      setTotalPages(res.total_pages)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load invoices")
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, orphanOnly, overchargedOnly, page])

  React.useEffect(() => {
    load()
  }, [load, refreshKey])

  const hasFilters = search !== "" || orphanOnly || overchargedOnly

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-foreground">{t("invoices.title")}</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {t("invoices.subtitle")}
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onExport}>
          <Download className="h-3.5 w-3.5" />
          {t("nav.exportCsv")}
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice ID, order ID..."
              className="pl-8"
            />
          </div>
          <button
            type="button"
            onClick={() => { setOverchargedOnly((v) => !v); setPage(1) }}
            className={cn(
              "h-8 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer",
              overchargedOnly
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            Overcharged Only
          </button>
          <button
            type="button"
            onClick={() => { setOrphanOnly((v) => !v); setPage(1) }}
            className={cn(
              "h-8 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer",
              orphanOnly
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            Orphans Only
          </button>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("")
                setDebouncedSearch("")
                setOrphanOnly(false)
                setOverchargedOnly(false)
                setPage(1)
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </Card>

      <Tray>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-border bg-surface-subtle/50 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                <th className="py-2.5 px-4">Invoice ID</th>
                <th className="py-2.5 px-4">Order ID</th>
                <th className="py-2.5 px-4">Carrier</th>
                <th className="py-2.5 px-4">Flag</th>
                <th className="py-2.5 px-4 text-right">Contracted</th>
                <th className="py-2.5 px-4 text-right">Invoiced</th>
                <th className="py-2.5 px-4 text-right">Variance</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4 w-10 text-right">JSON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && items.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-4 py-3"><Skeleton className="h-5 w-full" /></td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9}><EmptyState title="No invoices found" /></td>
                </tr>
              ) : (
                items.map((inv) => {
                  const variance = inv.variance_cents
                  return (
                    <tr
                      key={inv.invoice_id}
                      onClick={() => setInspecting(inv)}
                      className="hover:bg-secondary/60 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                        {inv.invoice_id}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                        {inv.external_order_id}
                      </td>
                      <td className="py-3 px-4 text-xs text-foreground whitespace-nowrap">
                        {inv.carrier || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {inv.is_orphan ? (
                          <span className="inline-flex items-center rounded-full border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--badge-warning-fg)]">
                            Orphan
                          </span>
                        ) : inv.order_status?.toUpperCase() === "CANCELLED" ? (
                          <span className="inline-flex items-center rounded-full border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--badge-danger-fg)]">
                            Cancelled Order
                          </span>
                        ) : inv.is_overcharged ? (
                          <span className="inline-flex items-center rounded-full border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--badge-danger-fg)]">
                            Overcharged
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--badge-success-fg)]">
                            Matched
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                        {inv.contracted_amount_cents !== null && inv.contracted_amount_cents !== undefined
                          ? formatCurrency(inv.contracted_amount_cents, inv.currency)
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-foreground tabular-nums whitespace-nowrap">
                        {formatCurrency(inv.amount_cents, inv.currency)}
                      </td>
                      <td
                        className={cn(
                          "py-3 px-4 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap",
                          variance !== null && variance !== undefined && variance > 500
                            ? "text-[var(--badge-danger-fg)]"
                            : "text-muted-foreground"
                        )}
                      >
                        {variance !== null && variance !== undefined
                          ? `${variance > 0 ? "+" : ""}${formatCurrency(variance, inv.currency)}`
                          : "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {formatShortDate(inv.invoice_date)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Code2 className="h-3.5 w-3.5 text-muted-foreground inline" />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </Card>
      </Tray>

      <JsonModal
        open={inspecting !== null}
        onOpenChange={(open) => { if (!open) setInspecting(null) }}
        title={`Invoice ${inspecting?.invoice_id ?? ""}`}
        subtitle={inspecting ? `External Order ${inspecting.external_order_id} · ${formatCurrency(inspecting.amount_cents, inspecting.currency)}` : undefined}
        data={inspecting?.raw_payload}
      />
    </div>
  )
}
