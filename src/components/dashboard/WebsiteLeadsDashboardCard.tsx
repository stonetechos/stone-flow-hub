/**
 * Dedicated Dashboard Card for stonetech.in Website Inquiries & CRM Leads.
 *
 * Provides executive and sales staff with real-time visibility into visitor
 * inquiries coming from www.stonetech.in, including:
 * - Live KPI pipeline metrics (Total, New, In Discussion, Won)
 * - Recent lead submissions with direct 1-click WhatsApp messaging
 * - Selected stone materials, city, and required timeline countdown
 * - Direct deep-link into CRM Enquiry detail view (/enquiries/$enquiryId)
 */
import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Globe,
  MessageCircle,
  Calendar,
  MapPin,
  Package,
  Clock,
  Copy,
  Check,
  ArrowRight,
  Flame,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getProductNameInLang } from "@/lib/i18n/landing-i18n";
import { transliterateName } from "@/lib/i18n/transliterate";
import { DEMO_COMPANY_NAME, isDemoModeClient } from "@/lib/demo/brand";

interface WebLead {
  id: string;
  enquiry_no: string;
  stage: string;
  priority: string;
  source: string | null;
  requirement: string | null;
  required_delivery_date: string | null;
  notes: string | null;
  created_at: string;
  external_ref: {
    client_whatsapp?: string;
    client_city?: string;
    selected_products?: string[];
    photos?: string[];
    [key: string]: unknown;
  } | null;
  customer: {
    id: string;
    name: string;
    customer_code: string;
    primary_phone: string | null;
    whatsapp: string | null;
    city: string | null;
  } | null;
}

