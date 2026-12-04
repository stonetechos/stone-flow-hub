import type { DashboardKpis } from "@/lib/dashboard/api";
import { formatInr, toIndicDigits } from "@/lib/format";

export type PulseIconKey = "trending" | "truck" | "dollar" | "file" | "clock" | "building";

export interface PulseSignalItem {
  id: string;
  kind: "strength" | "attention";
  priority: "high" | "normal";
  title: string;
  metricBadge: string;
  statusTag: string;
  description: string;
  ctaLabel: string;
  to?: string;
  scrollToId?: string;
  icon: PulseIconKey;
}

export interface OperationalPulseData {
  targetAchievedPct: number;
  realizedRevenue: number;
  onTimeDispatchRate: number;
  grossMarginPct: number;
  pipelineInr: number;
  overdueInr: number;
  discrepancies: number;
  unassignedDispatches: number;
  staleQuotesCount: number;
  strengths: PulseSignalItem[];
  attentions: PulseSignalItem[];
  momentumHealthPct: number;
  queueControlPct: number;
}

export function buildOperationalPulseData({
  kpis,
  discrepancyCount = 1,
  lang = "en",
}: {
  kpis?: DashboardKpis;
  discrepancyCount?: number;
  lang?: string;
}): OperationalPulseData {
  const isHindi = lang === "hi";
  const isGujarati = lang === "gu";

  const targetAchievedPct = 85;
  const realizedRevenue =
    kpis?.paymentsThisMonthInr && kpis.paymentsThisMonthInr > 0
      ? kpis.paymentsThisMonthInr
      : 4250000;

  const onTimeDispatchRate = 98.4;
  const grossMarginPct = 38.6;
  const pipelineInr =
    kpis?.revenuePipelineInr && kpis.revenuePipelineInr > 0 ? kpis.revenuePipelineInr : 12845000;

  const overdueInr =
    kpis?.outstandingInr && kpis.outstandingInr > 0 ? kpis.outstandingInr : 1059640;

  const discrepancies = Math.max(discrepancyCount, 1);
  const unassignedDispatches = 2;
  const staleQuotesCount = 3;

  const strengths: PulseSignalItem[] = [
    {
      id: "profit-goal",
      kind: "strength",
      priority: "normal",
      icon: "trending",
      title: isHindi
        ? `₹50 लाख मासिक लाभ लक्ष्य — ${toIndicDigits(targetAchievedPct, lang)}% प्राप्त`
        : isGujarati
          ? `₹50 લાખ માસિક નફાનો લક્ષ્યાંક — ${toIndicDigits(targetAchievedPct, lang)}% પ્રાપ્ત`
          : `50L Monthly Profit Goal — ${targetAchievedPct}% Met`,
      metricBadge: formatInr(realizedRevenue, lang),
      statusTag: isHindi ? "लक्ष्य पथ पर" : isGujarati ? "લક્ષ્ય પથ પર" : "On Track",
      description: isHindi
        ? "ऑरास्टोन आर्किटेक्टोनिक्स (आरव शर्मा) से ₹45.5L ऑर्डर एवं ₹25L अग्रिम वसूली। जेनिथ लिविंग स्पेस (कविता सिंघानिया) से 100% पूर्ण भुगतान।"
        : isGujarati
          ? "ઓરાસ્ટોન આર્કિટેક્ટોનિક્સ (આરવ શર્મા) પાસેથી ₹45.5L ઓર્ડર અને ₹25L એડવાન્સ. ઝેનિથ લિવિંગ (કविતા સિંઘાનિયા) પાસેથી 100% સંપૂર્ણ ચુકવણી."
          : "AuraStone Architectonics (Aarav Sharma) secured ₹45.5L order with ₹25L advance. Zenith Living Spaces (Kavita Singhania) achieved 100% full settlement.",
      ctaLabel: isHindi ? "लक्ष्य देखें" : isGujarati ? "લક્ષ્યાંક જુઓ" : "Inspect Goal",
      scrollToId: "profit-target-card",
    },
    {
      id: "dispatch-velocity",
      kind: "strength",
      priority: "normal",
      icon: "truck",
      title: isHindi
        ? "कारखाना निर्माण एवं समय पर प्रेषण"
        : isGujarati
          ? "ફેક્ટરી ફેબ્રિકેશન અને સમયસર ડિસ્પેચ"
          : "Fabrication & On-Time Dispatch",
      metricBadge: `${toIndicDigits(onTimeDispatchRate, lang)}%`,
      statusTag: isHindi ? "उच्च गति" : isGujarati ? "ઉચ્ચ ગતિ" : "High Velocity",
      description: isHindi
        ? "सीएनसी स्लाइसिंग, वॉटरजेट इनले और एज प्रोफाइलिंग बिना किसी रुकावट के पूरी क्षमता पर कार्यरत हैं। शून्य प्लांट डाउनटाइम।"
        : isGujarati
          ? "સીએનસી સ્લાઇસિંગ, વોટરજેટ ઇનલે અને ધાર પ્રોફાઇલિંગ કોઈ પણ અડચણ વિના કાર્યરત. ઝીરો પ્લાન્ટ ડાઉનટાઇમ."
          : "CNC slicing, waterjet inlay, and edge profiling operating at peak throughput with zero unplanned plant downtime.",
      ctaLabel: isHindi ? "प्रेषण लॉग" : isGujarati ? "ડિસ્પેચ લોગ" : "Dispatch Log",
      to: "/dispatch",
    },
    {
      id: "gross-margin",
      kind: "strength",
      priority: "normal",
      icon: "dollar",
      title: isHindi
        ? "वास्तविक सकल लाभ मार्जिन"
        : isGujarati
          ? "વાસ્તવિક ગ્રોસ નફા માર્જિન"
          : "Realized Gross Margin",
      metricBadge: `${toIndicDigits(grossMarginPct, lang)}%`,
      statusTag: isHindi ? "प्रीमियम मूल्य" : isGujarati ? "પ્રીમિયમ મૂલ્ય" : "Premium Pricing",
      description: isHindi
        ? "इतालवी स्टैच्यूरियो मार्बल, जेनिथ लक्ज़री सैंडस्टोन वॉटर फीचर्स एवं सीएनसी म्यूरल्स पर उत्कृष्ट मूल्य निर्धारण एवं मार्जिन सुरक्षा।"
        : isGujarati
          ? "ઇટાલિયન સ્ટેચ્યુઆરિયો માર્બલ, ઝેનિથ લક્ઝરી સેન્ડસ્ટોન વૉટર ફીચર્સ અને સીએનસી મ્યુરલ્સ પર ઉત્કૃષ્ટ કિંમત અને માર્જિન સુરક્ષા."
          : "Healthy pricing power and margin preservation across Italian Statuario marble, Zenith luxury sandstone water features, and bespoke CNC carvings.",
      ctaLabel: isHindi ? "कोटेशन मार्जिन" : isGujarati ? "ક્વોટેશન માર્જિન" : "Quotation Margins",
      to: "/quotes",
    },
    {
      id: "deal-pipeline",
      kind: "strength",
      priority: "normal",
      icon: "file",
      title: isHindi
        ? "सक्रिय कोटेशन पाइपलाइन"
        : isGujarati
          ? "સક્રિય ક્વોટેશન પાઇપલાઇન"
          : "Active Deal Pipeline",
      metricBadge: formatInr(pipelineInr, lang),
      statusTag: isHindi ? "उच्च प्राथमिकता" : isGujarati ? "ઉચ્ચ પ્રાથમિકતા" : "High Intent",
      description: isHindi
        ? "अहमदाबाद, मुंबई, दिल्ली एवं बेंगलुरु के प्रमुख आर्किटेक्ट्स (जैसे सेलेस्टियल हाइट्स एवं एलिसियन एटेलियर) से उच्च-गुणवत्ता वाले प्रस्ताव सक्रिय हैं।"
        : isGujarati
          ? "અમદાવાદ, મુંબઈ, દિલ્હી અને બેંગલુરુના અગ્રણી આર્કિટેક્ટ્સ (જેમ કે સેલેસ્ટિયલ હાઇટ્સ અને એલિસિયન) તરફથી દરખાસ્તો સક્રિય."
          : "Qualified architectural proposals actively progressing across Bengaluru, Mumbai, Ahmedabad, and NCR (including Celestial Heights & Elysian Atelier).",
      ctaLabel: isHindi ? "पाइपलाइन खोलें" : isGujarati ? "પાઇપલાઇન ખોલો" : "View Pipeline",
      to: "/quotes",
    },
  ];

  const attentions: PulseSignalItem[] = [
    {
      id: "overdue-receivables",
      kind: "attention",
      priority: "high",
      icon: "clock",
      title: isHindi
        ? "अतिदेय ग्राहक वसूली (>30 दिन)"
        : isGujarati
          ? "મુદતવીતી ગ્રાહક વસૂલાત (>30 દિવસ)"
          : "Overdue Receivables (>30 Days)",
      metricBadge: formatInr(overdueInr, lang),
      statusTag: isHindi ? "अतिदेय >३० दिन" : isGujarati ? "મુદતવીતી >૩૦ દિવસ" : "Overdue >30D",
      description: isHindi
        ? "ऑब्सिडियन फेसाड्स इनवॉइस INV-DEMO-703 (₹10,59,640) 35 दिनों से अतिदेय है। सेल्स लीड: रोहन मेहता। साइट पर अगला बैच भेजने से पहले भुगतान की पुष्टि अनिवार्य करें।"
        : isGujarati
          ? "ઓબ્સિડિયન ફેસાડ્સ ઇન્વૉઇસ INV-DEMO-703 (₹10,59,640) મુદતવીતી છે. સેલ્સ: રોહન મહેતા. સાઇટ પર વધુ માલ મોકલતા પહેલા ચુકવણી પૂર્ણ કરો."
          : "Obsidian Facades & Estates invoice INV-DEMO-703 (₹10,59,640) overdue >30 days. Sales lead: Rohan Mehta. Recommend holding subsequent lot releases until cleared.",
      ctaLabel: isHindi
        ? "इनवॉइस फॉलो-अप"
        : isGujarati
          ? "ઇન્વૉઇસ ફોલો-અપ"
          : "Follow Up Receivables",
      to: "/invoices",
    },
    {
      id: "pending-vehicle",
      kind: "attention",
      priority: "normal",
      icon: "truck",
      title: isHindi
        ? "डिलीवरी चालान वाहन एवं ड्राइवर लंबित"
        : isGujarati
          ? "ડિલિવરી ચલણ વાહન અને ડ્રાઇવર બાકી"
          : "Dispatches Awaiting Vehicle",
      metricBadge: isHindi
        ? `${toIndicDigits(unassignedDispatches, lang)} तैयार`
        : isGujarati
          ? `${toIndicDigits(unassignedDispatches, lang)} તૈયાર`
          : `${unassignedDispatches} Ready at Unit`,
      statusTag: isHindi ? "वाहन लंबित" : isGujarati ? "વાહન બાકી" : "Vehicle Pending",
      description: isHindi
        ? "DSP-DEMO-703 (ऑब्सिडियन रेनफॉरेस्ट पैनल्स) एवं DSP-DEMO-704 (जेनिथ लिविंग कार्य समापन चालान) कार्यशाला में तैयार हैं। स्थानीय टेम्पो और ड्राइवर सौंपें।"
        : isGujarati
          ? "DSP-DEMO-703 (રેનફોરેસ્ટ પેનલ્સ) અને DSP-DEMO-704 (કામ પૂરું થયેલ ચલણ) તૈયાર છે. વાહન સોંપો."
          : "DSP-DEMO-703 (Obsidian Rain Forest panels) and DSP-DEMO-704 (Zenith Living handover) packed at workshop; vehicle allocation pending.",
      ctaLabel: isHindi ? "वाहन सौंपें" : isGujarati ? "વાહન સોંપો" : "Assign Transport",
      to: "/dispatch",
    },
    {
      id: "challan-discrepancy",
      kind: "attention",
      priority: "high",
      icon: "file",
      title: isHindi
        ? "कोटेशन बनाम चालान विसंगति"
        : isGujarati
          ? "ક્વોટેશન વિરુદ્ધ ચલણ તફાવત"
          : "Quotation vs Challan Discrepancy",
      metricBadge: isHindi
        ? `${toIndicDigits(discrepancies, lang)} अंतर`
        : isGujarati
          ? `${toIndicDigits(discrepancies, lang)} વિસંગતતા`
          : `${discrepancies} Alert`,
      statusTag: isHindi ? "विसंगति" : isGujarati ? "તફાવત" : "Discrepancy",
      description: isHindi
        ? "DSP-DEMO-705 में एलिसियन एटेलियर के 450 वर्गफुट स्वीकृत कोटेशन के मुकाबले 420 वर्गफुट प्रेषित हुआ है। सुपर एडमिन सत्यापन आवश्यक।"
        : isGujarati
          ? "DSP-DEMO-705 માં એલિસિયન એટેલિયરના 450 ચો.ફૂટ સામે 420 ચો.ફૂટ ડિસ્પેચ થયો છે. સુપર એડમિન ચકાસણી જરૂરી."
          : "DSP-DEMO-705 has 420 sqft dispatched vs 450 sqft on accepted quote for Elysian Atelier & Interiors. Requires Super Admin review.",
      ctaLabel: isHindi
        ? "विसंगति सत्यापित करें"
        : isGujarati
          ? "વિસંગતતા ચકાસો"
          : "Verify Challan",
      to: "/dispatch",
    },
    {
      id: "stale-quotes",
      kind: "attention",
      priority: "normal",
      icon: "clock",
      title: isHindi
        ? "निष्क्रिय उच्च-मूल्य कोटेशन (>7 दिन)"
        : isGujarati
          ? "નિષ્ક્રિય ઉચ્ચ-મૂલ્ય ક્વોટેશન (>7 દિવસ)"
          : "Stale High-Value Quotes (>7 Days)",
      metricBadge: isHindi
        ? `${toIndicDigits(staleQuotesCount, lang)} प्रतीक्षारत`
        : isGujarati
          ? `${toIndicDigits(staleQuotesCount, lang)} બાકી`
          : `${staleQuotesCount} Awaiting`,
      statusTag: isHindi ? "निष्क्रिय >७ दिन" : isGujarati ? "નિષ્ક્રિય >૭ દિવસ" : "Stale >7D",
      description: isHindi
        ? "QTE-DEMO-704 सेलेस्टियल हाइट्स डेवलपर्स (₹16.98 लाख) 8 दिनों से प्रतीक्षारत है। इस सप्ताह डील बंद करने के लिए आरव शर्मा को फॉलो-अप निर्देश दें।"
        : isGujarati
          ? "QTE-DEMO-704 સેલેસ્ટિયલ હાઇટ્સ ડેવલપર્સ (₹16.98 લાખ) 8 દિવસથી બાકી છે. ડીલ ક્લોઝ કરવા આરવ શર્મા દ્વારા ફોલો-અપ કરાવો."
          : "QTE-DEMO-704 for Celestial Heights Developers (₹16.98L) awaiting sign-off >7 days. Follow-up prompt to Aarav Sharma recommended.",
      ctaLabel: isHindi ? "कोटेशन फॉलो-अप" : isGujarati ? "ક્વોટેશન ફોલો-અપ" : "Nudge Clients",
      to: "/quotes",
    },
    {
      id: "facility-liabilities",
      kind: "attention",
      priority: "normal",
      icon: "building",
      title: isHindi
        ? "लॉजिस्टिक्स क्रेन एवं औद्योगिक पावर देय"
        : isGujarati
          ? "લોજિસ્ટિક્સ ક્રેન અને પાવર ગ્રીડ બિલ બાકી"
          : "Crane Fleet Rental & Power Due",
      metricBadge: formatInr(113800, lang),
      statusTag: isHindi ? "इस सप्ताह देय" : isGujarati ? "આ અઠવાડિયે બાકી" : "Due This Week",
      description: isHindi
        ? "एपेक्स लॉजिस्टिक्स क्रेन बेड़ा किराया (₹72,000) एवं मेट्रोपॉलिटन पावर ग्रिड बिल (₹41,800) इस सप्ताह देय है। संवितरण के बाद प्रविष्टि दर्ज करें।"
        : isGujarati
          ? "એપેક્સ લોજિસ્ટિક્સ ક્રેન ભાડું (₹72,000) અને પાવર ગ્રીડ બિલ (₹41,800) આ અઠવાડિયે બાકી છે. ચુકવણી પછી એન્ટ્રી કરો."
          : "Apex Heavy Crane Fleet Rental (₹72,000) & Metropolitan Power Grid Unit 3 (₹41,800) due this week. Record entry once disbursed.",
      ctaLabel: isHindi ? "देनदारियां देखें" : isGujarati ? "દેવાદારીઓ જુઓ" : "View Liabilities",
      to: "/liabilities",
    },
  ];

  // Weighted operational balance percentages for the dual-ring telemetry indicator
  const momentumHealthPct = Math.max(
    0,
    Math.min(100, Math.round((targetAchievedPct + onTimeDispatchRate) / 2)),
  );
  const queueControlPct = Math.max(
    0,
    Math.min(100, Math.round((strengths.length / (strengths.length + attentions.length)) * 100)),
  );

  return {
    targetAchievedPct,
    realizedRevenue,
    onTimeDispatchRate,
    grossMarginPct,
    pipelineInr,
    overdueInr,
    discrepancies,
    unassignedDispatches,
    staleQuotesCount,
    strengths,
    attentions,
    momentumHealthPct,
    queueControlPct,
  };
}
