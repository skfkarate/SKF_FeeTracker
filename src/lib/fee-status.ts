/** Shared status helpers for FeeTrack payment and ledger flows. */

export function normalizeFeeStatus(status?: string | null): string {
  return status?.trim().toLowerCase() ?? "";
}

export function isPaidMonthStatus(status?: string | null): boolean {
  return normalizeFeeStatus(status) === "paid";
}

export function isPendingMonthStatus(status?: string | null): boolean {
  const normalized = normalizeFeeStatus(status);
  return normalized === "pending" || normalized === "pending verification";
}

export function isPaidStudentPayment(
  student: { paid?: boolean; monthStatus?: string | null } | null | undefined,
): boolean {
  if (!student) return false;
  return student.paid === true || isPaidMonthStatus(student.monthStatus);
}

export function isPaidFeeRecordStatus(status?: string | null): boolean {
  return normalizeFeeStatus(status) === "paid";
}
