import * as React from "react"
import { cn, humanizeExceptionType, humanizeStatus } from "@/lib/utils"

/* Subtle dot + pill matching inspo table status badges */
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const s = (status || "").toUpperCase()
  let tone = "bg-secondary text-muted-foreground border-border"
  let dot = "bg-muted-foreground"

  if (["RESOLVED", "DISPUTE_APPROVED", "REPLAYED", "DELIVERED", "COMPLETED"].includes(s)) {
    tone = "bg-[var(--badge-success-bg)] text-[var(--badge-success-fg)] border-[var(--badge-success-border)]"
    dot = "bg-[var(--badge-success-fg)]"
  } else if (["ESCALATED", "PENDING", "IN_TRANSIT", "REPLAY_FAILED", "PARTIAL"].includes(s)) {
    tone = "bg-[var(--badge-warning-bg)] text-[var(--badge-warning-fg)] border-[var(--badge-warning-border)]"
    dot = "bg-[var(--badge-warning-fg)]"
  } else if (["FAILED", "FAILED_REPLAY", "CANCELLED", "QUARANTINED"].includes(s)) {
    tone = "bg-[var(--badge-danger-bg)] text-[var(--badge-danger-fg)] border-[var(--badge-danger-border)]"
    dot = "bg-[var(--badge-danger-fg)]"
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        tone,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dot)} />
      {humanizeStatus(status)}
    </span>
  )
}

export function SeverityBadge({ severity }: { severity: string }) {
  const s = (severity || "").toUpperCase()
  const styles =
    s === "HIGH"
      ? "bg-[var(--badge-danger-bg)] text-[var(--badge-danger-fg)] border-[var(--badge-danger-border)]"
      : s === "MEDIUM"
        ? "bg-[var(--badge-warning-bg)] text-[var(--badge-warning-fg)] border-[var(--badge-warning-border)]"
        : "bg-secondary text-muted-foreground border-border"

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap",
        styles
      )}
    >
      {severity || "LOW"}
    </span>
  )
}

export function ExceptionTypeBadge({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-foreground whitespace-nowrap">
      {humanizeExceptionType(type)}
    </span>
  )
}

export function Pill({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground whitespace-nowrap",
        className
      )}
    >
      {children}
    </span>
  )
}

/* Signature KPI thin vertical sparkline matching the uploaded reference image */
export function MiniSparkline({
  bars,
  className,
}: {
  bars?: number[]
  className?: string
}) {
  const raw = bars && bars.length >= 4 ? bars : [28, 42, 68, 95, 58, 38, 22]
  const values = raw.slice(0, 7)
  const max = Math.max(...values, 1)

  return (
    <div
      className={cn("flex items-end gap-[3.5px] h-11 shrink-0 pt-1", className)}
      aria-hidden="true"
    >
      {values.map((v, idx) => {
        const pct = Math.max(20, Math.round((v / max) * 100))
        const isPeak = v === max
        const isSecondary = !isPeak && v >= max * 0.68
        return (
          <div key={idx} className="h-full w-[3px] rounded-full bg-[var(--chart-track)] relative overflow-hidden">
            <span
              className={cn(
                "absolute inset-x-0 bottom-0 rounded-full transition-all",
                isPeak
                  ? "bg-foreground"
                  : isSecondary
                    ? "bg-foreground/45"
                    : "bg-foreground/18"
              )}
              style={{ height: `${pct}%` }}
            />
          </div>
        )
      })}
    </div>
  )
}

/* Subtle framed monochrome icon tile for KPIs & export cards */
export function IconTile({
  icon: Icon,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-subtle bg-hatch text-muted-foreground",
        className
      )}
    >
      <Icon className="h-5 w-5" />
    </div>
  )
}
