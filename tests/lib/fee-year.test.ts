// Value: protects=fee year/month normalization, 2026 start and calendar-order navigation; fails_when=years before 2026 are offered or month/year steps do not roll over; why_new=these helpers drive every FeeTrack year switcher; seam=none; no_claim=none beyond protects
import { describe, expect, it } from "vitest";

import {
  FEE_START_YEAR,
  MAX_FEE_YEAR,
  getCurrentFeeYear,
  getFeeYearOptions,
  normalizeFeeMonth,
  normalizeFeeYear,
  shiftFeePeriod,
} from "@/lib/fee-year";

describe("fee year helpers", () => {
  it("never starts before 2026", () => {
    expect(FEE_START_YEAR).toBe(2026);
    expect(getCurrentFeeYear(new Date(2025, 0, 1))).toBe(2026);
    expect(getCurrentFeeYear(new Date(2027, 0, 1))).toBe(2027);
  });

  it("uses the India business year across a UTC year boundary", () => {
    expect(getCurrentFeeYear(new Date("2026-12-31T20:00:00Z"))).toBe(2027);
  });

  it("accepts valid years as strings or numbers", () => {
    expect(normalizeFeeYear("2027", 2026)).toBe(2027);
    expect(normalizeFeeYear(2026, 2027)).toBe(2026);
  });

  it("falls back for missing or out-of-range years", () => {
    expect(normalizeFeeYear(null, 2026)).toBe(2026);
    expect(normalizeFeeYear("2019", 2026)).toBe(2026);
    expect(normalizeFeeYear(2024, 2026)).toBe(2026);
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

  it("offers selectable years oldest first, starting at 2026", () => {
    expect(getFeeYearOptions(2026)).toEqual([2026, 2027]);
    expect(getFeeYearOptions(2027)).toEqual([2026, 2027, 2028]);
    expect(getFeeYearOptions(2100).at(-1)).toBe(2100);
  });

  it("moves month and year in calendar order within normalized year bounds", () => {
    expect(shiftFeePeriod(11, 2026, 1)).toEqual({ month: 0, year: 2027 });
    expect(shiftFeePeriod(0, 2027, -1)).toEqual({ month: 11, year: 2026 });
    expect(shiftFeePeriod(11, 2027, 1)).toEqual({ month: 0, year: 2028 });
    expect(shiftFeePeriod(0, 2028, 1)).toEqual({ month: 1, year: 2028 });
    expect(shiftFeePeriod(0, 2026, -1)).toEqual({ month: 0, year: 2026 });
    expect(shiftFeePeriod(11, MAX_FEE_YEAR, 1)).toEqual({
      month: 11,
      year: MAX_FEE_YEAR,
    });
  });
});

describe("India fee-period defaults", () => {
  it("uses the same India calendar year and month across the UTC year boundary", async () => {
    const { getCurrentFeeMonth, getCurrentFeeYear } = await import("@/lib/fee-year");
    const date = new Date("2026-12-31T20:00:00Z");
    expect(getCurrentFeeYear(date)).toBe(2027);
    expect(getCurrentFeeMonth(date)).toBe(0);
  });
});
