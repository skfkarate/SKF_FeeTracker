import { karateBackendUrl } from "./backend";
import type { FeeTrackStaff } from "./session";

export const PRIVATE_RECEIPT_HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
export function receiptError(message: string, status: number) {
  return Response.json({ success: false, error: message }, { status, headers: PRIVATE_RECEIPT_HEADERS });
}

/** Stream the issued receipt; financial amounts and dates belong to its stored snapshot. */
export async function issuedReceiptResponse(staff: FeeTrackStaff, receiptId: string) {
  const apiKey = process.env.FEETRACK_API_KEY;
  if (!apiKey) return receiptError("Receipt service is not configured.", 503);
  const response = await fetch(karateBackendUrl(`/api/integrations/feetrack/receipts/${encodeURIComponent(receiptId)}`), {
    headers: { "x-feetrack-api-key": apiKey, "x-feetrack-staff-token": staff.sessionToken || "" },
    cache: "no-store", signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    return receiptError(data?.error || "Receipt not available.", response.status >= 400 ? response.status : 502);
  }
  if (!response.headers.get("Content-Type")?.toLowerCase().startsWith("application/pdf")) return receiptError("Receipt service returned an unexpected document.", 502);
  return new Response(response.body, { headers: {
    ...PRIVATE_RECEIPT_HEADERS,
    "Content-Type": "application/pdf",
    "Content-Disposition": response.headers.get("Content-Disposition") || "inline",
  } });
}
