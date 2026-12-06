/**
 * StoneSculpturesCatalog.tsx
 *
 * Architectural Master Catalogue for Hand-Carved Stone Sculptures & Decorative Stone Articles.
 * Displays all 26 curated pieces across marble figurines, sacred Vastu murtis, tiered
 * sandstone fountains, carved pierced-jaali benches, pagoda lanterns, and monolith planters.
 */

import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Search,
  Download,
  Share2,
  Sparkles,
  Eye,
  ShieldCheck,
  ArrowUpDown,
  FileDown,
  X,
  ChevronDown,
  ArrowRight,
  Maximize2,
  Landmark,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DwellZoomPreview, useDwellHoverZoom } from "@/components/catalog/ImageDwellZoom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import rawCatalogData from "@/data/stone-sculptures-catalog.json";
import rawCatalogI18n from "@/data/stone-sculptures-i18n.json";

export interface StoneSculptureItem {
  id: string;
  index: number;
  code: string;
  name: string;
  fullName: string;
  slug: string;
  category: string;
  stoneType: string;
  baseMaterial: string;
  finish: string;
  sizes: string;
  color: string;
  image: string;
  images?: string[];
  applications: string[];
  packaging: string;
  leadTime: string;
  badge: string;
  desc: string;
}

type Lang = "en" | "hi" | "gu";

interface SculptureLocaleEntry {
  name?: string;
  category?: string;
  stoneType?: string;
  baseMaterial?: string;
  finish?: string;
  color?: string;
  applications?: string;
  desc?: string;
}

const I18N_ITEMS = rawCatalogI18n.items as Record<
  string,
  Partial<Record<"hi" | "gu", SculptureLocaleEntry>>
>;

const SCULPTURES_DATA: StoneSculptureItem[] = rawCatalogData as StoneSculptureItem[];

export interface StoneSculpturesCatalogProps {
  onSelectProduct?: (productDescription: string) => void;
  className?: string;
  initialCategory?: string;
}

const TEXTS: Record<
  Lang,
  {
    heading: string;
    subheading: string;
    patternsCount: string;
    allCategories: string;
    searchPlaceholder: string;
    cataloguesBtn: string;
    downloadPdf: string;
    pdfEnglish: string;
    pdfHindi: string;
    pdfGujarati: string;
    sortDefault: string;
    sortName: string;
    requestEstimate: string;
    quickEstimate: string;
    viewDetails: string;
    stoneMaterial: string;
    basePlinth: string;
    surfaceFinish: string;
    colorTone: string;
    applications: string;
    packaging: string;
    inStock: string;
    noMatching: string;
    resetFilters: string;
  }
