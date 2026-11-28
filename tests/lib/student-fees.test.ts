import { describe, expect, it } from "vitest";

import { getResumeBaseMonthlyFee } from "@/lib/student-fees";

describe("getResumeBaseMonthlyFee", () => {
  it("prefers the base monthly fee over a month-specific manual edit", () => {
    expect(getResumeBaseMonthlyFee({
      baseMonthlyFee: 2500,
      originalFee: 1100,
      fee: 1100,
    })).toBe(2500);
  });

  it("falls back to the month amount when the base fee is unavailable", () => {
    expect(getResumeBaseMonthlyFee({
      originalFee: 1100,
      fee: 1100,
    })).toBe(1100);
  });

  it("uses the current fee as the last fallback", () => {
    expect(getResumeBaseMonthlyFee({
      fee: 2000,
    })).toBe(2000);
  });
});
