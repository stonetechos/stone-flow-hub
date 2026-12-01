/**
 * Stone Tech OS — Universal Indic DOM Auto-Translator
 *
 * Automatically translates all DOM text nodes, input placeholders, aria-labels,
 * and titles whenever the app language is 'hi' (Hindi) or 'gu' (Gujarati).
 *
 * Guarantees that:
 * 1. Radix UI portals, dialogs, dropdowns, and tooltips are automatically translated.
 * 2. Inputs and Textareas have their English placeholders translated.
 * 3. Any future feature or screen written in English is translated at runtime by the software itself.
 * 4. Switching back to English restores the exact original English strings losslessly.
 */

import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  autoTranslate,
  getActiveLanguage,
  loadIndicEngine,
  reverseTranslateToEnglish,
} from "./auto-translator";

function isPureOriginalEnglish(str: string | null | undefined): boolean {
  if (!str) return false;
  // Has Latin letters OR ASCII date pattern, and must NOT contain any Devanagari (Hindi) or Gujarati characters
  const hasEnglishOrAsciiDate =
    /[a-zA-Z]/.test(str) ||
    /^\s*\d{4}[-/]\d{1,2}[-/]\d{1,2}\s*$/.test(str) ||
    /^\s*\d{1,2}[-/]\d{1,2}[-/]\d{4}\s*$/.test(str);
  return hasEnglishOrAsciiDate && !/[\u0900-\u097F\u0A80-\u0AFF]/.test(str);
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (
    tag === "SCRIPT" ||
    tag === "STYLE" ||
    tag === "NOSCRIPT" ||
    tag === "CODE" ||
    tag === "PRE"
  ) {
    return true;
  }
  if (el.closest('[data-no-translate], [translate="no"], .notranslate, pre, code')) {
    return true;
  }
  return false;
}

function revertDocumentToEnglish() {
  if (typeof document === "undefined") return;

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let textNode: Text | null = walker.nextNode() as Text | null;
  while (textNode) {
    const orig = (textNode as unknown as { __origStosEnglish?: string }).__origStosEnglish;
    const currentVal = textNode.nodeValue || "";
    const hasIndic = /[\u0900-\u097F\u0A80-\u0AFF]/.test(currentVal);

    if (orig && isPureOriginalEnglish(orig)) {
      textNode.nodeValue = orig;
      delete (textNode as unknown as { __origStosEnglish?: string }).__origStosEnglish;
    } else if (hasIndic) {
      const reversed = reverseTranslateToEnglish(currentVal);
      if (reversed && reversed !== currentVal) {
        textNode.nodeValue = reversed;
      }
      delete (textNode as unknown as { __origStosEnglish?: string }).__origStosEnglish;
    }
    textNode = walker.nextNode() as Text | null;
  }

  const inputs = document.querySelectorAll("input[data-orig-stos-ph], textarea[data-orig-stos-ph]");
  inputs.forEach((el) => {
    const input = el as HTMLInputElement | HTMLTextAreaElement;
    if (input.dataset.origStosPh && isPureOriginalEnglish(input.dataset.origStosPh)) {
      input.placeholder = input.dataset.origStosPh;
      delete input.dataset.origStosPh;
    } else if (input.placeholder && /[\u0900-\u097F\u0A80-\u0AFF]/.test(input.placeholder)) {
      input.placeholder = reverseTranslateToEnglish(input.placeholder);
      delete input.dataset.origStosPh;
    }
  });

  const titled = document.querySelectorAll("[data-orig-stos-title]");
  titled.forEach((el) => {
    const htmlEl = el as HTMLElement;
    if (htmlEl.dataset.origStosTitle && isPureOriginalEnglish(htmlEl.dataset.origStosTitle)) {
      htmlEl.setAttribute("title", htmlEl.dataset.origStosTitle);
      delete htmlEl.dataset.origStosTitle;
    } else {
      const cur = htmlEl.getAttribute("title");
      if (cur && /[\u0900-\u097F\u0A80-\u0AFF]/.test(cur)) {
        htmlEl.setAttribute("title", reverseTranslateToEnglish(cur));
      }
      delete htmlEl.dataset.origStosTitle;
    }
  });

  const ariaLabeled = document.querySelectorAll("[data-orig-stos-aria]");
  ariaLabeled.forEach((el) => {
    const htmlEl = el as HTMLElement;
    if (htmlEl.dataset.origStosAria && isPureOriginalEnglish(htmlEl.dataset.origStosAria)) {
      htmlEl.setAttribute("aria-label", htmlEl.dataset.origStosAria);
      delete htmlEl.dataset.origStosAria;
    } else {
      const cur = htmlEl.getAttribute("aria-label");
      if (cur && /[\u0900-\u097F\u0A80-\u0AFF]/.test(cur)) {
        htmlEl.setAttribute("aria-label", reverseTranslateToEnglish(cur));
      }
      delete htmlEl.dataset.origStosAria;
    }
  });
}

