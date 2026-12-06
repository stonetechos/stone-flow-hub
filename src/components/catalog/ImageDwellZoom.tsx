/**
 * ImageDwellZoom.tsx
 *
 * Shared 2-second stationary-pointer hover zoom preview that renders the complete,
 * uncropped (`object-contain`) image in a pointer-transparent portal overlay
 * without altering scroll containers or click-to-lightbox zoom mechanics.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface DwellZoomItem {
  src: string;
  alt: string;
  title?: string;
  subtitle?: string;
  code?: string;
}

const DEFAULT_DWELL_MS = 2000;
const MOVE_RESET_THRESHOLD_PX = 12;

export function useDwellHoverZoom(delayMs = DEFAULT_DWELL_MS) {
  const [activeItem, setActiveItem] = useState<DwellZoomItem | null>(null);
  const timerRef = useRef<number | null>(null);
  const anchorPosRef = useRef<{ x: number; y: number } | null>(null);
  const pendingItemRef = useRef<DwellZoomItem | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cancelZoom = useCallback(() => {
    clearTimer();
    pendingItemRef.current = null;
    anchorPosRef.current = null;
    setActiveItem(null);
  }, [clearTimer]);

  const scheduleDwell = useCallback(
    (item: DwellZoomItem, clientX: number, clientY: number) => {
      if (typeof window === "undefined") return;
      clearTimer();
      pendingItemRef.current = item;
      anchorPosRef.current = { x: clientX, y: clientY };
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (pendingItemRef.current?.src === item.src) {
          setActiveItem(item);
        }
      }, delayMs);
    },
    [clearTimer, delayMs],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleGlobalCancel = () => {
      cancelZoom();
    };
    window.addEventListener("scroll", handleGlobalCancel, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", handleGlobalCancel, true);
      clearTimer();
    };
  }, [cancelZoom, clearTimer]);

  const getImageHoverProps = useCallback(
    (item: DwellZoomItem) => ({
      onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
        // Skip synthetic hover from touch taps or when device lacks fine hover pointer
        if (typeof window !== "undefined" && window.matchMedia?.("(hover: none)").matches) {
          return;
        }
        scheduleDwell(item, e.clientX, e.clientY);
      },
      onMouseMove: (e: React.MouseEvent<HTMLElement>) => {
        if (activeItem?.src === item.src) return;
        const anchor = anchorPosRef.current;
        if (!anchor) {
          scheduleDwell(item, e.clientX, e.clientY);
          return;
        }
        const dist = Math.hypot(e.clientX - anchor.x, e.clientY - anchor.y);
        if (dist > MOVE_RESET_THRESHOLD_PX) {
          scheduleDwell(item, e.clientX, e.clientY);
        }
      },
      onMouseLeave: () => {
        cancelZoom();
      },
    }),
    [activeItem?.src, cancelZoom, scheduleDwell],
  );

  return {
    activeItem,
    cancelZoom,
    getImageHoverProps,
  };
}

export function DwellZoomPreview({ item }: { item: DwellZoomItem | null }) {
  if (!item || typeof document === "undefined") return null;

  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-black/35 p-4 sm:p-8"
    >
      <div className="pointer-events-none flex max-h-[86vh] max-w-[min(92vw,680px)] flex-col items-center gap-2.5 rounded-2xl border border-[#006788]/40 bg-card/98 p-3 shadow-2xl animate-in fade-in zoom-in-95 duration-200 dark:bg-[#02202c]/98 sm:p-4">
        <div className="flex max-h-[72vh] max-w-[min(86vw,620px)] items-center justify-center overflow-hidden rounded-xl bg-muted/20 p-1">
          <img
            src={item.src}
            alt={item.alt}
            className="max-h-[70vh] max-w-[min(84vw,600px)] h-auto w-auto rounded-lg object-contain select-none"
          />
        </div>
        {(item.code || item.title || item.subtitle) && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-2 text-center">
            {item.code && (
              <span className="rounded-md bg-[#015474] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {item.code}
              </span>
            )}
            {item.title && (
              <span className="text-xs sm:text-sm font-bold text-foreground line-clamp-1">
                {item.title}
              </span>
            )}
            {item.subtitle && (
              <span className="text-[11px] font-medium text-muted-foreground line-clamp-1">
                {item.subtitle}
              </span>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
