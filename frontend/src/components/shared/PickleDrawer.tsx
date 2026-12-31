import * as React from "react"
import {
  X,
  Send,
  RotateCcw,
  ArrowUpRight,
  Download,
  FlaskConical,
  PlayCircle,
} from "lucide-react"
import type { DashboardSummary, NavRoute } from "@/types/api"
import { cn, formatCurrency, formatNumber } from "@/lib/utils"
import { useLanguage } from "@/lib/i18n"

const LIVE_DEMO_URL =
  "https://drive.google.com/file/d/1ARVv2nUjKXYrkTmT81mQO0MP8uXpLXcc/view?usp=sharing"

/* Minimalist custom Pickle mark — fits the monochrome Apple-glass aesthetic */
export function PickleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={cn("h-4 w-4", className)}
      aria-hidden="true"
    >
      <rect
        x="7"
        y="3"
        width="10"
        height="18"
        rx="5"
        transform="rotate(14 12 12)"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <circle cx="10.8" cy="9.2" r="0.9" fill="currentColor" />
      <circle cx="13.8" cy="10" r="0.9" fill="currentColor" />
      <path
        d="M10.1 12.6c.8.8 2.2 1 3.1.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

interface PickleAction {
  label: string
  kind: "navigate" | "simulator" | "export" | "demo"
  route?: NavRoute
  exportType?: "exceptions" | "summary" | "orders" | "invoices" | "quarantine"
}

interface PickleMessage {
  id: string
  role: "bot" | "user"
  text: string
  bullets?: string[]
  actions?: PickleAction[]
}

function makeWelcome(summary: DashboardSummary | null, isHi: boolean): PickleMessage {
  const risk = summary ? formatCurrency(summary.total_risk_cents) : null
  const excs = summary ? formatNumber(summary.total_exceptions) : null
  const quar = summary?.open_quarantined_records ?? 0

  if (isHi) {
    return {
      id: "welcome",
      role: "bot",
      text: risk
        ? `ओये! मैं Pickle हूँ — थोड़ा खट्टा, पूरा काम का। अभी ${risk} दाँव पर हैं (${excs} अपवाद, ${quar} क्वारंटीन में फँसे हैं)। बताओ, पहले किस गड़बड़ की खबर लेनी है?`
        : "ओये! मैं Pickle हूँ — थोड़ा खट्टा, पूरा काम का। फेक इनवॉइस हों, लेट डिलीवरी हो या क्वारंटीन का कचरा — पूछो।",
      actions: [
        { label: "Exceptions खोलें", kind: "navigate", route: "exceptions" },
        { label: "Reports देखें", kind: "navigate", route: "reports" },
      ],
    }
  }

  return {
    id: "welcome",
    role: "bot",
    text: risk
      ? `Hey, I'm Pickle — mildly brined, aggressively allergic to bad invoices. You've got ${risk} on the line across ${excs} exceptions and ${quar} quarantined misfits. What are we roasting first?`
      : "Hey, I'm Pickle — mildly brined, aggressively allergic to bad invoices. Ghost shipments, rate overcharges, mystery dates — throw it at me.",
    actions: [
      { label: "Open Exceptions", kind: "navigate", route: "exceptions" },
      { label: "View Reports", kind: "navigate", route: "reports" },
    ],
  }
}

