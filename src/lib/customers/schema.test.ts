import { describe, expect, it } from "bun:test";
import { customerCreateSchema } from "./schema";
import { normalizeMobile } from "@/lib/zod";

describe("customerCreateSchema optional mobile & email", () => {
  it("allows customer creation without mobile or email", () => {
    const parsed = customerCreateSchema.parse({
      name: "Ramesh Bhai",
    });

    expect(parsed.name).toBe("Ramesh Bhai");
    expect(parsed.mobile ?? null).toBeNull();
    expect(parsed.email ?? null).toBeNull();
  });

  it("allows customer creation with empty string mobile and email", () => {
    const parsed = customerCreateSchema.parse({
      name: "Suresh Patel",
      mobile: "",
      email: "",
    });

    expect(parsed.name).toBe("Suresh Patel");
    expect(parsed.mobile).toBeNull();
    expect(parsed.email).toBeNull();
  });

  it("validates mobile format when mobile is provided", () => {
    const parsed = customerCreateSchema.parse({
      name: "Mahesh Kumar",
      mobile: "9876543210",
      email: "mahesh@example.com",
    });

    expect(parsed.mobile).toBe("9876543210");
    expect(parsed.email).toBe("mahesh@example.com");
  });

  it("normalizes empty or null mobile gracefully without crashing", () => {
    expect(normalizeMobile("")).toBe("");
    expect(normalizeMobile(null)).toBe("");
    expect(normalizeMobile(undefined)).toBe("");
    expect(normalizeMobile("+91 98765-43210")).toBe("9876543210");
  });

  it("supports contact_person and company_name in customer creation", () => {
    const parsed = customerCreateSchema.parse({
      name: "ABC Enterprises",
      contact_person: "Ramesh Patel",
      company_name: "ABC Developers LLP",
      mobile: "9876543210",
    });

    expect(parsed.name).toBe("ABC Enterprises");
    expect(parsed.contact_person).toBe("Ramesh Patel");
    expect(parsed.company_name).toBe("ABC Developers LLP");
  });

  it("supports international phone numbers (e.g. Malawi +265995429998)", () => {
    const parsed = customerCreateSchema.parse({
      name: "Malawi Natural Stone Client",
      mobile: "+265995429998",
      whatsapp: "+265995429998",
      contacts: [
        {
          name: "Site Representative",
          phone: "+265 995 429 998",
          designation: "Project Manager",
        },
      ],
    });

    expect(parsed.name).toBe("Malawi Natural Stone Client");
    expect(parsed.mobile).toBe("+265995429998");
    expect(parsed.whatsapp).toBe("+265995429998");
    expect(normalizeMobile(parsed.mobile)).toBe("+265995429998");
    expect(normalizeMobile("+265 995 429 998")).toBe("+265995429998");
    expect(normalizeMobile("265995429998")).toBe("+265995429998");
    expect(normalizeMobile("+1 (415) 555-2671")).toBe("+14155552671");
  });

  it("supports field_sales customer type for site-visit contacts", () => {
    const parsed = customerCreateSchema.parse({
      name: "Site Visit Lead",
      customer_type: "field_sales",
      mobile: "9876543210",
    });
    expect(parsed.customer_type).toBe("field_sales");
  });
});
