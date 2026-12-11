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

export type OutstandingFee = {
  id?: string;
  feeType: string;
  status: string;
  monthIndex: number | null;
  year: number;
  amount: number;
  remainingAmount?: number;
};

export function remindableMonthlyAmount(
  student: { paid: boolean; fee: number; monthStatus: string; pendingFees?: OutstandingFee[] },
  month: number,
  year: number,
) {
  const ledgerStatus = normalizeFeeStatus(student.monthStatus);
  if (isPaidStudentPayment(student) || !["pending", "due", "overdue", "rejected", "partial", "partially_paid"].includes(ledgerStatus)) return 0;
  if (Array.isArray(student.pendingFees)) {
    return student.pendingFees
      .filter((fee) => fee.feeType === "monthly" && fee.monthIndex === month && fee.year === year &&
        ["due", "overdue", "rejected", "partial", "partially_paid"].includes(normalizeFeeStatus(fee.status)))
      .reduce((total, fee) => total + positiveAmount(fee.remainingAmount ?? fee.amount), 0);
  }
  // Older roster responses expose the effective amount for the requested month.
  return ["pending", "due", "overdue", "rejected"].includes(ledgerStatus) ? positiveAmount(student.fee) : 0;
}

function positiveAmount(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}
