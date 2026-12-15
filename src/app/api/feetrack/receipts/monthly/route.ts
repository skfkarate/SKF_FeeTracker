import { cookies } from "next/headers";
import { FEE_START_YEAR, MAX_FEE_YEAR } from "@/lib/fee-year";
import { callKarateBackend, KarateBackendError } from "@/lib/server/backend";
import { FEETRACK_SESSION_COOKIE, readFeeTrackSession } from "@/lib/server/session";
import { issuedReceiptResponse, receiptError } from "@/lib/server/receipt-response";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type ReceiptStudent = { id: string; paid?: boolean; monthStatus?: string; receiptId?: string | null };
type StudentsResponse = { students?: ReceiptStudent[]; data?: ReceiptStudent[] | { students?: ReceiptStudent[] } };
export async function GET(request: Request) {
  try {
    const staff = readFeeTrackSession((await cookies()).get(FEETRACK_SESSION_COOKIE)?.value);
    if (!staff) return receiptError("Session expired. Sign in again.", 401);
    const query = new URL(request.url).searchParams;
    const studentId = query.get("studentId")?.trim();
    const branch = query.get("branch")?.trim();
    const month = Number(query.get("month"));
    const year = Number(query.get("year"));
    if (!studentId || !branch) return receiptError("Student ID and branch are required.", 400);
    if (!query.has("month") || !Number.isInteger(month) || month < 0 || month > 11 || !Number.isInteger(year) || year < FEE_START_YEAR || year > MAX_FEE_YEAR) return receiptError("A valid fee month and year are required.", 400);
    const response = await callKarateBackend<StudentsResponse>({ action: "get_students", branch, month, year, staff });
    const students = response.students ?? (Array.isArray(response.data) ? response.data : response.data?.students) ?? [];
    const student = students.find(row => String(row.id).trim() === studentId);
    if (!student) return receiptError("Student not found for this period.", 404);
    if (student.monthStatus?.trim().toLowerCase() !== "paid" && !student.paid) return receiptError("A receipt is available only after payment is verified.", 409);
    const receiptId = student.receiptId?.trim();
    if (!receiptId) return receiptError("Payment is recorded, but its receipt has not been issued yet. Refresh the ledger before trying again.", 409);
    return await issuedReceiptResponse(staff, receiptId);
  } catch (error) {
    return receiptError(error instanceof Error ? error.message : "Receipt unavailable.", error instanceof KarateBackendError ? error.status : 502);
  }
}
