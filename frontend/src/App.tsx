import * as React from "react"
import { api } from "@/lib/api"
import type { DashboardSummary, NavRoute } from "@/types/api"
import { ToastProvider, useToast } from "@/components/shared/Toast"
import { LanguageProvider } from "@/lib/i18n"
import { AppShell } from "@/components/layout/AppShell"
import { CommandPalette } from "@/components/layout/CommandPalette"
import { ExceptionDrawer } from "@/components/exceptions/ExceptionDrawer"
import { SimulatorModal } from "@/components/shared/SimulatorModal"
import { PickleDrawer } from "@/components/shared/PickleDrawer"
import { OverviewView } from "@/views/OverviewView"
import { ExceptionsView } from "@/views/ExceptionsView"
import { OrdersView } from "@/views/OrdersView"
import { TrackingView } from "@/views/TrackingView"
import { InvoicesView } from "@/views/InvoicesView"
import { QuarantineView } from "@/views/QuarantineView"
import { ReportsView } from "@/views/ReportsView"
import { AuditLogView } from "@/views/AuditLogView"

function AppContent() {
  const { toast } = useToast()

  const [route, setRoute] = React.useState<NavRoute>("overview")
  const [theme, setTheme] = React.useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("ship-happens-theme") === "light" ? "light" : "dark"
    } catch {
      return "dark"
    }
  })

  const [summary, setSummary] = React.useState<DashboardSummary | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [refreshing, setRefreshing] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [apiHealthy, setApiHealthy] = React.useState<boolean | null>(null)
  const [refreshKey, setRefreshKey] = React.useState(0)

  const [selectedExceptionId, setSelectedExceptionId] = React.useState<number | null>(null)
  const [commandOpen, setCommandOpen] = React.useState(false)
  const [simulatorOpen, setSimulatorOpen] = React.useState(false)
  const [pickleOpen, setPickleOpen] = React.useState(false)

  // Apply theme class to <html>
  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark")
    try {
      localStorage.setItem("ship-happens-theme", theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  // Global Cmd+K / Ctrl+K shortcut
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const fetchSummary = React.useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    try {
      const [healthRes, summaryRes] = await Promise.all([
        api.health().catch(() => null),
        api.dashboardSummary(),
      ])
      setApiHealthy(healthRes?.status === "healthy" || Boolean(summaryRes))
      setSummary(summaryRes)
      setError(null)
    } catch (err) {
      setApiHealthy(false)
      setError(
        err instanceof Error
          ? `Unable to reach backend API: ${err.message}`
          : "Unable to reach backend API. Ensure FastAPI is running on port 8000."
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  React.useEffect(() => {
    fetchSummary(false)
  }, [fetchSummary])

  const handleRefreshAll = React.useCallback(() => {
    fetchSummary(true)
    setRefreshKey((k) => k + 1)
  }, [fetchSummary])

  const handleExport = React.useCallback(
    (type: "exceptions" | "summary" | "orders" | "invoices" | "quarantine") => {
      const url = api.reports.exportUrl(type)
      const link = document.createElement("a")
      link.href = url
      link.download = `ship_happens_${type}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      toast(`Downloading ${type} CSV`, { tone: "info" })
    },
    [toast]
  )

  const carriers = React.useMemo(
    () => (summary?.carrier_exposure_list ?? []).map((c) => c.carrier).filter(Boolean),
    [summary]
  )

  return (
    <>
      <AppShell
        route={route}
        onRouteChange={setRoute}
        summary={summary}
        apiHealthy={apiHealthy}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        onRefresh={handleRefreshAll}
        refreshing={refreshing}
        onOpenSearch={() => setCommandOpen(true)}
        onOpenSimulator={() => setSimulatorOpen(true)}
        onExportExceptions={() => handleExport("exceptions")}
        onOpenPickle={() => setPickleOpen(true)}
      >
        {route === "overview" && (
          <OverviewView
            summary={summary}
            loading={loading}
            error={error}
            onRetry={() => fetchSummary(true)}
            onNavigate={setRoute}
            onSelectException={setSelectedExceptionId}
            onExport={handleExport}
            onOpenSimulator={() => setSimulatorOpen(true)}
          />
        )}
        {route === "exceptions" && (
          <ExceptionsView
            refreshKey={refreshKey}
            carriers={carriers}
            onSelectException={setSelectedExceptionId}
            onExport={() => handleExport("exceptions")}
          />
        )}
        {route === "orders" && (
          <OrdersView
            refreshKey={refreshKey}
            carriers={carriers}
            onExport={() => handleExport("orders")}
          />
        )}
        {route === "tracking" && <TrackingView refreshKey={refreshKey} />}
        {route === "invoices" && (
          <InvoicesView
            refreshKey={refreshKey}
            onExport={() => handleExport("invoices")}
          />
        )}
        {route === "quarantine" && (
          <QuarantineView
            refreshKey={refreshKey}
            onUpdated={handleRefreshAll}
            onExport={() => handleExport("quarantine")}
          />
        )}
        {route === "reports" && (
          <ReportsView refreshKey={refreshKey} onExport={handleExport} />
        )}
        {route === "audit-log" && <AuditLogView refreshKey={refreshKey} />}
      </AppShell>

      <ExceptionDrawer
        exceptionId={selectedExceptionId}
        onClose={() => setSelectedExceptionId(null)}
        onUpdated={handleRefreshAll}
      />

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onNavigate={setRoute}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        theme={theme}
        onOpenSimulator={() => setSimulatorOpen(true)}
        onRefresh={handleRefreshAll}
        onExport={handleExport}
      />

      <SimulatorModal
        open={simulatorOpen}
        onOpenChange={setSimulatorOpen}
        onSimulated={handleRefreshAll}
        onNavigate={setRoute}
      />

      <PickleDrawer
        open={pickleOpen}
        onClose={() => setPickleOpen(false)}
        summary={summary}
        onNavigate={setRoute}
        onOpenSimulator={() => setSimulatorOpen(true)}
        onExport={handleExport}
      />
    </>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </LanguageProvider>
  )
}
