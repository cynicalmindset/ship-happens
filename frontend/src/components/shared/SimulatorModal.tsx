import * as React from "react"
import {
  Database,
  Play,
  Eye,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Dices,
  RefreshCw,
  ShieldAlert,
  ArrowUpRight,
} from "lucide-react"
import { api, ApiError } from "@/lib/api"
import type { NavRoute, SimulationResult, SyntheticBatchPreview } from "@/types/api"
import { cn } from "@/lib/utils"
import { Button, Card, Input, Modal, Switch, Tray } from "@/components/ui/primitives"
import { useToast } from "@/components/shared/Toast"

type ModalMode = "synthetic" | "dirty"
type ModalStep = "configure" | "preview" | "result"
type PreviewTab = "orders" | "tracking" | "invoices"

export function SimulatorModal({
  open,
  onOpenChange,
  onSimulated,
  onNavigate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSimulated: () => void
  onNavigate?: (route: NavRoute) => void
}) {
  const { toast } = useToast()

  const [mode, setMode] = React.useState<ModalMode>("synthetic")
  const [step, setStep] = React.useState<ModalStep>("configure")
  const [previewTab, setPreviewTab] = React.useState<PreviewTab>("orders")

  // Configuration state (defaults guarantee >150 orders, tracking events & invoices)
  const [ordersCount, setOrdersCount] = React.useState(160)
  const [seedInput, setSeedInput] = React.useState("")
  const [orphansCount, setOrphansCount] = React.useState(1)
  const [duplicatesCount, setDuplicatesCount] = React.useState(1)
  const [invalidCount, setInvalidCount] = React.useState(2)
  const [opts, setOpts] = React.useState({
    include_sla_breaches: true,
    include_billing_overcharges: true,
    include_cancelled_invoices: true,
    include_stalled: true,
    include_orphans: true,
    include_duplicates: true,
    include_out_of_order: true,
    include_invalid_records: true,
  })

  const [busy, setBusy] = React.useState<"preview" | "import" | null>(null)
  const [preview, setPreview] = React.useState<SyntheticBatchPreview | null>(null)
  const [result, setResult] = React.useState<SimulationResult | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [duplicateError, setDuplicateError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (open) {
      setStep("configure")
      setPreviewTab("orders")
      setPreview(null)
      setResult(null)
      setError(null)
      setDuplicateError(null)
    }
  }, [open])

  const parsedSeed = React.useMemo<number | null>(() => {
    const trimmed = seedInput.trim()
    if (!trimmed) return null
    const n = Number(trimmed)
    return Number.isInteger(n) ? n : null
  }, [seedInput])

  const handleRandomSeed = () => {
    setSeedInput(String(Math.floor(1000 + Math.random() * 9000)))
    if (ordersCount < 155) {
      setOrdersCount(Math.floor(155 + Math.random() * 65))
    }
  }

  const handlePreview = async () => {
    if (seedInput.trim() !== "" && parsedSeed === null) {
      setError("Seed must be an integer (e.g., 42 or 2026) or left blank for random.")
      return
    }
    setBusy("preview")
    setError(null)
    setDuplicateError(null)
    try {
      if (mode === "synthetic") {
        const res = await api.simulation.preview({
          orders_count: Math.max(1, Math.min(500, ordersCount)),
          ...opts,
          orphans_count: opts.include_orphans ? Math.max(0, Math.min(20, orphansCount)) : 0,
          duplicates_count: opts.include_duplicates ? Math.max(0, Math.min(20, duplicatesCount)) : 0,
          invalid_records_count: opts.include_invalid_records
            ? Math.max(0, Math.min(20, invalidCount))
            : 0,
          seed: parsedSeed,
          preview_only: true,
        })
        setPreview(res)
      } else {
        const res = await api.simulation.previewDirtyFeed(parsedSeed)
        setPreview({
          source_name: res.source_name,
          seed: res.seed ?? parsedSeed,
          batch_hash: res.batch_hash ?? "",
          already_imported: Boolean(res.already_imported),
          orders: res.orders,
          tracking_events: res.tracking_events,
          invoices: res.invoices,
          counts: res.counts ?? {
            orders: res.orders.length,
            tracking_events: res.tracking_events.length,
            invoices: res.invoices.length,
            total: res.orders.length + res.tracking_events.length + res.invoices.length,
          },
          fault_catalog: res.fault_catalog,
        })
      }
      setPreviewTab("orders")
      setStep("preview")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate preview batch")
    } finally {
      setBusy(null)
    }
  }

  const handleImport = async () => {
    if (!preview) return
    setBusy("import")
    setError(null)
    setDuplicateError(null)
    try {
      const res =
        mode === "synthetic"
          ? await api.simulation.importBatch({
              source_name: preview.source_name,
              orders: preview.orders,
              tracking_events: preview.tracking_events,
              invoices: preview.invoices,
              actor: "Ops Analyst",
            })
          : await api.simulation.importDirtyFeed({
              source_name: preview.source_name,
              orders: preview.orders,
              tracking_events: preview.tracking_events,
              invoices: preview.invoices,
              actor: "Ops Analyst",
            })

      setResult(res)
      setPreview({ ...preview, already_imported: true, existing_batch_id: res.batch_id ?? null })
      setStep("result")
      toast("Batch imported & reconciled", {
        description: `Imported ${res.records_imported ?? 0} · Skipped ${res.records_skipped ?? 0} · Quarantined ${res.records_quarantined ?? 0}`,
        tone: "success",
      })
      onSimulated()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDuplicateError(err.message || "This exact batch was already imported.")
        setPreview({ ...preview, already_imported: true })
        toast("Duplicate import prevented", { description: err.message, tone: "info" })
      } else {
        setError(err instanceof Error ? err.message : "Failed to import batch")
      }
    } finally {
      setBusy(null)
    }
  }

  // Flag duplicate event IDs inside preview for crisp visual callouts
  const duplicateEventIds = React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const ev of preview?.tracking_events ?? []) {
      const id = String(ev.event_id ?? "")
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    return new Set(Array.from(counts.entries()).filter(([, c]) => c > 1).map(([id]) => id))
  }, [preview])

  const scenarioChips = React.useMemo(() => {
    const s = preview?.scenario_summary
    if (!s) return []
    return [
      { label: "Late Deliveries", count: s.late_deliveries },
      { label: "Overcharges", count: s.overcharges },
      { label: "Duplicate Invoices", count: s.duplicate_invoices },
      { label: "Cancelled Invoices", count: s.cancelled_invoices },
      { label: "Stalled", count: s.stalled_shipments },
      { label: "Orphans", count: s.orphan_records },
      { label: "Dup Webhooks", count: s.duplicate_webhooks },
      { label: "Out-of-order Events", count: s.out_of_order_events },
      { label: "Invalid / Malformed", count: s.invalid_records },
    ].filter((c) => c.count > 0)
  }, [preview])

  const isRowSuspicious = (tab: PreviewTab, row: Record<string, unknown>): string | null => {
    if (tab === "orders") {
      if (String(row.order_id ?? "").includes("BAD") || String(row.promised_at ?? "").includes("32/13")) {
        return "Invalid Date"
      }
      if ("contract_value" in row && !("contracted_amount" in row)) return "Renamed Col"
      if (!row.carrier) return "Missing Carrier"
      if (String(row.status ?? "").toLowerCase() === "cancelled") return "Cancelled"
      return null
    }
    if (tab === "tracking") {
      const oid = String(row.order_id ?? "")
      const eid = String(row.event_id ?? "")
      if (!row.event_type || String(row.occurred_at ?? "").includes("not-a") || String(row.occurred_at ?? "").includes("/99/")) {
        return "Malformed"
      }
      if (oid.includes("GHOST") || oid.includes("UNKNOWN")) return "Orphan"
      if (duplicateEventIds.has(eid)) return "Duplicate ID"
      return null
    }
    const amt = String(row.amount ?? "")
    const oid = String(row.order_id ?? "")
    if (amt.startsWith("-") || amt.includes("N/A") || !row.currency) return "Malformed"
    if (oid.includes("GHOST") || oid.includes("UNKNOWN")) return "Orphan"
    if (String(row.invoice_id ?? "").endsWith("-DUP")) return "Duplicate Inv"
    return null
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4" />
          <span>Generate Data</span>
          <span className="rounded-md border border-border bg-tray px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-muted-foreground">
            {step === "configure" ? "Step 1 · Configure" : step === "preview" ? "Step 2 · Preview" : "Step 3 · Complete"}
          </span>
        </div>
      }
      subtitle="Generate synthetic orders, tracking events & invoices with realistic edge cases — preview before importing."
      widthClass={step === "preview" ? "max-w-4xl" : "max-w-2xl"}
    >
      <div className="space-y-4">
        {/* Step indicator & mode toggle */}
        {step === "configure" && (
          <div className="inline-flex rounded-xl border border-border bg-tray p-0.5 w-full">
            {[
              { id: "synthetic", label: "Synthetic Batch (Configurable)" },
              { id: "dirty", label: "Dirty Carrier Feed Preset" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id as ModalMode)
                  setError(null)
                }}
                className={cn(
                  "flex-1 rounded-lg py-1.5 text-xs font-medium cursor-pointer transition-all",
                  mode === t.id
                    ? "card-elevated-surface text-foreground"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-danger-fg)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {duplicateError && (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-warning-fg)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{duplicateError}</span>
          </div>
        )}

        {/* -------------------------- STEP 1: CONFIGURE -------------------------- */}
        {step === "configure" && (
          <div className="space-y-4">
            <Tray className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {mode === "synthetic" && (
                  <Card className="p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[13px] font-medium text-foreground">Orders Count</div>
                      <div className="text-[11px] text-muted-foreground">Range: 1–500 orders (default 160+)</div>
                    </div>
                    <Input
                      type="number"
                      min={1}
                      max={500}
                      value={ordersCount}
                      onChange={(e) => setOrdersCount(Number(e.target.value) || 1)}
                      className="w-20 text-center font-mono"
                    />
                  </Card>
                )}

                <Card className={cn("p-3.5 flex items-center justify-between gap-3", mode === "dirty" && "sm:col-span-2")}>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-foreground">Random Seed</div>
                    <div className="text-[11px] text-muted-foreground truncate">Optional integer for repeatability</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Input
                      type="text"
                      inputMode="numeric"
                      placeholder="Auto"
                      value={seedInput}
                      onChange={(e) => setSeedInput(e.target.value.replace(/[^\d-]/g, ""))}
                      className="w-20 text-center font-mono"
                    />
                    <Button
                      variant="secondary"
                      size="icon"
                      onClick={handleRandomSeed}
                      title="Generate random seed"
                    >
                      <Dices className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              </div>
            </Tray>

            {mode === "synthetic" ? (
              <>
                <div>
                  <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                    Scenarios to Inject
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Switch
                      label="Late Deliveries"
                      description="SLA breaches past promised date"
                      checked={opts.include_sla_breaches}
                      onCheckedChange={(v) => setOpts((o) => ({ ...o, include_sla_breaches: v }))}
                    />
                    <Switch
                      label="Overcharges & Dup Invoices"
                      description="Charges exceeding contracted rate"
                      checked={opts.include_billing_overcharges}
                      onCheckedChange={(v) => setOpts((o) => ({ ...o, include_billing_overcharges: v }))}
                    />
                    <Switch
                      label="Cancelled Shipment Invoices"
                      description="Invoices billed for cancelled orders"
                      checked={opts.include_cancelled_invoices}
                      onCheckedChange={(v) => setOpts((o) => ({ ...o, include_cancelled_invoices: v }))}
                    />
                    <Switch
                      label="Stalled Shipments"
                      description="In-transit orders with stale scans"
                      checked={opts.include_stalled}
                      onCheckedChange={(v) => setOpts((o) => ({ ...o, include_stalled: v }))}
                    />
                    <Switch
                      label="Orphan Records"
                      description="Events & invoices with unknown orders"
                      checked={opts.include_orphans}
                      onCheckedChange={(v) => setOpts((o) => ({ ...o, include_orphans: v }))}
                    />
                    <Switch
                      label="Duplicate Webhooks"
                      description="Exact repeat events for deduplication"
                      checked={opts.include_duplicates}
                      onCheckedChange={(v) => setOpts((o) => ({ ...o, include_duplicates: v }))}
                    />
                    <Switch
                      label="Out-of-Order Events"
                      description="Shuffled arrival timestamps"
                      checked={opts.include_out_of_order}
                      onCheckedChange={(v) => setOpts((o) => ({ ...o, include_out_of_order: v }))}
                    />
                    <Switch
                      label="Invalid Dates & Malformed"
                      description="Quarantined on ingestion"
                      checked={opts.include_invalid_records}
                      onCheckedChange={(v) => setOpts((o) => ({ ...o, include_invalid_records: v }))}
                    />
                  </div>
                </div>

                {/* Extra configurable anomaly counts */}
                {(opts.include_orphans || opts.include_duplicates || opts.include_invalid_records) && (
                  <Tray>
                    <div className="px-2 pt-0.5 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                      Anomaly Counts (0–20)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {opts.include_orphans && (
                        <Card className="p-2.5 flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">Orphan pairs</span>
                          <Input
                            type="number"
                            min={0}
                            max={20}
                            value={orphansCount}
                            onChange={(e) => setOrphansCount(Number(e.target.value) || 0)}
                            className="w-16 h-7 text-center font-mono text-xs"
                          />
                        </Card>
                      )}
                      {opts.include_duplicates && (
                        <Card className="p-2.5 flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">Dup webhooks</span>
                          <Input
                            type="number"
                            min={0}
                            max={20}
                            value={duplicatesCount}
                            onChange={(e) => setDuplicatesCount(Number(e.target.value) || 0)}
                            className="w-16 h-7 text-center font-mono text-xs"
                          />
                        </Card>
                      )}
                      {opts.include_invalid_records && (
                        <Card className="p-2.5 flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground">Invalid rows</span>
                          <Input
                            type="number"
                            min={0}
                            max={20}
                            value={invalidCount}
                            onChange={(e) => setInvalidCount(Number(e.target.value) || 0)}
                            className="w-16 h-7 text-center font-mono text-xs"
                          />
                        </Card>
                      )}
                    </div>
                  </Tray>
                )}
              </>
            ) : (
              <Card className="p-4 text-xs text-muted-foreground leading-relaxed space-y-2">
                <div className="text-[13px] font-semibold text-foreground">
                  Realistic Dirty Integration Feed
                </div>
                <p>
                  Includes a renamed ERP column (<code className="font-mono text-foreground">contract_value</code>),
                  missing required fields, duplicate &amp; conflicting event IDs, cancelled-vs-delivered
                  status conflicts, orphan tracking/invoices, mixed &amp; malformed dates, and non-numeric/negative invoice amounts.
                </p>
              </Card>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" disabled={busy !== null} onClick={handlePreview}>
                <Eye className="h-3.5 w-3.5" />
                {busy === "preview" ? "Building Preview..." : "Preview Batch"}
              </Button>
            </div>
          </div>
        )}

        {/* --------------------------- STEP 2: PREVIEW --------------------------- */}
        {step === "preview" && preview && (
          <div className="space-y-4">
            {/* Duplicate guard banner */}
            {preview.already_imported && (
              <div className="flex items-center gap-2.5 rounded-xl border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] px-4 py-3 text-xs text-[var(--badge-warning-fg)]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <div>
                  <span className="font-semibold">Duplicate batch detected.</span>{" "}
                  This exact payload hash
                  {preview.existing_batch_id ? ` (Batch #${preview.existing_batch_id})` : ""} has already
                  been imported. Import is locked to prevent accidental duplicates — change the seed or regenerate.
                </div>
              </div>
            )}

            {/* Metadata & counts */}
            <Tray>
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-0.5 pb-2 text-[11px] text-muted-foreground">
                <span className="font-semibold text-foreground">{preview.source_name}</span>
                <span className="font-mono">
                  Seed: {preview.seed ?? "Random"} · Hash: {preview.batch_hash.slice(0, 12)}…
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: "Orders", value: preview.counts.orders },
                  { label: "Tracking Events", value: preview.counts.tracking_events },
                  { label: "Invoices", value: preview.counts.invoices },
                  { label: "Total Records", value: preview.counts.total },
                ].map((stat) => (
                  <Card key={stat.label} className="px-3.5 py-2.5">
                    <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      {stat.label}
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold text-foreground tabular-nums">
                      {stat.value}
                    </div>
                  </Card>
                ))}
              </div>
            </Tray>

            {/* Scenario summary chips */}
            {scenarioChips.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {scenarioChips.map((chip) => (
                  <span
                    key={chip.label}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-tray px-2.5 py-1 text-[11px] font-medium text-foreground"
                  >
                    <span className="font-mono font-semibold tabular-nums">{chip.count}</span>
                    <span className="text-muted-foreground">{chip.label}</span>
                  </span>
                ))}
              </div>
            )}

            {/* Dirty feed fault catalog */}
            {preview.fault_catalog && preview.fault_catalog.length > 0 && (
              <div className="rounded-xl border border-border bg-tray/60 p-3 space-y-1.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Faults Catalog
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  {preview.fault_catalog.map((f, i) => (
                    <div key={i} className="rounded-lg border border-border bg-card px-2.5 py-1.5">
                      <span className="font-semibold text-foreground">{f.type}:</span>{" "}
                      <span className="text-muted-foreground">{f.detail}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Interactive Preview Tabs */}
            <Tray>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-0.5 pb-2">
                <div className="inline-flex max-w-full overflow-x-auto rounded-lg border border-border bg-card p-0.5">
                  {(
                    [
                      { id: "orders", label: `Orders (${preview.orders.length})` },
                      { id: "tracking", label: `Tracking (${preview.tracking_events.length})` },
                      { id: "invoices", label: `Invoices (${preview.invoices.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPreviewTab(t.id)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors",
                        previewTab === t.id
                          ? "bg-tray text-foreground font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <span className="text-[10.5px] text-muted-foreground hidden sm:inline">
                  {(previewTab === "orders"
                    ? preview.orders.length
                    : previewTab === "tracking"
                      ? preview.tracking_events.length
                      : preview.invoices.length) > 100
                    ? "Previewing first 100 rows — all records will be imported"
                    : "Showing generated raw payloads before normalization"}
                </span>
              </div>

              <Card className="overflow-hidden">
                <div className="max-h-60 overflow-auto">
                  <table className="w-full text-left text-[11.5px]">
                    <thead className="sticky top-0 bg-card border-b border-border text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      {previewTab === "orders" && (
                        <tr>
                          <th className="py-2 px-3">Order ID</th>
                          <th className="py-2 px-3">Carrier</th>
                          <th className="py-2 px-3">Tier</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                          <th className="py-2 px-3">Promised</th>
                          <th className="py-2 px-3">Flag</th>
                        </tr>
                      )}
                      {previewTab === "tracking" && (
                        <tr>
                          <th className="py-2 px-3">Event ID</th>
                          <th className="py-2 px-3">Order ID</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Occurred At</th>
                          <th className="py-2 px-3">Flag</th>
                        </tr>
                      )}
                      {previewTab === "invoices" && (
                        <tr>
                          <th className="py-2 px-3">Invoice ID</th>
                          <th className="py-2 px-3">Order ID</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                          <th className="py-2 px-3">Currency</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Flag</th>
                        </tr>
                      )}
                    </thead>
                    <tbody className="divide-y divide-border font-mono">
                      {previewTab === "orders" &&
                        preview.orders.slice(0, 100).map((row, idx) => {
                          const flag = isRowSuspicious("orders", row)
                          return (
                            <tr key={idx} className={flag ? "bg-[var(--badge-warning-bg)]/40" : ""}>
                              <td className="py-2 px-3 font-medium text-foreground whitespace-nowrap">{String(row.order_id ?? "")}</td>
                              <td className="py-2 px-3 text-muted-foreground font-sans">{String(row.carrier || "—")}</td>
                              <td className="py-2 px-3 text-muted-foreground font-sans">{String(row.customer_tier ?? "")}</td>
                              <td className="py-2 px-3 text-foreground font-sans">{String(row.status ?? "")}</td>
                              <td className="py-2 px-3 text-right text-foreground tabular-nums">
                                {String(row.contracted_amount ?? row.contract_value ?? "—")}
                              </td>
                              <td className="py-2 px-3 text-muted-foreground whitespace-nowrap">{String(row.promised_at ?? "")}</td>
                              <td className="py-2 px-3 font-sans">
                                {flag ? (
                                  <span className="inline-flex rounded border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--badge-danger-fg)] whitespace-nowrap">
                                    {flag}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground/60">—</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}

                      {previewTab === "tracking" &&
                        preview.tracking_events.slice(0, 100).map((row, idx) => {
                          const flag = isRowSuspicious("tracking", row)
                          return (
                            <tr key={idx} className={flag ? "bg-[var(--badge-warning-bg)]/40" : ""}>
                              <td className="py-2 px-3 font-medium text-foreground whitespace-nowrap">{String(row.event_id ?? "")}</td>
                              <td className="py-2 px-3 text-muted-foreground whitespace-nowrap">{String(row.order_id ?? "")}</td>
                              <td className="py-2 px-3 text-foreground font-sans">{String(row.event_type || "—")}</td>
                              <td className="py-2 px-3 text-muted-foreground whitespace-nowrap">{String(row.occurred_at ?? "")}</td>
                              <td className="py-2 px-3 font-sans">
                                {flag ? (
                                  <span className="inline-flex rounded border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--badge-warning-fg)] whitespace-nowrap">
                                    {flag}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground/60">—</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}

                      {previewTab === "invoices" &&
                        preview.invoices.slice(0, 100).map((row, idx) => {
                          const flag = isRowSuspicious("invoices", row)
                          return (
                            <tr key={idx} className={flag ? "bg-[var(--badge-warning-bg)]/40" : ""}>
                              <td className="py-2 px-3 font-medium text-foreground whitespace-nowrap">{String(row.invoice_id ?? "")}</td>
                              <td className="py-2 px-3 text-muted-foreground whitespace-nowrap">{String(row.order_id ?? "")}</td>
                              <td className="py-2 px-3 text-right text-foreground tabular-nums">{String(row.amount ?? "")}</td>
                              <td className="py-2 px-3 text-muted-foreground">{String(row.currency || "—")}</td>
                              <td className="py-2 px-3 text-muted-foreground whitespace-nowrap">{String(row.invoice_date ?? "")}</td>
                              <td className="py-2 px-3 font-sans">
                                {flag ? (
                                  <span className="inline-flex rounded border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--badge-danger-fg)] whitespace-nowrap">
                                    {flag}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground/60">—</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </Tray>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={() => setStep("configure")} disabled={busy !== null}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Config
              </Button>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                <Button variant="secondary" size="sm" onClick={handlePreview} disabled={busy !== null}>
                  <RefreshCw className={cn("h-3.5 w-3.5", busy === "preview" && "animate-spin")} />
                  Regenerate
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={busy !== null || preview.already_imported}
                  onClick={handleImport}
                >
                  <Play className="h-3.5 w-3.5" />
                  {busy === "import"
                    ? "Importing & Reconciling..."
                    : preview.already_imported
                      ? "Already Imported"
                      : "Import & Reconcile"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------- STEP 3: RESULT --------------------------- */}
        {step === "result" && result && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] px-4 py-3 text-xs text-[var(--badge-success-fg)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Ingestion &amp; Reconciliation Completed</span>
              </div>
              <span className="font-mono text-[11px]">
                Batch #{result.batch_id}
              </span>
            </div>

            <Tray>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { label: "Imported", value: result.records_imported ?? 0, tone: "text-[var(--badge-success-fg)]" },
                  { label: "Skipped", value: result.records_skipped ?? 0, tone: "text-foreground" },
                  { label: "Rejected", value: result.records_rejected ?? 0, tone: "text-[var(--badge-danger-fg)]" },
                  { label: "Quarantined", value: result.records_quarantined ?? 0, tone: "text-[var(--badge-warning-fg)]" },
                  { label: "Exceptions", value: result.exceptions_total ?? 0, tone: "text-foreground" },
                ].map((stat) => (
                  <Card key={stat.label} className="px-3 py-3 text-center">
                    <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      {stat.label}
                    </div>
                    <div className={cn("mt-1 font-mono text-xl font-semibold tabular-nums", stat.tone)}>
                      {stat.value}
                    </div>
                  </Card>
                ))}
              </div>
            </Tray>

            {result.quarantine_reasons && result.quarantine_reasons.length > 0 && (
              <div className="rounded-xl border border-border bg-tray/60 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Quarantined Records Breakdown
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {result.quarantine_reasons.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-mono text-[10px] font-semibold uppercase text-muted-foreground shrink-0">
                        {item.source}
                      </span>
                      <span className="text-foreground truncate">{item.reason}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                {onNavigate && (result.records_quarantined ?? 0) > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false)
                      onNavigate("quarantine")
                    }}
                  >
                    View Quarantine
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                )}
                {onNavigate && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false)
                      onNavigate("exceptions")
                    }}
                  >
                    View Exceptions
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                <Button variant="ghost" size="sm" onClick={() => setStep("configure")}>
                  Generate Another
                </Button>
                <Button variant="primary" size="sm" onClick={() => onOpenChange(false)}>
                  Done
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
