import * as React from "react"
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react"

type ToastTone = "success" | "error" | "info"

interface ToastItem {
  id: number
  title: string
  description?: string
  tone: ToastTone
}

interface ToastContextValue {
  toast: (title: string, options?: { description?: string; tone?: ToastTone }) => void
}

const ToastContext = React.createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([])
  const idRef = React.useRef(1)

  const dismiss = React.useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = React.useCallback(
    (title: string, options?: { description?: string; tone?: ToastTone }) => {
      const id = idRef.current++
      setItems((prev) => [
        ...prev.slice(-3),
        { id, title, description: options?.description, tone: options?.tone ?? "success" },
      ])
      window.setTimeout(() => dismiss(id), 4200)
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-4 sm:right-4 z-[80] flex flex-col gap-2 sm:w-full sm:max-w-sm pointer-events-none">
        {items.map((item) => (
          <div
            key={item.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-border-strong bg-popover px-3.5 py-3 shadow-xl animate-fade-in"
          >
            {item.tone === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--badge-success-fg)] mt-0.5" />
            )}
            {item.tone === "error" && (
              <AlertCircle className="h-4 w-4 shrink-0 text-[var(--badge-danger-fg)] mt-0.5" />
            )}
            {item.tone === "info" && (
              <Info className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-foreground">{item.title}</p>
              {item.description && (
                <p className="text-xs text-muted-foreground mt-0.5 break-words">{item.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = React.useContext(ToastContext)
  if (!ctx) throw new Error("useToast must be used inside ToastProvider")
  return ctx
}