> = {
  en: {
    heading: "Stone Sculptures & Decorative Stone Articles",
    subheading:
      "70 bespoke hand-carved marble figurines, sacred Vastu murtis, tiered fountains, jaali benches, courtyard lanterns & boulder planters.",
    patternsCount: "Creations",
    allCategories: "All Collections (70)",
    searchPlaceholder: "Search sculptures, Ganesha, Buddha, fountain, bench, marble...",
    cataloguesBtn: "CATALOGUE PDFS",
    downloadPdf: "DOWNLOAD OFFICIAL CATALOGUE (PDF)",
    pdfEnglish: "English Edition (22 Pgs)",
    pdfHindi: "हिंदी संस्करण (Hindi PDF)",
    pdfGujarati: "ગુજરાતી આવૃત્તિ (Gujarati PDF)",
    sortDefault: "Catalogue Sequence",
    sortName: "Title (A–Z)",
    requestEstimate: "Request Quotation for this Sculpture",
    quickEstimate: "Estimate",
    viewDetails: "View Details & Specs",
    stoneMaterial: "Natural Stone Material",
    basePlinth: "Plinth / Base Construction",
    surfaceFinish: "Surface Finish",
    colorTone: "Natural Color Tone",
    applications: "Recommended Architectural Placement",
    packaging: "Export Packaging Standard",
    inStock: "Bespoke / Ready to Dispatch",
    noMatching: "No matching sculptures or articles found",
    resetFilters: "Reset Filters",
  },
  hi: {
    heading: "पाषाण मूर्तियां एवं सजावटी कलाकृतियां",
    subheading:
      "७० हस्त-नक्काशीदार संगमरमर मूर्तियां, पवित्र वास्तु प्रतिमाएं, बलुआ पत्थर फव्वारे, जालीदार बेंच, उद्यान लालटेन एवं मोनोलिथ प्लांटर्स।",
    patternsCount: "कलाकृतियां",
    allCategories: "सभी श्रेणियां (७०)",
    searchPlaceholder: "मूर्ति, गणेश, बुद्ध, फव्वारा, बेंच, संगमरमर खोजें...",
    cataloguesBtn: "कैटलॉग PDF",
    downloadPdf: "आधिकारिक कैटलॉग डाउनलोड (PDF)",
    pdfEnglish: "English Edition (22 Pgs)",
    pdfHindi: "हिंदी संस्करण (२२ पृष्ठ)",
    pdfGujarati: "ગુજરાતી આવૃત્તિ (૨૨ પાનાં)",
    sortDefault: "कैटलॉग क्रम",
    sortName: "नाम (A–Z)",
    requestEstimate: "इस कलाकृति हेतु कोटेशन अनुरोध करें",
    quickEstimate: "अनुमान",
    viewDetails: "विवरण एवं विशेषताएं",
    stoneMaterial: "प्राकृतिक पाषाण सामग्री",
    basePlinth: "आधार / प्लिंथ निर्माण",
    surfaceFinish: "सतह फिनिश",
    colorTone: "प्राकृतिक रंग टोन",
    applications: "अनुशंसित वास्तु स्थान",
    packaging: "निर्यात पैकेजिंग मानक",
    inStock: "कस्टम / डिस्पैच हेतु उपलब्ध",
    noMatching: "कोई मेल खाती कलाकृति नहीं मिली",
    resetFilters: "फ़िल्टर रीसेट करें",
  },
  gu: {
    heading: "પથ્થરની મૂર્તિઓ અને સુશોભન કલાકૃતિઓ",
    subheading:
      "૭૦ હાથ-કોતરણીદાર આરસ શિલ્પો, પવિત્ર વાસ્તુ મૂર્તિઓ, સેન્ડસ્ટોન ફુવારા, જાળીદાર બેન્ચ, બગીચાના ફાનસ અને મોનોલિથ પ્લાન્ટર્સ.",
    patternsCount: "કલાકૃતિઓ",
    allCategories: "બધી શ્રેણીઓ (૭૦)",
    searchPlaceholder: "મૂર્તિ, ગણેશ, બુદ્ધ, ફુવારો, બેન્ચ, આરસ શોધો...",
    cataloguesBtn: "કેટલોગ PDF",
    downloadPdf: "અધિકૃત કેટલોગ ડાઉનલોડ (PDF)",
    pdfEnglish: "English Edition (22 Pgs)",
    pdfHindi: "हिंदी संस्करण (२२ पृष्ठ)",
    pdfGujarati: "ગુજરાતી આવૃત્તિ (૨૨ પાનાં)",
    sortDefault: "કેટલોગ ક્રમ",
    sortName: "નામ (A–Z)",
    requestEstimate: "આ કલાકૃતિ માટે અંદાજ મેળવો",
    quickEstimate: "અંદાજ",
    viewDetails: "વિગતો અને વિશિષ્ટતાઓ",
    stoneMaterial: "કુદરતી પથ્થર સામગ્રી",
    basePlinth: "આધાર / પ્લિન્થ રચના",
    surfaceFinish: "સપાટી ફિનિશ",
    colorTone: "કુદરતી રંગ",
    applications: "સૂચવેલ વાસ્તુ સ્થાન",
    packaging: "નિકાસ પેકેજિંગ ધોરણ",
    inStock: "કસ્ટમ / ડિસ્પેચ માટે તૈયાર",
    noMatching: "કોઈ મેળ ખાતી કલાકૃતિ મળી નથી",
    resetFilters: "ફિલ્ટર્સ રીસેટ કરો",
  },
};

