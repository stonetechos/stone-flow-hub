/**
 * Stone Tech OS — Lightweight Auto-Localization Façade.
 *
 * Keeps English runtime overhead near zero (~1.5 KB) by lazily loading
 * `indic-engine.ts` (98+ KB of Hindi & Gujarati dictionaries + transliteration)
 * only when Hindi ('hi') or Gujarati ('gu') is active or requested.
 */
import React from "react";
import type { PostProcessorModule } from "i18next";

export interface IndicEngineModule {
  autoTranslate: (text: string, targetLang?: string) => string;
  reverseTranslateToEnglish: (text: string) => string;
}

let cachedEngine: IndicEngineModule | null = null;
let enginePromise: Promise<IndicEngineModule> | null = null;

export function getActiveLanguage(): string {
  if (typeof window !== "undefined") {
    const docLang = document.documentElement.lang;
    if (docLang && (docLang.startsWith("hi") || docLang.startsWith("gu"))) {
      return docLang;
    }
    const local = localStorage.getItem("stos-lang");
    if (local && (local.startsWith("hi") || local.startsWith("gu"))) {
      return local;
    }
    return local || docLang || "en";
  }
  return "en";
}

export async function loadIndicEngine(): Promise<IndicEngineModule> {
  if (cachedEngine) return cachedEngine;
  if (!enginePromise) {
    enginePromise = import("./indic-engine").then((mod) => {
      cachedEngine = {
        autoTranslate: mod.autoTranslate,
        reverseTranslateToEnglish: mod.reverseTranslateToEnglish,
      };
      return cachedEngine;
    });
  }
  return enginePromise;
}

/**
 * Translates a single text string into Hindi or Gujarati.
 * Synchronously returns English untouched when active language is English.
 */
export function autoTranslate(text: string, targetLang?: string): string {
  if (!text) return text;
  const lang = targetLang || getActiveLanguage();
  if (lang.startsWith("en")) return text;
  const isHi = lang.startsWith("hi");
  const isGu = lang.startsWith("gu");
  if (!isHi && !isGu) return text;

  if (cachedEngine) {
    return cachedEngine.autoTranslate(text, lang);
  }
  void loadIndicEngine();
  return text;
}

export const indicAutoTranslate: PostProcessorModule = {
  type: "postProcessor",
  name: "indicAutoTranslate",
  process(value: string, _key: string, _options: unknown, translator: { language?: string }) {
    if (!value) return value;
    const lang = translator?.language || getActiveLanguage();
    if (lang.startsWith("en")) return value;
    return autoTranslate(value, lang);
  },
};

export function translateNode(node: React.ReactNode, lang?: string): React.ReactNode {
  if (node == null || typeof node === "boolean") return node;
  const active = lang || getActiveLanguage();
  if (active.startsWith("en")) return node;

  if (typeof node === "string" || typeof node === "number") {
    return autoTranslate(String(node), active);
  }

  if (Array.isArray(node)) {
    return React.Children.map(node, (child) => translateNode(child, active));
  }

  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode; [key: string]: unknown };
    if (!props || !props.children) return node;

    return React.cloneElement(
      node as React.ReactElement<{ children?: React.ReactNode }>,
      undefined,
      React.Children.map(props.children, (child) => translateNode(child, active)),
    );
  }

  return node;
}

export function reverseTranslateToEnglish(text: string): string {
  if (!text) return text;
  if (!/[\u0900-\u097F\u0A80-\u0AFF]/.test(text)) {
    return text;
  }
  if (cachedEngine) {
    return cachedEngine.reverseTranslateToEnglish(text);
  }
  void loadIndicEngine();
  return text;
}