export function useIndicDomAutoTranslator() {
  const { i18n } = useTranslation();
  const lang = i18n.language || getActiveLanguage();
  const hasTranslatedRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    if (lang === "en" || lang.startsWith("en")) {
      if (hasTranslatedRef.current) {
        hasTranslatedRef.current = false;
        revertDocumentToEnglish();
      }
      return;
    }

    let cancelled = false;
    let isTranslating = false;
    let scheduledFrame: number | null = null;
    let observer: MutationObserver | null = null;
    const pendingNodes = new Set<Node>();

    const processTextNode = (textNode: Text) => {
      const customNode = textNode as unknown as { __origStosEnglish?: string };
      const currentVal = textNode.nodeValue || "";
      if (isPureOriginalEnglish(currentVal)) {
        customNode.__origStosEnglish = currentVal;
      }
      const sourceText = customNode.__origStosEnglish || currentVal;
      const hasLetters = /[a-zA-Z]/.test(sourceText);
      const isDatePattern =
        /^\s*\d{4}[-/]\d{1,2}[-/]\d{1,2}\s*$/.test(sourceText) ||
        /^\s*\d{1,2}[-/]\d{1,2}[-/]\d{4}\s*$/.test(sourceText);

      if (!sourceText || (!hasLetters && !isDatePattern)) return;
      if (shouldSkipElement(textNode.parentElement)) return;

      const translated = autoTranslate(sourceText, lang);
      if (translated && translated !== currentVal) {
        if (isPureOriginalEnglish(sourceText)) {
          customNode.__origStosEnglish = sourceText;
        }
        isTranslating = true;
        try {
          textNode.nodeValue = translated;
        } finally {
          isTranslating = false;
        }
      }
    };

    const processElementAttributes = (el: Element) => {
      if (shouldSkipElement(el)) return;

      // 1. Placeholder on input/textarea
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        const currentPh = el.getAttribute("placeholder");
        if (currentPh && isPureOriginalEnglish(currentPh)) {
          el.dataset.origStosPh = currentPh;
        }
        const sourcePh = el.dataset.origStosPh || currentPh;
        if (sourcePh && /[a-zA-Z]/.test(sourcePh)) {
          const translatedPh = autoTranslate(sourcePh, lang);
          if (translatedPh && translatedPh !== el.placeholder) {
            el.placeholder = translatedPh;
          }
        }
      }

      // 2. Title attribute
      const htmlEl = el as HTMLElement;
      const currentTitle = el.getAttribute("title");
      if (currentTitle && isPureOriginalEnglish(currentTitle) && htmlEl.dataset) {
        htmlEl.dataset.origStosTitle = currentTitle;
      }
      const sourceTitle = htmlEl.dataset?.origStosTitle || currentTitle;
      if (sourceTitle && /[a-zA-Z]/.test(sourceTitle)) {
        const translatedTitle = autoTranslate(sourceTitle, lang);
        if (translatedTitle && translatedTitle !== el.getAttribute("title")) {
          el.setAttribute("title", translatedTitle);
        }
      }

      // 3. Aria-label attribute
      const currentAria = el.getAttribute("aria-label");
      if (currentAria && isPureOriginalEnglish(currentAria) && htmlEl.dataset) {
        htmlEl.dataset.origStosAria = currentAria;
      }
      const sourceAria = htmlEl.dataset?.origStosAria || currentAria;
      if (sourceAria && /[a-zA-Z]/.test(sourceAria)) {
        const translatedAria = autoTranslate(sourceAria, lang);
        if (translatedAria && translatedAria !== el.getAttribute("aria-label")) {
          el.setAttribute("aria-label", translatedAria);
        }
      }
    };

    const walkAndTranslate = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) {
        processTextNode(root as Text);
        return;
      }
      if (root.nodeType === Node.ELEMENT_NODE) {
        processElementAttributes(root as Element);
      }
      const children = root.childNodes;
      for (let i = 0; i < children.length; i++) {
        walkAndTranslate(children[i]);
      }
    };

    const flushQueue = () => {
      scheduledFrame = null;
      if (pendingNodes.size === 0) return;
      const nodes = Array.from(pendingNodes);
      pendingNodes.clear();
      for (const node of nodes) {
        if (node.isConnected) {
          walkAndTranslate(node);
        }
      }
    };

    void loadIndicEngine().then(() => {
      if (cancelled) return;
      hasTranslatedRef.current = true;
      walkAndTranslate(document.body);

      observer = new MutationObserver((mutations) => {
        if (isTranslating) return;
        for (const m of mutations) {
          if (m.type === "characterData" && m.target.nodeType === Node.TEXT_NODE) {
            pendingNodes.add(m.target);
          } else if (m.type === "childList") {
            for (let i = 0; i < m.addedNodes.length; i++) {
              pendingNodes.add(m.addedNodes[i]);
            }
          } else if (m.type === "attributes" && m.target.nodeType === Node.ELEMENT_NODE) {
            pendingNodes.add(m.target);
          }
        }

        if (pendingNodes.size > 0 && scheduledFrame === null) {
          scheduledFrame = requestAnimationFrame(flushQueue);
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["placeholder", "title", "aria-label"],
      });
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (scheduledFrame !== null) {
        cancelAnimationFrame(scheduledFrame);
      }
    };
  }, [lang]);
}

export function IndicDomAutoTranslator() {
  useIndicDomAutoTranslator();
  return null;
}
