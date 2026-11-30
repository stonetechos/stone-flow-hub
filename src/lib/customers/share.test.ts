import { describe, expect, it } from "bun:test";
import { buildCustomerShareMessage, formatDialablePhone } from "./share";

describe("Customer Contact Sharing Utilities", () => {
  it("formats 10-digit Indian phone numbers into dialable international format", () => {
    expect(formatDialablePhone("9825012345")).toBe("+91 98250 12345");
    expect(formatDialablePhone("09825012345")).toBe("+91 98250 12345");
    expect(formatDialablePhone("919825012345")).toBe("+91 98250 12345");
    expect(formatDialablePhone("+91 98250 12345")).toBe("+91 98250 12345");
  });

  it("builds a comprehensive WhatsApp share message with direct call and wa.me link", () => {
    const msg = buildCustomerShareMessage({
      name: "Sukumar Padarthi",
      customer_code: "CUST-00010",
      primary_phone: "9825012345",
      company_name: "Padarthi Designs",
      site_address: "106A, Sunrise Park, Bodakdev, Ahmedabad",
      customer_type: "architect",
      email: "sukumar@padarthidesigns.com",
    });

    expect(msg).toContain("👤 *CUSTOMER CONTACT DETAILS*");
    expect(msg).toContain("📛 *Name:* Sukumar Padarthi");
    expect(msg).toContain("🏢 *Company:* Padarthi Designs");
    expect(msg).toContain("🔖 *Customer Code:* CUST-00010");
    expect(msg).toContain("📞 *Call Directly:* +91 98250 12345");
    expect(msg).toContain("💬 *WhatsApp Chat:* https://wa.me/919825012345");
    expect(msg).toContain("📍 *Location:* 106A, Sunrise Park, Bodakdev, Ahmedabad");
    expect(msg).toContain("✉️ *Email:* sukumar@padarthidesigns.com");
    expect(msg).toContain("🏷️ *Category:* ARCHITECT");
    expect(msg).toContain("_Shared via Stone Tech OS_");
  });

  it("handles distinct primary phone and WhatsApp numbers", () => {
    const msg = buildCustomerShareMessage({
      name: "Anand Verma",
      primary_phone: "9825011111",
      whatsapp: "9825022222",
    });

    expect(msg).toContain("📞 *Call Directly:* +91 98250 11111");
    expect(msg).toContain("💬 *WhatsApp Chat:* https://wa.me/919825022222");
    expect(msg).toContain("📱 *WhatsApp Mobile:* +91 98250 22222");
  });

  it("does not duplicate company name if identical to customer name", () => {
    const msg = buildCustomerShareMessage({
      name: "Mehta Ornaments",
      company_name: "Mehta Ornaments",
      primary_phone: "9825033333",
    });

    expect(msg).toContain("📛 *Name:* Mehta Ornaments");
    expect(msg).not.toContain("🏢 *Company:*");
  });

  it("handles missing phone gracefully without throwing", () => {
    const msg = buildCustomerShareMessage({
      name: "Anonymous Patron",
    });

    expect(msg).toContain("📛 *Name:* Anonymous Patron");
    expect(msg).not.toContain("📞 *Call Directly:*");
    expect(msg).not.toContain("💬 *WhatsApp Chat:*");
  });
});