export function StoneSculpturesCatalog({
  onSelectProduct,
  className = "",
  initialCategory = "all",
}: StoneSculpturesCatalogProps) {
  const { i18n } = useTranslation();
  const rawLang = i18n.language?.substring(0, 2) || "en";
  const lang: Lang = rawLang === "hi" ? "hi" : rawLang === "gu" ? "gu" : "en";
  const t = TEXTS[lang];
  const { activeItem: dwellZoomItem, cancelZoom, getImageHoverProps } = useDwellHoverZoom();

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [sortBy, setSortBy] = useState<"index" | "name">("index");
  const [lightboxTarget, setLightboxTarget] = useState<StoneSculptureItem | null>(null);

  const localizedItems = useMemo(() => {
    return SCULPTURES_DATA.map((item) => {
      const loc = lang !== "en" ? I18N_ITEMS[item.code]?.[lang] : undefined;
      return {
        ...item,
        name: loc?.name || item.name,
        category: loc?.category || item.category,
        stoneType: loc?.stoneType || item.stoneType,
        baseMaterial: loc?.baseMaterial || item.baseMaterial,
        finish: loc?.finish || item.finish,
        color: loc?.color || item.color,
        desc: loc?.desc || item.desc,
        applications: loc?.applications
          ? loc.applications.split(",").map((s) => s.trim())
          : item.applications,
      };
    });
  }, [lang]);

  const categoriesList = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of localizedItems) {
      map.set(item.category, (map.get(item.category) || 0) + 1);
    }
    return Array.from(map.entries()).map(([cat, count]) => ({
      key: cat,
      label: `${cat} (${count})`,
      count,
    }));
  }, [localizedItems]);

  const filteredItems = useMemo(() => {
    const result = localizedItems.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.code.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.stoneType.toLowerCase().includes(q) ||
          item.finish.toLowerCase().includes(q) ||
          item.color.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (sortBy === "name") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      result.sort((a, b) => a.index - b.index);
    }
    return result;
  }, [selectedCategory, search, sortBy, localizedItems]);

  const handleShare = (item: StoneSculptureItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const url = `${window.location.origin}/#sculpture-${item.code.toLowerCase()}`;
    const text = `Check out ${item.name} (${item.code}) from Stone Tech Atelier: ${url}`;
    if (navigator.share) {
      navigator.share({ title: item.name, text, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text);
      toast.success("Link copied to clipboard!");
    }
  };

  const handleSelectProduct = (item: StoneSculptureItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setLightboxTarget(null);
    const desc = `${item.name} (${item.code}) - ${item.category}`;
    if (onSelectProduct) {
      onSelectProduct(desc);
    } else {
      toast.success(`Selected ${item.name} for quotation`);
    }
  };

  return (
    <div className={`w-full space-y-6 ${className}`}>
      {/* HEADER / TOOLBAR */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#c9d1d4] dark:border-[#00597b]/50 bg-card/70 p-4 sm:p-6 backdrop-blur-sm shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center rounded-lg bg-[#e0f1f5] dark:bg-[#015474]/40 p-1.5 text-[#015474] dark:text-[#67e8f9] border border-[#006788]/25">
                <Landmark className="h-4 w-4" />
              </span>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                {t.heading}
              </h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">{t.subheading}</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Badge
              variant="outline"
              className="text-xs px-2.5 py-1 border-[#006788]/40 text-[#015474] dark:text-[#67e8f9] bg-[#e0f1f5]/60 dark:bg-[#015474]/30"
            >
              <Sparkles className="h-3 w-3 mr-1" />
              {filteredItems.length} {t.patternsCount}
            </Badge>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 cursor-pointer border-[#006788]/30 hover:bg-[#e0f1f5]/70 dark:hover:bg-[#015474]/30 text-[#015474] dark:text-[#67e8f9]"
                >
                  <Download className="h-3.5 w-3.5 text-[#006788] dark:text-[#38bdf8]" />
                  <span>{t.cataloguesBtn}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t.downloadPdf}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <a
                    href="/catalogues/StoneTech_Stone_Sculptures_Catalogue_English.pdf"
                    download="StoneTech_Stone_Sculptures_Catalogue_English.pdf"
                    className="cursor-pointer flex items-center justify-between py-2 text-xs"
                  >
                    <span className="font-semibold text-foreground">{t.pdfEnglish}</span>
                    <FileDown className="h-4 w-4 text-[#006788] ml-2" />
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a
                    href="/catalogues/StoneTech_Stone_Sculptures_Catalogue_Hindi.pdf"
                    download="StoneTech_Stone_Sculptures_Catalogue_Hindi.pdf"
                    className="cursor-pointer flex items-center justify-between py-2 text-xs"
                  >
                    <span className="font-semibold text-foreground">{t.pdfHindi}</span>
                    <FileDown className="h-4 w-4 text-[#006788] ml-2" />
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a
                    href="/catalogues/StoneTech_Stone_Sculptures_Catalogue_Gujarati.pdf"
                    download="StoneTech_Stone_Sculptures_Catalogue_Gujarati.pdf"
                    className="cursor-pointer flex items-center justify-between py-2 text-xs"
                  >
                    <span className="font-semibold text-foreground">{t.pdfGujarati}</span>
                    <FileDown className="h-4 w-4 text-[#006788] ml-2" />
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* CONTROLS BAR */}
        <div className="flex flex-col md:flex-row gap-3 pt-2 border-t border-border/40">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 text-xs sm:text-sm bg-background/80"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger className="w-full md:w-[270px] text-xs sm:text-sm bg-background/80 cursor-pointer">
              <SelectValue placeholder={t.allCategories} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t.allCategories}</SelectItem>
              {categoriesList.map((cat) => (
                <SelectItem key={cat.key} value={cat.key}>
                  {cat.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sortBy} onValueChange={(v) => setSortBy(v as "index" | "name")}>
            <SelectTrigger className="w-full md:w-[190px] text-xs sm:text-sm bg-background/80 cursor-pointer">
              <ArrowUpDown className="h-3.5 w-3.5 mr-2 text-[#006788]" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="index">{t.sortDefault}</SelectItem>
              <SelectItem value="name">{t.sortName}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* QUICK CATEGORY PILLS */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              selectedCategory === "all"
                ? "bg-[#015474] text-white shadow-xs"
                : "bg-muted/70 text-muted-foreground hover:bg-[#e0f1f5] hover:text-[#015474]"
            }`}
          >
            {t.allCategories}
          </button>
          {categoriesList.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedCategory(cat.key)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                selectedCategory === cat.key
                  ? "bg-[#015474] text-white shadow-xs"
                  : "bg-muted/70 text-muted-foreground hover:bg-[#e0f1f5] hover:text-[#015474]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* GRID */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border p-12 text-center bg-card/30">
          <Search className="h-10 w-10 text-muted-foreground/50 mb-3" />
          <h3 className="text-base font-semibold text-foreground">{t.noMatching}</h3>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearch("");
              setSelectedCategory("all");
            }}
            className="mt-4 cursor-pointer"
          >
            {t.resetFilters}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {filteredItems.map((item) => (
            <div
              key={item.code}
              onClick={() => {
                cancelZoom();
                setLightboxTarget(item);
              }}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#c9d1d4]/80 dark:border-[#00597b]/50 bg-card hover:border-[#006788] transition-all duration-300 shadow-xs hover:shadow-md cursor-pointer"
            >
              <div
                {...getImageHoverProps({
                  src: item.image,
                  alt: item.name,
                  title: item.name,
                  subtitle: item.stoneType,
                  code: item.code,
                })}
                className="relative aspect-square w-full overflow-hidden bg-[#011923] flex items-center justify-center p-2"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  className="max-h-full max-w-full w-auto h-auto object-contain rounded-lg transition-transform duration-500 group-hover:scale-105"
                />

                <div className="absolute top-2.5 left-2.5">
                  <span className="inline-flex items-center rounded-md bg-[#012b3c]/90 backdrop-blur-md px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#67e8f9] border border-[#0891b2]/50">
                    {item.code}
                  </span>
                </div>

                <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                  <button
                    type="button"
                    onClick={(e) => handleShare(item, e)}
                    className="rounded-full bg-[#012b3c]/90 p-1.5 text-[#bae6fd] hover:text-white border border-white/10 backdrop-blur-md cursor-pointer"
                    title="Share link"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxTarget(item);
                    }}
                    className="rounded-full bg-[#012b3c]/90 p-1.5 text-[#bae6fd] hover:text-white border border-white/10 backdrop-blur-md cursor-pointer"
                    title="View details"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="hidden sm:flex absolute inset-0 bg-[#012b3c]/55 opacity-0 group-hover:opacity-100 transition-opacity duration-200 items-end justify-between p-3 pointer-events-none">
                  <span className="text-[11px] font-medium text-white flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5 text-[#67e8f9]" /> {t.viewDetails}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0891b2] text-white">
                    {t.quickEstimate}
                  </span>
                </div>
              </div>

              <div className="p-3.5 flex flex-col flex-1 justify-between gap-2">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-foreground group-hover:text-[#006788] dark:group-hover:text-[#67e8f9] transition-colors line-clamp-1">
                      {item.name}
                    </h3>
                  </div>
                  <p className="text-[11px] text-[#006788] dark:text-[#67e8f9] font-medium line-clamp-1 mt-0.5">
                    {item.category}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <ShieldCheck className="h-3 w-3 text-[#006788] shrink-0" />
                    <span className="line-clamp-1">{item.stoneType}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">
                    {lang === "gu"
                      ? "વિનંતી પર ભાવ"
                      : lang === "hi"
                        ? "अनुरोध पर मूल्य"
                        : "Price on Request"}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => handleSelectProduct(item, e)}
                    className="h-7 text-[11px] px-2.5 border-[#006788]/40 hover:bg-[#015474] hover:text-white cursor-pointer font-semibold"
                  >
                    {t.quickEstimate}
                    <ArrowRight className="h-3 w-3 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LIGHTBOX MODAL */}
      <Dialog
        open={Boolean(lightboxTarget)}
        onOpenChange={(open) => {
          if (!open) setLightboxTarget(null);
        }}
      >
        <DialogContent className="max-w-3xl p-0 overflow-hidden bg-card border-border/80 sm:rounded-2xl">
          {lightboxTarget && (
            <div className="flex flex-col md:flex-row">
              <div className="relative aspect-square md:w-1/2 w-full bg-[#011923] flex items-center justify-center p-4 overflow-hidden">
                <img
                  src={lightboxTarget.image}
                  alt={lightboxTarget.name}
                  className="max-h-full max-w-full w-auto h-auto object-contain rounded-lg"
                />
              </div>

              <div className="p-5 md:p-6 md:w-1/2 flex flex-col justify-between space-y-4 overflow-y-auto max-h-[80vh]">
                <div>
                  <DialogHeader className="p-0 text-left">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge className="bg-[#015474] text-white text-[10px]">
                        {lightboxTarget.code}
                      </Badge>
                      <span className="text-[11px] font-semibold text-[#006788] dark:text-[#67e8f9]">
                        {lightboxTarget.category}
                      </span>
                    </div>
                    <DialogTitle className="text-xl font-bold text-foreground">
                      {lightboxTarget.name}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-[#006788] dark:text-[#38bdf8] font-semibold mt-0.5">
                      {lightboxTarget.finish}
                    </DialogDescription>
                  </DialogHeader>

                  <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
                    {lightboxTarget.desc}
                  </p>

                  <div className="mt-4 space-y-2 border-t border-border/40 pt-3 text-xs">
                    <div className="flex justify-between gap-2 py-1 border-b border-border/20">
                      <span className="text-muted-foreground">{t.stoneMaterial}:</span>
                      <span className="font-semibold text-foreground text-right">
                        {lightboxTarget.stoneType}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 py-1 border-b border-border/20">
                      <span className="text-muted-foreground">{t.basePlinth}:</span>
                      <span className="font-semibold text-foreground text-right">
                        {lightboxTarget.baseMaterial}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 py-1 border-b border-border/20">
                      <span className="text-muted-foreground">{t.colorTone}:</span>
                      <span className="font-semibold text-foreground text-right">
                        {lightboxTarget.color}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 py-1 border-b border-border/20">
                      <span className="text-muted-foreground">{t.packaging}:</span>
                      <span className="font-semibold text-foreground text-right">
                        {lightboxTarget.packaging}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                      {t.applications}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {lightboxTarget.applications.map((app, i) => (
                        <span
                          key={i}
                          className="rounded-md bg-[#e0f1f5]/60 dark:bg-[#015474]/30 px-2 py-0.5 text-[10px] text-[#015474] dark:text-[#bae6fd] border border-[#006788]/20"
                        >
                          {app}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-border/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs text-muted-foreground block">
                        {lang === "gu"
                          ? "વાસ્તુશિલ્પીય ભાવ પરામર્શ"
                          : lang === "hi"
                            ? "वास्तुशिल्पीय मूल्य परामर्श"
                            : "Architectural Pricing"}
                      </span>
                      <span className="text-base font-bold text-foreground">
                        {lang === "gu"
                          ? "વિનંતી પર ભાવ ઉપલબ્ધ"
                          : lang === "hi"
                            ? "अनुरोध पर मूल्य उपलब्ध"
                            : "Price on Request"}
                      </span>
                    </div>
                    <span className="rounded-full bg-[#e0f1f5] text-[#015474] dark:bg-[#015474]/40 dark:text-[#67e8f9] border border-[#c9d1d4] dark:border-[#00597b] px-2.5 py-1 text-[10px] font-bold">
                      {t.inStock}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      onClick={() => handleSelectProduct(lightboxTarget)}
                      className="flex-1 bg-[#015474] hover:bg-[#004863] text-white font-bold text-xs h-10 cursor-pointer shadow-md"
                    >
                      {t.requestEstimate}
                      <ArrowRight className="h-4 w-4 ml-1.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={(e) => handleShare(lightboxTarget, e)}
                      className="h-10 px-3 cursor-pointer"
                      title="Share link"
                    >
                      <Share2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <DwellZoomPreview item={dwellZoomItem} />
    </div>
  );
}
