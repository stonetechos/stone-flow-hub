import { describe, expect, it } from "bun:test";
import {
  CURRENT_EXPERIENCE_CENTER_ADDRESS,
  normalizeExperienceCenterAddress,
  normalizeLandingContentAddresses,
} from "./address";

describe("normalizeExperienceCenterAddress", () => {
  it("replaces legacy D-003 / E-02 / SG Business Hub / 380060 addresses with the current Experience Center address", () => {
    expect(
      normalizeExperienceCenterAddress(
        "D-003, Ground Floor, in front of The Festival Residency, SG Business Hub, Vasant Nagar, Gota, Ahmedabad, Gujarat, Pin Code: 380060",
      ),
    ).toBe(CURRENT_EXPERIENCE_CENTER_ADDRESS);
    expect(
      normalizeExperienceCenterAddress(
        "E-02, Ground Floor, in front of The Festival Residency, SG Business Hub, Gota, Ahmedabad 380060",
      ),
    ).toBe(CURRENT_EXPERIENCE_CENTER_ADDRESS);
    expect(normalizeExperienceCenterAddress("e-02, SG Business Hub")).toBe(
      CURRENT_EXPERIENCE_CENTER_ADDRESS,
    );
  });

  it("preserves unrelated addresses", () => {
    expect(normalizeExperienceCenterAddress("Plot 42, Bodakdev, Ahmedabad")).toBe(
      "Plot 42, Bodakdev, Ahmedabad",
    );
  });

  it("handles null and undefined cleanly", () => {
    expect(normalizeExperienceCenterAddress(null)).toBeNull();
    expect(normalizeExperienceCenterAddress(undefined)).toBeNull();
  });

  it("normalizes contactAddressJaipur inside landing content objects", () => {
    const out = normalizeLandingContentAddresses({
      brandName: "Stone Tech",
      contactAddressJaipur: "D-003, Ground Floor, SG Business Hub, Gota, Ahmedabad, 380060",
    });
    expect(out.contactAddressJaipur).toBe(CURRENT_EXPERIENCE_CENTER_ADDRESS);
    expect(out.brandName).toBe("Stone Tech");
  });
});
