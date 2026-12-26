/**
 * Address normalization helpers.
 *
 * Ensures legacy experience center references ("E-02", "D-003", "SG Business Hub",
 * "The Festival Residency", "Vasant Nagar", "380060") stored in database rows or
 * cached client state are consistently mapped to the current Experience Center
 * address across website APIs, company branding, and generated documents.
 */

export const CURRENT_EXPERIENCE_CENTER_ADDRESS =
  "A-222, 2nd Floor, Money Plant High Street, Jagatpur Road, Gota, Ahmedabad, Gujarat, India, 382470";

export function isLegacyExperienceCenterAddress(value: string | null | undefined): boolean {
  if (!value) return false;
  return /\b(E-02|D-003|380060)\b|SG Business Hub|Festival Residency|Vasant Nagar/i.test(value);
}

export function normalizeExperienceCenterAddress(value: string): string;
export function normalizeExperienceCenterAddress(value: string | null | undefined): string | null;
export function normalizeExperienceCenterAddress(value: string | null | undefined): string | null {
  if (value == null) return null;
  if (isLegacyExperienceCenterAddress(value)) {
    return CURRENT_EXPERIENCE_CENTER_ADDRESS;
  }
  return value;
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
