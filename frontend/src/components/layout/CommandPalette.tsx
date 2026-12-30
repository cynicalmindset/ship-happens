import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  Search,
  LayoutDashboard,
  AlertTriangle,
  Package,
  Radio,
  FileSpreadsheet,
  ShieldAlert,
  BarChart3,
  History,
  FlaskConical,
  Sun,
  Moon,
  Download,
  RefreshCw,
  ArrowRight,
  Languages,
} from "lucide-react"
import type { NavRoute } from "@/types/api"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n"

interface PaletteItem {
  id: string
  group: string
  label: string
  hint?: string
  icon: React.ComponentType<{ className?: string }>
  onSelect: () => void
}

export function CommandPalette({
  open,
  onOpenChange,
  onNavigate,
  onToggleTheme,
  theme,
  onOpenSimulator,
  onRefresh,
  onExport,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onNavigate: (route: NavRoute) => void
  onToggleTheme: () => void
  theme: "light" | "dark"
  onOpenSimulator: () => void
  onRefresh: () => void
  onExport: (type: "exceptions" | "summary" | "orders" | "invoices" | "quarantine") => void
}) {
  const { t, toggleLang } = useLanguage()
  const [query, setQuery] = React.useState("")
  const [activeIndex, setActiveIndex] = React.useState(0)

  const items: PaletteItem[] = React.useMemo(
    () => [
      { id: "nav-overview", group: "Navigate", label: "Dashboard Overview", icon: LayoutDashboard, onSelect: () => onNavigate("overview") },
      { id: "nav-exceptions", group: "Navigate", label: "Exceptions Queue", icon: AlertTriangle, onSelect: () => onNavigate("exceptions") },
      { id: "nav-orders", group: "Navigate", label: "Orders", icon: Package, onSelect: () => onNavigate("orders") },
      { id: "nav-tracking", group: "Navigate", label: "Tracking Events", icon: Radio, onSelect: () => onNavigate("tracking") },
      { id: "nav-invoices", group: "Navigate", label: "Invoices", icon: FileSpreadsheet, onSelect: () => onNavigate("invoices") },
      { id: "nav-quarantine", group: "Navigate", label: "Quarantine Records", icon: ShieldAlert, onSelect: () => onNavigate("quarantine") },
      { id: "nav-reports", group: "Navigate", label: "Reports & Export", icon: BarChart3, onSelect: () => onNavigate("reports") },
      { id: "nav-audit", group: "Navigate", label: "Audit Log", icon: History, onSelect: () => onNavigate("audit-log") },
      { id: "act-sim", group: "Actions", label: "Generate Data", hint: "Preview & import synthetic batch", icon: FlaskConical, onSelect: onOpenSimulator },
      { id: "act-refresh", group: "Actions", label: "Refresh Live Data", icon: RefreshCw, onSelect: onRefresh },
      { id: "act-theme", group: "Actions", label: theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode", icon: theme === "dark" ? Sun : Moon, onSelect: onToggleTheme },
      { id: "act-lang", group: "Actions", label: t("common.switchLang"), hint: "EN / हिंदी", icon: Languages, onSelect: toggleLang },
      { id: "exp-exc", group: "Export CSV", label: "Export Exceptions CSV", icon: Download, onSelect: () => onExport("exceptions") },
      { id: "exp-sum", group: "Export CSV", label: "Export Financial Summary CSV", icon: Download, onSelect: () => onExport("summary") },
      { id: "exp-ord", group: "Export CSV", label: "Export Orders CSV", icon: Download, onSelect: () => onExport("orders") },
      { id: "exp-inv", group: "Export CSV", label: "Export Invoices CSV", icon: Download, onSelect: () => onExport("invoices") },
      { id: "exp-qua", group: "Export CSV", label: "Export Quarantine CSV", icon: Download, onSelect: () => onExport("quarantine") },
    ],
    [onNavigate, onOpenSimulator, onRefresh, onToggleTheme, theme, onExport, t, toggleLang]
  )

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.hint ?? "").toLowerCase().includes(q)
    )
  }, [items, query])

  React.useEffect(() => {
    if (open) {
      setQuery("")
      setActiveIndex(0)
    }
  }, [open])

  React.useEffect(() => {
    setActiveIndex(0)
  }, [query])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault()
      filtered[activeIndex].onSelect()
      onOpenChange(false)
    }
  }

  const grouped = React.useMemo(() => {
    const map = new Map<string, { item: PaletteItem; flatIndex: number }[]>()
    filtered.forEach((item, flatIndex) => {
      const list = map.get(item.group) ?? []
      list.push({ item, flatIndex })
      map.set(item.group, list)
    })
    return Array.from(map.entries())
  }, [filtered])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] animate-fade-in" />
        <DialogPrimitive.Content
          onKeyDown={handleKeyDown}
          className="fixed left-1/2 top-[22%] z-[70] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-2xl border border-border-strong bg-popover shadow-2xl outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to view, export CSV, or run action..."
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              ESC
            </kbd>
          </div>
          <div className="max-h-80 overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No matching commands for “{query}”
              </div>
            ) : (
              grouped.map(([group, entries]) => (
                <div key={group} className="mb-2 last:mb-0">
                  <div className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                    {group}
                  </div>
                  {entries.map(({ item, flatIndex }) => {
                    const Icon = item.icon
                    const isActive = flatIndex === activeIndex
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={() => {
                          item.onSelect()
                          onOpenChange(false)
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-[13px] transition-colors cursor-pointer",
                          isActive
                            ? "bg-secondary text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate font-medium">{item.label}</span>
                          {item.hint && (
                            <span className="text-[11px] text-muted-foreground truncate hidden sm:inline">
                              — {item.hint}
                            </span>
                          )}
                        </span>
                        <ArrowRight className={cn("h-3.5 w-3.5 shrink-0 transition-opacity", isActive ? "opacity-100" : "opacity-0")} />
                      </button>
                    )
                  })}
                </div>
              ))
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