const STAGE_CONFIG: Record<string, { label: string; tone: string }> = {
  new_lead: { label: "New Lead", tone: "bg-cyan-50 text-cyan-800 border-cyan-200" },
  contacted: { label: "Contacted", tone: "bg-teal-50 text-teal-800 border-teal-200" },
  site_visit_scheduled: {
    label: "Site Visit",
    tone: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  site_visit_completed: {
    label: "Site Visited",
    tone: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  sample_sent: { label: "Sample Sent", tone: "bg-blue-50 text-blue-800 border-blue-200" },
  customer_quotation_sent: {
    label: "Quote Shared",
    tone: "bg-amber-50 text-amber-800 border-amber-200",
  },
  quote_sent: { label: "Quote Shared", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  negotiation: { label: "Negotiating", tone: "bg-purple-50 text-purple-800 border-purple-200" },
  qualified: { label: "Qualified", tone: "bg-blue-50 text-blue-800 border-blue-200" },
  rfq_sent: { label: "RFQ Sent", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  vendor_quote_received: {
    label: "Vendor Quoted",
    tone: "bg-amber-50 text-amber-800 border-amber-200",
  },
  vendor_approved: {
    label: "Vendor Approved",
    tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  customer_approved: {
    label: "Order Confirmed",
    tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  won: { label: "Order Won", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  production: { label: "In Production", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  dispatch: { label: "Dispatched", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  completed: { label: "Completed", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  after_sales: { label: "After Sales", tone: "bg-teal-50 text-teal-800 border-teal-200" },
  lost: { label: "Closed", tone: "bg-slate-100 text-slate-700 border-slate-200" },
  cancelled: { label: "Cancelled", tone: "bg-rose-50 text-rose-700 border-rose-200" },
};

const STAGE_LABELS: Record<string, { en: string; hi: string; gu: string }> = {
  new_lead: { en: "New Lead", hi: "नया लीड", gu: "નવી પૂછપરછ" },
  contacted: { en: "Contacted", hi: "संपर्क किया", gu: "સંપર્ક કર્યો" },
  site_visit_scheduled: { en: "Site Visit", hi: "साइट विजिट", gu: "સાઇટ મુલાકાત" },
  site_visit_completed: { en: "Site Visited", hi: "साइट विजिट पूर्ण", gu: "મુલાકાત પૂર્ણ" },
  sample_sent: { en: "Sample Sent", hi: "सैंपल भेजा", gu: "સેમ્પલ મોકલ્યું" },
  customer_quotation_sent: { en: "Quote Shared", hi: "कोटेशन भेजा", gu: "ક્વોટ મોકલ્યો" },
  vendor_rfq_sent: { en: "RFQ Sent", hi: "RFQ भेजा", gu: "RFQ મોકલ્યું" },
  vendor_quote_received: {
    en: "Vendor Quoted",
    hi: "सप्लायर कोट प्राप्त",
    gu: "સપ્લાયરે ક્વોટ આપ્યો",
  },
  vendor_approved: { en: "Vendor Approved", hi: "सप्लायर स्वीकृत", gu: "સપ્લાયર મંજૂર" },
  customer_approved: { en: "Order Confirmed", hi: "ऑर्डर कन्फर्म", gu: "ઓર્ડર કન્ફર્મ" },
  won: { en: "Order Won", hi: "स्वीकृत / ऑर्डर", gu: "ઓર્ડર જીત્યા" },
  production: { en: "In Production", hi: "उत्पादन में", gu: "પ્રોડક્શનમાં" },
  dispatch: { en: "Dispatched", hi: "डिस्पैच हुआ", gu: "ડિસ્પેચ થયું" },
  completed: { en: "Completed", hi: "पूर्ण", gu: "પૂર્ણ" },
  after_sales: { en: "After Sales", hi: "बिक्री उपरांत", gu: "વેચાણ પછી" },
  lost: { en: "Closed", hi: "बंद", gu: "બંધ" },
  cancelled: { en: "Cancelled", hi: "रद्द", gu: "રદ" },
};

const LEAD_CARD_TEXTS = {
  en: {
    allInquiries: "All Inquiries",
    websiteLeads: "Website Leads",
    website: "Website",
    directCrm: "Direct CRM",
  },
  hi: {
    allInquiries: "सभी पूछताछ",
    websiteLeads: "वेबसाइट लीड्स",
    website: "वेबसाइट",
    directCrm: "डायरेक्ट CRM",
  },
  gu: {
    allInquiries: "બધી પૂછપરછ",
    websiteLeads: "વેબસાઇટ લીડ્સ",
    website: "વેબસાઇટ",
    directCrm: "ડાયરેક્ટ CRM",
  },
};

export function WebsiteLeadsDashboardCard() {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language?.substring(0, 2) || "en") as "en" | "hi" | "gu";
  const lc = LEAD_CARD_TEXTS[lang] || LEAD_CARD_TEXTS.en;
  const getStageLabel = (stage: string) =>
    STAGE_LABELS[stage]?.[lang] || STAGE_CONFIG[stage]?.label || stage;
  const qc = useQueryClient();
  const [copiedLink, setCopiedLink] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "web">("all");

  const { data: leads = [], isLoading } = useQuery<WebLead[]>({
    queryKey: ["website-leads-dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enquiries")
        .select(
          `id, enquiry_no, stage, priority, requirement, required_delivery_date, notes, source, external_ref, created_at,
           customer:customers!enquiries_customer_id_fkey(id, name, customer_code, primary_phone, whatsapp, city)`,
        )
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data ?? []) as unknown as WebLead[];
    },
    staleTime: 60_000,
    placeholderData: (previousData) => previousData,
  });

  useEffect(() => {
    const sub = supabase
      .channel("public:website-leads-card")
      .on("postgres_changes", { event: "*", schema: "public", table: "enquiries" }, () => {
        void qc.invalidateQueries({ queryKey: ["website-leads-dashboard"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(sub);
    };
  }, [qc]);

  const isWebLead = (l: WebLead) => {
    const s = (l.source ?? "").toLowerCase();
    const n = (l.notes ?? "").toLowerCase();
    return s.includes("web") || s.includes("stonetech") || n.includes("whatsapp");
  };

  const webLeadsCount = leads.filter(isWebLead).length;
  const displayedLeads = filterMode === "web" ? leads.filter(isWebLead) : leads;

  // Calculate high-level pipeline KPIs across all inquiries
  const totalCount = leads.length;
  const newCount = leads.filter((l) => l.stage === "new_lead").length;
  const inDiscussionCount = leads.filter((l) =>
    [
      "contacted",
      "site_visit_scheduled",
      "site_visit_completed",
      "sample_sent",
      "customer_quotation_sent",
      "quote_sent",
      "negotiation",
      "qualified",
      "rfq_sent",
      "vendor_quote_received",
      "vendor_approved",
    ].includes(l.stage),
  ).length;
  const wonCount = leads.filter((l) =>
    ["customer_approved", "production", "dispatch", "completed", "after_sales", "won"].includes(
      l.stage,
    ),
  ).length;

  // Handle link copy
  const handleCopyLink = () => {
    navigator.clipboard.writeText("https://www.stonetech.in");
    setCopiedLink(true);
    toast.success("Public website URL copied to clipboard!");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="card-3d-milky overflow-hidden border border-teal-800/20 shadow-sm w-full max-w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 bg-gradient-to-r from-primary/[0.04] via-transparent to-transparent px-3 py-3 sm:px-6 min-w-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/20">
            <Globe className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-sm sm:text-base font-bold tracking-tight text-engraved-title truncate">
                {t("crm.leadsTitle", "Visitor Inquiries & CRM Leads")}
              </h3>
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sidebar-ring opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
            </div>
            <p className="font-mono text-[10px] sm:text-xs font-semibold text-engraved-kicker truncate">
              {t("crm.leadsSubtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          {/* Filter Mode Toggle */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-white/90 p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={cn(
                "rounded-md px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-bold transition-all",
                filterMode === "all"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              {lc.allInquiries} ({totalCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("web")}
              className={cn(
                "rounded-md px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-bold transition-all",
                filterMode === "web"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              {lc.websiteLeads} ({webLeadsCount})
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyLink}
            className="engraved-well h-7 sm:h-8 gap-1 sm:gap-1.5 rounded-lg px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-slate-700 hover:border-primary/60"
            title="Copy public website link"
          >
            {copiedLink ? (
              <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-500" />
            )}
            <span>{copiedLink ? t("crm.copied", "Copied") : t("crm.copyLink", "Copy Link")}</span>
          </Button>

          <Button
            asChild
            size="sm"
            className="h-7 sm:h-8 gap-1 sm:gap-1.5 rounded-lg bg-primary px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold text-primary-foreground shadow-xs hover:bg-primary/90"
          >
            <Link to="/enquiries">
              <span>{t("crm.viewFull", "View All CRM")}</span>
              <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 gap-2 border-b border-slate-200/80 bg-slate-50/50 p-2.5 sm:grid-cols-4 sm:gap-3 sm:p-4 min-w-0">
        <div className="engraved-well flex flex-col rounded-xl p-2.5 sm:p-3 min-w-0 overflow-hidden">
          <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
            {t("crm.totalLeads", "Total Inquiries")}
          </span>
          <div className="mt-1 flex items-baseline gap-1 sm:gap-1.5 min-w-0">
            <span className="font-display text-xl sm:text-2xl font-black tabular-nums text-engraved-blue-lg">
              {totalCount}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 truncate">
              {t("crm.inquiries", "in pipeline")}
            </span>
          </div>
        </div>

        <div className="engraved-well flex flex-col rounded-xl p-2.5 sm:p-3 border-primary/20 bg-primary/5 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between min-w-0 gap-1">
            <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-primary truncate">
              {t("crm.newUncontacted", "New Uncontacted")}
            </span>
            {newCount > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[8px] font-bold text-primary-foreground shrink-0 animate-pulse">
                <Flame className="h-2 w-2" /> Action
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-1 sm:gap-1.5 min-w-0">
            <span className="font-display text-xl sm:text-2xl font-black tabular-nums text-primary">
              {newCount}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-primary/80 truncate">
              {t("crm.awaitingReply", "awaiting contact")}
            </span>
          </div>
        </div>

        <div className="engraved-well flex flex-col rounded-xl p-2.5 sm:p-3 min-w-0 overflow-hidden">
          <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
            {t("crm.inDiscussion", "In Discussion / Quoting")}
          </span>
          <div className="mt-1 flex items-baseline gap-1 sm:gap-1.5 min-w-0">
            <span className="font-display text-xl sm:text-2xl font-black tabular-nums text-engraved-blue-lg">
              {inDiscussionCount}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 truncate">
              {t("crm.active", "in discussion")}
            </span>
          </div>
        </div>

        <div className="engraved-well flex flex-col rounded-xl p-2.5 sm:p-3 min-w-0 overflow-hidden">
          <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-emerald-800 truncate">
            {t("crm.ordersWon", "Orders Won / Approved")}
          </span>
          <div className="mt-1 flex items-baseline gap-1 sm:gap-1.5 min-w-0">
            <span className="font-display text-xl sm:text-2xl font-black tabular-nums text-emerald-700">
              {wonCount}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-emerald-600 truncate">
              {t("crm.converted", "converted")}
            </span>
          </div>
        </div>
      </div>

      {/* Leads List / Table */}
      <div className="p-3 sm:p-5">
        {isLoading ? (
          <div className="space-y-3 py-6">
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : displayedLeads.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-700 border border-cyan-200">
              <Globe className="h-6 w-6" />
            </div>
            <h4 className="mt-3 font-display text-base font-bold text-slate-800">
              {filterMode === "web" ? "No Website Leads Yet" : "No CRM Inquiries Yet"}
            </h4>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              {filterMode === "web"
                ? "Share your landing page link www.stonetech.in with customers, on Instagram, or via WhatsApp to capture online leads directly."
                : "Enter customer inquiries directly in the CRM or share www.stonetech.in to capture leads automatically."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                asChild
                size="sm"
                className="gap-1.5 bg-cyan-700 text-white hover:bg-cyan-800"
              >
                <Link to="/enquiries">
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>Create CRM Enquiry</span>
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyLink}
                className="gap-2 border-cyan-300 text-cyan-800 hover:bg-cyan-50"
              >
                <Copy className="h-3.5 w-3.5" />
                {t("crm.copyLink", "Copy Website Link")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t("crm.recentInquiries", {
                  count: displayedLeads.slice(0, 6).length,
                  total: displayedLeads.length,
                  defaultValue: `Showing ${displayedLeads.slice(0, 6).length} of ${displayedLeads.length} inquiries`,
                })}
              </span>
              <span className="text-xs text-slate-500">
                {t("crm.whatsappAvailable", "WhatsApp messaging ready")}
              </span>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white shadow-xs">
              {displayedLeads.slice(0, 8).map((lead) => {
                const ext = lead.external_ref || {};
                const rawCustomerName =
                  lead.customer?.name || (ext.client_name as string | undefined);
                const customerName = rawCustomerName
                  ? transliterateName(rawCustomerName, i18n.language)
                  : t("crm.prospectiveClient", "Direct Client");
                const rawPhone =
                  ext.client_whatsapp ||
                  lead.customer?.whatsapp ||
                  lead.customer?.primary_phone ||
                  "";
                const cleanDigits = rawPhone.replace(/\D/g, "");
                const companyTitle = isDemoModeClient() ? DEMO_COMPANY_NAME : "Stone Tech";
                const waLink = cleanDigits
                  ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(
                      `Hello ${rawCustomerName || "Client"}! Thank you for your inquiry ${lead.enquiry_no} at ${companyTitle}. We are reviewing your stone requirements.`,
                    )}`
                  : null;

                const rawCity = ext.client_city || lead.customer?.city;
                const city = rawCity
                  ? transliterateName(rawCity, i18n.language)
                  : t("crm.locationNotStated", "Location not stated");
                const products = Array.isArray(ext.selected_products) ? ext.selected_products : [];
                const photoCount = Array.isArray(ext.photos) ? ext.photos.length : 0;
                const stageInfo = STAGE_CONFIG[lead.stage] || {
                  label: lead.stage,
                  tone: "bg-slate-100 text-slate-800 border-slate-200",
                };

                // Date urgency
                let dateBadge = null;
                if (lead.required_delivery_date) {
                  const reqTime = new Date(lead.required_delivery_date).getTime();
                  const diffDays = Math.ceil((reqTime - Date.now()) / (1000 * 60 * 60 * 24));
                  if (diffDays <= 7 && diffDays >= 0) {
                    dateBadge = (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        <Clock className="h-2.5 w-2.5" /> {t("crm.urgent", { days: diffDays })}
                      </span>
                    );
                  } else if (diffDays < 0) {
                    dateBadge = (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        {t("crm.pastDate", "Past Due")}
                      </span>
                    );
                  } else {
                    dateBadge = (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-700">
                        {t("crm.neededIn", { days: diffDays, defaultValue: `Due in ${diffDays}d` })}
                      </span>
                    );
                  }
                }

                return (
                  <div
                    key={lead.id}
                    className="flex flex-col gap-3 p-3.5 transition-colors hover:bg-cyan-50/20 sm:flex-row sm:items-center sm:justify-between"
                  >
                    {/* Left: Customer & Inquiry Details */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to="/enquiries/$enquiryId"
                          params={{ enquiryId: lead.id }}
                          className="font-mono text-xs font-bold text-cyan-800 hover:underline"
                        >
                          {lead.enquiry_no}
                        </Link>
                        <span className="font-display text-sm font-bold text-slate-900">
                          {customerName}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px] font-semibold", stageInfo.tone)}
                        >
                          {getStageLabel(lead.stage)}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-semibold",
                            isWebLead(lead)
                              ? "bg-cyan-50 text-cyan-800 border-cyan-200"
                              : "bg-slate-50 text-slate-700 border-slate-200",
                          )}
                        >
                          {isWebLead(lead) ? lc.website : lead.source || lc.directCrm}
                        </Badge>
                        {dateBadge}
                      </div>

                      {lead.requirement && products.length === 0 && (
                        <p className="line-clamp-1 text-xs text-slate-600 font-normal">
                          {lead.requirement}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-slate-400" />
                          {city}
                        </span>

                        {lead.required_delivery_date && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            {t("crm.target", {
                              date: new Date(lead.required_delivery_date).toLocaleDateString(),
                              defaultValue: `Target: ${new Date(lead.required_delivery_date).toLocaleDateString()}`,
                            })}
                          </span>
                        )}

                        {photoCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {t("crm.photos", {
                              count: photoCount,
                              defaultValue: `${photoCount} photos`,
                            })}
                          </span>
                        )}
                      </div>

                      {/* Products chosen */}
                      {products.length > 0 && (
                        <div className="mt-1 flex flex-wrap items-center gap-1 pt-0.5">
                          {products.map((p: string, idx: number) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-0.5 rounded-md border border-cyan-200/80 bg-cyan-50/60 px-2 py-0.5 text-[10px] font-medium text-cyan-900"
                            >
                              <Package className="h-2.5 w-2.5 text-cyan-700" />
                              {getProductNameInLang(p, lang)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Right: Direct Actions */}
                    <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0">
                      {waLink ? (
                        <a
                          href={waLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
                        >
                          <MessageCircle className="h-3.5 w-3.5 fill-current" />
                          <span>{t("crm.whatsapp", "WhatsApp")}</span>
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {t("crm.noWhatsapp", "No phone")}
                        </span>
                      )}

                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 rounded-lg border-slate-200 text-xs font-semibold hover:border-cyan-400 hover:text-cyan-800"
                      >
                        <Link to="/enquiries/$enquiryId" params={{ enquiryId: lead.id }}>
                          <span>{t("crm.details", "Details")}</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
