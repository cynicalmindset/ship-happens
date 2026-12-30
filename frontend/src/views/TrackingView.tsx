import * as React from "react"
import { Search, RotateCcw, Code2 } from "lucide-react"
import { api } from "@/lib/api"
import type { TrackingEventRecord } from "@/types/api"
import { cn, formatShortDate } from "@/lib/utils"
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
import { JsonModal } from "@/components/shared/JsonViewer"
import { useLanguage } from "@/lib/i18n"

const PAGE_SIZE = 25

export function TrackingView({ refreshKey }: { refreshKey: number }) {
  const { t } = useLanguage()
  const [items, setItems] = React.useState<TrackingEventRecord[]>([])
  const [total, setTotal] = React.useState(0)
  const [totalPages, setTotalPages] = React.useState(1)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [search, setSearch] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")
  const [eventType, setEventType] = React.useState("ALL")
  const [orphanOnly, setOrphanOnly] = React.useState(false)
  const [inspecting, setInspecting] = React.useState<TrackingEventRecord | null>(null)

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
      const res = await api.tracking.list({
        search: debouncedSearch,
        event_type: eventType,
        orphan_only: orphanOnly,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(res.items)
      setTotal(res.total)
      setTotalPages(res.total_pages)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tracking events")
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, eventType, orphanOnly, page])

  React.useEffect(() => {
    load()
  }, [load, refreshKey])

  const hasFilters = search !== "" || eventType !== "ALL" || orphanOnly

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-foreground">{t("tracking.title")}</h1>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {t("tracking.subtitle")}
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search event ID, order ID, event type..."
              className="pl-8"
            />
          </div>
          <Select value={eventType} onChange={(e) => { setEventType(e.target.value); setPage(1) }}>
            <option value="ALL">All Event Types</option>
            <option value="PICKED_UP">Picked Up</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="OUT_FOR_DELIVERY">Out For Delivery</option>
            <option value="DELIVERED">Delivered</option>
            <option value="EXCEPTION">Exception</option>
          </Select>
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
                setEventType("ALL")
                setOrphanOnly(false)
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
                <th className="py-2.5 px-4">Event ID</th>
                <th className="py-2.5 px-4">External Order</th>
                <th className="py-2.5 px-4">ERP Match</th>
                <th className="py-2.5 px-4">Event Type</th>
                <th className="py-2.5 px-4">Occurred At</th>
                <th className="py-2.5 px-4">Received At</th>
                <th className="py-2.5 px-4 w-14 text-right">JSON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && items.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-4 py-3"><Skeleton className="h-5 w-full" /></td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7}><EmptyState title="No tracking events found" /></td>
                </tr>
              ) : (
                items.map((ev) => (
                  <tr
                    key={ev.event_id}
                    onClick={() => setInspecting(ev)}
                    className="hover:bg-secondary/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {ev.event_id}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                      {ev.external_order_id}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {ev.order_id ? (
                        <span className="inline-flex items-center rounded-full border border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[var(--badge-success-fg)]">
                          Matched
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--badge-warning-fg)]">
                          Orphan
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {ev.event_type}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatShortDate(ev.occurred_at)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatShortDate(ev.received_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Code2 className="h-3.5 w-3.5 text-muted-foreground inline" />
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

      <JsonModal
        open={inspecting !== null}
        onOpenChange={(open) => { if (!open) setInspecting(null) }}
        title={`Tracking Event ${inspecting?.event_id ?? ""}`}
        subtitle={inspecting ? `${inspecting.event_type} · External Order ${inspecting.external_order_id}` : undefined}
        data={inspecting?.raw_payload}
      />
    </div>
  )
}
