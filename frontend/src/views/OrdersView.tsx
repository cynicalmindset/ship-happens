import * as React from "react"
import { Search, Download, RotateCcw, Radio, FileSpreadsheet, ArrowUpRight } from "lucide-react"
import { api } from "@/lib/api"
import type { InvoiceRecord, OrderRecord, TrackingEventRecord } from "@/types/api"
import { formatCurrency, formatDateTime, formatShortDate } from "@/lib/utils"
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorBanner,
  Input,
  Pagination,
  Select,
  Skeleton,
  Tray,
} from "@/components/ui/primitives"
import { StatusBadge } from "@/components/shared/Badges"
import { useLanguage } from "@/lib/i18n"

const PAGE_SIZE = 20

export function OrdersView({
  refreshKey,
  carriers,
  onExport,
}: {
  refreshKey: number
  carriers: string[]
  onExport: () => void
}) {
  const { t } = useLanguage()
  const [items, setItems] = React.useState<OrderRecord[]>([])
  const [total, setTotal] = React.useState(0)
  const [totalPages, setTotalPages] = React.useState(1)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [search, setSearch] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")
  const [carrier, setCarrier] = React.useState("ALL")
  const [tier, setTier] = React.useState("ALL")
  const [status, setStatus] = React.useState("ALL")

  const [selectedOrder, setSelectedOrder] = React.useState<OrderRecord | null>(null)
  const [orderTracking, setOrderTracking] = React.useState<TrackingEventRecord[]>([])
  const [orderInvoices, setOrderInvoices] = React.useState<InvoiceRecord[]>([])
  const [drawerLoading, setDrawerLoading] = React.useState(false)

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
      const res = await api.orders.list({
        search: debouncedSearch,
        carrier,
        tier,
        status,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(res.items)
      setTotal(res.total)
      setTotalPages(res.total_pages)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders")
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, carrier, tier, status, page])

  React.useEffect(() => {
    load()
  }, [load, refreshKey])

  const openOrder = async (order: OrderRecord) => {
    setSelectedOrder(order)
    setDrawerLoading(true)
    setOrderTracking([])
    setOrderInvoices([])
    try {
      const [trk, inv] = await Promise.all([
        api.orders.tracking(order.order_id),
        api.orders.invoices(order.order_id),
      ])
      setOrderTracking(trk)
      setOrderInvoices(inv)
    } catch {
      // ignore drawer fetch failure
    } finally {
      setDrawerLoading(false)
    }
  }

  const hasFilters = search !== "" || carrier !== "ALL" || tier !== "ALL" || status !== "ALL"

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-foreground">{t("orders.title")}</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {t("orders.subtitle")}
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
              placeholder="Search order ID, carrier, status..."
              className="pl-8"
            />
          </div>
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
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
            <option value="ALL">All Statuses</option>
            <option value="DELIVERED">Delivered</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="PENDING">Pending</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("")
                setDebouncedSearch("")
                setCarrier("ALL")
                setTier("ALL")
                setStatus("ALL")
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
                <th className="py-2.5 px-4">Order ID</th>
                <th className="py-2.5 px-4">Tier</th>
                <th className="py-2.5 px-4">Carrier</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Contracted</th>
                <th className="py-2.5 px-4">Promised At</th>
                <th className="py-2.5 px-4">Created</th>
                <th className="py-2.5 px-4 w-9" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && items.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="px-4 py-3"><Skeleton className="h-5 w-full" /></td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8}><EmptyState title="No orders found" /></td>
                </tr>
              ) : (
                items.map((o) => (
                  <tr
                    key={o.order_id}
                    onClick={() => openOrder(o)}
                    className="group hover:bg-secondary/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                      {o.order_id}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                      {o.customer_tier}
                    </td>
                    <td className="py-3 px-4 text-xs text-foreground whitespace-nowrap">
                      {o.carrier || "—"}
                    </td>
                    <td className="py-3 px-4"><StatusBadge status={o.status} /></td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-foreground whitespace-nowrap">
                      {formatCurrency(o.contracted_amount_cents, o.currency)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatShortDate(o.promised_at)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatShortDate(o.created_at)}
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
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </Card>
      </Tray>

      <Drawer
        open={selectedOrder !== null}
        onOpenChange={(open) => { if (!open) setSelectedOrder(null) }}
        title={<span className="font-mono">{selectedOrder?.order_id}</span>}
        subtitle={selectedOrder ? `${selectedOrder.customer_tier} · ${selectedOrder.carrier || "No carrier"}` : undefined}
        headerRight={selectedOrder ? <StatusBadge status={selectedOrder.status} /> : null}
        widthClass="max-w-xl"
      >
        {selectedOrder && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-border bg-surface-subtle p-3">
                <div className="text-[10.5px] uppercase text-muted-foreground">Contracted Rate</div>
                <div className="mt-1 font-mono text-base font-semibold text-foreground tabular-nums">
                  {formatCurrency(selectedOrder.contracted_amount_cents, selectedOrder.currency)}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface-subtle p-3">
                <div className="text-[10.5px] uppercase text-muted-foreground">Promised At</div>
                <div className="mt-1 font-mono text-xs font-medium text-foreground">
                  {formatDateTime(selectedOrder.promised_at)}
                </div>
              </div>
            </div>

            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                <Radio className="h-3.5 w-3.5" /> Tracking Events ({orderTracking.length})
              </h4>
              {drawerLoading ? (
                <Skeleton className="h-24 w-full rounded-xl" />
              ) : orderTracking.length === 0 ? (
                <p className="text-xs text-muted-foreground rounded-lg border border-border bg-surface-subtle/50 px-3 py-2.5">
                  No tracking events recorded for this order.
                </p>
              ) : (
                <div className="space-y-2 border-l border-border pl-4 ml-1.5">
                  {orderTracking.map((ev) => (
                    <div key={ev.event_id} className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 rounded-lg border border-border bg-surface-subtle/50 px-3 py-2 text-xs">
                      <span className="absolute -left-[21px] top-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-foreground border-2 border-card" />
                      <div>
                        <span className="font-medium text-foreground">{ev.event_type}</span>
                        <span className="ml-2 font-mono text-[10.5px] text-muted-foreground">{ev.event_id}</span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">{formatDateTime(ev.occurred_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                <FileSpreadsheet className="h-3.5 w-3.5" /> Linked Invoices ({orderInvoices.length})
              </h4>
              {drawerLoading ? (
                <Skeleton className="h-20 w-full rounded-xl" />
              ) : orderInvoices.length === 0 ? (
                <p className="text-xs text-muted-foreground rounded-lg border border-border bg-surface-subtle/50 px-3 py-2.5">
                  No invoices received for this order.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-subtle text-[10px] uppercase text-muted-foreground border-b border-border">
                      <tr>
                        <th className="py-2 px-3">Invoice</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {orderInvoices.map((inv) => (
                        <tr key={inv.invoice_id}>
                          <td className="py-2 px-3 font-mono font-medium text-foreground">{inv.invoice_id}</td>
                          <td className="py-2 px-3 font-mono text-muted-foreground">{formatShortDate(inv.invoice_date)}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-foreground tabular-nums">
                            {formatCurrency(inv.amount_cents, inv.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}
