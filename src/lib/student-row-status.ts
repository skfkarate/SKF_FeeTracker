import type { Student } from "@/lib/api";
import { isPaidStudentPayment, normalizeFeeStatus } from "@/lib/fee-status";

export type StudentRowStatusTone = "paid" | "pending" | "neutral";

export interface StudentRowStatus {
  word: string;
  statusLabel: string;
  tone: StudentRowStatusTone;
}

/**
 * One visible word and one accessible status sentence for every student row.
 * Payment state is read from the same helpers used by the ledger so the orb,
 * the row label and the numeric totals cannot disagree.
 */
export function getStudentRowStatus(student: Student): StudentRowStatus {
  const monthStatus = normalizeFeeStatus(student.monthStatus);

  if (isPaidStudentPayment(student)) {
    if (student.receiptId?.trim()) {
      return {
        word: "Paid",
        statusLabel: "Fee paid; receipt available.",
        tone: "paid",
      };
    }

    return {
      word: "Paid",
      statusLabel: "Fee paid; receipt unavailable.",
      tone: "paid",
    };
  }

  if (monthStatus === "pending verification" || monthStatus === "pending_verification") {
    return {
      word: "Verifying",
      statusLabel: "Payment proof waiting for review.",
      tone: "pending",
    };
  }

  if (monthStatus === "n/a" || monthStatus === "waived") {
    return { word: "Exempt", statusLabel: "No monthly fee is due.", tone: "neutral" };
  }

  if (monthStatus === "break") {
    return { word: "Break", statusLabel: "On break this month.", tone: "neutral" };
  }

  if (monthStatus === "discontinued") {
    return { word: "Discontinued", statusLabel: "Discontinued.", tone: "neutral" };
  }

  return { word: "Due", statusLabel: "Fee due.", tone: "pending" };
}

/** Keyboard equivalents for the existing long-press / right-click row menu. */
export function shouldOpenStudentActions(event: {
  key: string;
  shiftKey?: boolean;
}): boolean {
  return event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey === true);
}
