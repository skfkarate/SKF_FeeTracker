// Value: protects=every displayed amount uses one Indian-numbering contract; fails_when=stats and confirmation dialogs mix raw numbers with ₹ strings or lose large-number grouping; why_new=DS-08 shared money formatting; seam=none; no_claim=backend amount calculations (pure formatter test)
import { describe, expect, it } from "vitest";

import { formatINR, formatIndianNumber } from "@/lib/money";

describe("money formatting", () => {
  it("uses Indian digit grouping for all amounts", () => {
    expect(formatIndianNumber(1234567)).toBe("12,34,567");
    expect(formatINR(1234567)).toBe("₹12,34,567");
    expect(formatINR("1234567.5")).toBe("₹12,34,567.5");
  });

  it("handles missing and negative amounts without producing NaN", () => {
    expect(formatINR(undefined)).toBe("₹0");
    expect(formatINR(null)).toBe("₹0");
    expect(formatINR("not a number")).toBe("₹0");
    expect(formatINR(-2500)).toBe("-₹2,500");
  });
});
