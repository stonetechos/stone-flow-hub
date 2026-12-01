/**
 * Faux company identity used exclusively in Demo Mode (`demo@stonetech.in` /
 * `is_demo_mode = true`) so stakeholders never see Stone Tech's live company
 * name, bank details, address, GSTIN, signature, or UPI QR — while keeping
 * the software platform name "STOS" unchanged.
 */
import type { CompanyProfileRow } from "@/lib/company/api";
import type { BrandingConfig } from "@/lib/branding";

export const DEMO_COMPANY_NAME = "Monolith Stoneworks";
export const DEMO_COMPANY_UPPER = "MONOLITH STONEWORKS";
export const DEMO_COMPANY_LEGAL = "Monolith Stoneworks Pvt. Ltd.";

export function isDemoModeClient(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem("stos_demo_mode") === "true" ||
      window.localStorage.getItem("stos_last_auth_email")?.toLowerCase() === "demo@stonetech.in"
    );
  } catch {
    return false;
  }
}

export const DEMO_BRANDING: BrandingConfig = {
  company_name: DEMO_COMPANY_NAME,
  tagline: "Architectural Stone Atelier (Demo Company)",
  primary: "#006788",
  accent: "#334155",
  logo_url: "",
  address: "Plot 42, Architectural Design District, Bodakdev, Ahmedabad, Gujarat, 380054",
  phone: "+91 98000 11223",
  email: "concierge@monolithstoneworks.example",
  gstin: "24AABCM1234D1Z5",
  website: "www.monolithstoneworks.example",
  legal_business_name: DEMO_COMPANY_LEGAL,
  trade_name: DEMO_COMPANY_NAME,
  mobile: "+91 98000 11223",
  pan: "AABCM1234D",
  cin: "U26999GJ2021PTC098765",
  bank_name: "Axis Corporate Bank",
  bank_branch: "SG Highway, Ahmedabad",
  bank_account_number: "918020044112233",
  bank_ifsc: "UTIB0000456",
  upi_id: "monolith.demo@okaxis",
  upi_qr_url: "",
  authorized_signatory: DEMO_COMPANY_NAME,
  signature_url: "",
};

export const DEMO_COMPANY_PROFILE: CompanyProfileRow = {
  id: "00000000-0000-0000-0000-0000000000d0",
  is_active: true,
  company_name: DEMO_COMPANY_NAME,
  gstin: "24AABCM1234D1Z5",
  legal_business_name: DEMO_COMPANY_LEGAL,
  trade_name: DEMO_COMPANY_NAME,
  address_line1: "Plot 42, Architectural Design District",
  address_line2: "Bodakdev, SG Highway",
  city: "Ahmedabad",
  state: "Gujarat",
  pincode: "380054",
  country: "India",
  phone: "+91 98000 11223",
  mobile: "+91 98000 11223",
  email: "concierge@monolithstoneworks.example",
  website: "www.monolithstoneworks.example",
  logo_url: null,
  pan: "AABCM1234D",
  cin: "U26999GJ2021PTC098765",
  bank_name: "Axis Corporate Bank",
  bank_branch: "SG Highway, Ahmedabad",
  bank_account_number: "918020044112233",
  bank_ifsc: "UTIB0000456",
  upi_id: "monolith.demo@okaxis",
  upi_qr_url: null,
  authorized_signatory: DEMO_COMPANY_NAME,
  signature_url: null,
  stamp_url: null,
  created_at: "2026-04-01T00:00:00Z",
  updated_at: "2026-04-01T00:00:00Z",
  created_by: null,
  updated_by: null,
};
