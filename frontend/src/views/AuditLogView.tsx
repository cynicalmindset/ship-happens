import * as React from "react"
import { Search, RotateCcw, Code2 } from "lucide-react"
import { api } from "@/lib/api"
import type { AuditLogRecord } from "@/types/api"
import { formatDateTime, humanizeStatus } from "@/lib/utils"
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

const PAGE_SIZE = 30

export function AuditLogView({ refreshKey }: { refreshKey: number }) {
  const { t } = useLanguage()
  const [items, setItems] = React.useState<AuditLogRecord[]>([])
  const [total, setTotal] = React.useState(0)
  const [totalPages, setTotalPages] = React.useState(1)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [search, setSearch] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")
  const [entityType, setEntityType] = React.useState("ALL")
  const [actionFilter, setActionFilter] = React.useState("ALL")
  const [inspecting, setInspecting] = React.useState<AuditLogRecord | null>(null)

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
      const res = await api.auditLogs.list({
        entity_type: entityType,
        action: actionFilter,
        search: debouncedSearch,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(res.items)
      setTotal(res.total)
      setTotalPages(res.total_pages)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs")
    } finally {
      setLoading(false)
    }
  }, [entityType, actionFilter, debouncedSearch, page])

  React.useEffect(() => {
    load()
  }, [load, refreshKey])

  const hasFilters = search !== "" || entityType !== "ALL" || actionFilter !== "ALL"

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-foreground">{t("audit.title")}</h1>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {t("audit.subtitle")}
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
              placeholder="Search entity ID, actor, comment..."
              className="pl-8"
            />
          </div>
          <Select value={entityType} onChange={(e) => { setEntityType(e.target.value); setPage(1) }}>
            <option value="ALL">All Entities</option>
            <option value="EXCEPTION">Exception</option>
            <option value="QUARANTINE">Quarantine</option>
            <option value="BATCH">Batch</option>
          </Select>
          <Select value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); setPage(1) }}>
            <option value="ALL">All Actions</option>
            <option value="APPROVE_DISPUTE">Approve Dispute</option>
            <option value="MARK_RESOLVED">Mark Resolved</option>
            <option value="ESCALATE">Escalate</option>
            <option value="REOPEN">Reopen</option>
            <option value="REPLAY_QUARANTINE">Replay Quarantine</option>
            <option value="GENERATE_DATA">Generate Data</option>
            <option value="IMPORT_DIRTY_FEED">Import Dirty Feed</option>
          </Select>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("")
                setDebouncedSearch("")
                setEntityType("ALL")
                setActionFilter("ALL")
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
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Entity</th>
                <th className="py-2.5 px-4">Transition</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Comment</th>
                <th className="py-2.5 px-4 w-10 text-right">Details</th>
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
                  <td colSpan={7}><EmptyState title="No audit log entries yet" /></td>
                </tr>
              ) : (
                items.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => setInspecting(log)}
                    className="hover:bg-secondary/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-flex rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {humanizeStatus(log.action)}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-foreground whitespace-nowrap">
                      {log.entity_type} #{log.entity_id}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                      {log.previous_status || log.new_status ? (
                        <span>
                          {log.previous_status ? humanizeStatus(log.previous_status) : "—"} →{" "}
                          <span className="text-foreground font-medium">
                            {log.new_status ? humanizeStatus(log.new_status) : "—"}
                          </span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-foreground whitespace-nowrap">
                      {log.actor}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground max-w-xs truncate">
                      {log.comment || "—"}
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
        title={`Audit Entry #${inspecting?.id ?? ""}`}
        subtitle={inspecting ? `${humanizeStatus(inspecting.action)} · ${inspecting.actor}` : undefined}
        data={inspecting?.details ?? { comment: inspecting?.comment }}
      />
    </div>
  )
}
