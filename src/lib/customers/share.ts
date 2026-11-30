/**
 * Customer WhatsApp & Contact Sharing Utilities
 *
 * Generates formatted customer contact cards for sharing on WhatsApp or copying to clipboard.
 * Formats phone numbers so recipients can both call directly and initiate a WhatsApp chat with a single tap.
 */
import { normalizeWhatsappPhone } from "@/lib/whatsapp";
import { normalizeCustomerRow, type CustomerDbRow } from "./normalize";

/**
 * Formats a phone number for dialer compatibility and human readability (+91 XXXXX XXXXX).
 */
export function formatDialablePhone(phone?: string | null): string {
  if (!phone) return "";
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D+/g, "");
  if (!digits) return trimmed;

  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    const last10 = digits.slice(1);
    return `+91 ${last10.slice(0, 5)} ${last10.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    const last10 = digits.slice(2);
    return `+91 ${last10.slice(0, 5)} ${last10.slice(5)}`;
  }
  if (trimmed.startsWith("+")) {
    return trimmed;
  }
  return `+${digits}`;
}

export interface CustomerSharePayload {
  name: string;
  customer_code?: string | null;
  company_name?: string | null;
  contact_person?: string | null;
  primary_phone?: string | null;
  phone?: string | null;
  mobile?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  site_address?: string | null;
  billing_address?: string | null;
  gstin?: string | null;
  customer_type?: string | null;
  notes?: string | null;
  external_ref?: unknown;
}

/**
 * Generates a WhatsApp-ready customer contact card.
 * Includes direct phone dialer formatting (+91 ...) and clickable wa.me links.
 */
export function buildCustomerShareMessage(customer: CustomerSharePayload): string {
  const norm = normalizeCustomerRow(customer as CustomerDbRow);
  const rawPrimaryPhone = customer.primary_phone || customer.mobile || customer.phone || "";
  const primaryCall = formatDialablePhone(rawPrimaryPhone);
  const primaryWaDigits = normalizeWhatsappPhone(rawPrimaryPhone);

  const rawWaPhone = customer.whatsapp;
  const separateWaDigits = rawWaPhone ? normalizeWhatsappPhone(rawWaPhone) : "";
  const separateWaCall = rawWaPhone ? formatDialablePhone(rawWaPhone) : "";

  const lines: string[] = [
    "👤 *CUSTOMER CONTACT DETAILS*",
    "━━━━━━━━━━━━━━━━━━━━",
    `📛 *Name:* ${customer.name.trim()}`,
  ];

  const company = norm?.company_name || customer.company_name;
  if (company && company.trim().toLowerCase() !== customer.name.trim().toLowerCase()) {
    lines.push(`🏢 *Company:* ${company.trim()}`);
  }

  const contactPerson = norm?.contact_person || customer.contact_person;
  if (contactPerson && contactPerson.trim().toLowerCase() !== customer.name.trim().toLowerCase()) {
    lines.push(`🤝 *Contact Person:* ${contactPerson.trim()}`);
  }

  if (customer.customer_code) {
    lines.push(`🔖 *Customer Code:* ${customer.customer_code.trim()}`);
  }

  // 1. Direct call number (formatted so OS dialers recognise it instantly)
  if (primaryCall) {
    lines.push(`📞 *Call Directly:* ${primaryCall}`);
  }

  // 2. Direct WhatsApp chat link
  if (separateWaDigits && separateWaDigits !== primaryWaDigits) {
    lines.push(`💬 *WhatsApp Chat:* https://wa.me/${separateWaDigits}`);
    if (separateWaCall) {
      lines.push(`📱 *WhatsApp Mobile:* ${separateWaCall}`);
    }
  } else if (primaryWaDigits) {
    lines.push(`💬 *WhatsApp Chat:* https://wa.me/${primaryWaDigits}`);
  }

  if (customer.email && customer.email.trim()) {
    lines.push(`✉️ *Email:* ${customer.email.trim()}`);
  }

  const addr = customer.site_address || customer.billing_address;
  if (addr && addr.trim()) {
    lines.push(`📍 *Location:* ${addr.trim()}`);
  }

  if (customer.customer_type) {
    const formattedType = customer.customer_type.replace(/_/g, " ").toUpperCase();
    lines.push(`🏷️ *Category:* ${formattedType}`);
  }

  if (customer.gstin && customer.gstin.trim()) {
    lines.push(`📄 *GSTIN:* ${customer.gstin.trim()}`);
  }

  if (customer.notes && customer.notes.trim()) {
    lines.push(`📝 *Notes:* ${customer.notes.trim()}`);
  }

  lines.push("━━━━━━━━━━━━━━━━━━━━");
  lines.push("_Shared via Stone Tech OS_");

  return lines.join("\n");
}
