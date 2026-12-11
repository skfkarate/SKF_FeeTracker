/** Whole rupees, including Indian digit grouping and exact shorthand. */
export function parseTreasuryAmount(raw: string) {
  const text = raw.trim().replace(/^₹\s*/, "").toLowerCase();
  const match =
    /^(\d+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3},\d{3})(?:\.(\d{1,6}))?(k|l|lac|lakh|m)?$/.exec(
      text,
    );
  if (!match || text.length > 24) return NaN;
  const [, , fraction = "", unit] = match;
  const scale = unit === "k" ? 3 : unit === "m" ? 6 : unit ? 5 : 0;
  if (fraction.slice(scale).replace(/0/g, "")) return NaN;
  const amount = Number(
    match[1].replaceAll(",", "") + fraction.slice(0, scale).padEnd(scale, "0"),
  );
  return Number.isSafeInteger(amount) && amount >= 1 && amount <= 1_000_000
    ? amount
    : NaN;
}

/** Keep only an opaque digest and a random request identifier across response-loss retries. */
export async function treasuryRequest(
  user: string,
  operation: string,
  payload: unknown,
) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify([user, operation, payload])),
  );
  const storageKey =
    "skf_treasury_" +
    Array.from(new Uint8Array(bytes), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  const id = sessionStorage.getItem(storageKey) || crypto.randomUUID();
  sessionStorage.setItem(storageKey, id);
  return { id, confirmed: () => sessionStorage.removeItem(storageKey) };
}
