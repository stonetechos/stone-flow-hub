import { describe, expect, it } from "bun:test";
import { normalizeExperienceCenterAddress, normalizeLandingContentAddresses } from "./address";

describe("normalizeExperienceCenterAddress", () => {
  it("replaces E-02 with D-003 case-insensitively", () => {
    expect(
      normalizeExperienceCenterAddress(
        "E-02, Ground Floor, in front of The Festival Residency, SG Business Hub, Gota, Ahmedabad 380060",
      ),
    ).toBe(
      "D-003, Ground Floor, in front of The Festival Residency, SG Business Hub, Gota, Ahmedabad 380060",
    );
    expect(normalizeExperienceCenterAddress("e-02, SG Business Hub")).toBe(
      "D-003, SG Business Hub",
    );
  });

  it("handles null and undefined cleanly", () => {
    expect(normalizeExperienceCenterAddress(null)).toBeNull();
    expect(normalizeExperienceCenterAddress(undefined)).toBeNull();
  });

  it("normalizes contactAddressJaipur inside landing content objects", () => {
    const out = normalizeLandingContentAddresses({
      brandName: "Stone Tech",
      contactAddressJaipur: "E-02, Ground Floor, SG Business Hub, Gota, Ahmedabad",
    });
    expect(out.contactAddressJaipur).toBe("D-003, Ground Floor, SG Business Hub, Gota, Ahmedabad");
    expect(out.brandName).toBe("Stone Tech");
  });
});
