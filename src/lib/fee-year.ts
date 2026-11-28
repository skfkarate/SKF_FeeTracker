export function getCurrentFeeYear(date = new Date()) {
  return date.getFullYear();
}

export function normalizeFeeYear(
  value: string | number | null | undefined,
  fallback = getCurrentFeeYear(),
) {
  const year = Number(value || fallback);
  return Number.isInteger(year) && year >= 2020 && year <= 2100
    ? year
    : fallback;
}

/** Normalize a zero-based fee month query param to 0..11. */
export function normalizeFeeMonth(
  value: string | number | null | undefined,
  fallback = new Date().getMonth(),
) {
  if (value === null || value === undefined || value === "") return fallback;
  const month = Number(value);
  return Number.isInteger(month) && month >= 0 && month <= 11 ? month : fallback;
}

/** Years offered in FeeTrack year switchers, newest first. */
export function getFeeYearOptions(baseYear = getCurrentFeeYear()): number[] {
  return [baseYear + 1, baseYear, baseYear - 1, baseYear - 2];
}
