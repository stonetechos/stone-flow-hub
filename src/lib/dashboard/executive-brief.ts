import type { TFunction } from "i18next";
import { transliterateName } from "@/lib/i18n/transliterate";
import { formatInr, toIndicDigits } from "@/lib/format";
import type { DashboardKpis } from "@/lib/dashboard/api";
import type { TaskRow } from "@/lib/tasks/api";
import type { ProcessedInsight } from "@/lib/insights/quality/pipeline";
import type { DueLiabilityPromptItem } from "@/lib/liabilities/liability-prompts";

export interface BriefEntityLink {
  label: string;
  to: string;
}

export interface ExecutiveBriefItem {
  id: string;
  label: string;
  text: string;
  to: string;
  actionLabel: string;
  entityLinks?: BriefEntityLink[];
}

export interface RouteTarget {
  to: string;
  search?: Record<string, string>;
}

/**
 * Splits a string href (optionally containing `?key=value`) into TanStack Router `to` and `search`.
 */
export function splitRouteTarget(href: string): RouteTarget {
  const qIdx = href.indexOf("?");
  if (qIdx === -1) return { to: href };
  const to = href.slice(0, qIdx) || "/";
  const params = new URLSearchParams(href.slice(qIdx + 1));
  const search: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    search[k] = v;
  }
  return Object.keys(search).length > 0 ? { to, search } : { to };
}

/**
 * Strips leading decorative pictographic emojis while preserving ASCII/Indic digits.
 */
export function stripLeadingEmoji(input: string): string {
  return input.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, "");
}

