import { describe, expect, test } from "bun:test";
import { isInstalledAppContext } from "./installed-app-entry";

function makeWindow({
  search = "",
  origin = "https://www.stonetech.in",
  standaloneMatch = false,
  iosStandalone = false,
}: {
  search?: string;
  origin?: string;
  standaloneMatch?: boolean;
  iosStandalone?: boolean;
}): Window {
  return {
    location: { search, origin },
    navigator: { standalone: iosStandalone },
    matchMedia: (query: string) => ({
      matches: query === "(display-mode: standalone)" ? standaloneMatch : false,
    }),
  } as unknown as Window;
}

describe("isInstalledAppContext", () => {
  test("returns false for normal browser navigation to www.stonetech.in", () => {
    expect(isInstalledAppContext(makeWindow({}))).toBe(false);
  });

  test("returns true when launched in standalone PWA display mode", () => {
    expect(isInstalledAppContext(makeWindow({ standaloneMatch: true }))).toBe(true);
  });

  test("returns true when launched from iOS home screen standalone mode", () => {
    expect(isInstalledAppContext(makeWindow({ iosStandalone: true }))).toBe(true);
  });

  test("returns true when launched with ?source=pwa", () => {
    expect(isInstalledAppContext(makeWindow({ search: "?source=pwa" }))).toBe(true);
  });

  test("returns true when running under Capacitor WebView origin", () => {
    expect(isInstalledAppContext(makeWindow({ origin: "https://localhost" }))).toBe(true);
    expect(isInstalledAppContext(makeWindow({ origin: "capacitor://localhost" }))).toBe(true);
  });

  test("respects explicit ?website=1 opt-out even inside standalone/Capacitor shell", () => {
    expect(
      isInstalledAppContext(
        makeWindow({ search: "?website=1", standaloneMatch: true, origin: "https://localhost" }),
      ),
    ).toBe(false);
  });
});
