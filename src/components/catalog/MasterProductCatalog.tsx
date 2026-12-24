/**
 * MasterProductCatalog.tsx
 *
 * Unified Architectural Product Showcase & Multi-Collection Catalogue for Stone Tech Atelier.
 * Directly integrates all product divisions into a single unified display with tab navigation:
 *   1. Natural Stone Cladding & Architectural Mosaics (275 Patterns)
 *   2. Ultra-Thin Flexible Stone Veneers (98 Varieties)
 *   3. Architectural Solid & Hollow Glass Bricks (67 Designs)
 *   4. Flexible Clay Veneers & 3D Architectural Textures (40 Patterns)
 *   5. Natural Stone Pebbles & Semi-Precious Aggregates (75 Varieties)
 *   6. Live Installed Works & Architectural Portfolio (44 Executed Projects)
 *
 * Each tab dynamically provides:
 *   - Tab switcher directly inside the card header
 *   - Category / Collection dropdown matching that product family
 *   - Secondary facet dropdown (Geology / Finish / Profile / Project Location)
 *   - Instant debounced search bar
 *   - Complete 5-Catalogue Master PDF download menu (including Stone Pebbles 2026)
 *   - Quick filter collection pills with exact live item counts
 *   - Responsive 3-to-4-column product grid with 1-click estimation request
 *   - Architectural Lightbox Modal with full technical specifications
 */

