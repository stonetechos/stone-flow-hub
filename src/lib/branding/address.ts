/**
 * Address normalization helpers.
 *
 * Ensures legacy unit references ("E-02") stored in database rows or cached
 * client state are consistently mapped to the current Experience Center unit
 * ("D-003") across website APIs, company branding, and generated documents.
 */

export function normalizeExperienceCenterAddress(value: string): string;
export function normalizeExperienceCenterAddress(value: string | null | undefined): string | null;
export function normalizeExperienceCenterAddress(value: string | null | undefined): string | null {
  if (value == null) return null;
  return value.replace(/\bE-02\b/gi, "D-003");
}

export function normalizeLandingContentAddresses<T>(value: T): T {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }
  const obj = { ...(value as Record<string, unknown>) };
  for (const field of ["contactAddressJaipur", "contactAddressMakrana"] as const) {
    if (typeof obj[field] === "string") {
      obj[field] = normalizeExperienceCenterAddress(obj[field]);
    }
  }
  return obj as T;
}
