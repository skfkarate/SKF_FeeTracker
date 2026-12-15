import { cookies } from "next/headers";
import { FEETRACK_SESSION_COOKIE, readFeeTrackSession } from "@/lib/server/session";
import { issuedReceiptResponse, receiptError } from "@/lib/server/receipt-response";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, context: { params: Promise<{ receiptId: string }> }) {
  try {
    const staff = readFeeTrackSession((await cookies()).get(FEETRACK_SESSION_COOKIE)?.value);
    if (!staff) return receiptError("Session expired. Sign in again.", 401);
    const receiptId = String((await context.params).receiptId || "").trim();
    if (!receiptId) return receiptError("Receipt ID is required.", 400);
    return await issuedReceiptResponse(staff, receiptId);
  } catch (error) { return receiptError(error instanceof Error ? error.message : "Receipt failed.", 502); }
}
