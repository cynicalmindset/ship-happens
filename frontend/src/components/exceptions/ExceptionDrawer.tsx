import * as React from "react"
import {
  CheckCircle2,
  AlertTriangle,
  Scale,
  RotateCcw,
  Package,
  Radio,
  FileSpreadsheet,
  History,
  Unlink,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ShieldCheck,
  RefreshCw,
} from "lucide-react"
import { api } from "@/lib/api"
import type { ExceptionAction, ExceptionDetailResponse, ExceptionExplanation } from "@/types/api"
import { cn, formatCurrency, formatDateTime, humanizeExceptionType, humanizeStatus } from "@/lib/utils"
import { Button, Drawer, ErrorBanner, Skeleton, Textarea } from "@/components/ui/primitives"
import { StatusBadge, SeverityBadge, ExceptionTypeBadge } from "@/components/shared/Badges"
import { JsonBlock } from "@/components/shared/JsonViewer"
import { useToast } from "@/components/shared/Toast"
import { useLanguage } from "@/lib/i18n"

export function ExceptionDrawer({
  exceptionId,
  onClose,
  onUpdated,
}: {
  exceptionId: number | null
  onClose: () => void
  onUpdated: () => void
}) {
  const { toast } = useToast()
  const { t } = useLanguage()
  const [data, setData] = React.useState<ExceptionDetailResponse | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [comment, setComment] = React.useState("")
  const [acting, setActing] = React.useState<ExceptionAction | null>(null)
  const [showRawEvidence, setShowRawEvidence] = React.useState(false)
  const [explanation, setExplanation] = React.useState<ExceptionExplanation | null>(null)
  const [explaining, setExplaining] = React.useState(false)
  const [explainError, setExplainError] = React.useState<string | null>(null)
  const [showChecks, setShowChecks] = React.useState(false)

  const load = React.useCallback(async (id: number) => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.exceptions.detail(id)
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load exception detail")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (exceptionId !== null) {
      setComment("")
      setShowRawEvidence(false)
      setExplanation(null)
      setExplainError(null)
      setShowChecks(false)
      load(exceptionId)
    } else {
      setData(null)
      setExplanation(null)
    }
  }, [exceptionId, load])

  const handleExplain = async (forceTemplate = false) => {
    if (exceptionId === null) return
    setExplaining(true)
    setExplainError(null)
    try {
      const res = await api.exceptions.explain(exceptionId, forceTemplate)
      setExplanation(res)
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : "Failed to generate explanation")
    } finally {
      setExplaining(false)
    }
  }

  const performAction = async (action: ExceptionAction) => {
    if (exceptionId === null) return
    setActing(action)
    try {
      await api.exceptions.performAction(exceptionId, action, comment.trim() || undefined)
      toast(`Exception EXC-${exceptionId} updated`, {
        description: `Action applied: ${humanizeStatus(action)}`,
        tone: "success",
      })
      setComment("")
      await load(exceptionId)
      onUpdated()
    } catch (err) {
      toast("Action failed", {
        description: err instanceof Error ? err.message : "Could not update exception",
        tone: "error",
      })
    } finally {
      setActing(null)
    }
  }

  const exc = data?.exception
  const fin = data?.financial_comparison
  const evidenceEntries = Object.entries(exc?.evidence ?? {}).filter(
    ([, v]) => v !== null && v !== undefined && typeof v !== "object"
  )

  return (
    <Drawer
      open={exceptionId !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-mono">EXC-{exceptionId}</span>
          {exc && <ExceptionTypeBadge type={exc.exception_type} />}
          {exc && <SeverityBadge severity={exc.severity} />}
        </div>
      }
      subtitle={
        data
          ? `Order ${data.effective_order_id ?? "Unmatched"} · Detected ${formatDateTime(exc?.created_at)}`
          : "Loading exception record..."
      }
      headerRight={exc ? <StatusBadge status={exc.status} /> : null}
    >
      {error && <ErrorBanner message={error} onRetry={() => exceptionId !== null && load(exceptionId)} />}

      {loading && !data ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      ) : data && exc && fin ? (
        <div className="space-y-6">
          {/* Summary description */}
          <div className="rounded-xl border border-border bg-surface-subtle p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-1">
              {t("drawer.findingSummary")}
            </div>
            <p className="text-[13px] leading-relaxed text-foreground">{exc.description}</p>
          </div>

          {/* Grounded AI Explanation Card */}
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-foreground shrink-0" />
                <span className="text-[13px] font-semibold text-foreground">
                  {t("drawer.whyHappened")}
                </span>
                {explanation && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium whitespace-nowrap",
                      explanation.source === "llm"
                        ? "border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] text-[var(--badge-success-fg)]"
                        : "border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] text-[var(--badge-warning-fg)]"
                    )}
                  >
                    <ShieldCheck className="h-3 w-3" />
                    {explanation.source === "llm"
                      ? `${t("drawer.llmVerified")} (${Math.round(explanation.grounding.score * 100)}%)`
                      : t("drawer.templateFallback")}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {explanation ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    disabled={explaining}
                    onClick={() => handleExplain(false)}
                  >
                    <RefreshCw className={cn("h-3 w-3", explaining && "animate-spin")} />
                    {t("drawer.regenerate")}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={explaining}
                    onClick={() => handleExplain(false)}
                  >
                    <Sparkles className="h-3 w-3" />
                    {explaining ? t("drawer.analyzing") : t("drawer.explainWhy")}
                  </Button>
                )}
              </div>
            </div>

            {explainError && (
              <p className="text-xs text-[var(--badge-danger-fg)]">{explainError}</p>
            )}

            {explaining && !explanation && (
              <div className="space-y-2 pt-1">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            )}

            {!explanation && !explaining && !explainError && (
              <p className="text-xs text-muted-foreground leading-relaxed">
                Generate a concise root-cause explanation grounded strictly in this exception&apos;s order, tracking, and invoice records — with automated verification checks and deterministic template fallback.
              </p>
            )}

            {explanation && (
              <div className="space-y-3 pt-1">
                {explanation.fallback_reason && (
                  <div className="rounded-lg border border-border bg-surface-subtle px-3 py-2 text-[11px] text-muted-foreground">
                    Fallback reason: <span className="text-foreground">{explanation.fallback_reason}</span>
                  </div>
                )}

                <div>
                  <div className="text-[11px] font-medium text-muted-foreground mb-1">
                    Root cause · <span className="text-foreground">{explanation.root_cause}</span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-foreground">
                    {explanation.summary}
                  </p>
                </div>

                {explanation.evidence_points.length > 0 && (
                  <ul className="space-y-1.5 border-t border-border pt-2.5 text-xs text-muted-foreground">
                    {explanation.evidence_points.map((pt, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-foreground/50 shrink-0" />
                        <span className="text-foreground/90 leading-relaxed">{pt}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {explanation.recommended_action && (
                  <div className="rounded-xl border border-border bg-surface-subtle px-3 py-2.5 text-xs">
                    <span className="font-semibold text-foreground">Next step: </span>
                    <span className="text-muted-foreground">{explanation.recommended_action}</span>
                  </div>
                )}

                <div className="border-t border-border pt-2">
                  <button
                    type="button"
                    onClick={() => setShowChecks((v) => !v)}
                    className="flex w-full items-center justify-between text-[11.5px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Grounding checks ({explanation.grounding.checks.filter((c) => c.passed).length}/
                      {explanation.grounding.checks.length} passed)
                      {explanation.model ? ` · ${explanation.model}` : ""}
                    </span>
                    {showChecks ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>

                  {showChecks && (
                    <div className="mt-2 space-y-1.5">
                      {explanation.grounding.checks.map((c, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-lg border border-border bg-surface-subtle/60 px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="flex items-center gap-1.5 font-medium text-foreground">
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full shrink-0",
                                c.passed ? "bg-[var(--badge-success-fg)]" : "bg-[var(--badge-danger-fg)]"
                              )}
                            />
                            {c.name}
                          </span>
                          <span className="text-muted-foreground sm:text-right">{c.detail}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Financial comparison strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: "Contracted", value: fin.contracted_amount_cents !== null ? formatCurrency(fin.contracted_amount_cents, fin.currency) : "—" },
              { label: "Invoiced", value: fin.invoiced_amount_cents !== null ? formatCurrency(fin.invoiced_amount_cents, fin.currency) : "—" },
              { label: "Variance", value: fin.variance_cents !== null ? formatCurrency(fin.variance_cents, fin.currency) : "—" },
              {
                label: fin.has_confirmed_financial_impact ? "Exposure" : "Risk Type",
                value: fin.has_confirmed_financial_impact
                  ? formatCurrency(fin.financial_impact_cents, fin.currency)
                  : "Operational",
                highlight: fin.has_confirmed_financial_impact,
              },
            ].map((cell) => (
              <div
                key={cell.label}
                className="rounded-xl border border-border bg-card px-3.5 py-3"
              >
                <div className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                  {cell.label}
                </div>
                <div
                  className={
                    cell.highlight
                      ? "mt-1 font-mono text-sm font-semibold text-foreground tabular-nums"
                      : "mt-1 font-mono text-sm font-medium text-foreground/90 tabular-nums"
                  }
                >
                  {cell.value}
                </div>
              </div>
            ))}
          </div>

          {/* Action Panel */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-foreground">{t("drawer.workflow")}</div>
              <span className="text-[11px] text-muted-foreground">
                {humanizeStatus(exc.status)}
              </span>
            </div>
            <Textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional analyst note for audit trail..."
              className="resize-none text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                disabled={acting !== null || exc.status === "DISPUTE_APPROVED"}
                onClick={() => performAction("APPROVE_DISPUTE")}
              >
                <Scale className="h-3.5 w-3.5" />
                {acting === "APPROVE_DISPUTE" ? "..." : t("drawer.approveDispute")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={acting !== null || exc.status === "RESOLVED"}
                onClick={() => performAction("MARK_RESOLVED")}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {acting === "MARK_RESOLVED" ? "..." : t("drawer.markResolved")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={acting !== null || exc.status === "ESCALATED"}
                onClick={() => performAction("ESCALATE")}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {acting === "ESCALATE" ? "..." : t("drawer.escalate")}
              </Button>
              {exc.status !== "OPEN" && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={acting !== null}
                  onClick={() => performAction("REOPEN")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t("drawer.reopen")}
                </Button>
              )}
            </div>
          </div>

          {/* Evidence key-value grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Evidence
              </h4>
              <button
                type="button"
                onClick={() => setShowRawEvidence((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showRawEvidence ? "Hide JSON" : "View JSON"}
                {showRawEvidence ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            </div>
            {showRawEvidence ? (
              <JsonBlock data={exc.evidence} />
            ) : evidenceEntries.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {evidenceEntries.map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-lg border border-border bg-surface-subtle/60 px-3 py-2"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground truncate">
                      {k.replace(/_/g, " ")}
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-foreground truncate" title={String(v)}>
                      {String(v)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No structured evidence fields.</p>
            )}
          </div>

          {/* Linked Order */}
          <div>
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              <Package className="h-3.5 w-3.5" />
              Linked ERP Order
            </h4>
            {data.order ? (
              <div className="rounded-xl border border-border bg-surface-subtle/60 p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Order ID</div>
                  <div className="font-mono font-semibold text-foreground mt-0.5">{data.order.order_id}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Carrier</div>
                  <div className="text-foreground mt-0.5">{data.order.carrier || "—"}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Tier</div>
                  <div className="text-foreground mt-0.5">{data.order.customer_tier}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Status</div>
                  <div className="mt-0.5"><StatusBadge status={data.order.status} /></div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Promised</div>
                  <div className="font-mono text-[11px] text-foreground mt-0.5">
                    {formatDateTime(data.order.promised_at)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Contracted</div>
                  <div className="font-mono text-foreground mt-0.5 tabular-nums">
                    {formatCurrency(data.order.contracted_amount_cents, data.order.currency)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-warning-fg)]">
                <Unlink className="h-4 w-4 shrink-0" />
                <span>No matching ERP order found for this {humanizeExceptionType(exc.exception_type)}.</span>
              </div>
            )}
          </div>

          {/* Linked Tracking Timeline */}
          <div>
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              <Radio className="h-3.5 w-3.5" />
              Tracking Timeline ({data.tracking.length})
            </h4>
            {data.tracking.length === 0 ? (
              <p className="text-xs text-muted-foreground rounded-lg border border-border bg-surface-subtle/40 px-3 py-2.5">
                No tracking events linked.
              </p>
            ) : (
              <div className="space-y-2 border-l border-border pl-4 ml-1.5">
                {data.tracking.map((ev) => (
                  <div key={ev.event_id} className="relative">
                    <span className="absolute -left-[21px] top-2 h-2 w-2 rounded-full bg-foreground border-2 border-card" />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 rounded-lg border border-border bg-surface-subtle/50 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-foreground">{ev.event_type}</span>
                        <span className="ml-2 font-mono text-[10.5px] text-muted-foreground">
                          {ev.event_id}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {formatDateTime(ev.occurred_at)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Linked Invoices */}
          <div>
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Invoices ({data.invoices.length})
            </h4>
            {data.invoices.length === 0 ? (
              <p className="text-xs text-muted-foreground rounded-lg border border-border bg-surface-subtle/40 px-3 py-2.5">
                No invoices linked.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-subtle text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <tr>
                      <th className="py-2 px-3">Invoice ID</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.invoices.map((inv) => (
                      <tr key={inv.invoice_id}>
                        <td className="py-2 px-3 font-mono font-medium text-foreground">{inv.invoice_id}</td>
                        <td className="py-2 px-3 font-mono text-muted-foreground">{formatDateTime(inv.invoice_date)}</td>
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

          {/* Audit History */}
          <div>
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              <History className="h-3.5 w-3.5" />
              Audit Trail ({data.audit_logs.length})
            </h4>
            {data.audit_logs.length === 0 ? (
              <p className="text-xs text-muted-foreground rounded-lg border border-border bg-surface-subtle/40 px-3 py-2.5">
                No workflow actions recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {data.audit_logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-border bg-surface-subtle/50 px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{humanizeStatus(log.action)}</span>
                      <span className="font-mono text-[10.5px] text-muted-foreground">
                        {formatDateTime(log.created_at)}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      By <span className="text-foreground">{log.actor}</span>
                      {log.previous_status && log.new_status && (
                        <>
                          {" "}· {humanizeStatus(log.previous_status)} →{" "}
                          <span className="text-foreground font-medium">{humanizeStatus(log.new_status)}</span>
                        </>
                      )}
                    </div>
                    {log.comment && (
                      <p className="mt-1.5 rounded-md bg-card border border-border px-2.5 py-1.5 text-[11.5px] text-foreground/90">
                        “{log.comment}”
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Drawer>
  )
}
