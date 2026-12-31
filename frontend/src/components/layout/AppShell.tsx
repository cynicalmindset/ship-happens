import * as React from "react"
import {
  LayoutDashboard,
  AlertTriangle,
  Package,
  Radio,
  FileSpreadsheet,
  ShieldAlert,
  BarChart3,
  History,
  Search,
  Sun,
  Moon,
  RefreshCw,
  FlaskConical,
  Menu,
  X,
  ChevronRight,
  Download,
  Bell,
  PlayCircle,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react"

const LIVE_DEMO_URL = "https://drive.google.com/file/d/1ARVv2nUjKXYrkTmT81mQO0MP8uXpLXcc/view?usp=sharing"
import { cn, formatRelativeTime } from "@/lib/utils"
import { useLanguage, type TranslationKey } from "@/lib/i18n"
import type { DashboardSummary, NavRoute } from "@/types/api"
import { Button } from "@/components/ui/primitives"
import { PickleIcon } from "@/components/shared/PickleDrawer"

export const NAV_LABELS: Record<NavRoute, { group: TranslationKey; label: TranslationKey }> = {
  overview: { group: "nav.group.dashboard", label: "nav.overviewLabel" },
  exceptions: { group: "nav.group.reconciliation", label: "nav.exceptions" },
  orders: { group: "nav.group.reconciliation", label: "nav.orders" },
  tracking: { group: "nav.group.reconciliation", label: "nav.trackingEvents" },
  invoices: { group: "nav.group.reconciliation", label: "nav.invoices" },
  quarantine: { group: "nav.group.dataOps", label: "nav.quarantine" },
  reports: { group: "nav.group.dataOps", label: "nav.reports" },
  "audit-log": { group: "nav.group.dataOps", label: "nav.auditLog" },
}

interface NavGroup {
  title: string
  items: {
    id: NavRoute
    label: string
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
    badge?: number
  }[]
}

export function AppShell({
  route,
  onRouteChange,
  summary,
  apiHealthy,
  theme,
  onToggleTheme,
  onRefresh,
  refreshing,
  onOpenSearch,
  onOpenSimulator,
  onExportExceptions,
  onOpenPickle,
  children,
}: {
  route: NavRoute
  onRouteChange: (route: NavRoute) => void
  summary: DashboardSummary | null
  apiHealthy: boolean | null
  theme: "light" | "dark"
  onToggleTheme: () => void
  onRefresh: () => void
  refreshing: boolean
  onOpenSearch: () => void
  onOpenSimulator: () => void
  onExportExceptions: () => void
  onOpenPickle: () => void
  children: React.ReactNode
}) {
  const { lang, toggleLang, t } = useLanguage()
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [collapsed, setCollapsed] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem("ship-happens-sidebar-collapsed") === "true"
    } catch {
      return false
    }
  })

  const toggleCollapsed = React.useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem("ship-happens-sidebar-collapsed", String(next))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }, [])

  const groups: NavGroup[] = [
    {
      title: t("nav.group.main"),
      items: [
        { id: "overview", label: t("nav.overview"), icon: LayoutDashboard },
        {
          id: "exceptions",
          label: t("nav.exceptions"),
          icon: AlertTriangle,
          badge: summary?.total_exceptions || undefined,
        },
        { id: "orders", label: t("nav.orders"), icon: Package },
        { id: "tracking", label: t("nav.tracking"), icon: Radio },
        { id: "invoices", label: t("nav.invoices"), icon: FileSpreadsheet },
      ],
    },
    {
      title: t("nav.group.dataOps"),
      items: [
        {
          id: "quarantine",
          label: t("nav.quarantine"),
          icon: ShieldAlert,
          badge: summary?.open_quarantined_records || undefined,
        },
        { id: "reports", label: t("nav.reports"), icon: BarChart3 },
        { id: "audit-log", label: t("nav.auditLog"), icon: History },
      ],
    },
  ]

  const currentNav = NAV_LABELS[route]

  const handleSelect = (id: NavRoute) => {
    onRouteChange(id)
    setMobileOpen(false)
  }

  const renderSidebarContent = (isCollapsed: boolean, showDesktopToggle: boolean) => (
    <div className="flex h-full flex-col bg-sidebar apple-glass text-sidebar-foreground">
      {/* Header: wordmark + desktop close/open toggle */}
      <div
        className={cn(
          "flex items-center pt-5 pb-4",
          isCollapsed ? "justify-center px-2" : "justify-between gap-2 px-5"
        )}
      >
        {!isCollapsed && (
          <span className="text-[17px] font-semibold tracking-[-0.03em] text-foreground select-none truncate">
            Ship Happens
          </span>
        )}
        {showDesktopToggle && (
          <button
            type="button"
            onClick={toggleCollapsed}
            title={isCollapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
            aria-label={isCollapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted-foreground hover:text-foreground hover:bg-muted hover:border-border transition-colors cursor-pointer"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-[16px] w-[16px]" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="h-[16px] w-[16px]" strokeWidth={1.75} />
            )}
          </button>
        )}
      </div>

      {/* Balanced nav sections */}
      <nav className={cn("flex-1 overflow-y-auto py-1 space-y-5", isCollapsed ? "px-2" : "px-3")}>
        {groups.map((group, groupIndex) => (
          <div key={group.title}>
            {isCollapsed ? (
              groupIndex > 0 && <div className="mx-2 mb-3 border-t border-sidebar-border" />
            ) : (
              <div className="px-3 pb-1.5 text-[11px] font-medium text-muted-foreground/80">
                {group.title}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                const active = route === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={isCollapsed ? item.label : undefined}
                    aria-label={item.label}
                    onClick={() => handleSelect(item.id)}
                    className={cn(
                      "group relative flex w-full items-center rounded-xl text-[13px] transition-all cursor-pointer border",
                      isCollapsed
                        ? "justify-center p-2"
                        : "justify-between gap-2.5 px-3 py-2",
                      active
                        ? "bg-sidebar-active text-foreground font-semibold border-border shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                        : "border-transparent text-sidebar-foreground font-medium hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={cn(
                          "h-[15px] w-[15px] shrink-0 transition-colors",
                          active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"
                        )}
                        strokeWidth={active ? 2 : 1.75}
                      />
                      {!isCollapsed && <span className="truncate tracking-[-0.01em]">{item.label}</span>}
                    </span>
                    {!isCollapsed && item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={cn(
                          "text-[10.5px] font-mono font-medium tabular-nums px-1.5 py-0.5 rounded-md",
                          active
                            ? "bg-muted text-foreground"
                            : "text-muted-foreground"
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                    {isCollapsed && item.badge !== undefined && item.badge > 0 && (
                      <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-foreground/70" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ))}

        {/* Quick tools */}
        <div>
          {isCollapsed ? (
            <div className="mx-2 mb-3 border-t border-sidebar-border" />
          ) : (
            <div className="px-3 pb-1.5 text-[11px] font-medium text-muted-foreground/80">
              {t("nav.group.tools")}
            </div>
          )}
          <div className="space-y-0.5">
            <button
              type="button"
              title={isCollapsed ? t("nav.askPickle") : undefined}
              aria-label={t("nav.askPickle")}
              onClick={() => {
                setMobileOpen(false)
                onOpenPickle()
              }}
              className={cn(
                "group relative flex w-full items-center rounded-xl border border-border bg-card/60 text-[13px] font-medium text-foreground hover:bg-muted hover:border-border-strong transition-colors cursor-pointer",
                isCollapsed ? "justify-center p-2" : "justify-between gap-2.5 px-3 py-2"
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <PickleIcon className="h-[15px] w-[15px] shrink-0 text-foreground" />
                {!isCollapsed && <span className="truncate tracking-[-0.01em]">{t("nav.askPickle")}</span>}
              </span>
              {!isCollapsed && (
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground shrink-0">
                  bot
                </span>
              )}
            </button>
            <button
              type="button"
              title={isCollapsed ? t("nav.generateData") : undefined}
              aria-label={t("nav.generateData")}
              onClick={() => {
                setMobileOpen(false)
                onOpenSimulator()
              }}
              className={cn(
                "group flex w-full items-center rounded-xl border border-transparent text-[13px] font-medium text-sidebar-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer",
                isCollapsed ? "justify-center p-2" : "gap-2.5 px-3 py-2"
              )}
            >
              <FlaskConical className="h-[15px] w-[15px] shrink-0 text-muted-foreground group-hover:text-foreground" strokeWidth={1.75} />
              {!isCollapsed && <span className="truncate tracking-[-0.01em]">{t("nav.generateData")}</span>}
            </button>
            <button
              type="button"
              title={isCollapsed ? t("nav.exportCsv") : undefined}
              aria-label={t("nav.exportCsv")}
              onClick={onExportExceptions}
              className={cn(
                "group flex w-full items-center rounded-xl border border-transparent text-[13px] font-medium text-sidebar-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer",
                isCollapsed ? "justify-center p-2" : "gap-2.5 px-3 py-2"
              )}
            >
              <Download className="h-[15px] w-[15px] shrink-0 text-muted-foreground group-hover:text-foreground" strokeWidth={1.75} />
              {!isCollapsed && <span className="truncate tracking-[-0.01em]">{t("nav.exportCsv")}</span>}
            </button>
            <a
              href={LIVE_DEMO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title={isCollapsed ? t("nav.liveDemo") : undefined}
              aria-label={t("nav.liveDemo")}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "group flex w-full items-center rounded-xl border border-transparent text-[13px] font-medium text-sidebar-foreground hover:text-foreground hover:bg-muted transition-colors",
                isCollapsed ? "justify-center p-2" : "justify-between gap-2.5 px-3 py-2"
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <PlayCircle className="h-[15px] w-[15px] shrink-0 text-muted-foreground group-hover:text-foreground" strokeWidth={1.75} />
                {!isCollapsed && <span className="truncate tracking-[-0.01em]">{t("nav.liveDemo")}</span>}
              </span>
              {!isCollapsed && (
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 group-hover:text-foreground transition-colors" strokeWidth={1.75} />
              )}
            </a>
          </div>
        </div>
      </nav>

      {/* Bottom operator chip with bunny avatar & live dot */}
      <div
        className={cn(
          "border-t border-sidebar-border flex items-center",
          isCollapsed ? "justify-center px-2 py-3.5" : "justify-between gap-2.5 px-4 py-3.5"
        )}
      >
        <div
          className="flex items-center gap-2.5 min-w-0"
          title={isCollapsed ? t("nav.opsAnalyst") : undefined}
        >
          <div className="relative shrink-0">
            <img
              src="/avatar.jpg"
              alt="Ops Analyst"
              className="h-8 w-8 rounded-full object-cover ring-1 ring-border-strong"
            />
            <span
              className={cn(
                "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-sidebar",
                apiHealthy === true
                  ? "bg-emerald-500"
                  : apiHealthy === false
                    ? "bg-red-500"
                    : "bg-muted-foreground"
              )}
            />
          </div>
          {!isCollapsed && (
            <div className="min-w-0 leading-tight">
              <div className="text-[12.5px] font-semibold text-foreground truncate">{t("nav.opsAnalyst")}</div>
              <div className="text-[10.5px] text-muted-foreground truncate">
                {summary?.last_sync_at ? `${t("nav.synced")} ${formatRelativeTime(summary.last_sync_at)}` : t("nav.live")}
              </div>
            </div>
          )}
        </div>
        {!isCollapsed && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Sync now"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Desktop Fixed Sidebar — collapsible, never detaches or clips on scroll */}
      <aside
        className={cn(
          "hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col border-r border-sidebar-border transition-[width] duration-200 ease-out",
          collapsed ? "w-[68px]" : "w-[244px]"
        )}
      >
        {renderSidebarContent(collapsed, true)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-[264px] max-w-[82vw] flex-col border-r border-sidebar-border shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 z-20 flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            {renderSidebarContent(false, false)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col min-h-dvh transition-[padding] duration-200 ease-out",
          collapsed ? "lg:pl-[68px]" : "lg:pl-[244px]"
        )}
      >
        {/* Translucent Apple-style Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-border bg-background/80 apple-glass px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-1.5 text-[13px] min-w-0">
              <span className="text-muted-foreground hidden sm:inline truncate">
                {t(currentNav.group)}
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 hidden sm:inline shrink-0" />
              <span className="font-semibold tracking-[-0.01em] text-foreground truncate">{t(currentNav.label)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              title="Search (⌘K)"
              aria-label="Search"
              className="md:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card/60 text-muted-foreground hover:text-foreground hover:border-border-strong transition-colors cursor-pointer"
            >
              <Search className="h-[15px] w-[15px]" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              className="hidden md:flex items-center justify-between gap-6 h-8 w-56 rounded-lg border border-border bg-card/70 px-3 text-[12.5px] text-muted-foreground hover:text-foreground hover:border-border-strong transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                {t("nav.search")}
              </span>
              <kbd className="font-mono text-[10px] text-muted-foreground/80">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => onRouteChange("exceptions")}
              title="Open exceptions queue"
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card/60 text-muted-foreground hover:text-foreground hover:border-border-strong transition-colors cursor-pointer"
            >
              <Bell className="h-[15px] w-[15px]" strokeWidth={1.75} />
              {(summary?.status_counts?.OPEN ?? 0) > 0 && (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#ef4444]" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              title={t("common.switchLang")}
              aria-label={t("common.switchLang")}
              className="inline-flex h-8 px-2.5 items-center justify-center rounded-lg border border-border bg-card/60 text-[11.5px] font-semibold text-foreground hover:border-border-strong transition-colors cursor-pointer shrink-0"
            >
              {lang === "en" ? "हिं" : "EN"}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label="Toggle theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card/60 text-muted-foreground hover:text-foreground hover:border-border-strong transition-colors cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-[15px] w-[15px]" strokeWidth={1.75} /> : <Moon className="h-[15px] w-[15px]" strokeWidth={1.75} />}
            </button>

            <img
              src="/avatar.jpg"
              alt="Profile"
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-border-strong ml-0.5"
            />
          </div>
        </header>

        {/* Spacious Page Content */}
        <main className="flex-1 min-w-0 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 overflow-x-clip">
          <div className="w-full max-w-[1600px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  )
}
