// Value: protects=case-normalized paid/pending status checks; fails_when=backend status casing or Pending Verification is misclassified; why_new=payment UI now relies on shared status helpers; seam=none; no_claim=none beyond protects
import { describe, expect, it } from "vitest";

import {
  isPaidFeeRecordStatus,
  isPaidMonthStatus,
  isPaidStudentPayment,
  isPendingMonthStatus,
  normalizeFeeStatus,
} from "@/lib/fee-status";

describe("fee status helpers", () => {
  it("normalizes whitespace and case", () => {
    expect(normalizeFeeStatus("  Paid  ")).toBe("paid");
    expect(normalizeFeeStatus(undefined)).toBe("");
  });

  it("recognizes paid month statuses regardless of case", () => {
    expect(isPaidMonthStatus("PAID")).toBe(true);
    expect(isPaidMonthStatus(" pending ")).toBe(false);
  });

  it("recognizes both pending verification labels", () => {
    expect(isPendingMonthStatus("Pending")).toBe(true);
    expect(isPendingMonthStatus("Pending Verification")).toBe(true);
    expect(isPendingMonthStatus("Paid")).toBe(false);
  });

  it("treats either paid boolean or paid month status as paid", () => {
    expect(isPaidStudentPayment({ paid: true, monthStatus: "N/A" })).toBe(true);
    expect(isPaidStudentPayment({ paid: false, monthStatus: "Paid" })).toBe(true);
    expect(isPaidStudentPayment({ paid: false, monthStatus: "Pending Verification" })).toBe(false);
    expect(isPaidStudentPayment(null)).toBe(false);
  });

  it("recognizes paid fee records regardless of case", () => {
    expect(isPaidFeeRecordStatus("PAID")).toBe(true);
    expect(isPaidFeeRecordStatus("pending_verification")).toBe(false);
  });
});
