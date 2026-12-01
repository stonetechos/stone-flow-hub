import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Truck,
  MessageSquare,
  Clock,
  Building2,
  Package,
  Calendar,
  AlertTriangle,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  type VendorDeliveryPromptItem,
  useVendorDeliveryPrompts,
} from "@/lib/vendors/delivery-prompts";
import { VendorDeliveryPromptDialog } from "./VendorDeliveryPromptDialog";
import { cn } from "@/lib/utils";
import { toIndicDigits } from "@/lib/format";
import { autoTranslate } from "@/lib/i18n/auto-translator";
import { transliterateName } from "@/lib/i18n/transliterate";

const VENDOR_TEXTS = {
  en: {
    title: "Team Deliveries Round the Corner",
    dueBadge: "Due within 5 Days",
    earlyInquiries: "1-Day Early Inquiries Active",
    dueLabel: "Due:",
    clientLabel: "Client:",
    dueToday: "Due Today",
    dueTomorrow: "Due Tomorrow (1d)",
    daysLeftSuffix: "days left",
    askingFor: "Asking for:",
    pendingVendor: "Pending Vendor Assignment",
    whatsapp: "WhatsApp",
    subtitleSingle:
      "order approaching deadline — tap below to verify fabrication status with assigned team partners using 1-day safety buffer.",
    subtitlePlural:
      "orders approaching deadline — tap below to verify fabrication status with assigned team partners using 1-day safety buffer.",
  },
  hi: {
    title: "आगामी टीम डिलीवरी",
    dueBadge: "५ दिनों के भीतर देय",
    earlyInquiries: "१-दिन पूर्व पूछताछ सक्रिय",
    dueLabel: "देय:",
    clientLabel: "ग्राहक:",
    dueToday: "आज देय",
    dueTomorrow: "कल देय (१ दिन)",
    daysLeftSuffix: "दिन शेष",
    askingFor: "प्रतीक्षा अवधि:",
    pendingVendor: "विक्रेता असाइनमेंट लंबित",
    whatsapp: "व्हाट्सएप",
    subtitleSingle:
      "ऑर्डर की समय-सीमा नजदीक है — १-दिन के सुरक्षा बफर के साथ असाइन टीम पार्टनर्स से निर्माण स्थिति की पुष्टि करने के लिए नीचे टैप करें।",
    subtitlePlural:
      "ऑर्डर्स की समय-सीमा नजदीक है — १-दिन के सुरक्षा बफर के साथ असाइन टीम पार्टनर्स से निर्माण स्थिति की पुष्टि करने के लिए नीचे टैप करें।",
  },
  gu: {
    title: "આગામી ટીમ ડિલિવરી",
    dueBadge: "૫ દિવસમાં બાકી",
    earlyInquiries: "૧-દિવસ અગાઉ પૂછપરછ સક્રિય",
    dueLabel: "બાકી તારીખ:",
    clientLabel: "ગ્રાહક:",
    dueToday: "આજે બાકી",
    dueTomorrow: "આવતીકાલે બાકી (૧ દિવસ)",
    daysLeftSuffix: "દિવસ બાકી",
    askingFor: "માગવામાં આવેલ:",
    pendingVendor: "વેન્ડર અસાઇનમેન્ટ બાકી",
    whatsapp: "વોટ્સએપ",
    subtitleSingle:
      "ઓર્ડરની સમય-મર્યાદા નજીક છે — ૧-દિવસના સલામતી બફર સાથે સોંપેલ ટીમ પાર્ટનર્સ પાસેથી ફેબ્રિકેશન સ્થિતિની ચકાસણી કરવા નીચે ટેપ કરો.",
    subtitlePlural:
      "ઓર્ડર્સની સમય-મર્યાદા નજીક છે — ૧-દિવસના સલામતી બફર સાથે સોંપેલ ટીમ પાર્ટનર્સ પાસેથી ફેબ્રિકેશન સ્થિતિની ચકાસણી કરવા નીચે ટેપ કરો.",
  },
};

