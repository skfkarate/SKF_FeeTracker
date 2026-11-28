import type { Student } from "@/lib/api";

/**
 * Resume keeps the student's ongoing monthly fee. A manual edit for the
 * selected month is a different value and must not become the new base.
 */
export function getResumeBaseMonthlyFee(
  student: Pick<Student, "baseMonthlyFee" | "originalFee" | "fee">,
): number | undefined {
  return student.baseMonthlyFee ?? student.originalFee ?? student.fee ?? undefined;
}
