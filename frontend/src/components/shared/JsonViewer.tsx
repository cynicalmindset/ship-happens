import * as React from "react"
import { Copy, Check } from "lucide-react"
import { Button, Modal } from "@/components/ui/primitives"
import { cn } from "@/lib/utils"

export function JsonBlock({
  data,
  className,
  maxHeight = "max-h-72",
}: {
  data: unknown
  className?: string
  maxHeight?: string
}) {
  const [copied, setCopied] = React.useState(false)
  const text = React.useMemo(() => JSON.stringify(data ?? {}, null, 2), [data])

  const handleCopy = () => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    })
  }

  return (
    <div className={cn("relative rounded-xl border border-border bg-surface-subtle", className)}>
      <button
        type="button"
        onClick={handleCopy}
        className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copied" : "Copy"}
      </button>
      <pre
        className={cn(
          "overflow-auto p-4 pr-20 font-mono text-[11.5px] leading-relaxed text-foreground/90",
          maxHeight
        )}
      >
        {text}
      </pre>
    </div>
  )
}

export function JsonModal({
  open,
  onOpenChange,
  title,
  subtitle,
  data,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  subtitle?: string
  data: unknown
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} subtitle={subtitle} widthClass="max-w-2xl">
      <JsonBlock data={data} maxHeight="max-h-[60vh]" />
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </div>
    </Modal>
  )
}
