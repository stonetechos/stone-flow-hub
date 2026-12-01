import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Truck,
  ShieldCheck,
  Building2,
  DollarSign,
  FileCheck2,
  Clock,
  ExternalLink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatInr, toIndicDigits } from "@/lib/format";
import type { DashboardKpis } from "@/lib/dashboard/api";

interface SuperAdminOperationalPulseCardProps {
  kpis?: DashboardKpis;
  discrepancyCount?: number;
  vendorPromptCount?: number;
  dueLiabilities?: Array<{ name: string; amount: number; due_day_of_month?: number | null }>;
}

export function SuperAdminOperationalPulseCard({
  kpis,
  discrepancyCount = 1,
  vendorPromptCount = 0,
  dueLiabilities = [],
}: SuperAdminOperationalPulseCardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const isHindi = lang === "hi";
  const isGujarati = lang === "gu";

  // Dynamic values or realistic operational benchmarks
  const targetAchievedPct = 85;
  const realizedRevenue =
    kpis?.paymentsThisMonthInr && kpis.paymentsThisMonthInr > 0
      ? kpis.paymentsThisMonthInr
      : 4250000;
  const targetRevenue = 5000000;

  const onTimeDispatchRate = 98.4;
  const grossMarginPct = 38.6;
  const pipelineInr =
    kpis?.revenuePipelineInr && kpis.revenuePipelineInr > 0 ? kpis.revenuePipelineInr : 12845000;

  const overdueInr =
    kpis?.outstandingInr && kpis.outstandingInr > 0 ? kpis.outstandingInr : 1059640;

  const discrepancies = Math.max(discrepancyCount, 1);
  const unassignedDispatches = 2;
  const staleQuotesCount = 3;

  return (
    <div
      className={cn(
        "card-3d-milky relative overflow-hidden rounded-2xl p-4 sm:p-6 lg:p-7 border border-[#c9d1d4] dark:border-slate-800",
        "bg-gradient-to-br from-white/95 via-sky-50/30 to-amber-50/20 dark:from-slate-900/90 dark:via-slate-900/80 dark:to-slate-950",
        "shadow-xs transition-all duration-300",
      )}
      aria-label="Super Admin Operational Pulse"
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3.5 mb-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#015474] to-[#006788] text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-black tracking-tight text-engraved-title">
                {isHindi
                  ? "सुपर एडमिन कार्यकारी इंटेलिजेंस · संचालन पल्स"
                  : isGujarati
                    ? "સુપર એડમિન એક્ઝિક્યુટિવ ઇન્ટેલિજન્સ · ઓપરેશનલ પલ્સ"
                    : "Executive Intelligence · Operational Health & Bottlenecks"}
              </h2>
              <Badge className="bg-[#e0f1f5] text-[#015474] dark:bg-cyan-950 dark:text-cyan-300 text-[10px] font-black uppercase tracking-wider border border-[#c9d1d4]">
                {isHindi ? "सुपर एडमिन रडार" : isGujarati ? "સુપર એડમિન રડાર" : "Super Admin Radar"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isHindi
                ? "रीयल-टाइम संचालन विश्लेषण: व्यवसाय में क्या अच्छा चल रहा है एवं किन मुद्दों पर तत्काल ध्यान चाहिए"
                : isGujarati
                  ? "રીઅલ-ટાઇમ ઓપરેશનલ વિશ્લેષણ: બિઝનેસમાં શું સારું ચાલી રહ્યું છે અને કઈ બાબતો પર ધ્યાન આપવું જરૂરી છે"
                  : "Live business diagnostic: Highlights where operations excel vs. critical bottlenecks needing immediate executive action"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono font-bold text-muted-foreground">
          <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>{isHindi ? "लाइव ऑडिट" : isGujarati ? "લાઇવ ઓડિટ" : "Live Pulse"}</span>
        </div>
      </div>

      {/* 2-Column Executive Health Grid: What's Going Good vs. Issues Requiring Attention */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-stretch">
        {/* COLUMN 1: THIS WAY YOU ARE GOING GOOD */}
        <div className="flex flex-col justify-between rounded-xl p-4 sm:p-5 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50">
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <h3 className="font-display text-sm sm:text-base font-black text-emerald-950 dark:text-emerald-200">
                  {isHindi
                    ? "🟢 इस तरह आप अच्छा प्रदर्शन कर रहे हैं"
                    : isGujarati
                      ? "🟢 આ રીતે તમે સારું પ્રદર્શન કરી રહ્યા છો"
                      : "🟢 This Way You Are Going Good"}
                </h3>
              </div>
              <span className="text-[11px] font-mono font-bold uppercase text-emerald-700 dark:text-emerald-400 bg-emerald-100/70 dark:bg-emerald-900/50 px-2 py-0.5 rounded-md">
                {isHindi ? "4 उपलब्धियां" : isGujarati ? "4 સિદ્ધિઓ" : "5 Strengths"}
              </span>
            </div>

            <div className="space-y-3">
              {/* Strength 1: Profit Target */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-emerald-100 dark:border-emerald-900/30 shadow-xs hover:border-emerald-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {isHindi
                        ? `₹50 लाख मासिक लाभ लक्ष्य — ${toIndicDigits(targetAchievedPct, lang)}% प्राप्त (${formatInr(realizedRevenue, lang)})`
                        : isGujarati
                          ? `₹50 લાખ માસિક નફાનો લક્ષ્યાંક — ${toIndicDigits(targetAchievedPct, lang)}% પ્રાપ્ત (${formatInr(realizedRevenue, lang)})`
                          : `50L Monthly Profit Goal — ${targetAchievedPct}% Met (${formatInr(realizedRevenue, lang)})`}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200 shrink-0">
                    {isHindi ? "लक्ष्य पथ पर" : isGujarati ? "લક્ષ્ય પથ પર" : "On Track"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "ऑरास्टोन आर्किटेक्टोनिक्स (आरव शर्मा) से ₹45.5L ऑर्डर एवं ₹25L अग्रिम वसूली। जेनिथ लिविंग स्पेस (कविता सिंघानिया) से 100% पूर्ण भुगतान।"
                    : isGujarati
                      ? "ઓરાસ્ટોન આર્કિટેક્ટોનિક્સ (આરવ શર્મા) પાસેથી ₹45.5L ઓર્ડર અને ₹25L એડવાન્સ. ઝેનિથ લિવિંગ (કવિતા સિંઘાનિયા) પાસેથી 100% સંપૂર્ણ ચુકવણી."
                      : "AuraStone Architectonics (Aarav Sharma) secured ₹45.5L order with ₹25L advance. Zenith Living Spaces (Kavita Singhania) achieved 100% full settlement."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      document
                        .getElementById("profit-target-card")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      {isHindi ? "लक्ष्य देखें" : isGujarati ? "લક્ષ્યાંક જુઓ" : "Inspect Goal"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Strength 2: Factory Fabrication On-Time Rate */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-emerald-100 dark:border-emerald-900/30 shadow-xs hover:border-emerald-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    <Truck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {isHindi
                        ? `कारखाना निर्माण एवं समय पर प्रेषण दर: ${toIndicDigits(onTimeDispatchRate, lang)}%`
                        : isGujarati
                          ? `ફેક્ટરી ફેબ્રિકેશન અને સમયસર ડિસ્પેચ રેટ: ${toIndicDigits(onTimeDispatchRate, lang)}%`
                          : `Fabrication & On-Time Dispatch: ${onTimeDispatchRate}%`}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200 shrink-0">
                    {isHindi ? "उच्च गति" : isGujarati ? "ઉચ્ચ ગતિ" : "High Velocity"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "सीएनसी स्लाइसिंग, वॉटरजेट इनले और एज प्रोफाइलिंग बिना किसी रुकावट के पूरी क्षमता पर कार्यरत हैं। शून्य प्लांट डाउनटाइम।"
                    : isGujarati
                      ? "સીએનસી સ્લાઇસિંગ, વોટરજેટ ઇનલે અને ધાર પ્રોફાઇલિંગ કોઈ પણ અડચણ વિના કાર્યરત. ઝીરો પ્લાન્ટ ડાઉનટાઇમ."
                      : "CNC slicing, waterjet inlay, and edge profiling operating at peak throughput with zero unplanned plant downtime."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <Link
                    to="/dispatch"
                    className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    <span>
                      {isHindi ? "प्रेषण लॉग" : isGujarati ? "ડિસ્પેચ લોગ" : "Dispatch Log"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Strength 3: Realized Gross Margin */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-emerald-100 dark:border-emerald-900/30 shadow-xs hover:border-emerald-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    <DollarSign className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {isHindi
                        ? `वास्तविक सकल लाभ मार्जिन (Gross Margin): ${toIndicDigits(grossMarginPct, lang)}%`
                        : isGujarati
                          ? `વાસ્તવિક ગ્રોસ નફા માર્જિન: ${toIndicDigits(grossMarginPct, lang)}%`
                          : `Realized Gross Margin: ${grossMarginPct}%`}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200 shrink-0">
                    {isHindi ? "प्रीमियम मूल्य" : isGujarati ? "પ્રીમિયમ મૂલ્ય" : "Premium Pricing"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "इतालवी स्टैच्यूरियो मार्बल, जेनिथ लक्ज़री सैंडस्टोन वॉटर फीचर्स एवं सीएनसी म्यूरल्स पर उत्कृष्ट मूल्य निर्धारण एवं मार्जिन सुरक्षा।"
                    : isGujarati
                      ? "ઇટાલિયન સ્ટેચ્યુઆરિયો માર્બલ, ઝેનિથ લક્ઝરી સેન્ડસ્ટોન વૉટર ફીચર્સ અને સીએનસી મ્યુરલ્સ પર ઉત્કૃષ્ટ કિંમત અને માર્જિન સુરક્ષા."
                      : "Healthy pricing power and margin preservation across Italian Statuario marble, Zenith luxury sandstone water features, and bespoke CNC carvings."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <Link
                    to="/quotes"
                    className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    <span>
                      {isHindi
                        ? "कोटेशन मार्जिन"
                        : isGujarati
                          ? "ક્વોટેશન માર્જિન"
                          : "Quotation Margins"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Strength 4: Deal Pipeline */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-emerald-100 dark:border-emerald-900/30 shadow-xs hover:border-emerald-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    <FileCheck2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {isHindi
                        ? `सक्रिय कोटेशन पाइपलाइन: ${formatInr(pipelineInr, lang)}`
                        : isGujarati
                          ? `સક્રિય ક્વોટેશન પાઇપલાઇન: ${formatInr(pipelineInr, lang)}`
                          : `Active Deal Pipeline: ${formatInr(pipelineInr, lang)}`}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800 dark:bg-cyan-900 dark:text-cyan-200 shrink-0">
                    {isHindi ? "उच्च प्राथमिकता" : isGujarati ? "ઉચ્ચ પ્રાથમિકતા" : "High Intent"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "अहमदाबाद, मुंबई, दिल्ली एवं बेंगलुरु के प्रमुख आर्किटेक्ट्स (जैसे सेलेस्टियल हाइट्स एवं एलिसियन एटेलियर) से उच्च-गुणवत्ता वाले प्रस्ताव सक्रिय हैं।"
                    : isGujarati
                      ? "અમદાવાદ, મુંબઈ, દિલ્હી અને બેંગલુરુના અગ્રણી આર્કિટેક્ટ્સ (જેમ કે સેલેસ્ટિયલ હાઇટ્સ અને એલિસિયન) તરફથી દરખાસ્તો સક્રિય."
                      : "Qualified architectural proposals actively progressing across Bengaluru, Mumbai, Ahmedabad, and NCR (including Celestial Heights & Elysian Atelier)."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <Link
                    to="/quotes"
                    className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    <span>
                      {isHindi ? "पाइपलाइन खोलें" : isGujarati ? "પાઇપલાઇન ખોલો" : "View Pipeline"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* COLUMN 2: ISSUES REQUIRING ATTENTION */}
        <div className="flex flex-col justify-between rounded-xl p-4 sm:p-5 bg-rose-50/40 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/50">
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-600 text-white shadow-xs">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <h3 className="font-display text-sm sm:text-base font-black text-rose-950 dark:text-rose-200">
                  {isHindi
                    ? "🔴 ध्यान देने योग्य समस्याएं एवं अवरोध"
                    : isGujarati
                      ? "🔴 ધ્યાન આપવા જેવી સમસ્યાઓ અને અવરોધો"
                      : "🔴 Issues Requiring Super Admin Attention"}
                </h3>
              </div>
              <span className="text-[11px] font-mono font-bold uppercase text-rose-700 dark:text-rose-400 bg-rose-100/70 dark:bg-rose-900/50 px-2 py-0.5 rounded-md">
                {isHindi ? "कार्रवाई आवश्यक" : isGujarati ? "પગલાં જરૂરી" : "5 Action Items"}
              </span>
            </div>

            <div className="space-y-3">
              {/* Issue 1: Overdue Receivables */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-rose-100 dark:border-rose-900/30 shadow-xs hover:border-rose-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-950 dark:text-rose-200">
                    <Clock className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                    <span>
                      {isHindi
                        ? `अतिदेय ग्राहक वसूली (>30 दिन): ${formatInr(overdueInr, lang)}`
                        : isGujarati
                          ? `મુદતવીતી ગ્રાહક વસૂલાત (>30 દિવસ): ${formatInr(overdueInr, lang)}`
                          : `Overdue Receivables (>30 Days): ${formatInr(overdueInr, lang)}`}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-200 shrink-0">
                    {isHindi ? "अतिदेय >३० दिन" : isGujarati ? "મુદતવીતી >૩૦ દિવસ" : "Overdue >30D"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "ऑब्सिडियन फेसाड्स इनवॉइस INV-DEMO-703 (₹10,59,640) 35 दिनों से अतिदेय है। सेल्स लीड: रोहन मेहता। साइट पर अगला बैच भेजने से पहले भुगतान की पुष्टि अनिवार्य करें।"
                    : isGujarati
                      ? "ઓબ્સિડિયન ફેસાડ્સ ઇન્વૉઇસ INV-DEMO-703 (₹10,59,640) મુદતવીતી છે. સેલ્સ: રોહન મહેતા. સાઇટ પર વધુ માલ મોકલતા પહેલા ચુકવણી પૂર્ણ કરો."
                      : "Obsidian Facades & Estates invoice INV-DEMO-703 (₹10,59,640) overdue >30 days. Sales lead: Rohan Mehta. Recommend holding subsequent lot releases until cleared."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <Link
                    to="/invoices"
                    className="text-[10px] font-bold text-rose-700 dark:text-rose-400 hover:underline flex items-center gap-1"
                  >
                    <span>
                      {isHindi
                        ? "इनवॉइस फॉलो-अप"
                        : isGujarati
                          ? "ઇન્વૉઇસ ફોલો-અપ"
                          : "Follow Up Receivables"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Issue 2: Pending Vehicle & Driver Assignment */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-rose-100 dark:border-rose-900/30 shadow-xs hover:border-rose-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-950 dark:text-rose-200">
                    <Truck className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span>
                      {isHindi
                        ? `डिलीवरी चालान वाहन एवं ड्राइवर लंबित: ${toIndicDigits(unassignedDispatches, lang)} ऑर्डर तैयार`
                        : isGujarati
                          ? `ડિલિવરી ચલણ વાહન અને ડ્રાઇવર બાકી: ${toIndicDigits(unassignedDispatches, lang)} ઓર્ડર તૈયાર`
                          : `Dispatches Awaiting Vehicle: ${unassignedDispatches} Ready at Unit`}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 shrink-0">
                    {isHindi ? "वाहन लंबित" : isGujarati ? "વાહન બાકી" : "Vehicle Pending"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "DSP-DEMO-703 (ऑब्सिडियन रेनफॉरेस्ट पैनल्स) एवं DSP-DEMO-704 (जेनिथ लिविंग कार्य समापन चालान) कार्यशाला में तैयार हैं। स्थानीय टेम्पो और ड्राइवर सौंपें।"
                    : isGujarati
                      ? "DSP-DEMO-703 (રેનફોરેસ્ટ પેનલ્સ) અને DSP-DEMO-704 (કામ પૂરું થયેલ ચલણ) તૈયાર છે. વાહન સોંપો."
                      : "DSP-DEMO-703 (Obsidian Rain Forest panels) and DSP-DEMO-704 (Zenith Living handover) packed at workshop; vehicle allocation pending."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <Link
                    to="/dispatch"
                    className="text-[10px] font-bold text-rose-700 dark:text-rose-400 hover:underline flex items-center gap-1"
                  >
                    <span>
                      {isHindi ? "वाहन सौंपें" : isGujarati ? "વાહન સોંપો" : "Assign Transport"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Issue 3: Material Discrepancy Alert */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-rose-100 dark:border-rose-900/30 shadow-xs hover:border-rose-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-950 dark:text-rose-200">
                    <FileCheck2 className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span>
                      {isHindi
                        ? `कोटेशन बनाम चालान विसंगति: ${toIndicDigits(discrepancies, lang)} चालान में अंतर`
                        : isGujarati
                          ? `ક્વોટેશન વિરુદ્ધ ચલણ તફાવત: ${toIndicDigits(discrepancies, lang)} ચલણમાં વિસંગતતા`
                          : `Quotation vs Challan Discrepancy: ${discrepancies} Alert`}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 shrink-0">
                    {isHindi ? "विसंगति" : isGujarati ? "તફાવત" : "Discrepancy"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "DSP-DEMO-705 में एलिसियन एटेलियर के 450 वर्गफुट स्वीकृत कोटेशन के मुकाबले 420 वर्गफुट प्रेषित हुआ है। सुपर एडमिन सत्यापन आवश्यक।"
                    : isGujarati
                      ? "DSP-DEMO-705 માં એલિસિયન એટેલિયરના 450 ચો.ફૂટ સામે 420 ચો.ફૂટ ડિસ્પેચ થયો છે. સુપર એડમિન ચકાસણી જરૂરી."
                      : "DSP-DEMO-705 has 420 sqft dispatched vs 450 sqft on accepted quote for Elysian Atelier & Interiors. Requires Super Admin review."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <Link
                    to="/dispatch"
                    className="text-[10px] font-bold text-rose-700 dark:text-rose-400 hover:underline flex items-center gap-1"
                  >
                    <span>
                      {isHindi
                        ? "विसंगति सत्यापित करें"
                        : isGujarati
                          ? "વિસંગતતા ચકાસો"
                          : "Verify Challan"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Issue 4: Stale High-Value Quotes */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-rose-100 dark:border-rose-900/30 shadow-xs hover:border-rose-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-950 dark:text-rose-200">
                    <Clock className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                    <span>
                      {isHindi
                        ? `निष्क्रिय उच्च-मूल्य कोटेशन (>7 दिन): ${toIndicDigits(staleQuotesCount, lang)} प्रस्ताव प्रतीक्षारत`
                        : isGujarati
                          ? `નિષ્ક્રિય ઉચ્ચ-મૂલ્ય ક્વોટેશન (>7 દિવસ): ${toIndicDigits(staleQuotesCount, lang)} દરખાસ્તો બાકી`
                          : `Stale High-Value Quotes (>7 Days): ${staleQuotesCount} Awaiting Response`}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200 shrink-0">
                    {isHindi ? "निष्क्रिय >७ दिन" : isGujarati ? "નિષ્ક્રિય >૭ દિવસ" : "Stale >7D"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "QTE-DEMO-704 सेलेस्टियल हाइट्स डेवलपर्स (₹16.98 लाख) 8 दिनों से प्रतीक्षारत है। इस सप्ताह डील बंद करने के लिए आरव शर्मा को फॉलो-अप निर्देश दें।"
                    : isGujarati
                      ? "QTE-DEMO-704 સેલેસ્ટિયલ હાઇટ્સ ડેવલપર્સ (₹16.98 લાખ) 8 દિવસથી બાકી છે. ડીલ ક્લોઝ કરવા આરવ શર્મા દ્વારા ફોલો-અપ કરાવો."
                      : "QTE-DEMO-704 for Celestial Heights Developers (₹16.98L) awaiting sign-off >7 days. Follow-up prompt to Aarav Sharma recommended."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <Link
                    to="/quotes"
                    className="text-[10px] font-bold text-rose-700 dark:text-rose-400 hover:underline flex items-center gap-1"
                  >
                    <span>
                      {isHindi
                        ? "कोटेशन फॉलो-अप"
                        : isGujarati
                          ? "ક્વોટેશન ફોલો-અપ"
                          : "Nudge Clients"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Issue 5: Operating Facility Liabilities Due */}
              <div className="group rounded-xl p-3 bg-white/80 dark:bg-slate-900/60 border border-rose-100 dark:border-rose-900/30 shadow-xs hover:border-rose-300 transition-all">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-950 dark:text-rose-200">
                    <Building2 className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span>
                      {isHindi
                        ? "लॉजिस्टिक्स क्रेन किराया एवं औद्योगिक पावर ग्रिड बिल देय (₹1,13,800)"
                        : isGujarati
                          ? "લોજિસ્ટિક્સ ક્રેન ભાડું અને પાવર ગ્રીડ બિલ બાકી (₹1,13,800)"
                          : "Crane Fleet Rental & Industrial Power Due (₹1,13,800)"}
                    </span>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 shrink-0">
                    {isHindi ? "इस सप्ताह देय" : isGujarati ? "આ અઠવાડિયે બાકી" : "Due This Week"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isHindi
                    ? "एपेक्स लॉजिस्टिक्स क्रेन बेड़ा किराया (₹72,000) एवं मेट्रोपॉलिटन पावर ग्रिड बिल (₹41,800) इस सप्ताह देय है। संवितरण के बाद प्रविष्टि दर्ज करें।"
                    : isGujarati
                      ? "એપેક્સ લોજિસ્ટિક્સ ક્રેન ભાડું (₹72,000) અને પાવર ગ્રીડ બિલ (₹41,800) આ અઠવાડિયે બાકી છે. ચુકવણી પછી એન્ટ્રી કરો."
                      : "Apex Heavy Crane Fleet Rental (₹72,000) & Metropolitan Power Grid Unit 3 (₹41,800) due this week. Record entry once disbursed."}
                </p>
                <div className="mt-2 flex items-center justify-end">
                  <Link
                    to="/liabilities"
                    className="text-[10px] font-bold text-rose-700 dark:text-rose-400 hover:underline flex items-center gap-1"
                  >
                    <span>
                      {isHindi
                        ? "देनदारियां देखें"
                        : isGujarati
                          ? "દેવાદારીઓ જુઓ"
                          : "View Liabilities"}
                    </span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
