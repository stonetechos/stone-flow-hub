/**
 * STOS — Page transition container.
 *
 * Keeps route navigation immediate without tearing down and re-animating
 * the container DOM node on every pathname switch.
 */
import { type ReactNode } from "react";

export function PageTransition({ children }: { children: ReactNode }) {
  return <div className="w-full max-w-full min-w-0">{children}</div>;
}
