import { z } from "zod";
import { zRequired, zOptional, zOptionalMobile, zEmail, normalizeMobile } from "@/lib/zod";
import type { DbEnum } from "@/lib/types";

/** "Type of Customer" — Step 1 simplification (2026-09-03). This is the
 *  list shown in the New Customer form's dropdown going forward. The DB
 *  enum also still contains the older values (builder, individual, company,
 *  government, other) so existing customers created before this change keep
 *  displaying correctly — they just aren't offered for new customers. */
export const CUSTOMER_TYPES: ReadonlyArray<{ value: DbEnum<"customer_type">; label: string }> = [
  { value: "walk_in", label: "Walk-in" },
  { value: "field_sales", label: "Field Sales" },
  { value: "website", label: "Website" },
  { value: "b2b", label: "B2B" },
  { value: "architect", label: "Architect" },
  { value: "interior_designer", label: "Interior Designer" },
  { value: "contractor", label: "Contractor" },
  { value: "google_search", label: "Google Search" },
  { value: "reference", label: "Reference" },
  { value: "instagram", label: "Instagram" },
  { value: "indiamart", label: "IndiaMART" },
  { value: "pinterest", label: "Pinterest" },
];

const CUSTOMER_TYPE_LOCALIZED: Record<string, { hi: string; gu: string }> = {
  walk_in: { hi: "वॉक-इन", gu: "વૉક-ઇન" },
  field_sales: { hi: "फील्ड सेल्स", gu: "ફીલ્ડ સેલ્સ" },
  website: { hi: "वेबसाइट", gu: "વેબસાઇટ" },
  b2b: { hi: "B2B", gu: "B2B" },
  architect: { hi: "आर्किटेक्ट", gu: "આર્કિટેક્ટ" },
  interior_designer: { hi: "इंटीरियर डिज़ाइनर", gu: "ઇન્ટિરિયર ડિઝાઇનર" },
  contractor: { hi: "ठेकेदार", gu: "કોન્ટ્રાક્ટર" },
  google_search: { hi: "गूगल सर्च", gu: "ગૂગલ સર્ચ" },
  reference: { hi: "रेफरेंस", gu: "રેફરન્સ" },
  instagram: { hi: "इंस्टाग्राम", gu: "ઇન્સ્ટાગ્રામ" },
  indiamart: { hi: "इंडियामार्ट", gu: "ઇન્ડિયામાર્ટ" },
  pinterest: { hi: "पिंटरेस्ट", gu: "પિન્ટરેસ્ટ" },
  builder: { hi: "बिल्डर", gu: "બિલ્ડર" },
  individual: { hi: "व्यक्तिगत", gu: "વ્યક્તિગત" },
  company: { hi: "कंपनी", gu: "કંપની" },
  government: { hi: "सरकारी", gu: "સરકારી" },
  other: { hi: "अन्य", gu: "અન્ય" },
};

export function getCustomerTypeLabel(type?: string | null, lang: string = "en"): string {
  if (!type) return "—";
  const item = CUSTOMER_TYPES.find((t) => t.value === type);
  const base = item ? item.label : type.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
  if (lang.startsWith("hi")) {
    return CUSTOMER_TYPE_LOCALIZED[type]?.hi || base;
  }
  if (lang.startsWith("gu")) {
    return CUSTOMER_TYPE_LOCALIZED[type]?.gu || base;
  }
  return base;
}

export function getCustomerTypeBadgeTone(type?: string | null): string {
  switch (type) {
    case "walk_in":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "field_sales":
      return "border-orange-200 bg-orange-50 text-orange-800";
    case "architect":
      return "border-purple-200 bg-purple-50 text-purple-800";
    case "interior_designer":
      return "border-pink-200 bg-pink-50 text-pink-800";
    case "contractor":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "b2b":
      return "border-indigo-200 bg-indigo-50 text-indigo-800";
    case "reference":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "website":
    case "google_search":
    case "instagram":
    case "indiamart":
    case "pinterest":
      return "border-teal-200 bg-teal-50 text-teal-800";
    default:
      return "border-slate-200 bg-slate-50 text-slate-700";
  }
}

/**
 * Returns the effective customer type, recognizing website leads even if
 * their stored customer_type hasn't migrated from 'individual' yet.
 */
export function getEffectiveCustomerType(
  c?: {
    customer_type?: string | null;
    source?: string | null;
    notes?: string | null;
  } | null,
): string {
  if (!c) return "individual";
  if (c.customer_type === "website") return "website";
  if (
    c.source === "Shareable Web Link" ||
    (c.notes && c.notes.toLowerCase().includes("lead from public web form"))
  ) {
    return "website";
  }
  return c.customer_type || "individual";
}

/** "Type of space" at the customer's site. */
export const SPACE_TYPES: ReadonlyArray<{ value: DbEnum<"space_type">; label: string }> = [
  { value: "bungalow", label: "Bungalow" },
  { value: "apartment", label: "Apartment" },
  { value: "farmhouse", label: "Farmhouse" },
  { value: "commercial_space", label: "Commercial Space" },
  { value: "resort", label: "Resort" },
  { value: "residential_building", label: "Residential Building" },
  { value: "educational_institution", label: "Educational Institution" },
  { value: "holy_place", label: "Holy Place" },
  { value: "garden", label: "Garden" },
  { value: "exhibition", label: "Exhibition" },
  { value: "showroom", label: "Showroom" },
  { value: "spa", label: "Spa" },
  { value: "restaurant", label: "Restaurant" },
  { value: "hotel", label: "Hotel" },
  { value: "govt_institution", label: "Govt Institution" },
  { value: "college", label: "College" },
  { value: "hostel", label: "Hostel" },
  { value: "mall", label: "Mall" },
];