function buildReply(
  query: string,
  summary: DashboardSummary | null,
  isHi: boolean
): Omit<PickleMessage, "id" | "role"> {
  const q = query.toLowerCase().trim()

  // Greetings / identity
  if (/^(hi|hello|hey|yo|namaste|hola|who are you|pickle|help|sup|what's up)\b/.test(q) || q.includes("what can you do")) {
    return isHi
      ? {
          text: "मैं Pickle हूँ — आपके जार में बैठा सबसे ईमानदार लॉजिस्टिक्स असिस्टेंट। नींद नहीं लेता, इनवॉइस छोड़ता नहीं।",
          bullets: [
            "कुल जोखिम और कन्फ़र्म्ड बिलिंग का सीधा हिसाब",
            "कौन-सा कैरियर जेब काट रहा है (FedEx, DHL, UPS, BlueDart)",
            "SLA उल्लंघन, रुके शिपमेंट और ऑर्फन रिकॉर्ड",
            "क्वारंटीन रीप्ले, CSV एक्सपोर्ट और सिम्युलेटर सहायता",
          ],
        }
      : {
          text: "I'm Pickle — tiny jar, zero patience for billing leakage. I read your live records, keep the sarcasm polite, and drop you right on the fix.",
          bullets: [
            "Total risk & confirmed billing receipts (real Python/SQL math)",
            "Which carrier owes you an apology (FedEx, DHL, UPS, BlueDart)",
            "SLA breaches, stalled shipments & mystery orphan records",
            "Quarantine rescues, CSV exports & the chaos simulator",
          ],
        }
  }

  // Video demo
  if (q.includes("video") || q.includes("demo") || q.includes("walkthrough") || q.includes("डेमो")) {
    return {
      text: isHi
        ? "पूरा 3m53s वॉकथ्रू वीडियो तैयार है — पॉपकॉर्न (या अचार) लेकर देखो:"
        : "Got the whole 3m53s walkthrough queued up. Grab popcorn (or a pickle, obviously):",
      actions: [{ label: isHi ? "लाइव वीडियो डेमो देखें" : "Watch Live Video Demo", kind: "demo" }],
    }
  }

  // Quarantine
  if (q.includes("quarantine") || q.includes("replay") || q.includes("invalid") || q.includes("क्वारंटीन")) {
    const open = summary?.open_quarantined_records ?? 0
    const total = summary?.quarantined_records ?? 0
    return {
      text: isHi
        ? `${open} बदतमीज़ रिकॉर्ड अभी क्वारंटीन में बंद हैं (कुल ${total})। किसी को भी खोलकर मूल पेलोड देखो, JSON ठीक करो, वैलिडेट करो और रीप्ले मारो — यहाँ कुछ चुपचाप डिलीट नहीं होता।`
        : `${open} misbehaving records are currently in timeout (${total} total). Nothing gets silently tossed in the trash — open one, inspect the raw crime scene, fix the JSON, validate, and replay it cleanly.`,
      actions: [
        { label: isHi ? "Quarantine खोलें" : "Open Quarantine", kind: "navigate", route: "quarantine" },
        { label: isHi ? "Quarantine CSV" : "Export Quarantine CSV", kind: "export", exportType: "quarantine" },
      ],
    }
  }

  // Export / CSV / Reports
  if (q.includes("export") || q.includes("csv") || q.includes("download") || q.includes("report") || q.includes("एक्सपोर्ट") || q.includes("रिपोर्ट")) {
    return {
      text: isHi
        ? "स्प्रेडशीट चाहिए? एक क्लिक में ताज़ा CSV ले जाओ:"
        : "Ah, a spreadsheet connoisseur. Respect. Pick your freshly pickled CSV:",
      actions: [
        { label: "Summary CSV", kind: "export", exportType: "summary" },
        { label: "Exceptions CSV", kind: "export", exportType: "exceptions" },
        { label: isHi ? "Reports खोलें" : "Open Reports", kind: "navigate", route: "reports" },
      ],
    }
  }

  // Simulator / generate data
  if (q.includes("simulat") || q.includes("generate") || q.includes("seed") || q.includes("dirty") || q.includes("batch") || q.includes("जनरेट")) {
    return {
      text: isHi
        ? "थोड़ा तूफ़ान मचाना है? Generate Data में कस्टम सीड, 8 एनोमली टॉगल्स और Dirty Carrier Feed प्रीसेट है — प्रीव्यू देखो, फिर सुरक्षित इम्पोर्ट करो।"
        : "Feeling chaotic? Fire up Generate Data — pick a seed, flip up to 8 anomaly toggles (or go full goblin with Dirty Carrier Feed), preview the mess, and import with SHA-256 duplicate protection.",
      actions: [{ label: isHi ? "सिम्युलेटर खोलें" : "Open Generate Data", kind: "simulator" }],
    }
  }

  // Carrier exposure
  if (
    q.includes("carrier") ||
    q.includes("fedex") ||
    q.includes("dhl") ||
    q.includes("ups") ||
    q.includes("bluedart") ||
    q.includes("कैरियर")
  ) {
    const list = summary?.carrier_exposure_list ?? []
    if (list.length === 0) {
      return {
        text: isHi
          ? "अभी कोई कैरियर एक्सपोज़र डेटा लोड नहीं है — शायद सब छुट्टी पर हैं।"
          : "No carrier exposure data loaded yet — either everyone behaved, or the feed's taking a nap.",
      }
    }
    const sorted = [...list].sort((a, b) => b.exposure_cents - a.exposure_cents)
    const top = sorted[0]
    return {
      text: isHi
        ? `इस वक़्त सबसे भारी बिल ${top.carrier} ने थमाया है (${formatCurrency(top.exposure_cents)})। पूरी लाइनअप:`
        : `Biggest troublemaker right now is ${top.carrier} at ${formatCurrency(top.exposure_cents)}. Here's the lineup:`,
      bullets: sorted.slice(0, 5).map((c) => `${c.carrier}: ${formatCurrency(c.exposure_cents)}`),
      actions: [{ label: isHi ? "Exceptions फ़िल्टर करें" : "Inspect Exceptions", kind: "navigate", route: "exceptions" }],
    }
  }

  // SLA / stalled / late
  if (q.includes("sla") || q.includes("late") || q.includes("stalled") || q.includes("delay") || q.includes("breach")) {
    const breaches = summary?.sla_breaches ?? 0
    const stalled = summary?.stalled_shipments ?? 0
    const pct =
      summary && summary.total_orders > 0
        ? Math.round((breaches / summary.total_orders) * 100)
        : 0
    return {
      text: isHi
        ? `${breaches} शिपमेंट देर से पहुँचे या लेट हैं (${pct}% SLA उल्लंघन दर) और ${stalled} पार्सल >48 घंटे से कहीं गायब से बैठे हैं।`
        : `${breaches} shipments missed the promised window (${pct}% breach rate) and ${stalled} are ghosting us for >48h without a scan. Classic.`,
      bullets: (summary?.tier_sla_breakdown ?? []).map(
        (t) => `${t.tier}: ${t.delivered_late} delivered late · ${t.overdue_not_delivered} overdue open`
      ),
      actions: [{ label: isHi ? "Tracking देखें" : "Open Tracking", kind: "navigate", route: "tracking" }],
    }
  }

  // AI / LLM / grounding
  if (q.includes("ai") || q.includes("llm") || q.includes("groq") || q.includes("explain") || q.includes("ground")) {
    return {
      text: isHi
        ? "किसी भी अपवाद में 'Explain why' दबाओ — Groq LLM कारण समझाता है और 4 ग्राउंडिंग चेक (IDs, सही डॉलर, कैरियर, रिस्क) पास न हों तो टेम्पलेट फ़ॉलबैक ले लेता है। डॉलर का गणित? 100% Python/SQL — कोई तुक्का नहीं।"
        : "Hit 'Explain why' on any exception — Groq writes the root cause, then 4 grounding checks make sure it didn't hallucinate an ID, carrier, or dollar figure (falls back to a strict template if it flunks). All money math stays 100% Python/SQL.",
      actions: [{ label: isHi ? "Exceptions खोलें" : "Open Exceptions", kind: "navigate", route: "exceptions" }],
    }
  }

  // Risk / exposure / billing / total / money / summary
  if (
    q.includes("risk") ||
    q.includes("exposure") ||
    q.includes("billing") ||
    q.includes("overcharge") ||
    q.includes("total") ||
    q.includes("summary") ||
    q.includes("money") ||
    q.includes("dollar") ||
    q.includes("orphan") ||
    q.includes("जोखिम") ||
    q.includes("बिलिंग")
  ) {
    if (!summary) {
      return {
        text: isHi
          ? "लाइव नंबर अभी लोड नहीं हुए — थोड़ा इंतज़ार करो या रिफ़्रेश मारो।"
          : "Live numbers aren't in the jar yet — give the dashboard a quick refresh.",
      }
    }
    const b = summary.billing_breakdown
    const bullets = [
      `${isHi ? "पुष्ट बिलिंग जोखिम" : "Confirmed billing"}: ${formatCurrency(summary.confirmed_billing_exposure_cents)}`,
      `${isHi ? "अनमैच्ड ऑर्फन जोखिम" : "Unmatched orphan invoices"}: ${formatCurrency(summary.unmatched_invoice_exposure_cents)}`,
      `${isHi ? "कुल अपवाद" : "Total exceptions"}: ${summary.total_exceptions} (${summary.status_counts?.OPEN ?? 0} open, ${summary.status_counts?.RESOLVED ?? 0} resolved)`,
    ]
    if (b) {
      bullets.push(
        `${isHi ? "रद्द ऑर्डर इनवॉइस" : "Cancelled invoices"}: ${formatCurrency(b.cancelled_shipment_cents)} · ${isHi ? "ओवरचार्ज" : "Overcharges"}: ${formatCurrency(b.overcharge_over_tolerance_cents)}`
      )
    }
    return {
      text: isHi
        ? `चुपचाप बता रहा हूँ — कुल ${formatCurrency(summary.total_risk_cents)} दाँव पर हैं:`
        : `Okay, brace yourself — ${formatCurrency(summary.total_risk_cents)} in live risk right now:`,
      bullets,
      actions: [
        { label: isHi ? "Invoices खोलें" : "Open Invoices", kind: "navigate", route: "invoices" },
        { label: isHi ? "Summary CSV" : "Export Summary", kind: "export", exportType: "summary" },
      ],
    }
  }

  // Jokes / fun / pickle easter egg
  if (q.includes("joke") || q.includes("funny") || q.includes("love") || q.includes("good bot") || q.includes("thanks") || q.includes("thank")) {
    return isHi
      ? {
          text: "शुक्रिया! मैं दिल से हरा और दिमाग से मोनोक्रोम हूँ। एक लॉजिस्टिक्स जोक: 'आपका पैकेज कल आ जाएगा' — और भी कोई मदद चाहिए?",
        }
      : {
          text: "Appreciate it — I'm basically a cucumber that survived peak holiday shipping. Need me to dig into any carriers, invoices, or late deliveries?",
        }
  }

  // Orders / tracking / invoices / audit log navigation
  if (q.includes("order") || q.includes("ऑर्डर")) {
    return {
      text: isHi
        ? `ERP में ${formatNumber(summary?.total_orders ?? 0)} ऑर्डर सजे पड़े हैं। खोल दूँ?`
        : `There are ${formatNumber(summary?.total_orders ?? 0)} ERP orders sitting in the ledger. Want the full list?`,
      actions: [{ label: isHi ? "Orders खोलें" : "Open Orders", kind: "navigate", route: "orders" }],
    }
  }

  if (q.includes("audit") || q.includes("log") || q.includes("history") || q.includes("लॉग")) {
    return {
      text: isHi
        ? "हर क्लिक, विवाद, रीप्ले और सिमुलेशन ऑडिट लॉग में पत्थर की लकीर की तरह दर्ज है।"
        : "Every dispute, replay, and batch simulation is carved in stone inside the Audit Log. Zero alibis.",
      actions: [{ label: isHi ? "Audit Log खोलें" : "Open Audit Log", kind: "navigate", route: "audit-log" }],
    }
  }

  // Helpful fallback
  return {
    text: isHi
      ? "हम्म, ये मेरे अचार के बाहर का सवाल निकला — पर मैं जोखिम, कैरियर, SLA, क्वारंटीन, CSV और सिम्युलेटर का उस्ताद हूँ। यहाँ से शुरू करो:"
      : "Hmm, that one slipped past my lid. I'm sharpest on live risk, carriers, SLA breaches, quarantine, CSV exports, and the simulator — pick a shortcut:",
    actions: [
      { label: isHi ? "Exceptions खोलें" : "Open Exceptions", kind: "navigate", route: "exceptions" },
      { label: isHi ? "Quarantine खोलें" : "Open Quarantine", kind: "navigate", route: "quarantine" },
      { label: isHi ? "Reports खोलें" : "Open Reports", kind: "navigate", route: "reports" },
    ],
  }
}

export function PickleDrawer({
  open,
  onClose,
  summary,
  onNavigate,
  onOpenSimulator,
  onExport,
}: {
  open: boolean
  onClose: () => void
  summary: DashboardSummary | null
  onNavigate: (route: NavRoute) => void
  onOpenSimulator: () => void
  onExport: (type: "exceptions" | "summary" | "orders" | "invoices" | "quarantine") => void
}) {
  const { lang } = useLanguage()
  const isHi = lang === "hi"
  const [messages, setMessages] = React.useState<PickleMessage[]>(() => [
    makeWelcome(summary, isHi),
  ])
  const [input, setInput] = React.useState("")
  const [typing, setTyping] = React.useState(false)
  const endRef = React.useRef<HTMLDivElement | null>(null)
  const inputRef = React.useRef<HTMLInputElement | null>(null)

  // Refresh welcome message when opened with empty history
  React.useEffect(() => {
    if (open) {
      setMessages((prev) =>
        prev.length <= 1 && prev[0]?.id === "welcome" ? [makeWelcome(summary, isHi)] : prev
      )
      setTimeout(() => inputRef.current?.focus(), 120)
    }
  }, [open, summary, isHi])

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, typing])

  React.useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open) return null

  const sendMessage = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const userMsg: PickleMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    }
    setMessages((prev) => [...prev, userMsg])
    setInput("")
    setTyping(true)

    window.setTimeout(() => {
      const reply = buildReply(trimmed, summary, isHi)
      setMessages((prev) => [
        ...prev,
        { id: `b-${Date.now()}`, role: "bot", ...reply },
      ])
      setTyping(false)
    }, 200)
  }

  const runAction = (action: PickleAction) => {
    if (action.kind === "navigate" && action.route) {
      onNavigate(action.route)
      onClose()
    } else if (action.kind === "simulator") {
      onOpenSimulator()
      onClose()
    } else if (action.kind === "export" && action.exportType) {
      onExport(action.exportType)
    } else if (action.kind === "demo") {
      window.open(LIVE_DEMO_URL, "_blank", "noopener,noreferrer")
    }
  }

  const quickChips = isHi
    ? ["कुल जोखिम", "कैरियर एक्सपोज़र", "SLA उल्लंघन", "क्वारंटीन", "CSV एक्सपोर्ट", "AI कैसे काम करता है"]
    : ["Total risk", "Top carrier", "SLA breaches", "Quarantine help", "Export CSV", "How AI works"]

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-[400px] flex-col border-l border-border bg-card apple-glass shadow-2xl animate-slide-in-right">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-foreground">
              <PickleIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-[14px] font-semibold tracking-[-0.015em] text-foreground">
                Pickle
              </div>
              <div className="text-[11.5px] text-muted-foreground truncate">
                {isHi ? "थोड़ा खट्टा · पूरा काम का" : "Mildly brined · Very online"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMessages([makeWelcome(summary, isHi)])}
              title={isHi ? "चैट रीसेट करें" : "Reset chat"}
              aria-label={isHi ? "चैट रीसेट करें" : "Reset chat"}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Pickle"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Conversation */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col gap-2",
                msg.role === "user" ? "items-end" : "items-start"
              )}
            >
              <div
                className={cn(
                  "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground rounded-br-md"
                    : "bg-surface-subtle border border-border text-foreground rounded-bl-md"
                )}
              >
                <p>{msg.text}</p>
                {msg.bullets && msg.bullets.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[12.5px] text-muted-foreground">
                    {msg.bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-[7px] h-1 w-1 rounded-full bg-foreground/60 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {msg.actions && msg.actions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                  {msg.actions.map((action, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => runAction(action)}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11.5px] font-medium text-foreground hover:bg-muted hover:border-border-strong transition-colors cursor-pointer"
                    >
                      {action.kind === "export" && <Download className="h-3 w-3 text-muted-foreground" />}
                      {action.kind === "simulator" && <FlaskConical className="h-3 w-3 text-muted-foreground" />}
                      {action.kind === "demo" && <PlayCircle className="h-3 w-3 text-muted-foreground" />}
                      {action.label}
                      {action.kind === "navigate" && <ArrowUpRight className="h-3 w-3 text-muted-foreground" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {typing && (
            <div className="flex items-start">
              <div className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md border border-border bg-surface-subtle px-3.5 py-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/70 animate-pulse" />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/70 animate-pulse [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/70 animate-pulse [animation-delay:240ms]" />
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Quick Chips */}
        <div className="border-t border-border px-4 pt-3 pb-2 flex flex-wrap gap-1.5">
          {quickChips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => sendMessage(chip)}
              className="rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendMessage(input)
          }}
          className="flex items-center gap-2 px-4 pt-1 pb-4"
        >
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isHi ? "Pickle से पूछें..." : "Ask Pickle anything..."}
            className="h-9 flex-1 rounded-xl border border-input bg-background px-3 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="Send message"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </aside>
    </div>
  )
}
