/**
 * i18n initialisation for Stone Tech OS.
 *
 * - Default language: English (bundled synchronously, zero extra network wait)
 * - Indic languages ("hi", "gu") + heavy auto-translation lexicon load lazily on demand
 * - Persistence: localStorage key "stos-lang"
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import en from "./locales/en.json";
import { indicAutoTranslate, loadIndicEngine } from "./auto-translator";

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English", nativeLabel: "English", short: "EN" },
  { code: "hi", label: "Hindi", nativeLabel: "हिंदी", short: "हिं" },
  { code: "gu", label: "Gujarati", nativeLabel: "ગુજરાતી", short: "ગુ" },
] as const;

export type LangCode = (typeof SUPPORTED_LANGUAGES)[number]["code"];

const loadedLangs = new Set<string>(["en"]);
let indicFontsInjected = false;

function injectIndicFonts(): void {
  if (indicFontsInjected || typeof document === "undefined") return;
  indicFontsInjected = true;
  try {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Gujarati:wght@400;500;600;700&display=swap";
    document.head.appendChild(link);
  } catch {
    /* ignore */
  }
}

export async function ensureLanguageResources(code: string): Promise<void> {
  const short = code?.substring(0, 2) || "en";
  if (short !== "hi" && short !== "gu") return;

  injectIndicFonts();
  if (loadedLangs.has(short)) {
    await loadIndicEngine();
    return;
  }

  const [bundle] = await Promise.all([
    short === "hi" ? import("./locales/hi.json") : import("./locales/gu.json"),
    loadIndicEngine(),
  ]);
  i18n.addResourceBundle(short, "translation", bundle.default, true, true);
  loadedLangs.add(short);
}

export async function changeAppLanguage(code: string): Promise<void> {
  await ensureLanguageResources(code);
  await i18n.changeLanguage(code);
  try {
    localStorage.setItem("stos-lang", code);
    document.documentElement.lang = code;
  } catch {
    /* ignore */
  }
}

void i18n
  .use(LanguageDetector)
  .use(indicAutoTranslate)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
    },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "stos-lang",
      caches: ["localStorage"],
    },
    fallbackLng: "en",
    supportedLngs: ["en", "hi", "gu"],
    postProcess: ["indicAutoTranslate"],
    interpolation: {
      escapeValue: false,
    },
  });

// If user already persisted Hindi/Gujarati from a prior session, hydrate it lazily in background
if (typeof window !== "undefined") {
  const initialShort = i18n.language?.substring(0, 2);
  if (initialShort === "hi" || initialShort === "gu") {
    void ensureLanguageResources(initialShort).then(() => i18n.changeLanguage(initialShort));
  }
}

export default i18n;