import { useState, useMemo, useEffect, useRef, lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import {
  Layers,
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Eye,
  ShieldCheck,
  Check,
  Share2,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toIndicDigits } from "@/lib/format";
import { DwellZoomPreview, useDwellHoverZoom } from "@/components/catalog/ImageDwellZoom";

// Dynamic per-tab JSON loaders & lazy Indic catalog dictionary to keep initial website bundle tiny
type RawCatalogRecord = Array<Record<string, unknown>>;
type CatalogI18nMap = Record<
  string,
  {
    name?: { hi: string; gu: string };
    category?: { hi: string; gu: string };
    details?: { hi: string; gu: string };
  }
>;

const StoneGalleryFeed = lazy(() =>
  import("@/components/landing/StoneGalleryFeed").then((m) => ({
    default: m.StoneGalleryFeed,
  })),
);

async function loadCatalogJsonForTab(tab: ProductTab): Promise<RawCatalogRecord> {
  switch (tab) {
    case "stone-veneer":
      return (await import("@/data/stone-veneer-catalog.json")).default as RawCatalogRecord;
    case "glass-bricks":
      return (await import("@/data/glass-bricks-catalog.json")).default as RawCatalogRecord;
    case "clay-veneers":
      return (await import("@/data/flexible-clay-catalog.json")).default as RawCatalogRecord;
    case "pebbles":
      return (await import("@/data/stone-pebbles-catalog.json")).default as RawCatalogRecord;
    case "stonecrete":
      return (await import("@/data/stonecrete-catalog.json")).default.items as RawCatalogRecord;
    case "sculptures":
      return (await import("@/data/stone-sculptures-catalog.json")).default as RawCatalogRecord;
    case "stone-basins":
      return (await import("@/data/stone-basins-catalog.json")).default.items as RawCatalogRecord;
    case "stone-murals":
      return (await import("@/data/stone-murals-catalog.json")).default.items as RawCatalogRecord;
    case "pu-panels":
      return (await import("@/data/pu-panels-catalog.json")).default.items as RawCatalogRecord;
    case "installations":
      return (await import("@/data/installed-works-gallery.json")).default as RawCatalogRecord;
    case "cladding":
    default:
      return (await import("@/data/wall-cladding-catalog.json")).default as RawCatalogRecord;
  }
}

export type ProductTab =
  | "cladding"
  | "stone-veneer"
  | "glass-bricks"
  | "clay-veneers"
  | "pebbles"
  | "stonecrete"
  | "sculptures"
  | "stone-basins"
  | "stone-murals"
  | "pu-panels"
  | "installations";

export interface CatalogItemSpec {
  label: string;
  val: string;
}

export interface CatalogItem {
  id: string;
  code: string;
  name: string;
  category: string;
  subCategory: string;
  image: string;
  sceneImage?: string;
  price: number | null;
  unit: string | null;
  sizes: string;
  details: string;
  desc: string;
  specs: CatalogItemSpec[];
  externalLink?: string | null;
}

const LOCALIZED_CATALOG_STRINGS: Record<string, { hi: string; gu: string }> = {
  // Divisions & Top Tabs
  "Natural Stone Cladding": { hi: "प्राकृतिक स्टोन क्लैडिंग", gu: "કુદરતી સ્ટોન ક્લેડિંગ" },
  "Stone Veneer": { hi: "स्टोन विनियर", gu: "સ્ટોન વિનિયર" },
  "Glass Bricks": { hi: "कांच की ईंटें", gu: "કાચની ઈંટો" },
  "Clay Veneers": { hi: "फ्लेक्सिबल क्ले विनियर्स", gu: "ક્લે વિનિયર્સ" },
  "Stone Pebbles": { hi: "स्टोन पेबल्स एवं कंकड़", gu: "સ્ટોન પેબલ્સ" },
  Stonecrete: { hi: "स्टोनक्रीट", gu: "સ્ટોનક્રીટ" },
  "Few of Our Works": { hi: "हमारे कुछ कार्य", gu: "અમારા કેટલાક કાર્યો" },
  "few of our works": { hi: "हमारे कुछ कार्य", gu: "અમારા કેટલાક કાર્યો" },
  "A few of more works": { hi: "हमारे कुछ और कार्य", gu: "અમારા કેટલાક વધુ કાર્યો" },
  "Live Installed Works": { hi: "हमारे कुछ और कार्य", gu: "અમારા કેટલાક વધુ કાર્યો" },

  // Categories & Series
  "Hollow Glass Bricks": { hi: "खोखली कांच की ईंटें", gu: "પોલી કાચની ઈંટો" },
  "Solid Glass Bricks": { hi: "ठोस कांच की ईंटें", gu: "નક્કર કાચની ઈંટો" },
  "Semi-Precious Agates": { hi: "अर्ध-कीमती अगेट संग्रह", gu: "અર્ધ-કિંમતી અગેટ સંગ્રહ" },
  "Landscape & River": { hi: "लैंडस्केप एवं नदी कंकड़", gu: "લેન્ડસ્કેપ અને નદીના કાંકરા" },
  "Landscape & River Pebbles": { hi: "लैंडस्केप एवं नदी कंकड़", gu: "લેન્ડસ્કેપ અને નદીના કાંકરા" },
  "Decorative & Specialty": { hi: "सजावटी एवं विशिष्ट कंकड़", gu: "સુશોભન અને વિશિષ્ટ કાંકરા" },
  "Jumbo & Flat Pebbles": { hi: "जंबो एवं फ्लैट पेबल्स", gu: "જમ્બો અને ફ્લેટ કાંકરા" },
  "Mini Pebbles & Chips": { hi: "मिनी पेबल्स एवं चिप्स", gu: "મિની કાંકરા અને ચિપ્સ" },
  "Onyx Pebbles": { hi: "गोमेद (ओनिक्स) पेबल्स", gu: "ગોમેદ (ઓનિક્સ) કાંકરા" },

  // Stone Veneer Collections & Materials
  "Slate Stone Collection": { hi: "स्लेट स्टोन संग्रह", gu: "સ્લેટ સ્ટોન સંગ્રહ" },
  "Sandstone Collection": { hi: "सैंडस्टोन संग्रह", gu: "સેન્ડસ્ટોન સંગ્રહ" },
  "Marble Stone Collection": { hi: "मार्बल स्टोन संग्रह", gu: "માર્બલ સ્ટોન સંગ્રહ" },
  "Limestone Collection": { hi: "लाइमस्टोन संग्रह", gu: "લાઇમસ્ટોન સંગ્રહ" },
  Slate: { hi: "स्लेट पाषाण", gu: "સ્લેટ પથ્થર" },
  Sandstone: { hi: "सैंडस्टोन (बलुआ पत्थर)", gu: "સેન્ડસ્ટોન (રેતીયો પથ્થર)" },
  Marble: { hi: "संगमरमर (मार्बल)", gu: "સંગેમરમર (માર્બલ)" },
  Limestone: { hi: "चूना पत्थर (लाइमस्टोन)", gu: "ચૂનાનો પથ્થર (લાઇમસ્ટોન)" },
  "Natural Slate": { hi: "प्राकृतिक स्लेट पाषाण", gu: "કુદરતી સ્લેટ પથ્થર" },
  "Natural Sandstone": { hi: "प्राकृतिक बलुआ पत्थर", gu: "કુદરતી રેતીયો પથ્થર" },
  "Natural Marble": { hi: "प्राकृतिक संगमरमर", gu: "કુદરતી સંગેમરમર" },
  "Natural Limestone": { hi: "प्राकृतिक चूना पत्थर", gu: "કુદરતી ચૂનાનો પથ્થર" },
  "Natural Stone": { hi: "प्राकृतिक पाषाण", gu: "કુદરતી પથ્થર" },
  "Translucent (Backlit)": { hi: "पारभासी (बैकलिट)", gu: "પારભાસી (બેકલિટ)" },
  "Natural Cleft": { hi: "प्राकृतिक तराशा पाषाण", gu: "કુદરતી પથ્થર" },

  // Glass Bricks Series & Collections
  "Clear Architectural Series": {
    hi: "पारदर्शी वास्तुशिल्पीय श्रृंखला",
    gu: "પારદર્શક વાસ્તુશિલ્પીય શ્રેણી",
  },
  "Optical Clear Crystal Series": {
    hi: "ऑप्टिकल पारदर्शी क्रिस्टल श्रृंखला",
    gu: "ઓપ્ટિકલ પારદર્શક ક્રિસ્ટલ શ્રેણી",
  },
  "In-Color & Translucent Tinted Series": {
    hi: "रंगीन एवं पारभासी टिंटेड श्रृंखला",
    gu: "રંગીન અને પારભાસી ટિન્ટેડ શ્રેણી",
  },
  "Vibrant Translucent Tinted Series": {
    hi: "वाइब्रेंट पारभासी टिंटेड श्रृंखला",
    gu: "વાઇબ્રન્ટ પારભાસી ટિન્ટેડ શ્રેણી",
  },
  "Cloudy Nebula Artisanal Series": {
    hi: "क्लाउडी नेबुला कलात्मक श्रृंखला",
    gu: "ક્લાઉડી નેબ્યુલા કલાત્મક શ્રેણી",
  },

  // Flexible Clay Veneers
  "Architectural 3D Textures": {
    hi: "वास्तुशिल्पीय ३D टेक्सचर्स",
    gu: "વાસ્તુશિલ્પીય ૩D ટેક્સચર્સ",
  },
  "Punch Traventino Series": { hi: "पंच ट्रैवर्टिनो श्रृंखला", gu: "પંચ ટ્રેવર્ટીનો શ્રેણી" },
  "Punch Slat Series": { hi: "पंच स्लेट श्रृंखला", gu: "પંચ સ્લેટ શ્રેણી" },
  "Stone Wall Cladding": {
    hi: "प्राकृतिक पाषाण दीवार क्लैडिंग",
    gu: "કુદરતી પાષાણ દીવાલ ક્લેડિંગ",
  },
  "Stone Wall Mural Artwork": {
    hi: "पाषाण भित्ति शिल्प (म्यूरल)",
    gu: "પાષાણ દિવાલ મ્યુરલ કલાકૃતિઓ",
  },
  "Horizontal Strip & Ledgestone Panels": {
    hi: "हॉरिजॉन्टल स्ट्रिप एवं लेजस्टोन पैनल्स",
    gu: "હોરિઝોન્ટલ સ્ટ્રીપ અને લેજસ્ટોન પેનલ્સ",
  },
  "Stone Inlay": { hi: "पाषाण पच्चीकारी (स्टोन इनले)", gu: "પથ્થર પચ્ચીકારી (સ્ટોન ઇનલે)" },
  "Natural Stone Veneer": { hi: "प्राकृतिक स्टोन विनियर", gu: "કુદરતી સ્ટોન વિનિયર" },
  "Clay Veneer": { hi: "फ्लेक्सिबल क्ले विनियर", gu: "ફ્લેક્સિબલ ક્લે વિનિયર" },
  "Executed Works": { hi: "स्थापित कार्य", gu: "સ્થાપિત કાર્યો" },
  "Executed Project": { hi: "पूर्ण प्रोजेक्ट", gu: "સંપૂર્ણ પ્રોજેક્ટ" },

  // Portfolio Executed Works Categories & Locations
  "Ultra-Thin Stone Veneer": { hi: "अत्यंत पतली स्टोन विनियर", gu: "અત્યંત પાતળી સ્ટોન વિનિયર" },
  "Architectural Glass Bricks": {
    hi: "वास्तुशिल्पीय कांच की ईंटें",
    gu: "વાસ્તુશિલ્પીય કાચની ઈંટો",
  },
  "Flexible Clay Veneers": { hi: "लचीली क्ले विनियर्स", gu: "લચીલી ક્લે વિનિયર્સ" },
  "Indiranagar, Bangalore": { hi: "इंदिरानगर, बेंगलुरु", gu: "ઇન્દિરાનગર, બેંગલુરુ" },
  "Jubilee Hills, Hyderabad": { hi: "जुबली हिल्स, हैदराबाद", gu: "જ્યુબિલી હિલ્સ, હૈદરાબાદ" },
  "Jaipur, Rajasthan": { hi: "जयपुर, राजस्थान", gu: "જયપુર, રાજસ્થાન" },
  "Worli Sea Face, Mumbai": { hi: "वर्ली सी फेस, मुंबई", gu: "વરલી સી ફેસ, મુંબઈ" },
  "Aerocity, New Delhi": { hi: "एरोसिटी, नई दिल्ली", gu: "એરોસિટી, નવી દિલ્હી" },
  "Alibaug Private Villa": { hi: "अलीबाग प्राइवेट विला", gu: "અલીબાગ પ્રાઇવેટ વિલા" },
  "Boat Club Road, Pune": { hi: "बोट क्लब रोड, पुणे", gu: "બોટ ક્લબ રોડ, પુણે" },
  "Ahmedabad / Surat, Gujarat": { hi: "अहमदाबाद / सूरत, गुजरात", gu: "અમદાવાદ / સુરત, ગુજરાત" },
  "Mumbai / Bangalore Luxury Commercial": {
    hi: "मुंबई / बेंगलुरु लग्जरी प्रोजेक्ट",
    gu: "મુંબઈ / બેંગલુરુ લક્ઝરી પ્રોજેક્ટ",
  },
  "BKC, Mumbai": { hi: "बीकेसी, मुंबई", gu: "બીકેસી, મુંબઈ" },

  // Pebbles Items & Minerals
  "Rose Quartz": { hi: "रोज़ क्वार्ट्ज़ (गुलाबी स्फटिक)", gu: "રોઝ ક્વાર્ટ્ઝ (ગુલાબી સ્ફટિક)" },
  "Crystal Quartz": { hi: "क्रिस्टल क्वार्ट्ज़ (स्फटिक)", gu: "ક્રિસ્ટલ ક્વાર્ટ્ઝ (સ્ફટિક)" },
  "African Amethyst": { hi: "अफ्रीकी अगेथिस्ट (जामुनिया)", gu: "આફ્રિકન અમેથિસ્ટ (જાંબલી સ્ફટિક)" },
  "Red Carnelian": { hi: "लाल कार्नेलियन (रक्तमणि)", gu: "લાલ કાર્નેલિયન (રક્તમણિ)" },
  "Lapis Lazuli": { hi: "लापिस लाजुली (लाजवर्त)", gu: "લાપિસ લાજુલી (લાજવર્ત)" },
  "Tiger Stone": { hi: "टाइगर स्टोन (गोमेद)", gu: "ટાઇગર સ્ટોન (ગોમેદ)" },
  Labradorite: { hi: "लैब्राडोराइट", gu: "લેબ્રાડોરાઇટ" },
  "White Rainbow": { hi: "सफेद इंद्रधनुषी पेबल्स", gu: "સફેદ મેઘધનુષી કાંકરા" },
  "Black Onyx": { hi: "काला गोमेद (ओनिक्स)", gu: "કાળો ગોમેદ (ઓનિક્સ)" },
  "Green Onyx": { hi: "हरा गोमेद (ओनिक्स)", gu: "લીલો ગોમેદ (ઓનિક્સ)" },
  "River Black": {
    hi: "रिवर ब्लैक (प्राकृतिक काली नदी कंकड़)",
    gu: "રિવર બ્લેક (કાળા નદી કાંકરા)",
  },
  "Snow White": { hi: "स्नो व्हाइट (हिम श्वेत कंकड़)", gu: "સ્નો વ્હાઇટ (બરફ જેવા સફેદ કાંકરા)" },
  "Golden Yellow": { hi: "गोल्डन यलो (सुनहरे कंकड़)", gu: "ગોલ્ડન યલો (સોનેરી કાંકરા)" },
  "Pure Hydrothermal Crystal Quartz": {
    hi: "शुद्ध हाइड्रोथर्मल क्रिस्टल क्वार्ट्ज़",
    gu: "શુદ્ધ હાઇડ્રોથર્મલ ક્રિસ્ટલ ક્વાર્ટ્ઝ",
  },
  "Natural Crystalline Rose Quartz": {
    hi: "प्राकृतिक क्रिस्टलीय रोज़ क्वार्ट्ज़",
    gu: "કુદરતી ક્રિસ્ટલાઇન રોઝ ક્વાર્ટ્ઝ",
  },
  "Natural Violet Crystalline Amethyst": {
    hi: "प्राकृतिक जामुनी अगेथिस्ट",
    gu: "કુદરતી જાંબલી ક્રિસ્ટલાઇન અમેથિસ્ટ",
  },
  "Cryptocrystalline Carnelian Chalcedony": {
    hi: "क्रिप्टोक्रिस्टलाइन कार्नेलियन",
    gu: "ક્રિપ્ટોક્રિસ્ટલાઇન કાર્નેલિયન",
  },
  "Natural Metamorphic Lapis Lazuli": {
    hi: "प्राकृतिक रूपांतरित लापिस लाजुली",
    gu: "કુદરતી રૂપાંતરિત લાપિસ લાજુલી",
  },
  "Crocidolite Quartz (Tiger Eye)": {
    hi: "क्रोकिडोलाइट क्वार्ट्ज़ (टाइगर आई)",
    gu: "ક્રોસિડોલાઇટ ક્વાર્ટ્ઝ (ટાઇગર આઇ)",
  },
  "Crocidolite Quartz": {
    hi: "क्रोकिडोलाइट क्वार्ट्ज़ (टाइगर आई)",
    gu: "ક્રોસિડોલાઇટ ક્વાર્ટ્ઝ (ટાઇગર આઇ)",
  },
  "Feldspathic Plagioclase": {
    hi: "फेल्डस्पैथिक प्लैगियोक्लेज़",
    gu: "ફેલ્ડસ્પેથિક પ્લેજિયોક્લેઝ",
  },
  "Natural Opalescent Silica": { hi: "प्राकृतिक ओपलेसेंट सिलिका", gu: "કુદરતી ઓપલેસેન્ટ સિલિકા" },

  // Glass Bricks Items & Refractions
  Seaview: { hi: "सागरीय तरंग सीव्यू", gu: "દરિયાઈ મોજાં સીવ્યૂ" },
  Sahara: { hi: "सहारा मरुस्थलीय डिज़ाइन", gu: "સહારા રણ ડિઝાઈન" },
  "New Wave": { hi: "नई लहर", gu: "નવી લહેર" },
  Bubbles: { hi: "जल बुलबुले बबल्स", gu: "પરપોટા બબલ્સ ડિઝાઈન" },
  Diamond: { hi: "हीरा कट डायमंड", gu: "હીરા કટ ડાયમંડ" },
  "Direct Clear": {
    hi: "सटीक पारदर्शी",
    gu: "સંપૂર્ણ પારદર્શક",
  },
  Misty: { hi: "मिस्टी धुंधला पारभासी", gu: "મિસ્ટી ઝાંખું પારદર્શક" },
  Quadra: { hi: "क्वाड्रा चौकोर ग्रिड", gu: "ક્વાડ્રા ચોરસ ગ્રીડ" },
  Mosaic: { hi: "मोज़ेक घन बुनाई", gu: "મોઝેઇક ઘન વણાટ" },
  "Cross Reed": { hi: "क्रॉस रीड दोहरी धारी", gu: "ક્રોસ રીડ બેવડી ધારી" },
  "Clear Pattern": { hi: "पारदर्शी पैटर्न", gu: "પારદર્શક પેટર્ન" },
  Satin: { hi: "सैटिन फ्रॉस्टेड", gu: "સેટિન ફ્રોસ્ટેડ" },
  "Amber Tinted": { hi: "पीताभ एम्बर टिंटेड", gu: "સોનેરી અંબર ટિન્ટેડ" },
  "Cobalt Blue": { hi: "गहरा कोबाल्ट नीला", gu: "ઘેરો કોબાલ્ટ વાદળી" },
  "Emerald Green": { hi: "पन्ना हरा", gu: "પન્ના લીલો" },
  "Smoky Bronze": { hi: "धूमिल कांस्य", gu: "કાંસ્ય રંગ" },
  "Crystal Series": { hi: "क्रिस्टल सीरीज़", gu: "ક્રિસ્ટલ સિરીઝ" },
  "Linear Wave": { hi: "रेखीय तरंग", gu: "રેખીય તરંગ" },
  Arctic: { hi: "आर्कटिक हिम बनावट", gu: "આર્કટિક હિમ બનાવટ" },

  // Flexible Clay Veneers
  "Fluted Texture": { hi: "नालीदार फ्लूटेड टेक्सचर", gu: "ખાંચાવાળું ફ્લુટેડ ટેક્સચર" },
  "Hammerstone Texture": {
    hi: "हैमर्ड पाषाण टेक्सचर",
    gu: "હેમર્ડ પાષાણ ટેક્સચર",
  },
  "Ripple Texture": { hi: "तरंगित रिपल टेक्सचर", gu: "તરંગિત રિપલ ટેક્સચર" },
  "Weave Texture": { hi: "बुनाई वीव टेक्सचर", gu: "વણાટ વીવ ટેક્સચર" },
  "Linear Fluted Profile · 15mm Pitch": {
    hi: "लीनियर फ्लूटेड प्रोफाइल · १५ मिमी पिच",
    gu: "લીનિયર ફ્લુટેડ પ્રોફાઇલ · ૧૫ મીમી પિચ",
  },
  "Fine Bush-Hammered Relief": { hi: "फाइन बुश-हैमर्ड रिलीफ", gu: "ફાઇન બુશ-હેમર્ડ રિલીફ" },
  "Kinetic Wave Undulation": { hi: "काइनेटिक वेव तरंग", gu: "કાઇનેટિક વેવ મોજાં" },
  "Interlocking Woven Basket Grid": {
    hi: "इंटरलॉकिंग वोवेन बास्केट ग्रिड",
    gu: "ઇન્ટરલોકિંગ વણેલી બાસ્કેટ ગ્રીડ",
  },
  "Punch Traventino": { hi: "पंच ट्रैवर्टिनो", gu: "પંચ ટ્રેવર્ટીનો" },
  "Punch Slat": { hi: "पंच स्लेट", gu: "પંચ સ્લેટ" },
  Traventino: { hi: "ट्रावरटाइन", gu: "ટ્રાવર્ટાઇન" },
  "Split Face": { hi: "स्प्लिट फेस", gu: "સ્પ્લિટ ફેસ" },
  "Chiseled Stone": { hi: "छैनी तराशा पत्थर", gu: "ટાંકણે ઘડેલો પથ્થર" },
  "Linear Groove": { hi: "लीनियर ग्रूव्ज", gu: "લીનિયર ગ્રૂવ્સ" },
  "Fluted Texture Architectural Installation": {
    hi: "फ्लूटेड टेक्सचर वास्तुशिल्पीय स्थापना",
    gu: "ફ્લુટેડ ટેક્સચર વાસ્તુશિલ્પીય સ્થાપન",
  },
  "Hammerstone Texture Architectural Installation": {
    hi: "हैमर्ड पाषाण वास्तुशिल्पीय स्थापना",
    gu: "હેમર્ડ પાષાણ વાસ્તુશિલ્પીય સ્થાપન",
  },
  "Ripple Texture Architectural Installation": {
    hi: "रिपल टेक्सचर वास्तुशिल्पीय स्थापना",
    gu: "રિપલ ટેક્સચર વાસ્તુશિલ્પીય સ્થાપન",
  },
  "Weave Texture Architectural Installation": {
    hi: "वीव टेक्सचर वास्तुशिल्पीय स्थापना",
    gu: "વીવ ટેક્સચર વાસ્તુશિલ્પીય સ્થાપન",
  },
  "Live Executed": { hi: "लाइव स्थापित", gu: "લાઇવ સ્થાપિત" },

  // Units & Spec Labels
  "Stone Material": { hi: "प्राकृतिक पाषाण सामग्री", gu: "કુદરતી પથ્થર સામગ્રી" },
  "Plinth / Base": { hi: "आधार / प्लिंथ", gu: "આધાર / પ્લિન્થ" },
  "Available Sizes": { hi: "उपलब्ध माप", gu: "ઉપલબ્ધ માપ" },
  "Color Tone": { hi: "रंग टोन", gu: "રંગ" },
  Packaging: { hi: "पैकेजिंग", gu: "પેકેજિંગ" },
  "sq.ft": { hi: "वर्ग फुट", gu: "ચોરસ ફૂટ" },
  pc: { hi: "नग", gu: "નંગ" },
  kg: { hi: "किग्रा", gu: "કિગ્રા" },
};

function localizeCatalogTerm(term: string | null | undefined, lang: "en" | "hi" | "gu"): string {
  if (!term) return "";
  if (lang === "en") return term;
  if (LOCALIZED_CATALOG_STRINGS[term]) {
    return lang === "gu" ? LOCALIZED_CATALOG_STRINGS[term].gu : LOCALIZED_CATALOG_STRINGS[term].hi;
  }
  const lower = term.toLowerCase();
  for (const [k, v] of Object.entries(LOCALIZED_CATALOG_STRINGS)) {
    if (k.toLowerCase() === lower) {
      return lang === "gu" ? v.gu : v.hi;
    }
  }
  return term;
}

export interface MasterProductCatalogProps {
  activeTab?: ProductTab;
  onTabChange?: (tab: ProductTab) => void;
  onSelectProduct?: (productDescription: string) => void;
  className?: string;
  showAdminBanner?: boolean;
}

export function MasterProductCatalog({
  activeTab: externalActiveTab,
  onTabChange,
  onSelectProduct,
  className = "",
  showAdminBanner = false,
}: MasterProductCatalogProps) {
  const { i18n } = useTranslation();
  const lang = (i18n.language?.substring(0, 2) || "en") as "en" | "hi" | "gu";

  // Controlled/Uncontrolled active tab with instant optimistic local state
  const [selectedTab, setSelectedTab] = useState<ProductTab>(externalActiveTab || "cladding");

  useEffect(() => {
    if (externalActiveTab && externalActiveTab !== selectedTab) {
      setSelectedTab(externalActiveTab);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [externalActiveTab, selectedTab]);

  const currentTab = selectedTab;

  const handleTabChange = (tab: ProductTab) => {
    cancelZoom();
    setSelectedTab(tab);
    onTabChange?.(tab);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const [lightboxItem, setLightboxItem] = useState<CatalogItem | null>(null);
  const { activeItem: dwellZoomItem, cancelZoom, getImageHoverProps } = useDwellHoverZoom();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);
  const worksTabRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (currentTab !== "installations") return;
    const strip = tabStripRef.current;
    const tabBtn = worksTabRef.current;
    if (!strip || !tabBtn) return;
    const targetLeft = Math.max(
      0,
      tabBtn.offsetLeft - strip.clientWidth / 2 + tabBtn.offsetWidth / 2,
    );
    strip.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [currentTab]);
  const [loadedCatalogs, setLoadedCatalogs] = useState<
    Partial<Record<ProductTab, RawCatalogRecord>>
  >({});
  const [catalogI18n, setCatalogI18n] = useState<CatalogI18nMap | null>(null);
  const [sculptureI18n, setSculptureI18n] = useState<Record<
    string,
    Partial<Record<"hi" | "gu", Record<string, string>>>
  > | null>(null);
  const [basinI18n, setBasinI18n] = useState<{
    hi: Record<string, Record<string, string>>;
    gu: Record<string, Record<string, string>>;
  } | null>(null);
  const [muralI18n, setMuralI18n] = useState<{
    items?: Record<string, { hi?: Record<string, string>; gu?: Record<string, string> }>;
  } | null>(null);
  const [puPanelI18n, setPuPanelI18n] = useState<{
    items?: Record<string, { hi?: Record<string, string>; gu?: Record<string, string> }>;
  } | null>(null);
  const [stonecreteI18n, setStonecreteI18n] = useState<CatalogI18nMap | null>(null);
  const [agateI18n, setAgateI18n] = useState<{
    items?: Record<string, { hi?: Record<string, string>; gu?: Record<string, string> }>;
  } | null>(null);

  useEffect(() => {
    if (loadedCatalogs[currentTab]) return;
    let cancelled = false;
    void loadCatalogJsonForTab(currentTab).then((rows) => {
      if (!cancelled) {
        setLoadedCatalogs((prev) => ({ ...prev, [currentTab]: rows }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentTab, loadedCatalogs]);

  useEffect(() => {
    if (lang === "en" || currentTab !== "stone-basins" || basinI18n) return;
    let cancelled = false;
    void import("@/data/stone-basins-i18n.json").then((mod) => {
      if (!cancelled) {
        setBasinI18n(
          mod.default as {
            hi: Record<string, Record<string, string>>;
            gu: Record<string, Record<string, string>>;
          },
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [lang, currentTab, basinI18n]);

  useEffect(() => {
    if (lang === "en" || currentTab !== "stone-murals" || muralI18n) return;
    let cancelled = false;
    void import("@/data/stone-murals-i18n.json").then((mod) => {
      if (!cancelled) {
        setMuralI18n(
          mod.default as {
            items?: Record<string, { hi?: Record<string, string>; gu?: Record<string, string> }>;
          },
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [lang, currentTab, muralI18n]);

  useEffect(() => {
    if (lang === "en" || currentTab !== "pu-panels" || puPanelI18n) return;
    let cancelled = false;
    void import("@/data/pu-panels-i18n.json").then((mod) => {
      if (!cancelled) {
        setPuPanelI18n(
          mod.default as {
            items?: Record<string, { hi?: Record<string, string>; gu?: Record<string, string> }>;
          },
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [lang, currentTab, puPanelI18n]);

  useEffect(() => {
    if (lang === "en" || currentTab !== "stonecrete" || stonecreteI18n) return;
    let cancelled = false;
    void import("@/data/stonecrete-i18n.json").then((mod) => {
      if (!cancelled) {
        setStonecreteI18n(mod.default as CatalogI18nMap);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [lang, currentTab, stonecreteI18n]);

  useEffect(() => {
    if (lang === "en" || currentTab !== "sculptures" || sculptureI18n) return;
    let cancelled = false;
    void import("@/data/stone-sculptures-i18n.json").then((mod) => {
      if (!cancelled) {
        setSculptureI18n(
          mod.default.items as Record<string, Partial<Record<"hi" | "gu", Record<string, string>>>>,
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [lang, currentTab, sculptureI18n]);

  useEffect(() => {
    if (lang === "en" || catalogI18n) return;
    let cancelled = false;
    void import("@/lib/i18n/catalogue-items-i18n").then((mod) => {
      if (!cancelled) {
        setCatalogI18n(mod.CATALOG_ITEMS_BY_CODE as CatalogI18nMap);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [lang, catalogI18n]);

  const activeRawRows = loadedCatalogs[currentTab];

  // Normalize data collections
  const currentDataset: CatalogItem[] = useMemo(() => {
    if (!activeRawRows) return [];

    const getLoc = (
      entry: { hi: string; gu: string } | undefined,
      currentLang: "en" | "hi" | "gu",
    ): string | undefined => {
      if (currentLang === "en" || !entry) return undefined;
      return entry[currentLang];
    };

    switch (currentTab) {
      case "stone-veneer":
        return activeRawRows.map((v) => {
          const code = String(v.code);
          const loc = lang !== "en" && catalogI18n ? catalogI18n[code] : undefined;
          const collection = String(v.collection || v.series || "Slate Stone Collection");
          const stoneType = String(v.stoneType || "Natural Stone");
          return {
            id: code,
            code: code,
            name: getLoc(loc?.name, lang) || localizeCatalogTerm(String(v.name), lang),
            category: getLoc(loc?.category, lang) || localizeCatalogTerm(collection, lang),
            subCategory: getLoc(loc?.details, lang) || localizeCatalogTerm(stoneType, lang),
            image: String(v.slabImage || v.image || ""),
            sceneImage: v.sceneImage ? String(v.sceneImage) : undefined,
            price: typeof v.price === "number" ? v.price : 195,
            unit: String(v.unit || "sq.ft"),
            sizes: toIndicDigits(String(v.standardSizes || "1220 × 2440 mm"), lang),
            details:
              getLoc(loc?.details, lang) ||
              localizeCatalogTerm(v.stoneType ? `Natural ${v.stoneType}` : collection, lang),
            desc: String(
              v.desc || "Ultra-thin flexible natural stone veneer sheet with fiberglass backing.",
            ),
            specs: [
              {
                label: "Collection",
                val: localizeCatalogTerm(collection, lang),
              },
              {
                label: "Stone Type",
                val: localizeCatalogTerm(stoneType, lang),
              },
              {
                label: "Dimensions",
                val: toIndicDigits(String(v.standardSizes || "1220 × 2440 mm"), lang),
              },
              {
                label: "Thickness",
                val: toIndicDigits(String(v.thickness || "1.5 – 2.0 mm"), lang),
              },
              { label: "Weight", val: toIndicDigits(String(v.weight || "1.5 kg / sheet"), lang) },
              { label: "Backing", val: "Fiberglass & Polyester Resin" },
            ],
          };
        });
      case "glass-bricks":
        return activeRawRows.map((g) => {
          const code = String(g.code);
          const loc = lang !== "en" && catalogI18n ? catalogI18n[code] : undefined;
          const series = String(g.series || "Hollow Glass Bricks");
          const collection = String(g.collection || g.type || "Clear Architectural Series");
          return {
            id: code,
            code: code,
            name: getLoc(loc?.name, lang) || localizeCatalogTerm(String(g.name), lang),
            category: getLoc(loc?.category, lang) || localizeCatalogTerm(series, lang),
            subCategory: localizeCatalogTerm(collection, lang),
            image: String(g.image || ""),
            sceneImage: g.sceneImage ? String(g.sceneImage) : undefined,
            price: typeof g.price === "number" ? g.price : 420,
            unit: String(g.unit || "pc"),
            sizes: toIndicDigits(
              String(g.dimensions || g.standardSizes || "190 × 190 × 80 mm"),
              lang,
            ),
            details:
              getLoc(loc?.details, lang) ||
              localizeCatalogTerm(String(g.finish || collection || series), lang),
            desc: String(
              g.desc ||
                "Architectural optical-grade glass brick with precision geometric refraction.",
            ),
            specs: [
              {
                label: "Series",
                val: localizeCatalogTerm(series, lang),
              },
              {
                label: "Collection",
                val: localizeCatalogTerm(collection, lang),
              },
              {
                label: "Dimensions",
                val: toIndicDigits(
                  String(g.dimensions || g.standardSizes || "190 × 190 × 80 mm"),
                  lang,
                ),
              },
              { label: "Weight", val: toIndicDigits(String(g.weight || "2.3 kg / pc"), lang) },
              {
                label: "Fire Resistance",
                val: toIndicDigits(String(g.fireRating || "60 – 90 Minutes"), lang),
              },
              { label: "Sound Insulation", val: "Rw 40 dB" },
            ],
          };
        });
      case "clay-veneers":
        return activeRawRows.map((c) => {
          const code = String(c.code);
          const loc = lang !== "en" && catalogI18n ? catalogI18n[code] : undefined;
          const series = String(c.series || "Architectural 3D Textures");
          const profile = String(c.profile || "3D Relief");
          return {
            id: code,
            code: code,
            name: getLoc(loc?.name, lang) || localizeCatalogTerm(String(c.rawName || c.name), lang),
            category: getLoc(loc?.category, lang) || localizeCatalogTerm(series, lang),
            subCategory: localizeCatalogTerm(profile, lang),
            image: String(c.image || ""),
            sceneImage: c.sceneImage ? String(c.sceneImage) : undefined,
            price: typeof c.price === "number" ? c.price : 220,
            unit: String(c.unit || "sq.ft"),
            sizes: toIndicDigits(String(c.standardSizes || "1200 × 2400 mm"), lang),
            details:
              getLoc(loc?.details, lang) || localizeCatalogTerm(String(c.profile || series), lang),
            desc: String(
              c.desc ||
                "Flexible modified mineral clay architectural veneer for curved and exterior elevations.",
            ),
            specs: [
              {
                label: "Series",
                val: localizeCatalogTerm(series, lang),
              },
              {
                label: "Profile",
                val: localizeCatalogTerm(profile, lang),
              },
              {
                label: "Dimensions",
                val: toIndicDigits(String(c.standardSizes || "1200 × 2400 mm"), lang),
              },
              {
                label: "Thickness",
                val: toIndicDigits(String(c.thickness || "2.5 – 3.5 mm"), lang),
              },
              { label: "Weight", val: toIndicDigits(String(c.weight || "3.8 kg / m²"), lang) },
              { label: "Fire Rating", val: String(c.fire || "Class A Non-Combustible") },
            ],
          };
        });
      case "pebbles":
        return activeRawRows.map((p) => {
          const code = String(p.code);
          const loc = lang !== "en" && catalogI18n ? catalogI18n[code] : undefined;
          const category = String(p.category || "Semi-Precious Agates");
          const finish = String(p.finish || "Natural");
          return {
            id: code,
            code: code,
            name: getLoc(loc?.name, lang) || localizeCatalogTerm(String(p.name), lang),
            category: getLoc(loc?.category, lang) || localizeCatalogTerm(category, lang),
            subCategory: localizeCatalogTerm(finish, lang),
            image: String(p.image || ""),
            price: typeof p.price === "number" ? p.price : 38,
            unit: String(p.unit || "kg"),
            sizes: toIndicDigits(String(p.sizes || "20-40 mm"), lang),
            details:
              getLoc(loc?.details, lang) || localizeCatalogTerm(String(p.mineral || ""), lang),
            desc: String(
              p.desc ||
                "Curated architectural stone pebbles and semi-precious decorative aggregates.",
            ),
            specs: [
              { label: "Category", val: localizeCatalogTerm(category, lang) },
              { label: "Available Sizes", val: toIndicDigits(String(p.sizes || ""), lang) },
              {
                label: "Mineral Family",
                val:
                  getLoc(loc?.details, lang) || localizeCatalogTerm(String(p.mineral || ""), lang),
              },
              { label: "Color Tone", val: String(p.color || "") },
              { label: "Hardness", val: String(p.hardness || "") },
              { label: "Packaging", val: String(p.packaging || "") },
            ],
          };
        });
      case "stonecrete":
        return activeRawRows.map((p) => {
          const code = String(p.code || p.id);
          const category = String(p.category || "Exposed Aggregate");
          const loc = lang !== "en" && stonecreteI18n ? stonecreteI18n[code] : undefined;
          const finish = String(p.finish || "Washed / Exposed Aggregate");
          return {
            id: code,
            code,
            name: getLoc(loc?.name, lang) || String(p.name || ""),
            category: getLoc(loc?.category, lang) || category,
            subCategory: finish,
            image: String(p.image || ""),
            price: null,
            unit: "sq ft",
            sizes: toIndicDigits(String(p.sizes || "3–8 mm · 8–10 mm Thickness"), lang),
            details: getLoc(loc?.details, lang) || String(p.details || ""),
            desc: String(
              p.details ||
                "Polymer-modified exposed natural stone aggregate render for exterior facades, pathways, and landscapes.",
            ),
            specs: [
              { label: "Category", val: getLoc(loc?.category, lang) || category },
              { label: "Aggregate & Thickness", val: toIndicDigits(String(p.sizes || ""), lang) },
              { label: "Mineral Composition", val: String(p.mineral || "") },
              { label: "Color Tone", val: String(p.color || "") },
              {
                label: "Coverage & Strength",
                val: `${String(p.coverage || "")} · ${String(p.strength || "")}`,
              },
              {
                label: "Curing & Application",
                val: `${String(p.curing || "")} · ${String(p.application || "")}`,
              },
            ],
          };
        });
      case "stone-basins":
        return activeRawRows.map((s) => {
          const code = String(s.code || s.id);
          const loc = lang !== "en" && basinI18n ? basinI18n[lang]?.[code] : undefined;
          const name = loc?.name || String(s.name || "");
          const category = loc?.category || String(s.category || "Stone Basins");
          const stoneType = loc?.stoneType || String(s.stoneType || "Natural Marble");
          const baseMaterial = loc?.baseMaterial || String(s.baseMaterial || "");
          const finish = loc?.finish || String(s.finish || "Hand-Carved");
          const desc = loc?.desc || String(s.desc || "");
          return {
            id: code,
            code,
            name,
            category,
            subCategory: finish,
            stoneType,
            material: baseMaterial,
            sizes: String(s.sizes || "Custom Architectural Sizing"),
            price: 0,
            unit: "pc",
            details: desc,
            badge: String(s.badge || "Natural Stone"),
            image: String(s.image || ""),
            desc,
            specs: [
              { label: "Stone", val: stoneType },
              { label: "Finish", val: finish },
              { label: "Sizes", val: String(s.sizes || "") },
              { label: "Packaging", val: String(s.packaging || "") },
            ],
          };
        });
      case "stone-murals":
        return activeRawRows.map((s) => {
          const code = String(s.code || s.id);
          const loc = lang !== "en" && muralI18n ? muralI18n.items?.[code]?.[lang] : undefined;
          const name = loc?.name || String(s.name || "");
          const category = loc?.category || String(s.category || "Stone Murals");
          const stoneMaterial =
            loc?.stoneMaterial || String(s.stoneMaterial || "Natural Sandstone Relief");
          const orientation = loc?.orientation || String(s.orientation || "Portrait");
          const finish = loc?.finish || String(s.finish || "Hand-Carved Matte");
          const application = loc?.application || String(s.application || "Feature Walls & Foyers");
          return {
            id: code,
            code,
            name,
            category,
            subCategory: orientation,
            stoneType: stoneMaterial,
            material: stoneMaterial,
            sizes: loc?.dimensions || String(s.dimensions || "Custom Architectural Sizing"),
            price: 0,
            unit: "pc",
            details: application,
            desc: application,
            badge: "3D Relief",
            image: String(s.image || ""),
            specs: [
              {
                label: lang === "gu" ? "ઓરિએન્ટેશન" : lang === "hi" ? "ओरिएंटेशन" : "Orientation",
                val: orientation,
              },
              { label: lang === "gu" ? "ફિનિશ" : lang === "hi" ? "फ़िनिश" : "Finish", val: finish },
            ],
          };
        });
      case "pu-panels":
        return activeRawRows.map((s) => {
          const code = String(s.code || s.id);
          const loc = lang !== "en" && puPanelI18n ? puPanelI18n.items?.[code]?.[lang] : undefined;
          const name = loc?.name || String(s.name || "");
          const finish = loc?.finish || String(s.finish || "High-Density PU Stone");
          const description = loc?.description || String(s.description || "");
          const thickness = String(s.thickness || "");
          const size = String(s.size || "600 × 1200 mm");
          return {
            id: code,
            code,
            name,
            category: "PU Panels",
            subCategory: String(s.refCode || ""),
            stoneType: String(s.material || "High-Density Polyurethane (PU) Stone"),
            material: String(s.material || "High-Density Polyurethane (PU) Stone"),
            sizes: size,
            price: 0,
            unit: "pc",
            details: description,
            desc: description,
            badge: thickness ? `${thickness} PU` : "PU Panel",
            image: String(s.image || ""),
            specs: [
              {
                label: lang === "gu" ? "જાડાઈ" : lang === "hi" ? "मोटाई" : "Thickness",
                val: thickness,
              },
              { label: lang === "gu" ? "ફિનિશ" : lang === "hi" ? "फ़िनिश" : "Finish", val: finish },
            ],
          };
        });
      case "sculptures":
        return activeRawRows.map((s) => {
          const code = String(s.code || s.id);
          const loc = lang !== "en" && sculptureI18n ? sculptureI18n[code]?.[lang] : undefined;
          const name = loc?.name || String(s.name || "");
          const category = loc?.category || String(s.category || "Stone Sculptures");
          const stoneType = loc?.stoneType || String(s.stoneType || "Natural Stone");
          const baseMaterial = loc?.baseMaterial || String(s.baseMaterial || "");
          const finish = loc?.finish || String(s.finish || "Hand-Carved");
          const color = loc?.color || String(s.color || "");
          const desc = loc?.desc || String(s.desc || "");
          return {
            id: code,
            code: code,
            name,
            category,
            subCategory: finish,
            image: String(s.image || ""),
            price: null,
            unit: null,
            sizes: "",
            details: stoneType,
            desc,
            specs: [
              { label: "Category", val: category },
              { label: "Stone Material", val: stoneType },
              { label: "Plinth / Base", val: baseMaterial },
              { label: "Color Tone", val: color },
              { label: "Packaging", val: String(s.packaging || "") },
            ],
          };
        });
      case "installations":
        return activeRawRows.map((ins) => {
          const cat = String(ins.categoryLabel || ins.category || "Ultra-Thin Stone Veneer");
          const loc = String(ins.location || "Executed Project");
          return {
            id: String(ins.id),
            code: String(ins.productCode || ins.id),
            name: localizeCatalogTerm(String(ins.title || ""), lang),
            category: localizeCatalogTerm(cat, lang),
            subCategory: localizeCatalogTerm(loc, lang),
            image: String(ins.image || ""),
            price: null,
            unit: null,
            sizes: String(ins.specs || "Custom On-Site Architecture"),
            details: localizeCatalogTerm(String(ins.stoneType || loc), lang),
            desc: String(
              ins.description ||
                "Live verified installation by Stone Tech Atelier engineering teams.",
            ),
            specs: [
              { label: "Project Site", val: localizeCatalogTerm(loc, lang) },
              {
                label: "Material Specified",
                val: localizeCatalogTerm(String(ins.stoneType || ""), lang),
              },
              { label: "Architecture Specs", val: String(ins.specs || "") },
            ],
            externalLink: ins.instagramUrl ? String(ins.instagramUrl) : null,
          };
        });
      case "cladding":
      default:
        return activeRawRows.map((c) => {
          const imgs = Array.isArray(c.images) ? (c.images as string[]) : [];
          const code = String(c.code || c.id);
          const loc = lang !== "en" && catalogI18n ? catalogI18n[code] : undefined;
          const codeName = toIndicDigits(code, lang);
          return {
            id: String(c.id),
            code: code,
            name: codeName, // Exclusively display sequential code name for Natural Stone Cladding
            category:
              getLoc(loc?.category, lang) ||
              localizeCatalogTerm(String(c.category || "Stone Wall Cladding"), lang),
            subCategory:
              getLoc(loc?.details, lang) ||
              localizeCatalogTerm(String(c.stoneType || "Sandstone"), lang),
            image: String(imgs[0] || c.image || ""),
            price: typeof c.price === "number" ? c.price : 240,
            unit: "sq.ft",
            sizes: "",
            details:
              getLoc(loc?.details, lang) ||
              localizeCatalogTerm(String(c.stoneType || "Natural Stone"), lang),
            desc: String(
              c.description ||
                "Precision CNC architectural natural stone wall cladding relief panel.",
            ),
            specs: [
              {
                label: "Stone Type",
                val:
                  getLoc(loc?.details, lang) ||
                  localizeCatalogTerm(String(c.stoneType || "Natural Stone"), lang),
              },
              {
                label: "Category",
                val:
                  getLoc(loc?.category, lang) ||
                  localizeCatalogTerm(String(c.category || ""), lang),
              },
              { label: "Surface Finish", val: String(c.finish || "CNC Carved / Natural Cleft") },
            ],
          };
        });
    }
  }, [currentTab, lang, activeRawRows, catalogI18n, sculptureI18n]);

  // Progressive rendering for 120fps smooth scrolling: initial 24 items + auto-batching on scroll
  const BATCH_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Reset scroll position and visible count when active tab changes
  useEffect(() => {
    setVisibleCount(BATCH_SIZE);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [currentTab]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const container = scrollContainerRef.current;
    if (!sentinel || !container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first?.isIntersecting) {
          setVisibleCount((prev) => {
            if (prev >= currentDataset.length) return prev;
            return Math.min(prev + BATCH_SIZE, currentDataset.length);
          });
        }
      },
      {
        root: container,
        rootMargin: "400px 0px",
        threshold: 0,
      },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [currentDataset.length, currentTab]);

  const displayedItems = useMemo(() => {
    return currentDataset.slice(0, visibleCount);
  }, [currentDataset, visibleCount]);
  const filteredItems = currentDataset;

  const scrollToContainerTop = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSelectProductClick = (item: CatalogItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setLightboxItem(null);
    const label = currentTab === "cladding" ? item.code : item.name;
    const desc =
      currentTab === "cladding"
        ? `Wall Cladding: ${item.code} - ${item.category}`.trim()
        : currentTab === "sculptures"
          ? `${item.name} (${item.code}) - ${item.category}`.trim()
          : `${item.name} (${item.code}) - ${item.category} [${item.sizes || "Standard"}]`.trim();
    if (onSelectProduct) {
      onSelectProduct(desc);
    } else {
      toast.success(`Selected ${label} for quotation estimation`);
    }
  };

  const handleShare = (item: CatalogItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const url = `${window.location.origin}/#${currentTab}-${item.code.toLowerCase()}`;
    const text =
      currentTab === "cladding"
        ? `Check out ${item.code} from Stone Tech Atelier: ${url}`
        : `Check out ${item.name} (${item.code}) from Stone Tech Atelier: ${url}`;
    if (navigator.share) {
      navigator.share({ title: item.name, text, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text);
      toast.success("Link copied to clipboard!");
    }
  };

  // Concise tab-wise architectural descriptions shown at the start of each tab
  const TAB_OVERVIEW: Record<
    ProductTab,
    {
      subtitle: string;
      summary: string;
      highlights: string[];
    }
  > = {
    cladding: {
      subtitle:
        lang === "gu"
          ? "કુદરતી સેન્ડસ્ટોન, લાઇમસ્ટોન, સ્લેટ અને ક્વાર્ટ્ઝાઇટ મેસનરી · કસ્ટમ ક્લેડિંગ અને ઝેડ-લોક"
          : lang === "hi"
            ? "प्राकृतिक सैंडस्टोन, लाइमस्टोन, स्लेट और क्वार्ट्ज़ाइट मेसनरी · कस्टम क्लैडिंग व जेड-लॉक"
            : "Calibrated Sandstone, Limestone, Slate & Quartzite · Custom Cladding & Z-Lock",
      summary:
        lang === "gu"
          ? "આંતરિક ફીચર વોલ અને બાહ્ય ફસાડ માટે પ્રિસિઝન કટ એશલર પેનલ્સ, મોર્ટાર-લેસ ઇન્ટરલોકિંગ ઝેડ-પેનલ્સ અને ડીપ રિલીફ સ્પ્લિટ-ફેસ ટેક્સચર."
          : lang === "hi"
            ? "इंटीरियर फीचर वॉल और बाहरी फसाड के लिए सटीक एशलर पैनेल्स, बिना मोर्टार वाले जेड-लॉक इंटरलॉकिंग स्टोन पैनल और 3D स्प्लिट-फेस टेक्सचर।"
            : "Includes calibrated wall cladding blocks, mortarless Z-lock interlocking stone strips, and 3D split-face relief textures.",
      highlights:
        lang === "gu"
          ? [
              "ઝીરો થર્મલ ફેડિંગ અને UV પ્રતિરોધક",
              "મોર્ટાર-લેસ ઝેડ-લોક ઇન્ટરલોકિંગ",
              "ડ્રાય અને વેટ મેકેનિકલ ફિક્સિંગ",
              "સમગ્ર ભારતમાં સપ્લાય",
            ]
          : lang === "hi"
            ? [
                "शून्य थर्मल फेडिंग और UV प्रतिरोधी",
                "जेड-लॉक इंटरलॉकिंग व 3D रिफ्लेक्शन",
                "ड्राई और वेट मैकेनिकल एंकरिंग",
                "अखिल भारतीय सप्लाई",
              ]
            : [
                "Zero thermal fading & UV impervious",
                "Mortarless Z-lock & deep relief panels",
                "Dry or wet mechanical anchoring",
                "Pre-graded vein & tone batches",
              ],
    },
    "stone-veneer": {
      subtitle:
        lang === "gu"
          ? "અત્યંત પાતળી ૧–૨ mm લચીલી અસલી પથ્થરની શીટ્સ · સ્ટાન્ડર્ડ, ફેબ્રિક અને ટ્રાન્સલ્યુસન્ટ"
          : lang === "hi"
            ? "अत्यंत पतली १–२ mm लचीली असली पत्थर शीट्स · स्टैंडर्ड, फैब्रिक और ट्रांसल्यूसेंट"
            : "Ultra-Thin 1–2 mm Flexible Real Stone Sheets · Standard, Fabric & Translucent Backlit",
      summary:
        lang === "gu"
          ? "ફાઇબરગ્લાસ અથવા ટ્રાન્સલ્યુસન્ટ બેકિંગ પર અસલી સ્લેટ, ક્વાર્ટ્ઝાઇટ અને માર્બલની પાતળી સપાટી—ગોળાકાર થાંભલા, ફર્નિચર શટર્સ, લિફ્ટ અને LED બેકલિટ દિવાલો માટે આદર્શ."
          : lang === "hi"
            ? "फाइबरग्लास या ट्रांसल्यूसेंट बैकिंग पर असली स्लेट, क्वार्ट्ज़ाइट और मार्बल की परत—गोलाकार पिलर, फर्नीचर शटर्स, लिफ्ट और LED बैकलिट दीवारों के लिए उपयुक्त।"
            : "Genuine laminated slate, quartzite, and marble skin peeled directly from natural quarry blocks—lightweight enough to wrap curved columns, doors, cabinetry, ceilings, and LED-backlit feature walls.",
      highlights:
        lang === "gu"
          ? [
              "માત્ર ૧.૫–૨.૨ kg/sq.m વજન",
              "LED બેકલિટ ટ્રાન્સલ્યુસન્ટ શ્રેણી",
              "વળાંકવાળી સપાટી પર સરળ ફિટિંગ",
              "હાઈ-રાઇઝ ઇન્ટિરિયર માટે શ્રેષ્ઠ",
            ]
          : lang === "hi"
            ? [
                "मात्र १.५–२.२ kg/sq.m भार",
                "LED बैकलिट ट्रांसल्यूसेंट विकल्प",
                "गोलाकार पिलर व फर्नीचर पर फिट",
                "हाई-राइज़ और लिफ्ट इंटीरियर के लिए",
              ]
            : [
                "1.5–2.2 kg/sq.m structural weight",
                "Translucent LED-backlit options",
                "Cold-bends onto pillars & curves",
                "Ideal for walls, doors & cabinetry",
              ],
    },
    pebbles: {
      subtitle:
        lang === "gu"
          ? "કુદરતી નદીના કાંકરા, ટમ્બલ્ડ ચિપ્સ અને અર્ધ-કિંમતી એગ્રીગેટ્સ · ૧૦–૧૫૦ mm"
          : lang === "hi"
            ? "प्राकृतिक नदी कंकड़, टम्बल्ड चिप्स और अर्ध-कीमती एग्रीगेट्स · १०–१૫० mm"
            : "Hand-Sorted River Pebbles, Tumbled Cobbles & Semi-Precious Aggregates · 10–150 mm",
      summary:
        lang === "gu"
          ? "બગીચા, સ્વિમિંગ પૂલ ડેક, ઝેન કોર્ટયાર્ડ, વોટર બોડીઝ અને ફ્લોરિંગ એક્સેન્ટ્સ માટે રોઝ ક્વાર્ટ્ઝ, ઓનિક્સ, સ્નો વ્હાઇટ, રિવર બ્લેક અને મેઘધનુષી સેન્ડસ્ટોન કાંકરા."
          : lang === "hi"
            ? "बगीचों, स्विमिंग पूल डेक, ज़ेन कोर्टयार्ड, वाटर फीचर्स और लैंडस्केपिंग के लिए रोज़ क्वार्ट्ज़, ओनिक्स, स्नो व्हाइट, रिवर ब्लैक और रेनबो सैंडस्टोन पेबल्स।"
            : "Washed river cobbles, tumbled garden flagstones, onyx, and rose quartz aggregates prepared for koi ponds, pool surrounds, Zen courtyards, planters, and architectural landscape pathways.",
      highlights:
        lang === "gu"
          ? [
              "પાણી અને તડકા સામે સંપૂર્ણ ટકાઉ",
              "R11/R12 કુદરતી એન્ટી-સ્કિડ ગ્રિપ",
              "પોલીશ્ડ, મેટ અને રો ફિનિશ",
              "દરેક પ્રોજેક્ટ મુજબ ગ્રેડેડ પેકિંગ",
            ]
          : lang === "hi"
            ? [
                "क्लोरीन और मौसम के प्रति टिकाऊ",
                "प्राकृतिक R11/R12 एंटी-स्किड ग्रिप",
                "पॉलिश्ड, मैट और रॉ फिनिश",
                "प्रोजेक्ट के अनुसार ग्रेडेड बैग्स",
              ]
            : [
                "Chlorine & sun-impervious patio & pool life",
                "High-polished, satin matte & raw river textures",
                "Zero dye bleaching — 100% mineral color",
                "Graded 20 kg / bulk project packaging",
              ],
    },
    stonecrete: {
      subtitle:
        lang === "gu"
          ? "એક્સપોઝ્ડ એગ્રીગેટ વોશ્ડ સ્ટોન રેન્ડર · ૩–૮ mm એગ્રીગેટ · ૮–૧૦ mm જાડાઈ"
          : lang === "hi"
            ? "एक्सपोज़्ड एग्रीगेट वॉश्ड स्टोन रेंडर · ३–८ mm एग्रीगेट · ८–१० mm मोटाई"
            : "Exposed Natural Stone Aggregate Render · 3–8 mm Aggregates · 8–10 mm Applied Thickness",
      summary:
        lang === "gu"
          ? "બાહ્ય ફસાડ, બગીચાના પાથવે, કમ્પાઉન્ડ વોલ, પ્લાઝા અને લેન્ડસ્કેપ માટે >૧૫ N/mm² સ્ટ્રેન્થ, વોટર રિપેલન્ટ અને ~૨૪ કલાકમાં ક્યોરિંગ થતું પ્રીમિયમ સ્ટોનક્રીટ."
          : lang === "hi"
            ? "बाहरी फसाड, गार्डन पाथवे, बाउंड्री वॉल, प्लाज़ा और लैंडस्केप के लिए >१५ N/mm² स्ट्रेंथ, वाटर रिपेलेंट और ~२४ घंटे क्योरिंग वाला प्रीमियम स्टोनक्रीट।"
            : "Factory-blended, polymer-modified exposed aggregate stone render delivering >15 N/mm² compressive strength, built-in water repellence, high adhesion, and ~24-hour curing.",
      highlights:
        lang === "gu"
          ? [
              "વોશ્ડ સ્ટોન ટેક્સચર (૩–૮ mm)",
              "કમ્પ્રેસિવ સ્ટ્રેન્થ >૧૫ N/mm²",
              "વોટર રિપેલન્ટ અને વેધર પ્રૂફ",
              "~૨.૨ kg/mm/m² કવરેજ · ૨૪ કલાક ક્યોરિંગ",
            ]
          : lang === "hi"
            ? [
                "वॉश्ड स्टोन टेक्सचर (३–८ mm)",
                "कंप्रेसिव स्ट्रेंथ >१५ N/mm²",
                "वाटर रिपेलेंट व वेदर प्रूफ",
                "~२.२ kg/mm/m² कवरेज · २४ घंटे क्योरिंग",
              ]
            : [
                "Washed Natural Stone Texture (3–8 mm)",
                "Engineered Strength (>15 N/mm² Compressive)",
                "Water-Repellent & Efflorescence Resistant",
                "~2.2 kg/mm/m² Coverage · ~24h Curing",
              ],
    },
    "stone-basins": {
      subtitle:
        lang === "gu"
          ? "હેન્ડ-કાર્વ્ડ નેચરલ માર્બલ વેસલ બેસિન, આર્કિટેક્ચરલ સ્લેબ સિંક અને મોનોલિથ પેડેસ્ટલ બેસિન"
          : lang === "hi"
            ? "हस्त-निर्मित नेचुरल मार्बल वेसल बेसिन, आर्किटेक्चरल स्लैब सिंक व मोनोलिथ पेडेस्टल बेसिन"
            : "Hand-Carved Natural Marble Vessel Basins, Architectural Slabs & Monolith Pedestal Sinks",
      summary:
        lang === "gu"
          ? "કુદરતી માર્બલ અને ટ્રેવર્ટાઇનમાંથી બનાવેલા ૫૦ અદભુત સ્ટોન બેસિન — લક્ઝરી બાથરૂમ, પાવડર રૂમ અને રિસોર્ટ્સ માટે."
          : lang === "hi"
            ? "प्राकृतिक मार्बल व ट्रैवर्टाइन से तराशे गए 50 विशिष्ट स्टोन बेसिन — लक्ज़री बाथरूम व होटल सुइट्स के लिए।"
            : "50 sculpted natural stone basins carved from solid marble, travertine, and basalt — vessel bowls, cantilevered slabs, and freestanding pedestals.",
      highlights:
        lang === "gu"
          ? [
              "૧૦૦% સોલિડ નેચરલ સ્ટોન",
              "૫૦ ક્યુરેટેડ ડિઝાઇન",
              "વૈવિધ્યસભર લક્ઝરી ફિનિશ",
              "સુરક્ષિત વુડન ક્રેટ પેકિંગ",
            ]
          : lang === "hi"
            ? [
                "100% सॉलिड नेचुरल स्टोन",
                "50 क्यूरेटेड डिज़ाइन",
                "लक्ज़री बाथरूम व स्पा हेतु",
                "सुरक्षित वुडन क्रेट पैकिंग",
              ]
            : [
                "100% Solid Natural Stone",
                "50 Curated Designs",
                "Vessel, Slab & Pedestal Styles",
                "Export-Grade Crate Packaging",
              ],
    },
    "pu-panels": {
      subtitle:
        lang === "gu"
          ? "હલકા, વોટરપ્રૂફ અને ફાયર-રિટાર્ડન્ટ હાઇ-ડેન્સિટી PU સ્ટોન વોલ પેનલ્સ"
          : lang === "hi"
            ? "हल्के, वाटरप्रूफ और अग्निरोधी हाई-डेंसिटी PU स्टोन वॉल पैनल्स"
            : "Lightweight, Waterproof & Fire-Retardant High-Density Polyurethane (PU) Stone Wall Panels",
      summary:
        lang === "gu"
          ? "ઇન્ટિરિયર અને એક્સટીરિયર ફીચર વોલ્સ માટે ૨૮ અદભુત PU સ્ટોન અને મલ્ટીકલર પેનલ ડિઝાઇન્સ — સરળ અને ઝડપી ઇન્સ્ટોલેશન."
          : lang === "hi"
            ? "इंटीरियर और एक्सटीरियर फीचर वॉल्स के लिए 28 आकर्षक PU स्टोन और मल्टीकलर पैनल डिज़ाइन — आसान और तेज़ इंस्टॉलेशन।"
            : "28 architectural PU stone & multicolour wall panel designs engineered for fast, adhesive-based interior and exterior feature wall installations.",
      highlights:
        lang === "gu"
          ? [
              "હલકું અને સરળ ઇન્સ્ટોલેશન",
              "વોટરપ્રૂફ અને ઉધઈ-પ્રતિરોધક",
              "અગ્નિરોધક અને થર્મલ ઇન્સ્યુલેશન",
            ]
          : lang === "hi"
            ? ["हल्का और आसान इंस्टॉलेशन", "वाटरप्रूफ और दीमक-रोधी", "अग्निरोधी और थर्मल इंसुलेशन"]
            : [
                "Lightweight & Fast Adhesive Install",
                "Waterproof, Termite-Proof & Fire-Retardant",
                "20mm to 100mm 3D Relief Profiles",
              ],
    },
    "stone-murals": {
      subtitle:
        lang === "gu"
          ? "હેન્ડ-કાર્વ્ડ ૩D નેચરલ સ્ટોન રिलीફ મ્યુરલ્સ, આધ્યાત્મિક, બોટનિકલ અને કન્ટેમ્પરરી વોલ આર્ટ"
          : lang === "hi"
            ? "हस्त-निर्मित 3D नेचुरल स्टोन रिलीफ म्यूरल्स, आध्यात्मिक, बॉटनिकल और समकालीन वॉल आर्ट"
            : "Hand-Carved 3D Natural Stone Relief Murals — Spiritual, Botanical, Wildlife & Architectural Wall Art",
      summary:
        lang === "gu"
          ? "કુદરતી સેન્ડસ્ટોન અને માર્બલમાંથી બનાવેલા ૧૧૫ અદભુત ૩D સ્ટોન મ્યુરલ્સ — ફીચર વોલ, પૂજા રૂમ અને લક્ઝરી લોબી માટે."
          : lang === "hi"
            ? "प्राकृतिक सैंडस्टोन व मार्बल से तराशे गए 115 विशिष्ट 3D स्टोन म्यूरल्स — फीचर वॉल, पूजा कक्ष व लॉबी के लिए।"
            : "115 sculpted 3D natural stone relief murals carved in sandstone, limestone, and basalt for feature walls, foyers, and sanctuaries.",
      highlights:
        lang === "gu"
          ? [
              "૩D ડીપ રिलीફ કાર્વિંગ",
              "૧૧૫ ક્યુરેટેડ ડિઝાઇન",
              "કસ્ટમ સાઈઝ ઉપલબ્ધ",
              "સુરક્ષિત વુડન ક્રેટ પેકિંગ",
            ]
          : lang === "hi"
            ? [
                "3D डीप रिलीफ कार्विंग",
                "115 क्यूरेटेड डिज़ाइन",
                "कस्टम साइज़ उपलब्ध",
                "सुरक्षित वुडन क्रेट पैकिंग",
              ]
            : [
                "3D Deep Relief Carving",
                "115 Curated Designs",
                "Custom Architectural Sizing",
                "Export-Grade Wooden Crating",
              ],
    },
    sculptures: {
      subtitle:
        lang === "gu"
          ? "હાથથી કોતરેલી પવિત્ર મૂર્તિઓ, અમૂર્ત મોનોલિથ્સ અને વાસ્તુ કલાકૃતિઓ"
          : lang === "hi"
            ? "हस्तनिर्मित पाषाण मूर्तियां, अमूर्त मोनोलिथ्स एवं वास्तु कलाकृतियां"
            : "Artisan-Carved Deities, Abstract Monoliths, Courtyard Bowls & Sacred Stone Articles",
      summary:
        lang === "gu"
          ? "મકરાણા વ્હાઇટ માર્બલ, ટીક સેન્ડસ્ટોન, ગ્રેનાઇટ અને કૃષ્ણ બ્લેક સ્ટોનમાં મંદિર, લોબી અને લક્ઝરી બંગલા માટે કસ્ટમ સ્કેલ મુજબ ઘડેલી પ્રતિમાઓ અને કલાત્મક સ્ટેટમેન્ટ પીસ."
          : lang === "hi"
            ? "मकराना सफेद मार्बल, टीक सैंडस्टोन, ग्रेनाइट और कृष्ण ब्लैक स्टोन में मंदिर, लॉबी और विला के लिए कस्टम अनुपात में तराशी गई मूर्तियां व कलात्मक स्टेटमेंट पीस।"
            : "CNC-roughed and master artisan hand-finished sculptures crafted in Makrana marble, teak sandstone, granite, and Krishna black stone for foyers, temples, courtyard lawns, and reception atriums.",
      highlights:
        lang === "gu"
          ? [
              "માસ્ટર શિલ્પકારો દ્વારા ફિનિશિંગ",
              "મકરાણા માર્બલ અને સેન્ડસ્ટોન",
              "ઇન્ડોર મંદિર અને આઉટડોર લોન માટે",
              "સુરક્ષિત વુડન ક્રેટ પેકિંગ",
            ]
          : lang === "hi"
            ? [
                "कुशल शिल्पकारों द्वारा सूक्ष्म नक्काशी",
                "मकराना मार्बल, सैंडस्टोन व ब्लैक स्टोन",
                "इनडोर गर्भगृह व आउटडोर लॉन हेतु",
                "सुरक्षित वुडन क्रेट पैकिंग",
              ]
            : [
                "5-axis precision + hand chisel detailing",
                "Makrana marble, sandstone & black stone",
                "Weather-sealed for indoor & garden display",
                "Bespoke crated pan-India dispatch",
              ],
    },
    "clay-veneers": {
      subtitle:
        lang === "gu"
          ? "અત્યંત હળવી અને લચીલી મોડિફાઇડ ક્લે (MCM) · ૨–૩ mm બ્રેથેબલ સ્કિન"
          : lang === "hi"
            ? "अत्यंत हल्की और लचीली मॉडिफाइड क्ले (MCM) · २–३ mm ब्रीदेबल आर्किटेक्चरल स्किन"
            : "Flexible Modified Clay Material (MCM) · 2–3 mm Breathable Curved Architectural Skin",
      summary:
        lang === "gu"
          ? "રેમ્ડ અર્થ, ટ્રાવર્ટાઇન, ઈંટ, કોંક્રિટ અને લાકડાની રચનાની આબેહૂબ નકલ કરતી પર્યાવરણ-મૈત્રીપૂર્ણ ક્લે વિનિયર્સ—માત્ર ~૪ kg/sq.m વજન સાથે થાંભલા, કમાનો અને ઊંચા ફસાડ પર સરળતાથી લાગે છે."
          : lang === "hi"
            ? "रैम्ड अर्थ, ट्रावर्टाइन, ईंट, कंक्रीट और लकड़ी की प्राकृतिक बनावट वाली इको-फ्रेंडली क्ले विनियर्स—लगभग ४ kg/sq.m भार के साथ गोल खंभों व ऊंचे फसाड पर आसानी से लगती हैं।"
            : "Lightweight inorganic clay veneers reproducing rammed earth, travertine, kiln brick, slate, and board-formed concrete—flexible for wrapping arches and round columns with fast adhesive application.",
      highlights:
        lang === "gu"
          ? [
              "Class-A1 ફાયર-રિટાર્ડન્ટ અને હવા-પસાર",
              "ગોળાકાર કોલમ અને કમાન પર વળી શકે",
              "ખારાશ કે તિરાડ વગર લાંબુ આયુષ્ય",
              "માત્ર ~૪ kg/sq.m હલકું વજન",
            ]
          : lang === "hi"
            ? [
                "Class-A1 फायर-रिटार्डेंट व नमी-रोधी",
                "गोल स्तंभों और मेहराबों पर मोड़ने योग्य",
                "क्षार-रहित और क्रैक-प्रतिरोधी सतह",
                "लगभग ४ kg/sq.m हल्का वजन",
              ]
            : [
                "Class-A1 fire rated & breathable skin",
                "Bends cleanly around pillars & arches",
                "Efflorescence-free outdoor longevity",
                "~4 kg/sq.m ultra-low facade load",
              ],
    },
    "glass-bricks": {
      subtitle:
        lang === "gu"
          ? "હોલો ડેલાઇટિંગ બ્લોક્સ અને સોલિડ ક્રિસ્ટલ ગ્લાસ બ્રિક્સ · પાર્ટિશન અને ફસાડ"
          : lang === "hi"
            ? "होलो डेलाइटिंग ब्लॉक्स और सॉलिड क्रिस्टल ग्लास ब्रिक्स · पार्टीशन व फसाड सीरीज"
            : "Hollow Thermal/Acoustic Blocks & Solid Crystal Masonry · Partitions, Bars & Facades",
      summary:
        lang === "gu"
          ? "કુદરતી પ્રકાશ અને ગોપનીયતા આપતા હોલો આર્કિટેક્ચરલ ગ્લાસ બ્લોક્સ તેમજ લક્ઝરી બાર, લોબી અને બેકલિટ ફીચર વોલ માટે પ્રિસિઝન-કાસ્ટ સોલિડ ક્રિસ્ટલ ગ્લાસ બ્રિક્સ."
          : lang === "hi"
            ? "प्राकृतिक रोशनी और गोपनीयता प्रदान करने वाले होलो ग्लास ब्लॉक्स, साथ ही लग्जरी बार, लॉबी और बैकलिट फीचर वॉल के लिए उच्च स्पष्टता वाले सॉलिड क्रिस्टल ग्लास ब्रिक्स।"
            : "Precision-annealed hollow blocks for thermal and acoustic daylight partitions alongside optical-grade solid crystal bricks crafted for backlit bar counters, hotel lobbies, and bespoke feature walls.",
      highlights:
        lang === "gu"
          ? [
              "ઉચ્ચ પ્રકાશ પારદર્શિતા અને ગોપનીયતા",
              "ધ્વનિ અને ગરમી પ્રતિરોધક (હોલો)",
              "LED બેકલાઇટિંગ માટે સોલિડ ક્રિસ્ટલ",
              "ક્લિયર, ફ્રોસ્ટેડ અને ફ્લૂટેડ વિકલ્પો",
            ]
          : lang === "hi"
            ? [
                "उत्कृष्ट डेलाइट व प्राइवेसी ऑप्टिक्स",
                "ध्वनि और ताप अवरोधन (होलो सीरीज)",
                "LED बैकलिट बार के लिए सॉलिड क्रिस्टल",
                "क्लियर, फ्रॉस्टेड व फ्लूटेड फिनिश",
              ]
            : [
                "High daylight transmission & privacy optics",
                "Acoustic & thermal hollow block performance",
                "Optical solid crystal clarity for LED lighting",
                "Clear, frosted, fluted & tinted patterns",
              ],
    },
    installations: {
      subtitle:
        lang === "gu"
          ? "સંપૂર્ણ થયેલા આર્કિટેક્ચરલ પ્રોજેક્ટ્સ · ફ્લોરિંગ, કાઉન્ટરટોપ્સ, એગેટ, લેન્ડસ્કેપ અને PU પેનલ્સ"
          : lang === "hi"
            ? "पूर्ण वास्तुशिल्प प्रोजेक्ट्स · कस्टम फ्लोरिंग, काउंटरटॉप्स, एगेट स्लैब्स, लैंडस्केप और PU पैनेल्स"
            : "Live Executed Works · Custom Flooring, Table Tops, Agate Backlit Slabs, Landscape & PU Panels",
      summary:
        lang === "gu"
          ? "વિલા, હોટેલ, મંદિર અને કોર્પોરેટ સ્પેસમાં અમલમાં મુકાયેલા અમારા લાઇવ કાર્યો જુઓ—બુકમેચ્ડ ફ્લોરિંગ, ૪૫° મિટર્ડ કાઉન્ટરટોપ્સ, બેકલિટ એગેટ સ્લેબ્સ, પગથિયાંના પથ્થરો અને હલકી PU પેનલ્સ સહિત."
          : lang === "hi"
            ? "विला, होटल, मंदिर और कॉर्पोरेट स्पेस में किए गए हमारे लाइव प्रोजेक्ट्स देखें—बुकमैच्ड फ्लोरिंग, ४५° मिटर्ड काउंटरटॉप्स, बैकलिट एगेट स्लैब्स, लैंडस्केप स्टेपिंग स्टोन और हल्के PU पैनल्स सहित।"
            : "Explore executed villas, hotels, and sacred architecture alongside our custom divisions: dry-lay bookmatched stone flooring, 45° mitred kitchen/dining counters, backlit agate slabs, R11/R12 landscape pavers, and featherweight PU panels.",
      highlights:
        lang === "gu"
          ? [
              "બુકમેચ્ડ ફ્લોરિંગ અને ૪૫° કાઉન્ટરટોપ્સ",
              "બેકલિટ એગેટ અને સેમી-પ્રેશિયસ સ્લેબ્સ",
              "એન્ટી-સ્કિડ R11/R12 લેન્ડસ્કેપ સ્ટોન",
              "માત્ર ૩.૫ kg/sq.m PU પેનલ્સ",
            ]
          : lang === "hi"
            ? [
                "बुकमैच्ड फ्लोरिंग व ४५° काउंटरटॉप्स",
                "बैकलिट एगेट व सेमी-प्रेशियस स्लैब्स",
                "R11/R12 एंटी-स्किड लैंडस्केप पेवर्स",
                "३.५ kg/sq.m हल्के PU पैनेल्स",
              ]
            : [
                "Dry-lay bookmatched flooring & inlay",
                "45° mitred countertops & nanoseal protection",
                "Backlit agate slabs & R11/R12 garden pavers",
                "3.5 kg/sq.m rapid-mount PU rock panels",
              ],
    },
  };

  const currentOverview = TAB_OVERVIEW[currentTab];

  // Count label metadata per tab for the bottom status bar
  const tabMetadata = {
    cladding: {
      countLabel: lang === "gu" ? "પેટર્ન્સ" : lang === "hi" ? "पैटर्न्स" : "Patterns",
    },
    "stone-veneer": {
      countLabel: lang === "gu" ? "જાતો" : lang === "hi" ? "किस्में" : "Varieties",
    },
    "glass-bricks": {
      countLabel: lang === "gu" ? "ડિઝાઇન્સ" : lang === "hi" ? "डिज़ाइन्स" : "Designs",
    },
    "clay-veneers": {
      countLabel: lang === "gu" ? "ટેક્સચર્સ" : lang === "hi" ? "टेक्सचर्स" : "Textures",
    },
    pebbles: {
      countLabel: lang === "gu" ? "જાતો" : lang === "hi" ? "किस्में" : "Varieties",
    },
    stonecrete: {
      countLabel: lang === "gu" ? "ફિનિશ" : lang === "hi" ? "फ़िनिश" : "Finishes",
    },
    "stone-basins": {
      subtitle:
        lang === "gu"
          ? "હેન્ડ-કાર્વ્ડ નેચરલ માર્બલ વેસલ બેસિન, આર્કિટેક્ચરલ સ્લેબ સિંક અને મોનોલિથ પેડેસ્ટલ બેસિન"
          : lang === "hi"
            ? "हस्त-निर्मित नेचुरल मार्बल वेसल बेसिन, आर्किटेक्चरल स्लैब सिंक व मोनोलिथ पेडेस्टल बेसिन"
            : "Hand-Carved Natural Marble Vessel Basins, Architectural Slabs & Monolith Pedestal Sinks",
      summary:
        lang === "gu"
          ? "કુદરતી માર્બલ અને ટ્રેવર્ટાઇનમાંથી બનાવેલા ૫૦ અદભુત સ્ટોન બેસિન — લક્ઝરી બાથરૂમ, પાવડર રૂમ અને રિસોર્ટ્સ માટે."
          : lang === "hi"
            ? "प्राकृतिक मार्बल व ट्रैवर्टाइन से तराशे गए 50 विशिष्ट स्टोन बेसिन — लक्ज़री बाथरूम व होटल सुइट्स के लिए।"
            : "50 sculpted natural stone basins carved from solid marble, travertine, and basalt — vessel bowls, cantilevered slabs, and freestanding pedestals.",
      highlights:
        lang === "gu"
          ? [
              "૧૦૦% સોલિડ નેચરલ સ્ટોન",
              "૫૦ ક્યુરેટેડ ડિઝાઇન",
              "વૈવિધ્યસભર લક્ઝરી ફિનિશ",
              "સુરક્ષિત વુડન ક્રેટ પેકિંગ",
            ]
          : lang === "hi"
            ? [
                "100% सॉलिड नेचुरल स्टोन",
                "50 क्यूरेटेड डिज़ाइन",
                "लक्ज़री बाथरूम व स्पा हेतु",
                "सुरक्षित वुडन क्रेट पैकिंग",
              ]
            : [
                "100% Solid Natural Stone",
                "50 Curated Designs",
                "Vessel, Slab & Pedestal Styles",
                "Export-Grade Crate Packaging",
              ],
    },
    "pu-panels": {
      subtitle:
        lang === "gu"
          ? "હલકા, વોટરપ્રૂફ અને ફાયર-રિટાર્ડન્ટ હાઇ-ડેન્સિટી PU સ્ટોન વોલ પેનલ્સ"
          : lang === "hi"
            ? "हल्के, वाटरप्रूफ और अग्निरोधी हाई-डेंसिटी PU स्टोन वॉल पैनल्स"
            : "Lightweight, Waterproof & Fire-Retardant High-Density Polyurethane (PU) Stone Wall Panels",
      summary:
        lang === "gu"
          ? "ઇન્ટિરિયર અને એક્સટીરિયર ફીચર વોલ્સ માટે ૨૮ અદભુત PU સ્ટોન અને મલ્ટીકલર પેનલ ડિઝાઇન્સ — સરળ અને ઝડપી ઇન્સ્ટોલેશન."
          : lang === "hi"
            ? "इंटीरियर और एक्सटीरियर फीचर वॉल्स के लिए 28 आकर्षक PU स्टोन और मल्टीकलर पैनल डिज़ाइन — आसान और तेज़ इंस्टॉलेशन।"
            : "28 architectural PU stone & multicolour wall panel designs engineered for fast, adhesive-based interior and exterior feature wall installations.",
      highlights:
        lang === "gu"
          ? [
              "હલકું અને સરળ ઇન્સ્ટોલેશન",
              "વોટરપ્રૂફ અને ઉધઈ-પ્રતિરોધક",
              "અગ્નિરોધક અને થર્મલ ઇન્સ્યુલેશન",
            ]
          : lang === "hi"
            ? ["हल्का और आसान इंस्टॉलेशन", "वाटरप्रूफ और दीमक-रोधी", "अग्निरोधी और थर्मल इंसुलेशन"]
            : [
                "Lightweight & Fast Adhesive Install",
                "Waterproof, Termite-Proof & Fire-Retardant",
                "20mm to 100mm 3D Relief Profiles",
              ],
    },
    "stone-murals": {
      subtitle:
        lang === "gu"
          ? "હેન્ડ-કાર્વ્ડ ૩D નેચરલ સ્ટોન રिलीફ મ્યુરલ્સ, આધ્યાત્મિક, બોટનિકલ અને કન્ટેમ્પરરી વોલ આર્ટ"
          : lang === "hi"
            ? "हस्त-निर्मित 3D नेचुरल स्टोन रिलीफ म्यूरल्स, आध्यात्मिक, बॉटनिकल और समकालीन वॉल आर्ट"
            : "Hand-Carved 3D Natural Stone Relief Murals — Spiritual, Botanical, Wildlife & Architectural Wall Art",
      summary:
        lang === "gu"
          ? "કુદરતી સેન્ડસ્ટોન અને માર્બલમાંથી બનાવેલા ૧૧૫ અદભુત ૩D સ્ટોન મ્યુરલ્સ — ફીચર વોલ, પૂજા રૂમ અને લક્ઝરી લોબી માટે."
          : lang === "hi"
            ? "प्राकृतिक सैंडस्टोन व मार्बल से तराशे गए 115 विशिष्ट 3D स्टोन म्यूरल्स — फीचर वॉल, पूजा कक्ष व लॉबी के लिए।"
            : "115 sculpted 3D natural stone relief murals carved in sandstone, limestone, and basalt for feature walls, foyers, and sanctuaries.",
      highlights:
        lang === "gu"
          ? [
              "૩D ડીપ રिलीફ કાર્વિંગ",
              "૧૧૫ ક્યુરેટેડ ડિઝાઇન",
              "કસ્ટમ સાઈઝ ઉપલબ્ધ",
              "સુરક્ષિત વુડન ક્રેટ પેકિંગ",
            ]
          : lang === "hi"
            ? [
                "3D डीप रिलीफ कार्विंग",
                "115 क्यूरेटेड डिज़ाइन",
                "कस्टम साइज़ उपलब्ध",
                "सुरक्षित वुडन क्रेट पैकिंग",
              ]
            : [
                "3D Deep Relief Carving",
                "115 Curated Designs",
                "Custom Architectural Sizing",
                "Export-Grade Wooden Crating",
              ],
    },
    sculptures: {
      countLabel: lang === "gu" ? "કલાકૃતિઓ" : lang === "hi" ? "कलाकृतियां" : "Creations",
    },
    installations: {
      countLabel: lang === "gu" ? "પ્રોજેક્ટ્સ" : lang === "hi" ? "प्रोजेक्ट्स" : "Projects",
    },
  }[currentTab];

  return (
    <div
      id="catalog-tabs"
      className={cn(
        "rounded-3xl border border-border/80 bg-card/80 backdrop-blur-xs p-4 sm:p-6 shadow-md space-y-4 scroll-mt-20",
        className,
      )}
    >
      {/* 1. MASTER PRODUCT DIVISION TABS STRIP (DIRECTLY IN THE CARD DISPLAY) */}
      <div
        ref={tabStripRef}
        className="flex items-center gap-1.5 p-1 rounded-2xl bg-muted/80 border border-border/60 overflow-x-auto scrollbar-none touch-pan-x [-webkit-overflow-scrolling:touch] uppercase tracking-[0.02em]"
      >
        <button
          type="button"
          onClick={() => handleTabChange("cladding")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "cladding"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "કુદરતી પાષાણ ક્લેડિંગ (૨૭૫)"
              : lang === "hi"
                ? "प्राकृतिक पाषाण क्लैडिंग (२७५)"
                : "NATURAL STONE CLADDING (275)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("stone-murals")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "stone-murals"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "સ્ટોન મ્યુરલ્સ (૧૧૫)"
              : lang === "hi"
                ? "स्टोन म्यूरल्स (११५)"
                : "STONE MURALS (115)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("pu-panels")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "pu-panels"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu" ? "PU પેનલ્સ (૨૮)" : lang === "hi" ? "PU पैनल्स (२८)" : "PU PANELS (28)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("sculptures")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "sculptures"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "પથ્થરની મૂર્તિઓ અને કલાકૃતિઓ (૯૯)"
              : lang === "hi"
                ? "पाषाण मूर्तियां एवं कलाकृतियां (९९)"
                : "STONE SCULPTURES & ARTICLES (99)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("stone-veneer")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "stone-veneer"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "અત્યંત પાતળી સ્ટોન વિનિયર (૯૮)"
              : lang === "hi"
                ? "अत्यंत पतली स्टोन विनियर (९८)"
                : "STONE VENEER (98)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("pebbles")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "pebbles"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "પાષાણ કાંકરા (૭૫)"
              : lang === "hi"
                ? "पाषाण कंकड़ (पेबल्स) (७५)"
                : "STONE PEBBLES (75)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("stonecrete")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "stonecrete"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "સ્ટોનક્રીટ (૩૨)"
              : lang === "hi"
                ? "स्टोनक्रीट (३२)"
                : "STONECRETE (32)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("stone-basins")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "stone-basins"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "સ્ટોન બેસિન (૫૦)"
              : lang === "hi"
                ? "स्टोन बेसिन (५०)"
                : "STONE BASINS (50)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("clay-veneers")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "clay-veneers"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "અત્યંત પાતળી લચીલી ક્લે વિનિયર્સ (૪૦)"
              : lang === "hi"
                ? "अत्यंत पतली लचीली क्ले विनियर्स (४०)"
                : "CLAY VENEERS (40)"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("glass-bricks")}
          className={cn(
            "shrink-0 flex items-center px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all whitespace-nowrap cursor-pointer",
            currentTab === "glass-bricks"
              ? "bg-[#015474] text-white shadow-xs"
              : "text-[#015474]/75 dark:text-[#67e8f9]/75 hover:text-[#015474] dark:hover:text-[#67e8f9]",
          )}
        >
          <span>
            {lang === "gu"
              ? "કાચની ઈંટો (૬૭)"
              : lang === "hi"
                ? "कांच की ईंटें (६७)"
                : "GLASS BRICKS (67)"}
          </span>
        </button>

        <button
          ref={worksTabRef}
          type="button"
          onClick={() => handleTabChange("installations")}
          className={cn(
            "shrink-0 relative flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all duration-300 whitespace-nowrap cursor-pointer border overflow-hidden",
            "animate-works-glow",
            currentTab === "installations"
              ? "bg-gradient-to-r from-[#006788] via-[#015474] to-[#006788] text-white border-[#006788] shadow-[0_0_20px_rgba(1,84,116,0.35)]"
              : "bg-gradient-to-r from-[#006788]/15 via-[#015474]/20 to-[#006788]/15 border-[#006788]/40 text-[#015474] dark:text-[#67e8f9] hover:text-[#004863] dark:hover:text-white",
          )}
        >
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#006788] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#006788]" />
          </span>
          <span className="tracking-wide">
            {lang === "gu"
              ? "અમારા કેટલાક કાર્યો"
              : lang === "hi"
                ? "हमारे कुछ कार्य"
                : "FEW OF OUR WORKS"}
          </span>
        </button>
      </div>

      {/* 1a. COMPACT TAB-WISE ARCHITECTURAL OVERVIEW STRIP */}
      <div className="rounded-2xl border border-[#006788]/20 bg-[#f4f9fb]/80 dark:bg-[#011923]/60 px-3.5 py-2.5 sm:px-4 sm:py-3 space-y-1.5">
        <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-[#015474] dark:text-[#67e8f9]">
          {currentOverview.subtitle}
        </p>
        <p className="text-xs sm:text-[13px] text-muted-foreground leading-relaxed">
          {currentOverview.summary}
        </p>
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {currentOverview.highlights.map((chip) => (
            <span
              key={chip}
              className="inline-flex items-center gap-1 rounded-full border border-[#006788]/20 bg-background/80 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-semibold text-foreground/85"
            >
              <Check className="h-3 w-3 text-[#006788] dark:text-[#38bdf8] shrink-0" />
              <span>{chip}</span>
            </span>
          ))}
        </div>
      </div>

      {/* 1b. LIVE INSTAGRAM FEED OVER "FEW OF OUR WORKS" (WHEN INSTALLATIONS ACTIVE) */}
      {currentTab === "installations" && (
        <div
          id="our-works"
          className="scroll-mt-20 sm:scroll-mt-24 pt-1 pb-3 animate-in fade-in duration-300"
        >
          <Suspense
            fallback={
              <div className="h-64 w-full rounded-2xl bg-muted/20 animate-pulse flex items-center justify-center text-xs text-muted-foreground">
                Loading Executed Architectural Works...
              </div>
            }
          >
            <StoneGalleryFeed onSelectProduct={onSelectProduct} />
          </Suspense>
        </div>
      )}

      {/* 2. SQUEEZED PRODUCT GRID VIEWPORT WITH SMOOTH IN-BOX SCROLLING */}
      {currentTab !== "installations" &&
        (!activeRawRows ? (
          <div className="h-[480px] sm:h-[540px] w-full rounded-2xl border border-border/80 bg-muted/20 animate-pulse flex items-center justify-center text-sm font-medium text-muted-foreground">
            Loading {tabMetadata.countLabel}...
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl border border-dashed border-border bg-card/40">
            <Layers className="h-10 w-10 text-muted-foreground/60 mb-3" />
            <p className="text-sm font-semibold text-foreground">No matching products found</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* 2-Row 8-Product Catalog Box with Smooth In-Box Scroll */}
            <div
              ref={scrollContainerRef}
              onScroll={cancelZoom}
              aria-label="Architectural Products 8-Item Frame"
              className={cn(
                "relative w-full rounded-2xl border border-border/80 bg-card/40 p-2 sm:p-3",
                "h-[480px] sm:h-[540px] md:h-[600px] lg:h-[700px] xl:h-[780px]",
                "overflow-y-auto overscroll-y-auto transform-gpu",
                "[scrollbar-width:thin] scrollbar-thumb-muted-foreground/30 hover:scrollbar-thumb-muted-foreground/60",
                "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-muted/30 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-muted-foreground/30 hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/50",
              )}
              style={{ overscrollBehaviorY: "auto" }}
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-4 lg:grid-cols-4 gap-2.5 sm:gap-3.5 pb-4">
                {displayedItems.map((item) => (
                  <div
                    key={item.code}
                    onClick={() => {
                      cancelZoom();
                      setLightboxItem(item);
                    }}
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-border/70 bg-card hover:border-amber-500/60 transition-colors duration-150 cursor-pointer"
                  >
                    {/* Architectural Product Image Frame — Matching PDF photo-box presentation */}
                    <div
                      {...getImageHoverProps({
                        src: item.image,
                        alt: item.name,
                        title: item.name,
                        subtitle: item.details,
                        code: item.code,
                      })}
                      className="group/img relative aspect-square w-full overflow-hidden rounded-lg bg-[#f8fafc] dark:bg-stone-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-center p-2"
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        width={300}
                        height={300}
                        loading="eager"
                        decoding="async"
                        className={cn(
                          "select-none pointer-events-none transition-transform duration-[2000ms] ease-out group-hover/img:scale-125",
                          currentTab === "stone-veneer"
                            ? "w-full h-full object-cover"
                            : "max-h-[92%] max-w-[92%] w-auto h-auto object-contain",
                        )}
                      />

                      {/* Quick Share */}
                      <button
                        type="button"
                        onClick={(e) => handleShare(item, e)}
                        className="absolute top-2 right-2 rounded-full bg-slate-950/80 p-1 text-slate-300 hover:text-white transition-opacity z-10 cursor-pointer opacity-70 group-hover:opacity-100"
                        title="Share"
                      >
                        <Share2 className="h-3 w-3" />
                      </button>
                    </div>

                    {/* Squeezed Product Info */}
                    <div className="p-2 sm:p-2.5 flex flex-col flex-1 justify-between gap-1.5">
                      <div>
                        <h3 className="text-xs sm:text-sm font-bold text-foreground group-hover:text-amber-500 transition-colors line-clamp-1">
                          {item.name}
                        </h3>
                        <p className="text-[10px] sm:text-[11px] text-amber-600 dark:text-amber-400 font-medium line-clamp-1">
                          {item.details}
                        </p>
                        {currentTab !== "cladding" && currentTab !== "sculptures" && item.sizes ? (
                          <p className="mt-0.5 text-[10px] text-muted-foreground line-clamp-1">
                            <span className="font-semibold">
                              {lang === "gu" ? "માપ:" : lang === "hi" ? "साइज़:" : "Size:"}
                            </span>{" "}
                            {item.sizes}
                          </p>
                        ) : null}
                      </div>

                      <div className="pt-1.5 border-t border-border/40 flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold text-muted-foreground">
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
                          onClick={(e) => handleSelectProductClick(item, e)}
                          className="h-6 text-[10px] px-2 border-amber-500/40 hover:bg-amber-500 hover:text-slate-950 cursor-pointer font-semibold shrink-0"
                        >
                          {lang === "gu"
                            ? "અંદાજ મેળવો"
                            : lang === "hi"
                              ? "अनुमान प्राप्त करें"
                              : "Estimate"}
                          <ArrowRight className="h-2.5 w-2.5 ml-1" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div
                ref={sentinelRef}
                className="h-6 w-full pointer-events-none"
                aria-hidden="true"
              />
            </div>

            {/* Crisp Action & Navigation Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-3 py-2 rounded-xl border border-border/60 bg-muted/20 text-xs">
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {lang === "gu"
                    ? `${toIndicDigits(String(filteredItems.length), lang)} ${tabMetadata.countLabel} દર્શાવી રહ્યાં છીએ`
                    : lang === "hi"
                      ? `${toIndicDigits(String(filteredItems.length), lang)} ${tabMetadata.countLabel} प्रदर्शित`
                      : `Showing ${filteredItems.length} ${tabMetadata.countLabel}`}
                </span>
                <span className="hidden md:inline text-[11px]">·</span>
                <span className="hidden md:inline text-[11px]">
                  {lang === "gu"
                    ? "૨ હરોળનું ફ્રેમ (૮ દૃશ્યમાન) · બધા જોવા માટે સ્ક્રોલ કરો"
                    : lang === "hi"
                      ? "२ पंक्तियों का फ्रेम (८ दृश्यमान) · सभी देखने के लिए स्क्रॉल करें"
                      : "2-Row Frame (8 visible) · Scroll box to explore all"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={scrollToContainerTop}
                  className="h-7 px-2.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Scroll to Top of Catalog"
                >
                  <ChevronUp className="h-3.5 w-3.5 mr-1" />
                  {lang === "gu" ? "ટોચ પર જાઓ" : lang === "hi" ? "शीर्ष पर जाएं" : "Top"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const footer = document.querySelector("footer");
                    if (footer) {
                      footer.scrollIntoView({ behavior: "smooth" });
                    }
                  }}
                  className="h-7 px-2.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Scroll past catalog to Footer"
                >
                  <ChevronDown className="h-3.5 w-3.5 mr-1" />
                  {lang === "gu" ? "પેજ ફૂટર" : lang === "hi" ? "पेज फ़ुटर" : "Page Footer"}
                </Button>
              </div>
            </div>
          </div>
        ))}

      {/* ARCHITECTURAL LIGHTBOX MODAL */}
      <Dialog
        open={Boolean(lightboxItem)}
        onOpenChange={(open) => {
          if (!open) setLightboxItem(null);
        }}
      >
        <DialogContent className="max-w-[94vw] sm:max-w-[92vw] lg:max-w-6xl w-full p-0 overflow-hidden bg-card border-border/80 sm:rounded-2xl">
          {lightboxItem && (
            <div className="flex flex-col md:flex-row">
              <div className="relative aspect-square md:w-3/5 w-full min-h-[360px] md:min-h-[600px] bg-[#f8fafc] dark:bg-slate-950 flex items-center justify-center p-4 overflow-hidden border-b md:border-b-0 md:border-r border-border/60">
                <img
                  src={lightboxItem.image}
                  alt={lightboxItem.name}
                  className="max-h-[94%] max-w-[94%] w-auto h-auto object-contain drop-shadow-md transition-transform duration-[2000ms] ease-out hover:scale-125"
                />
              </div>

              <div className="p-5 md:p-6 md:w-2/5 flex flex-col justify-between space-y-4 overflow-y-auto max-h-[88vh]">
                <div>
                  <DialogHeader className="p-0 text-left">
                    <DialogTitle className="text-xl font-bold text-foreground">
                      {currentTab === "cladding" ? lightboxItem.code : lightboxItem.name}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                      {lightboxItem.details}
                    </DialogDescription>
                  </DialogHeader>

                  <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
                    {lightboxItem.desc}
                  </p>

                  {lightboxItem.specs && (
                    <div className="mt-4 space-y-1.5 border-t border-border/40 pt-3 text-xs">
                      {lightboxItem.specs.map((sp: CatalogItemSpec, i: number) => (
                        <div
                          key={i}
                          className="flex justify-between py-1 border-b border-border/20"
                        >
                          <span className="text-muted-foreground">
                            {localizeCatalogTerm(sp.label, lang)}:
                          </span>
                          <span className="font-semibold text-foreground text-right">{sp.val}</span>
                        </div>
                      ))}
                    </div>
                  )}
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
                          ? "પ્રોજેક્ટ વિનંતી પર ઉપલબ્ધ"
                          : lang === "hi"
                            ? "प्रोजेक्ट अनुरोध पर उपलब्ध"
                            : "Price on Project Request"}
                      </span>
                    </div>
                    <span className="rounded-full bg-[#e0f1f5] text-[#015474] dark:bg-[#015474]/40 dark:text-[#67e8f9] border border-[#c9d1d4] dark:border-[#00597b] px-2.5 py-1 text-[10px] font-bold">
                      {lang === "gu"
                        ? "મોકલવા માટે તૈયાર"
                        : lang === "hi"
                          ? "भेजने के लिए तैयार"
                          : "Ready to Ship"}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      onClick={() => handleSelectProductClick(lightboxItem)}
                      className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs h-10 cursor-pointer shadow-md"
                    >
                      {lang === "gu"
                        ? "આ ઉત્પાદન માટે અંદાજ મેળવો"
                        : lang === "hi"
                          ? "इस उत्पाद के लिए कोटेशन अनुरोध करें"
                          : "Request Estimation for this Product"}
                      <ArrowRight className="h-4 w-4 ml-1.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={(e) => handleShare(lightboxItem, e)}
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
