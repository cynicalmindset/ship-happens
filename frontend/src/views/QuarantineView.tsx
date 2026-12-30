import * as React from "react"
import {
  Search,
  Download,
  CheckCircle2,
  AlertCircle,
  Play,
  Save,
  ShieldCheck,
  ChevronRight,
  RotateCcw,
  History,
  Lock,
  Sparkles,
} from "lucide-react"
import { api } from "@/lib/api"
import type { AuditLogRecord, QuarantineRecord } from "@/types/api"
import { cn, formatDateTime, formatShortDate, humanizeStatus } from "@/lib/utils"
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
  Textarea,
} from "@/components/ui/primitives"
import { StatusBadge } from "@/components/shared/Badges"
import { JsonBlock } from "@/components/shared/JsonViewer"
import { useToast } from "@/components/shared/Toast"

const PAGE_SIZE = 20

type PayloadTab = "edit" | "original"

export function QuarantineView({
  refreshKey,
  onUpdated,
  onExport,
}: {
  refreshKey: number
  onUpdated: () => void
  onExport: () => void
}) {
  const { toast } = useToast()
  const [items, setItems] = React.useState<QuarantineRecord[]>([])
  const [allCounts, setAllCounts] = React.useState({
    total: 0,
    quarantined: 0,
    failed: 0,
    replayed: 0,
  })
  const [total, setTotal] = React.useState(0)
  const [totalPages, setTotalPages] = React.useState(1)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [statusFilter, setStatusFilter] = React.useState("ALL")
  const [sourceFilter, setSourceFilter] = React.useState("ALL")
  const [search, setSearch] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")

  // Inspector drawer state
  const [selected, setSelected] = React.useState<QuarantineRecord | null>(null)
  const [payloadTab, setPayloadTab] = React.useState<PayloadTab>("edit")
  const [editorText, setEditorText] = React.useState("")
  const [comment, setComment] = React.useState("")
  const [feedback, setFeedback] = React.useState<{
    tone: "success" | "error"
    title: string
    errors: string[]
    meta?: string
  } | null>(null)
  const [auditLogs, setAuditLogs] = React.useState<AuditLogRecord[]>([])
  const [auditLoading, setAuditLoading] = React.useState(false)
  const [busy, setBusy] = React.useState<"validate" | "save" | "replay" | null>(null)

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 250)
    return () => window.clearTimeout(t)
  }, [search])

  const loadCounts = React.useCallback(async () => {
    try {
      const [allRes, qRes, fRes, rRes] = await Promise.all([
        api.quarantine.list({ page: 1, page_size: 1 }),
        api.quarantine.list({ status: "QUARANTINED", page: 1, page_size: 1 }),
        api.quarantine.list({ status: "FAILED_REPLAY", page: 1, page_size: 1 }),
        api.quarantine.list({ status: "REPLAYED", page: 1, page_size: 1 }),
      ])
      setAllCounts({
        total: allRes.total,
        quarantined: qRes.total,
        failed: fRes.total,
        replayed: rRes.total,
      })
    } catch {
      // non-fatal
    }
  }, [])

  const load = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.quarantine.list({
        status: statusFilter,
        source_name: sourceFilter,
        search: debouncedSearch,
        page,
        page_size: PAGE_SIZE,
      })
      setItems(res.items)
      setTotal(res.total)
      setTotalPages(res.total_pages)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load quarantine records")
    } finally {
      setLoading(false)
    }
  }, [statusFilter, sourceFilter, debouncedSearch, page])

  const loadAudit = React.useCallback(async (recordId: number) => {
    setAuditLoading(true)
    try {
      const res = await api.auditLogs.list({
        entity_type: "QUARANTINE",
        entity_id: String(recordId),
        page: 1,
        page_size: 30,
      })
      setAuditLogs(res.items)
    } catch {
      setAuditLogs([])
    } finally {
      setAuditLoading(false)
    }
  }, [])

  React.useEffect(() => {
    load()
    loadCounts()
  }, [load, loadCounts, refreshKey])

  const openRecord = (record: QuarantineRecord) => {
    setSelected(record)
    setPayloadTab(record.status === "REPLAYED" ? "original" : "edit")
    setEditorText(JSON.stringify(record.raw_payload ?? {}, null, 2))
    setComment("")
    setFeedback(null)
    loadAudit(record.id)
  }

  const parseEditor = (): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(editorText)
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setFeedback({
          tone: "error",
          title: "Payload must be a JSON object",
          errors: ["Wrap the record fields in curly braces { ... }."],
        })
        return null
      }
      return parsed as Record<string, unknown>
    } catch (err) {
      setFeedback({
        tone: "error",
        title: "Invalid JSON syntax",
        errors: [err instanceof Error ? err.message : "Could not parse JSON payload."],
      })
      return null
    }
  }

  const handleFormat = () => {
    const parsed = parseEditor()
    if (!parsed) return
    setEditorText(JSON.stringify(parsed, null, 2))
    setFeedback(null)
  }

  const handleResetOriginal = () => {
    if (!selected) return
    const original = selected.original_payload ?? selected.raw_payload ?? {}
    setEditorText(JSON.stringify(original, null, 2))
    setPayloadTab("edit")
    setFeedback(null)
    toast("Restored original payload into editor", { tone: "info" })
  }

  const handleValidate = async () => {
    if (!selected) return
    const parsed = parseEditor()
    if (!parsed) return
    setBusy("validate")
    try {
      const res = await api.quarantine.validate(selected.id, parsed)
      setFeedback({
        tone: res.valid ? "success" : "error",
        title: res.valid
          ? "Validation passed — ready to replay"
          : `Validation failed (${res.errors.length} issue${res.errors.length === 1 ? "" : "s"})`,
        errors: res.errors,
      })
    } catch (err) {
      setFeedback({
        tone: "error",
        title: "Validation request failed",
        errors: [err instanceof Error ? err.message : "Could not reach validation endpoint."],
      })
    } finally {
      setBusy(null)
    }
  }

  const handleSave = async () => {
    if (!selected) return
    const parsed = parseEditor()
    if (!parsed) return
    setBusy("save")
    try {
      const res = await api.quarantine.update(selected.id, parsed, comment.trim() || undefined)
      setSelected(res.record)
      setFeedback({
        tone: res.valid ? "success" : "error",
        title: res.valid
          ? "Corrections saved & validated"
          : "Draft saved with remaining validation errors",
        errors: res.errors,
      })
      toast(`Record Q-${selected.id} saved`, { tone: "success" })
      setComment("")
      await Promise.all([load(), loadCounts(), loadAudit(selected.id)])
      onUpdated()
    } catch (err) {
      toast("Save failed", {
        description: err instanceof Error ? err.message : "Could not save record",
        tone: "error",
      })
    } finally {
      setBusy(null)
    }
  }

  const handleReplay = async () => {
    if (!selected) return
    const parsed = parseEditor()
    if (!parsed) return
    setBusy("replay")
    try {
      const res = await api.quarantine.replay(selected.id, parsed, comment.trim() || undefined)
      if (res.record) setSelected(res.record)

      if (res.success) {
        const entityDesc = res.imported
          ? `${res.imported.type} (${res.imported.id})`
          : "ingestion pipeline"
        const relinkParts: string[] = []
        if (res.relinked_events) relinkParts.push(`${res.relinked_events} tracking event${res.relinked_events === 1 ? "" : "s"} relinked`)
        if (res.relinked_invoices) relinkParts.push(`${res.relinked_invoices} invoice${res.relinked_invoices === 1 ? "" : "s"} relinked`)
        if (res.exceptions_total !== undefined) relinkParts.push(`${res.exceptions_total} total exceptions after reconciliation`)

        setFeedback({
          tone: "success",
          title: `Replayed successfully into ${entityDesc}`,
          errors: [],
          meta: relinkParts.join(" · "),
        })
        toast(`Q-${selected.id} replayed`, {
          description: `Ingested into ${entityDesc}`,
          tone: "success",
        })
        setComment("")
      } else {
        const errs = res.errors?.length
          ? res.errors
          : [res.error || "Replay rejected by ingestion pipeline."]
        setFeedback({
          tone: "error",
          title: res.already_replayed
            ? "Record already replayed"
            : "Replay failed — record preserved in quarantine",
          errors: errs,
          meta: res.already_replayed
            ? undefined
            : "Original payload and error reason remain preserved for further editing.",
        })
        toast("Replay failed", {
          description: errs[0],
          tone: "error",
        })
      }

      await Promise.all([load(), loadCounts(), loadAudit(selected.id)])
      onUpdated()
    } catch (err) {
      toast("Replay request error", {
        description: err instanceof Error ? err.message : "Could not replay record",
        tone: "error",
      })
    } finally {
      setBusy(null)
    }
  }

  const originalReason = selected?.original_reason || selected?.reason || ""
  const originalPayload = selected?.original_payload ?? selected?.raw_payload ?? {}
  const isReplayed = selected?.status === "REPLAYED"

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-foreground">
            Quarantine
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Inspect original raw payloads, fix invalid records, validate &amp; replay safely
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onExport}>
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </div>

      {/* Status summary KPI strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          { label: "Total preserved", value: allCounts.total, filter: "ALL" },
          { label: "Quarantined", value: allCounts.quarantined, filter: "QUARANTINED" },
          { label: "Failed replay", value: allCounts.failed, filter: "FAILED_REPLAY" },
          { label: "Replayed", value: allCounts.replayed, filter: "REPLAYED" },
        ].map((kpi) => {
          const active = statusFilter === kpi.filter
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => {
                setStatusFilter(kpi.filter)
                setPage(1)
              }}
              className={cn(
                "text-left rounded-2xl card-elevated-surface px-5 py-4 transition-all cursor-pointer",
                active && "ring-1 ring-border-strong"
              )}
            >
              <div className="text-[12px] font-medium text-muted-foreground">{kpi.label}</div>
              <div className="mt-1.5 text-[24px] font-semibold tracking-[-0.03em] text-foreground tabular-nums leading-none">
                {kpi.value}
              </div>
            </button>
          )
        })}
      </div>

      {/* Preservation notice */}
      <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5 shrink-0 text-foreground/70" />
        <span>
          Quarantined and failed records are permanently preserved with their original payloads, rejection reasons, and full replay history. Nothing is silently deleted.
        </span>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* Filters toolbar */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="inline-flex flex-wrap sm:flex-nowrap items-center max-w-full overflow-x-auto rounded-lg bg-secondary p-0.5">
              {[
                { id: "ALL", label: "All" },
                { id: "QUARANTINED", label: "Quarantined" },
                { id: "FAILED_REPLAY", label: "Failed Replay" },
                { id: "REPLAYED", label: "Replayed" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id)
                    setPage(1)
                  }}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-all whitespace-nowrap",
                    statusFilter === tab.id
                      ? "bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="ALL">All Sources</option>
              <option value="ERP">ERP (Orders)</option>
              <option value="TRACKING">Tracking Events</option>
              <option value="BILLING">Billing (Invoices)</option>
            </Select>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reason, source, ID..."
              className="pl-8"
            />
          </div>
        </div>
      </Card>

      {/* Quarantine table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-border text-[11px] font-medium text-muted-foreground">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Reason / Latest Error</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Attempts</th>
                <th className="py-3 px-4">Received</th>
                <th className="py-3 px-4 w-9" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && items.length === 0 ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-4 py-3">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      title="No quarantine records match"
                      description="Malformed payloads from ingestion or Generate Data will appear here for inspection, editing, and replay."
                    />
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => openRecord(r)}
                    className="group hover:bg-muted/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      Q-{r.id}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-foreground whitespace-nowrap">
                      {r.source_name}
                    </td>
                    <td className="py-3.5 px-4 text-xs max-w-md">
                      <div className="text-foreground truncate" title={r.last_error || r.reason}>
                        {r.last_error || r.reason}
                      </div>
                      {r.last_error && r.original_reason && r.last_error !== r.original_reason && (
                        <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                          Original: {r.original_reason}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {r.replay_attempts}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatShortDate(r.created_at)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-foreground inline transition-colors" />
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

      {/* Complete Quarantine Inspector & Replay Drawer */}
      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
        title={<span className="font-mono">Quarantine Q-{selected?.id}</span>}
        subtitle={
          selected
            ? `${selected.source_name}${selected.batch_source_name ? ` · ${selected.batch_source_name}` : ""} · Received ${formatDateTime(selected.created_at)}`
            : undefined
        }
        headerRight={selected ? <StatusBadge status={selected.status} /> : null}
      >
        {selected && (
          <div className="space-y-5">
            {/* Preserved original reason + latest error */}
            <div className="space-y-2">
              <div className="rounded-xl border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] p-3.5 text-xs text-[var(--badge-danger-fg)]">
                <div className="font-semibold mb-1">Original rejection reason (preserved)</div>
                <p className="break-words">{originalReason}</p>
              </div>
              {selected.last_error && selected.last_error !== originalReason && (
                <div className="rounded-xl border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] p-3.5 text-xs text-[var(--badge-warning-fg)]">
                  <div className="font-semibold mb-1">
                    Latest replay error (attempt #{selected.replay_attempts})
                  </div>
                  <p className="break-words">{selected.last_error}</p>
                </div>
              )}
            </div>

            {/* Live action / replay feedback */}
            {feedback && (
              <div
                className={cn(
                  "rounded-xl border p-3.5 text-xs",
                  feedback.tone === "success"
                    ? "border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] text-[var(--badge-success-fg)]"
                    : "border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] text-[var(--badge-danger-fg)]"
                )}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {feedback.tone === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{feedback.title}</span>
                </div>
                {feedback.meta && <p className="mt-1.5 opacity-90">{feedback.meta}</p>}
                {feedback.errors.length > 0 && (
                  <ul className="mt-2 list-disc list-inside space-y-0.5 break-words">
                    {feedback.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Payload tabs: Editable Corrected vs Immutable Original */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="inline-flex rounded-lg bg-secondary p-0.5">
                  <button
                    type="button"
                    onClick={() => setPayloadTab("edit")}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-all",
                      payloadTab === "edit"
                        ? "bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {isReplayed ? "Replayed Payload" : "Edit Corrected Payload"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayloadTab("original")}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-all",
                      payloadTab === "original"
                        ? "bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Original Raw Payload
                  </button>
                </div>

                {payloadTab === "edit" && !isReplayed && (
                  <div className="flex items-center gap-1.5">
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={handleFormat}>
                      <Sparkles className="h-3 w-3" />
                      Format
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={handleResetOriginal}>
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </Button>
                  </div>
                )}
              </div>

              {payloadTab === "edit" ? (
                <Textarea
                  value={editorText}
                  onChange={(e) => setEditorText(e.target.value)}
                  readOnly={isReplayed}
                  rows={13}
                  spellCheck={false}
                  className={cn(
                    "font-mono text-xs leading-relaxed",
                    isReplayed && "opacity-75 cursor-default"
                  )}
                />
              ) : (
                <div className="space-y-2">
                  <JsonBlock data={originalPayload} maxHeight="max-h-80" />
                  <p className="text-[11px] text-muted-foreground">
                    Read-only snapshot captured when the record was first quarantined.
                  </p>
                </div>
              )}
            </div>

            {!isReplayed && (
              <>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Analyst note (optional, recorded in audit log)
                  </label>
                  <Input
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="e.g. Fixed invalid date format from 32/13/2026 to ISO"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy !== null}
                    onClick={handleReplay}
                  >
                    <Play className="h-3.5 w-3.5" />
                    {busy === "replay" ? "Replaying..." : "Validate & Replay"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy !== null}
                    onClick={handleSave}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {busy === "save" ? "Saving..." : "Save Draft"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy !== null}
                    onClick={handleValidate}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {busy === "validate" ? "Validating..." : "Validate Only"}
                  </Button>
                </div>
              </>
            )}

            {/* Meta info */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
              <span className="tabular-nums">Replay attempts: {selected.replay_attempts}</span>
              {selected.replayed_at ? (
                <span className="text-[var(--badge-success-fg)] font-medium">
                  Replayed {formatDateTime(selected.replayed_at)}
                </span>
              ) : selected.updated_at ? (
                <span>Last updated {formatDateTime(selected.updated_at)}</span>
              ) : null}
            </div>

            {/* Immutable Audit History Timeline */}
            <div className="border-t border-border pt-4">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground mb-2.5">
                <History className="h-3.5 w-3.5 text-muted-foreground" />
                Edit &amp; Replay History ({auditLogs.length})
              </h4>
              {auditLoading ? (
                <Skeleton className="h-20 w-full rounded-xl" />
              ) : auditLogs.length === 0 ? (
                <p className="text-xs text-muted-foreground rounded-xl border border-border bg-surface-subtle/50 px-3 py-2.5">
                  No edits or replay attempts recorded yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-border bg-surface-subtle/60 px-3 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {humanizeStatus(log.action)}
                        </span>
                        <span className="font-mono text-[10.5px] text-muted-foreground">
                          {formatDateTime(log.created_at)}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {log.actor}
                        {log.previous_status && log.new_status && (
                          <>
                            {" "}· {humanizeStatus(log.previous_status)} →{" "}
                            <span className="text-foreground font-medium">
                              {humanizeStatus(log.new_status)}
                            </span>
                          </>
                        )}
                      </div>
                      {log.comment && (
                        <p className="mt-1.5 rounded-lg bg-card border border-border px-2.5 py-1.5 text-[11.5px] text-foreground/90 break-words">
                          {log.comment}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}
