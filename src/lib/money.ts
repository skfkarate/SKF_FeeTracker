const indianNumber = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2,
});

function toNumber(value: number | string | null | undefined): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Grouped Indian digits without a currency symbol, for split ₹/amount layouts. */
export function formatIndianNumber(value: number | string | null | undefined): string {
  return indianNumber.format(toNumber(value));
}

/** One money string for every ledger amount: ₹1,23,456. */
export function formatINR(value: number | string | null | undefined): string {
  const amount = toNumber(value);
  return `${amount < 0 ? "-" : ""}₹${indianNumber.format(Math.abs(amount))}`;
}
