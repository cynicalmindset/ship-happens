import * as React from "react"

export type Lang = "en" | "hi"

const TRANSLATIONS = {
  en: {
    // Nav & Groups
    "nav.group.main": "Main Menu",
    "nav.group.dataOps": "Data Ops",
    "nav.group.tools": "Tools",
    "nav.group.dashboard": "Dashboard",
    "nav.group.reconciliation": "Reconciliation",
    "nav.overview": "Dashboard",
    "nav.overviewLabel": "Overview",
    "nav.exceptions": "Exceptions",
    "nav.orders": "Orders",
    "nav.tracking": "Tracking",
    "nav.trackingEvents": "Tracking Events",
    "nav.invoices": "Invoices",
    "nav.quarantine": "Quarantine",
    "nav.reports": "Reports & Export",
    "nav.auditLog": "Audit Log",
    "nav.generateData": "Generate Data",
    "nav.exportCsv": "Export CSV",
    "nav.liveDemo": "Live Video Demo",
    "nav.askPickle": "Ask Pickle",
    "nav.collapseSidebar": "Collapse sidebar",
    "nav.expandSidebar": "Expand sidebar",
    "nav.search": "Search...",
    "nav.opsAnalyst": "Ops Analyst",
    "nav.live": "Live",
    "nav.synced": "Synced",

    // Overview
    "overview.title": "Overview",
    "overview.subtitle": "Logistics reconciliation & financial risk",
    "overview.updated": "Updated",
    "overview.export": "Export",
    "overview.kpi.totalRisk": "Total risk",
    "overview.kpi.confirmedBilling": "Confirmed billing",
    "overview.kpi.exceptions": "Exceptions",
    "overview.kpi.cases": "cases",
    "overview.kpi.resolved": "Resolved",
    "overview.kpi.orders": "Orders",
    "overview.kpi.tracked": "tracked",
    "overview.kpi.invoicesMatched": "Invoices matched",
    "overview.kpi.slaBreachRate": "SLA breach rate",
    "overview.kpi.late": "late",
    "overview.kpi.openQuarantine": "Open quarantine",
    "overview.chart.carrier": "Exposure by carrier",
    "overview.chart.sla": "SLA performance",
    "overview.chart.type": "Exception volume",
    "overview.tab.carrier": "Carrier",
    "overview.tab.sla": "SLA",
    "overview.tab.type": "Type",
    "overview.breakdown.title": "Confirmed billing",
    "overview.breakdown.cancelled": "Cancelled shipments",
    "overview.breakdown.duplicates": "Duplicate invoices",
    "overview.breakdown.overcharges": "Rate overcharges",
    "overview.breakdown.orphans": "Unmatched orphans",
    "overview.breakdown.viewReport": "View full report",
    "overview.recent.title": "Recent exceptions",
    "overview.recent.filter": "Filter",
    "overview.recent.seeAll": "See all",
    "overview.records": "records",

    // Table headers
    "table.id": "ID",
    "table.order": "Order",
    "table.type": "Type",
    "table.carrier": "Carrier",
    "table.tier": "Tier",
    "table.severity": "Severity",
    "table.status": "Status",
    "table.impact": "Impact",
    "table.detected": "Detected",

    // View titles & subtitles
    "exceptions.title": "Exceptions",
    "exceptions.subtitle": "Investigate billing overcharges, SLA breaches, stalled shipments & orphan conflicts",
    "orders.title": "Orders",
    "orders.subtitle": "ERP shipment orders with contracted rates, customer tiers & promised delivery windows",
    "tracking.title": "Tracking Events",
    "tracking.subtitle": "Ingested carrier milestone scans, timestamps & unmatched orphan tracking records",
    "invoices.title": "Invoices",
    "invoices.subtitle": "Compare carrier billed amounts against contracted ERP rates and flag discrepancies",
    "quarantine.title": "Quarantine",
    "quarantine.subtitle": "Inspect original raw payloads, fix invalid records, validate & replay safely",
    "quarantine.preservedNote":
      "Quarantined and failed records are permanently preserved with their original payloads, rejection reasons, and full replay history. Nothing is silently deleted.",
    "reports.title": "Reports & Export",
    "reports.subtitle": "Executive exposure breakdown & downloadable CSV exports",
    "audit.title": "Audit Log",
    "audit.subtitle": "Immutable operational trail of dispute actions, quarantine replays & batch simulations",

    // Drawer / AI Explain
    "drawer.findingSummary": "Finding Summary",
    "drawer.whyHappened": "Why this happened",
    "drawer.explainWhy": "Explain why",
    "drawer.analyzing": "Analyzing...",
    "drawer.regenerate": "Regenerate",
    "drawer.templateFallback": "Template Fallback",
    "drawer.llmVerified": "LLM · Verified",
    "drawer.rootCause": "Root cause",
    "drawer.nextStep": "Next step:",
    "drawer.groundingChecks": "Grounding checks",
    "drawer.workflow": "Resolution Workflow",
    "drawer.approveDispute": "Approve Dispute",
    "drawer.markResolved": "Mark Resolved",
    "drawer.escalate": "Escalate",
    "drawer.reopen": "Reopen",

    // Common
    "common.all": "All",
    "common.reset": "Reset",
    "common.cancel": "Cancel",
    "common.close": "Close",
    "common.done": "Done",
    "common.prev": "Prev",
    "common.next": "Next",
    "common.switchLang": "हिंदी में बदलें",
  },
  hi: {
    // Nav & Groups
    "nav.group.main": "मुख्य मेनू",
    "nav.group.dataOps": "डेटा ऑप्स",
    "nav.group.tools": "टूल्स",
    "nav.group.dashboard": "डैशबोर्ड",
    "nav.group.reconciliation": "रिकॉन्सिलिएशन",
    "nav.overview": "डैशबोर्ड",
    "nav.overviewLabel": "अवलोकन",
    "nav.exceptions": "अपवाद",
    "nav.orders": "ऑर्डर",
    "nav.tracking": "ट्रैकिंग",
    "nav.trackingEvents": "ट्रैकिंग इवेंट्स",
    "nav.invoices": "इनवॉइस",
    "nav.quarantine": "क्वारंटीन",
    "nav.reports": "रिपोर्ट्स और एक्सपोर्ट",
    "nav.auditLog": "ऑडिट लॉग",
    "nav.generateData": "डेटा जनरेट करें",
    "nav.exportCsv": "CSV एक्सपोर्ट",
    "nav.liveDemo": "लाइव वीडियो डेमो",
    "nav.askPickle": "Pickle से पूछें",
    "nav.collapseSidebar": "साइडबार बंद करें",
    "nav.expandSidebar": "साइडबार खोलें",
    "nav.search": "खोजें...",
    "nav.opsAnalyst": "ऑप्स एनालिस्ट",
    "nav.live": "लाइव",
    "nav.synced": "सिंक हुआ",

    // Overview
    "overview.title": "अवलोकन",
    "overview.subtitle": "लॉजिस्टिक्स रिकॉन्सिलिएशन और वित्तीय जोखिम",
    "overview.updated": "अपडेट:",
    "overview.export": "एक्सपोर्ट",
    "overview.kpi.totalRisk": "कुल जोखिम",
    "overview.kpi.confirmedBilling": "पुष्ट बिलिंग",
    "overview.kpi.exceptions": "अपवाद",
    "overview.kpi.cases": "केस",
    "overview.kpi.resolved": "हल किए गए",
    "overview.kpi.orders": "ऑर्डर",
    "overview.kpi.tracked": "ट्रैक किए गए",
    "overview.kpi.invoicesMatched": "मैच इनवॉइस",
    "overview.kpi.slaBreachRate": "SLA उल्लंघन दर",
    "overview.kpi.late": "देर से",
    "overview.kpi.openQuarantine": "ओपन क्वारंटीन",
    "overview.chart.carrier": "कैरियर अनुसार जोखिम",
    "overview.chart.sla": "SLA प्रदर्शन",
    "overview.chart.type": "अपवाद संख्या",
    "overview.tab.carrier": "कैरियर",
    "overview.tab.sla": "SLA",
    "overview.tab.type": "प्रकार",
    "overview.breakdown.title": "पुष्ट बिलिंग जोखिम",
    "overview.breakdown.cancelled": "रद्द शिपमेंट",
    "overview.breakdown.duplicates": "डुप्लिकेट इनवॉइस",
    "overview.breakdown.overcharges": "रेट ओवरचार्ज",
    "overview.breakdown.orphans": "अनमैच्ड ऑर्फन",
    "overview.breakdown.viewReport": "पूरी रिपोर्ट देखें",
    "overview.recent.title": "हाल के अपवाद",
    "overview.recent.filter": "फ़िल्टर",
    "overview.recent.seeAll": "सभी देखें",
    "overview.records": "रिकॉर्ड",

    // Table headers
    "table.id": "आईडी",
    "table.order": "ऑर्डर",
    "table.type": "प्रकार",
    "table.carrier": "कैरियर",
    "table.tier": "टियर",
    "table.severity": "गंभीरता",
    "table.status": "स्थिति",
    "table.impact": "राशि प्रभाव",
    "table.detected": "पाया गया",

    // View titles & subtitles
    "exceptions.title": "अपवाद",
    "exceptions.subtitle": "बिलिंग ओवरचार्ज, SLA उल्लंघन, रुके शिपमेंट और ऑर्फन रिकॉर्ड की जाँच करें",
    "orders.title": "ऑर्डर",
    "orders.subtitle": "अनुबंधित रेट, कस्टमर टियर और डिलीवरी समय के साथ ERP ऑर्डर",
    "tracking.title": "ट्रैकिंग इवेंट्स",
    "tracking.subtitle": "कैरियर स्कैन, टाइमस्टैम्प और अनमैच्ड ऑर्फन ट्रैकिंग रिकॉर्ड",
    "invoices.title": "इनवॉइस",
    "invoices.subtitle": "कैरियर बिल और अनुबंधित ERP दरों की तुलना करें",
    "quarantine.title": "क्वारंटीन",
    "quarantine.subtitle": "मूल रॉ पेलोड देखें, अमान्य रिकॉर्ड सुधारें, सत्यापित करें और सुरक्षित रीप्ले करें",
    "quarantine.preservedNote":
      "क्वारंटीन और असफल रिकॉर्ड अपने मूल पेलोड, त्रुटि कारणों और रीप्ले इतिहास के साथ सुरक्षित रखे जाते हैं। कुछ भी चुपचाप डिलीट नहीं होता।",
    "reports.title": "रिपोर्ट्स और एक्सपोर्ट",
    "reports.subtitle": "जोखिम विश्लेषण और डाउनलोड योग्य CSV रिपोर्ट्स",
    "audit.title": "ऑडिट लॉग",
    "audit.subtitle": "विवाद, क्वारंटीन रीप्ले और बैच सिमुलेशन का अपरिवर्तनीय रिकॉर्ड",

    // Drawer / AI Explain
    "drawer.findingSummary": "जाँच सारांश",
    "drawer.whyHappened": "यह क्यों हुआ",
    "drawer.explainWhy": "कारण जानें",
    "drawer.analyzing": "विश्लेषण जारी...",
    "drawer.regenerate": "दोबारा बनाएं",
    "drawer.templateFallback": "टेम्पलेट फ़ॉलबैक",
    "drawer.llmVerified": "LLM · सत्यापित",
    "drawer.rootCause": "मूल कारण",
    "drawer.nextStep": "अगला कदम:",
    "drawer.groundingChecks": "सत्यापन जाँच",
    "drawer.workflow": "समाधान प्रक्रिया",
    "drawer.approveDispute": "विवाद स्वीकारें",
    "drawer.markResolved": "हल चिह्नित करें",
    "drawer.escalate": "एस्केलेट करें",
    "drawer.reopen": "दोबारा खोलें",

    // Common
    "common.all": "सभी",
    "common.reset": "रीसेट",
    "common.cancel": "रद्द करें",
    "common.close": "बंद करें",
    "common.done": "हो गया",
    "common.prev": "पिछला",
    "common.next": "अगला",
    "common.switchLang": "Switch to English",
  },
} as const

export type TranslationKey = keyof typeof TRANSLATIONS.en

interface LanguageContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  toggleLang: () => void
  t: (key: TranslationKey) => string
}

const LanguageContext = React.createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = React.useState<Lang>(() => {
    try {
      return localStorage.getItem("ship-happens-lang") === "hi" ? "hi" : "en"
    } catch {
      return "en"
    }
  })

  const setLang = React.useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem("ship-happens-lang", next)
    } catch {
      // ignore storage errors
    }
  }, [])

  const toggleLang = React.useCallback(() => {
    setLang(lang === "en" ? "hi" : "en")
  }, [lang, setLang])

  React.useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const t = React.useCallback(
    (key: TranslationKey): string => TRANSLATIONS[lang][key] ?? TRANSLATIONS.en[key] ?? key,
    [lang]
  )

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = React.useContext(LanguageContext)
  if (!ctx) throw new Error("useLanguage must be used inside LanguageProvider")
  return ctx
}