function getAlertCustomerName(insight: ProcessedInsight, lang?: string): string | null {
  const m = /·\s*(.+)$/.exec(insight.action?.label || "") || /for\s+([^(]+)/i.exec(insight.title);
  return m ? transliterateName(m[1].trim(), lang) : null;
}

export function buildExecutiveBrief({
  topInsights,
  tasks,
  t,
  kpis,
  vendorPromptCount = 0,
  dueLiabilities = [],
  discrepancyCount = 0,
  lang,
}: {
  topInsights: ProcessedInsight[];
  tasks: TaskRow[];
  t: TFunction;
  kpis?: DashboardKpis;
  vendorPromptCount?: number;
  dueLiabilities?: DueLiabilityPromptItem[];
  discrepancyCount?: number;
  lang?: string;
}): ExecutiveBriefItem[] {
  const isHindi = lang === "hi";
  const isGujarati = lang === "gu";
  const items: ExecutiveBriefItem[] = [];

  // 1. Critical Discrepancies or Due Liabilities
  if (discrepancyCount > 0) {
    const countStr = toIndicDigits(discrepancyCount, lang);
    items.push({
      id: "discrepancy",
      label: isHindi ? "चालान विसंगति" : isGujarati ? "ચલણ તફાવત" : "Challan Discrepancy",
      text: isHindi
        ? discrepancyCount === 1
          ? "1 डिलीवरी चालान में स्वीकृत कोटेशन विनिर्देशों से अंतर पाया गया है।"
          : `${countStr} डिलीवरी चालानों में स्वीकृत कोटेशन विनिर्देशों से अंतर पाया गया है।`
        : isGujarati
          ? discrepancyCount === 1
            ? "1 ડિલિવરી ચલણમાં મંજૂર ક્વોટેશન મુજબ તફાવત જોવા મળ્યો છે."
            : `${countStr} ડિલિવરી ચલણોમાં મંજૂર ક્વોટેશન મુજબ તફાવત જોવા મળ્યો છે.`
          : discrepancyCount === 1
            ? "1 delivery challan differs from its approved quotation specifications."
            : `${countStr} delivery challans differ from approved quotation specifications.`,
      to: "/dispatch",
      actionLabel: isHindi ? "चालान जांचें" : isGujarati ? "ચલણ ચકાસો" : "Verify Challans",
    });
  } else if (dueLiabilities.length > 0) {
    const rentItem = dueLiabilities.find((l) => l.isRent);
    if (rentItem) {
      const amtStr = toIndicDigits(formatInr(rentItem.amount), lang);
      items.push({
        id: "rent-due",
        label: isHindi ? "मासिक किराया देय" : isGujarati ? "માસિક ભાડું બાકી" : "Monthly Rent Due",
        text: isHindi
          ? `इस महीने का किराया (${rentItem.name}, ${amtStr}) देय है। भुगतान होने पर प्रविष्टि दर्ज करें।`
          : isGujarati
            ? `આ મહિનાનું ભાડું (${rentItem.name}, ${amtStr}) બાકી છે. ચુકવણી થઈ ગઈ હોય તો એન્ટ્રી કરો.`
            : `${rentItem.name} (${amtStr}) is due now. Record the payment entry once settled.`,
        to: "/liabilities",
        actionLabel: isHindi ? "प्रविष्टि दर्ज करें" : isGujarati ? "એન્ટ્રી કરો" : "Record Entry",
      });
    } else {
      const topDue = dueLiabilities[0];
      const amtStr = toIndicDigits(formatInr(topDue.amount), lang);
      items.push({
        id: "liability-due",
        label: isHindi ? "देय देनदारी" : isGujarati ? "બાકી દેવાદારી" : "Upcoming Liability",
        text: isHindi
          ? `${topDue.name} (${amtStr}) इस माह देय है। भुगतान के बाद प्रविष्टि दर्ज करें।`
          : isGujarati
            ? `${topDue.name} (${amtStr}) આ મહિને બાકી છે. ચુકવણી પછી એન્ટ્રી કરો.`
            : `${topDue.name} (${amtStr}) is due this month. Record the payment entry once settled.`,
        to: "/liabilities",
        actionLabel: isHindi
          ? "देनदारियां देखें"
          : isGujarati
            ? "દેવાદારીઓ જુઓ"
            : "View Liabilities",
      });
    }
  }

  // 2. Fulfilment & Live Stock reservation blockers
  const fulfilmentAlerts = topInsights.filter((i) =>
    /assign live stock|fulfilment/i.test(i.action?.label || i.title),
  );
  if (fulfilmentAlerts.length > 0) {
    const seenNames = new Set<string>();
    const entityLinks: BriefEntityLink[] = [];
    for (const alert of fulfilmentAlerts) {
      const name = getAlertCustomerName(alert, lang);
      if (name && !seenNames.has(name)) {
        seenNames.add(name);
        entityLinks.push({
          label: name,
          to: alert.action?.href || "/sales-orders",
        });
      }
      if (entityLinks.length >= 2) break;
    }

    const total = fulfilmentAlerts.length;
    const countStr = toIndicDigits(total, lang);
    const primaryHref = fulfilmentAlerts[0]?.action?.href || "/sales-orders";

    items.push({
      id: "fulfilment-blocker",
      label: isHindi ? "आपूर्ति अवरोध" : isGujarati ? "પૂર્તિ અવરોધ" : "Fulfilment Blocker",
      text: isHindi
        ? total === 1
          ? "1 पुष्ट ऑर्डर को कटिंग शुरू करने से पहले लाइव स्टॉक स्लैब आरक्षण की आवश्यकता है।"
          : `${countStr} पुष्ट ऑर्डरों को कटिंग शुरू करने से पहले लाइव स्टॉक स्लैब आरक्षण की आवश्यकता है।`
        : isGujarati
          ? total === 1
            ? "1 પુષ્ટ ઓર્ડરને કટિંગ શરૂ કરતાં પહેલાં લાઇવ સ્ટોક સ્લેબ ફાળવણી જરૂરી છે."
            : `${countStr} પુષ્ટ ઓર્ડરોને કટિંગ શરૂ કરતાં પહેલાં લાઇવ સ્ટોક સ્લેબ ફાળવણી જરૂરી છે.`
          : total === 1
            ? "1 confirmed order requires live stock slab reservation before cutting begins."
            : `${countStr} confirmed orders require live stock slab reservation before cutting begins.`,
      entityLinks,
      to: primaryHref,
      actionLabel: isHindi ? "स्लैब सौंपें" : isGujarati ? "સ્લેબ સોંપો" : "Assign Live Stock",
    });
  } else if (vendorPromptCount > 0) {
    const countStr = toIndicDigits(vendorPromptCount, lang);
    items.push({
      id: "vendor-delivery",
      label: isHindi ? "पार्टनर डिलीवरी" : isGujarati ? "પાર્ટનર ડિલિવરી" : "Partner Delivery",
      text: isHindi
        ? vendorPromptCount === 1
          ? "1 पार्टनर डिलीवरी अगले 5 दिनों में अपेक्षित है।"
          : `${countStr} पार्टनर डिलीवरियां अगले 5 दिनों में अपेक्षित हैं।`
        : isGujarati
          ? vendorPromptCount === 1
            ? "1 પાર્ટનર ડિલિવરી આગામી 5 દિવસમાં અપેક્ષિત છે."
            : `${countStr} પાર્ટનર ડિલિવરી આગામી 5 દિવસમાં અપેક્ષિત છે.`
          : vendorPromptCount === 1
            ? "1 partner delivery is due within the next 5 days."
            : `${countStr} partner deliveries are due within the next 5 days.`,
      to: "/purchase-orders",
      actionLabel: isHindi ? "ऑर्डर देखें" : isGujarati ? "ઓર્ડર જુઓ" : "View Orders",
    });
  }

  // 3. Overdue Receivables
  const overdueAlerts = topInsights.filter((i) =>
    /collect|overdue/i.test(i.action?.label || i.title),
  );
  if (overdueAlerts.length > 0) {
    const topOverdue = overdueAlerts[0];
    const match = /Collect\s+([^·]+)·\s*(.+)/i.exec(topOverdue.action?.label || "");
    if (match) {
      const amt = toIndicDigits(match[1].trim(), lang);
      const debtor = transliterateName(match[2].trim(), lang);
      items.push({
        id: "overdue-collection",
        label: isHindi ? "वसूली चेतावनी" : isGujarati ? "વસૂલાત ચેતવણી" : "Collection Alert",
        text: isHindi
          ? `${debtor} से ${amt} अतिदेय है। अगला प्रेषण जारी करने से पहले भुगतान की पुष्टि करें।`
          : isGujarati
            ? `${debtor} પાસેથી ${amt} મુદતવીતી છે. આગળનો માલ મોકલતાં પહેલાં ચુકવણીની પુષ્ટિ કરો.`
            : `${amt} is overdue from ${debtor}. Follow up before releasing the next dispatch.`,
        entityLinks: [{ label: debtor, to: topOverdue.action?.href || "/invoices" }],
        to: topOverdue.action?.href || "/invoices",
        actionLabel: isHindi ? "वसूली खोलें" : isGujarati ? "વસૂલાત ખોલો" : "Collect Payment",
      });
    }
  }

  // 4. Stale Quotations
  const staleQuotes = topInsights.filter((i) => /stale|awaiting/i.test(i.title));
  if (staleQuotes.length > 0) {
    const topQuote = staleQuotes[0];
    const qMatch = /^([A-Z0-9-]+)\s+is\s+stale\s+[-—–]\s+(\d+)d/i.exec(topQuote.title);
    if (qMatch) {
      const qNo = qMatch[1];
      const daysNum = Number(qMatch[2]);
      const days = toIndicDigits(daysNum, lang);
      items.push({
        id: "stale-quote",
        label: isHindi ? "पाइपलाइन समीक्षा" : isGujarati ? "પાઇપલાઇન સમીક્ષા" : "Pipeline Review",
        text: isHindi
          ? `कोटेशन ${qNo} पर पिछले ${days} दिनों से ग्राहक उत्तर प्रतीक्षारत है। फॉलो-अप या आर्काइव करें।`
          : isGujarati
            ? `ક્વોટેશન ${qNo} પર છેલ્લા ${days} દિવસથી ગ્રાહકનો જવાબ બાકી છે. ફોલો-અપ અથવા આર્કાઇવ કરો.`
            : `Quotation ${qNo} has been awaiting client response for ${days} ${daysNum === 1 ? "day" : "days"}. Follow up or archive it.`,
        to: topQuote.action?.href || "/quotes",
        actionLabel: isHindi ? "कोटेशन खोलें" : isGujarati ? "ક્વોટેશન ખોલો" : "Open Quote",
      });
    }
  }

  // 5. Overdue Client Follow-ups or Active CRM Enquiries
  if (items.length < 3 && kpis) {
    if (kpis.overdueFollowups > 0) {
      const countNum = kpis.overdueFollowups;
      const countStr = toIndicDigits(countNum, lang);
      items.push({
        id: "overdue-followups",
        label: isHindi ? "अतिदेय फॉलो-अप" : isGujarati ? "મુદતવીતી ફોલો-અપ" : "Overdue Follow-ups",
        text: isHindi
          ? countNum === 1
            ? "1 ग्राहक फॉलो-अप आज अतिदेय है — आज ही संपर्क करें।"
            : `${countStr} ग्राहक फॉलो-अप आज अतिदेय हैं — आज ही संपर्क करें।`
          : isGujarati
            ? countNum === 1
              ? "1 ગ્રાહક ફોલો-અપ આજે બાકી છે — આજે જ સંપર્ક કરો."
              : `${countStr} ગ્રાહક ફોલો-અપ આજે બાકી છે — આજે જ સંપર્ક કરો.`
            : countNum === 1
              ? "1 client follow-up is overdue today."
              : `${countStr} client follow-ups are overdue today.`,
        to: "/followups",
        actionLabel: isHindi ? "फॉलो-अप खोलें" : isGujarati ? "ફોલો-અપ ખોલો" : "Open Follow-ups",
      });
    } else if (kpis.activeEnquiries > 0) {
      const countNum = kpis.activeEnquiries;
      const countStr = toIndicDigits(countNum, lang);
      items.push({
        id: "active-enquiries",
        label: isHindi ? "सक्रिय पूछताछ" : isGujarati ? "સક્રિય પૂછપરછ" : "Active Enquiries",
        text: isHindi
          ? countNum === 1
            ? "1 सक्रिय CRM पूछताछ प्रगति पर है।"
            : `${countStr} सक्रिय CRM पूछताछ प्रगति पर हैं।`
          : isGujarati
            ? countNum === 1
              ? "1 સક્રિય CRM પૂછપરછ પ્રગતિમાં છે."
              : `${countStr} સક્રિય CRM પૂછપરછ પ્રગતિમાં છે.`
            : countNum === 1
              ? "1 active CRM enquiry is currently in progress."
              : `${countStr} active CRM enquiries are currently in progress.`,
        to: "/enquiries",
        actionLabel: isHindi ? "पूछताछ देखें" : isGujarati ? "પૂછપરછ જુઓ" : "View Enquiries",
      });
    }
  }

  // 6. Urgent Tasks
  const urgentTasks = tasks.filter((task) => task.priority === "urgent").length;
  if (urgentTasks > 0 && items.length < 4) {
    const countStr = toIndicDigits(urgentTasks, lang);
    items.push({
      id: "urgent-tasks",
      label: isHindi ? "तात्कालिक कार्य" : isGujarati ? "તાત્કાલિક કાર્યો" : "Urgent Tasks",
      text: isHindi
        ? urgentTasks === 1
          ? "1 तात्कालिक कार्य पर तुरंत ध्यान देने की आवश्यकता है।"
          : `${countStr} तात्कालिक कार्यों पर तुरंत ध्यान देने की आवश्यकता है।`
        : isGujarati
          ? urgentTasks === 1
            ? "1 તાત્કાલિક કાર્ય પર તરત ધ્યાન આપવું જરૂરી છે."
            : `${countStr} તાત્કાલિક કાર્યો પર તરત ધ્યાન આપવું જરૂરી છે.`
          : urgentTasks === 1
            ? "1 task requires immediate attention."
            : `${countStr} tasks require immediate attention.`,
      to: "/tasks",
      actionLabel: isHindi ? "कार्य खोलें" : isGujarati ? "કાર્યો ખોલો" : "Open Tasks",
    });
  }

  if (items.length === 0) {
    items.push({
      id: "all-clear",
      label: isHindi ? "सभी सामान्य" : isGujarati ? "બધું બરાબર" : "All Clear",
      text: t(
        "dashboard.briefQuiet",
        "Everything is operating smoothly with zero active bottlenecks.",
      ),
      to: "/reports",
      actionLabel: isHindi ? "रिपोर्ट देखें" : isGujarati ? "રિપોર્ટ જુઓ" : "View Reports",
    });
  }

  return items.slice(0, 4);
}