/** "Product of interest" — multi-select product interest list (complete architectural stone range). */
export const MATERIAL_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  // Slabs & Stone Types
  { value: "italian_marble_slabs", label: "Italian Marble Slabs" },
  { value: "indian_marble_slabs", label: "Indian Marble Slabs" },
  { value: "granite_slabs", label: "Granite Slabs" },
  { value: "limestone_slabs", label: "Limestone Slabs" },
  { value: "cobblestone", label: "Cobblestone" },
  { value: "pebblestone", label: "Pebblestone" },
  { value: "boulders", label: "Boulders" },
  { value: "sculptures", label: "Sculptures" },
  { value: "artwork", label: "Artwork" },
  { value: "custom_stone_basins", label: "Custom Stone Basins" },
  { value: "agate_stone_articles", label: "Agate Stone Articles" },
  { value: "waterfall", label: "Waterfall" },
  { value: "fountain", label: "Fountain" },
  { value: "temple_work_handcrafting", label: "Temple Work Handcrafting" },
  // Cladding, Flooring & Special Articles
  { value: "natural_stone_cladding_tiles", label: "Natural Stone Cladding Tiles" },
  { value: "natural_stone_interlocking_panels", label: "Natural Stone Interlocking Panels" },
  { value: "natural_stone_mosaics", label: "Natural Stone Mosaics" },
  { value: "stone_murals", label: "Stone Murals" },
  { value: "inlay_work", label: "Inlay Work" },
  { value: "table_top", label: "Table Top" },
  { value: "stone_dining_table", label: "Stone Dining Table" },
  { value: "custom_stone_cladding", label: "Custom Stone Cladding" },
  { value: "crazy_pattern_in_stone", label: "Crazy Pattern in Stone" },
  { value: "general_flooring", label: "General Flooring" },
  { value: "custom_flooring", label: "Custom Flooring" },
  { value: "stepping_stone", label: "Stepping Stone" },
  { value: "stone_veneer", label: "Stone Veneer" },
  { value: "clay_veneers", label: "Clay Veneers" },
  { value: "pu_panels", label: "PU Panels" },
  { value: "stone_veneer_artwork", label: "Stone Veneer Artwork" },
  { value: "terracotta_jali_blocks", label: "Terracotta Jali Blocks" },
  { value: "terracotta_bricks", label: "Terracotta Bricks" },
  { value: "grc_jali_blocks", label: "GRC Jali Blocks" },
  { value: "grc_bricks", label: "GRC Bricks" },
  { value: "agate_slabs", label: "Agate Slabs" },
  { value: "job_work", label: "Job Work" },
];

export const customerContactInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Contact name is required"),
  phone: z.string().trim().nullable().optional(),
  designation: z.string().trim().default("other"),
  email: z.string().trim().nullable().optional(),
  is_primary: z.boolean().default(false).optional(),
});
export type CustomerContactInput = z.infer<typeof customerContactInputSchema>;

export const customerCreateSchema = z
  .object({
    // Quick Fill — Step 1 simplified Customer Registration fields
    name: zRequired("Customer name"),
    contact_person: zOptional(),
    company_name: zOptional(),
    // Validation stays permissive across the FULL db enum (old values included)
    // because other create paths — the enquiry auto-create flow, the VIE
    // voice/AI planner — still legitimately pass legacy values like
    // "individual". CUSTOMER_TYPES above (7 values) is what the manual New
    // Customer form's dropdown actually offers; this schema just has to not
    // reject what those other callers still send.
    customer_type: z
      .enum([
        "walk_in",
        "field_sales",
        "website",
        "b2b",
        "architect",
        "interior_designer",
        "contractor",
        "google_search",
        "reference",
        "instagram",
        "indiamart",
        "pinterest",
        "builder",
        "individual",
        "company",
        "government",
        "other",
      ])
      .default("walk_in"),
    // Only meaningful (and required) when customer_type === "reference".
    referred_by: zOptional(),
    mobile: zOptionalMobile,
    site_address: zOptional(),
    space_type: z
      .enum([
        "bungalow",
        "apartment",
        "farmhouse",
        "commercial_space",
        "resort",
        "residential_building",
        "educational_institution",
        "holy_place",
        "garden",
        "exhibition",
        "showroom",
        "spa",
        "restaurant",
        "hotel",
        "govt_institution",
        "college",
        "hostel",
        "mall",
      ])
      .nullable()
      .optional(),
    material_interests: z.array(z.string()).default([]),
    notes: zOptional(),

    // Multiple contacts (Name, Phone, Designation)
    contacts: z.array(customerContactInputSchema).optional(),

    // More details / Advanced — kept from the original form so GST, email,
    // and address data used elsewhere (invoicing, tax) is never lost.
    email: zEmail,
    city: zOptional(),
    whatsapp: zOptional(),
    billing_address: zOptional(),
    state: zOptional(),
    pincode: zOptional(),
    gst_number: zOptional(),
  })
  .superRefine((val, ctx) => {
    if (val.customer_type === "reference" && !val.referred_by?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["referred_by"],
        message: "Enter who referred this customer",
      });
    }
  });

export type CustomerCreateInput = z.infer<typeof customerCreateSchema>;

export function normalizeForDedup(input: CustomerCreateInput) {
  return { mobile_normalized: normalizeMobile(input.mobile) };
}
