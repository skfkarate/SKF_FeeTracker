// Value: protects=fee year/month normalization and 2027 option ordering; fails_when=year bounds, zero-based month handling or newest-first options regress; why_new=these helpers drive every FeeTrack year switcher; seam=none; no_claim=none beyond protects
import { describe, expect, it } from "vitest";

import {
  getCurrentFeeYear,
  getFeeYearOptions,
  normalizeFeeMonth,
  normalizeFeeYear,
} from "@/lib/fee-year";

describe("fee year helpers", () => {
  it("reads the current fee year from the supplied date", () => {
    expect(getCurrentFeeYear(new Date(2027, 0, 1))).toBe(2027);
  });

  it("accepts valid years as strings or numbers", () => {
    expect(normalizeFeeYear("2027", 2026)).toBe(2027);
    expect(normalizeFeeYear(2024, 2026)).toBe(2024);
  });

  it("falls back for missing or out-of-range years", () => {
    expect(normalizeFeeYear(null, 2026)).toBe(2026);
    expect(normalizeFeeYear("2019", 2026)).toBe(2026);
    expect(normalizeFeeYear(2101, 2026)).toBe(2026);
  });

  it("normalizes zero-based fee months", () => {
    expect(normalizeFeeMonth("11", 0)).toBe(11);
    expect(normalizeFeeMonth(0, 7)).toBe(0);
  });

  it("falls back for invalid months", () => {
    expect(normalizeFeeMonth(null, 6)).toBe(6);
    expect(normalizeFeeMonth(undefined, 6)).toBe(6);
    expect(normalizeFeeMonth("", 6)).toBe(6);
    expect(normalizeFeeMonth("12", 6)).toBe(6);
    expect(normalizeFeeMonth(-1, 6)).toBe(6);
  });

  it("offers next, current and two prior fee years, newest first", () => {
    expect(getFeeYearOptions(2026)).toEqual([2027, 2026, 2025, 2024]);
  });
});
