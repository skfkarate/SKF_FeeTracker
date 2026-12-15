/** FeeTrack's ledger starts in 2026; earlier years are not selectable. */
export const FEE_START_YEAR = 2026;
/** Upper bound shared by URL normalization and year/period navigation. */
export const MAX_FEE_YEAR = 2100;

export function getCurrentFeeYear(date = new Date()) {
  return Math.min(MAX_FEE_YEAR, Math.max(FEE_START_YEAR, Number(new Intl.DateTimeFormat("en-GB", {timeZone:"Asia/Kolkata",year:"numeric"}).format(date))));
}

export function getCurrentFeeMonth(date = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", month: "numeric" }).format(date)) - 1;
}

export function normalizeFeeYear(
  value: string | number | null | undefined,
  fallback = getCurrentFeeYear(),
) {
  const year = Number(value || fallback);
  return Number.isInteger(year) && year >= FEE_START_YEAR && year <= MAX_FEE_YEAR
    ? year
    : fallback;
}

/** Normalize a zero-based fee month query param to 0..11. */
export function normalizeFeeMonth(
  value: string | number | null | undefined,
  fallback = getCurrentFeeMonth(),
) {
  if (value === null || value === undefined || value === "") return fallback;
  const month = Number(value);
  return Number.isInteger(month) && month >= 0 && month <= 11 ? month : fallback;
}

/** Years offered in FeeTrack year switchers, oldest first, starting at 2026. */
export function getFeeYearOptions(baseYear = getCurrentFeeYear()): number[] {
  const lastYear = Math.min(MAX_FEE_YEAR, Math.max(FEE_START_YEAR, baseYear) + 1);
  return Array.from(
    { length: lastYear - FEE_START_YEAR + 1 },
    (_, index) => FEE_START_YEAR + index,
  );
}

export interface FeePeriod {
  month: number;
  year: number;
}

/** Move zero-based month/year in calendar order, clamped to available fee years. */
export function shiftFeePeriod(
  month: number,
  year: number,
  delta: number,
): FeePeriod {
  const minPeriod = FEE_START_YEAR * 12;
  const maxPeriod = MAX_FEE_YEAR * 12 + 11;
  const current = year * 12 + month + delta;
  const shifted = Math.min(maxPeriod, Math.max(minPeriod, current));
  return {
    year: Math.floor(shifted / 12),
    month: shifted % 12,
  };
}