export function VendorDeliveryPromptCard() {
  const { i18n } = useTranslation();
  const lang = (i18n.language?.substring(0, 2) || "en") as "en" | "hi" | "gu";
  const t = VENDOR_TEXTS[lang] || VENDOR_TEXTS.en;
  const { data: prompts = [], isLoading } = useVendorDeliveryPrompts();
  const [selectedItem, setSelectedItem] = useState<VendorDeliveryPromptItem | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  if (isLoading || prompts.length === 0) {
    return null;
  }

  const handleOpenPrompt = (item: VendorDeliveryPromptItem) => {
    setSelectedItem(item);
    setIsDialogOpen(true);
  };

  return (
    <>
      <div className="relative overflow-hidden rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-3 sm:p-5 shadow-sm transition-all w-full max-w-full min-w-0">
        {/* Glow accent */}
        <div className="absolute top-0 right-0 -mt-8 -mr-8 h-32 w-32 rounded-full bg-amber-500/15 blur-2xl pointer-events-none" />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 min-w-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
              <Truck className="h-5 w-5 animate-pulse" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-foreground text-sm sm:text-base">{t.title}</h3>
                <Badge
                  variant="outline"
                  className="bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30 text-xs font-semibold px-2 py-0.5"
                >
                  {t.dueBadge}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 break-words">
                {toIndicDigits(prompts.length, lang)}{" "}
                {prompts.length === 1 ? t.subtitleSingle : t.subtitlePlural}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2.5 py-1 rounded-md border border-amber-500/20 font-medium shrink-0 self-start sm:self-auto">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t.earlyInquiries}</span>
          </div>
        </div>

        {/* Prompts List */}
        <div className="grid gap-2.5">
          {prompts.map((item) => {
            const isDueToday = item.actualDaysRemaining === 0;
            const isDueTomorrow = item.actualDaysRemaining === 1;
            const localizedVendorName =
              item.vendorName === "Pending Vendor Assignment"
                ? t.pendingVendor
                : transliterateName(item.vendorName, lang);
            const localizedVendorDays =
              lang === "en"
                ? item.vendorDaysText
                : toIndicDigits(
                    item.vendorDaysText.replace(/\bdays?\b/i, lang === "hi" ? "दिन" : "દિવસ"),
                    lang,
                  );

            return (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border bg-background/80 hover:bg-background transition-colors",
                  isDueToday
                    ? "border-red-500/40 bg-red-500/5 hover:bg-red-500/10"
                    : "border-border/70 hover:border-amber-500/50",
                )}
              >
                {/* Product & Order Details */}
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                      <Package className="h-4 w-4 text-primary shrink-0" />
                      {lang === "en" ? item.productName : autoTranslate(item.productName, lang)}
                    </span>
                    <Badge
                      variant="outline"
                      className="text-[10px] font-mono uppercase px-1.5 py-0 notranslate"
                      translate="no"
                      data-no-translate="true"
                    >
                      {item.orderNo}
                    </Badge>
                    {item.projectName && (
                      <span className="text-xs text-muted-foreground truncate">
                        ({lang === "en" ? item.projectName : autoTranslate(item.projectName, lang)})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                    <span className="flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground/70" />
                      <strong className="text-foreground font-medium">{localizedVendorName}</strong>
                    </span>
                    <span className="text-muted-foreground/40">•</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground/70" />
                      {t.dueLabel} {autoTranslate(item.formattedDueDate, lang)}
                    </span>
                    {item.customerName && (
                      <>
                        <span className="text-muted-foreground/40">•</span>
                        <span>
                          {t.clientLabel} {transliterateName(item.customerName, lang)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Countdown & Action */}
                <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                  <div className="text-right">
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-xs font-semibold px-2 py-0.5",
                        isDueToday
                          ? "bg-red-500/15 text-red-600 border-red-500/30 animate-pulse"
                          : isDueTomorrow
                            ? "bg-amber-500/15 text-amber-600 border-amber-500/30"
                            : "bg-blue-500/10 text-blue-600 border-blue-500/30",
                      )}
                    >
                      {isDueToday
                        ? t.dueToday
                        : isDueTomorrow
                          ? t.dueTomorrow
                          : `${toIndicDigits(item.actualDaysRemaining, lang)} ${t.daysLeftSuffix}`}
                    </Badge>
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      {t.askingFor}{" "}
                      <strong className="text-foreground">{localizedVendorDays}</strong>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    onClick={() => handleOpenPrompt(item)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 h-8 px-3 shadow-xs"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>{t.whatsapp}</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* WhatsApp Message Preview Dialog */}
      <VendorDeliveryPromptDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        item={selectedItem}
      />
    </>
  );
}
