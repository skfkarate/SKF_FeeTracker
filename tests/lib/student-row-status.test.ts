// Value: every fee row exposes one visible status word and one accessible status sentence; fails_when=paid or verification rows describe only the receipt action; why_new=fee rows moved from words to circular status orbs; seam=pure status mapping; no_claim=visual styling and real mutation flows
import { describe, expect, it } from "vitest";

import type { Student } from "@/lib/api";
import {
  getStudentRowStatus,
  shouldOpenStudentActions,
} from "@/lib/student-row-status";

const baseStudent: Student = {
  id: "SKF25MP001",
  name: "Asha Rao",
  parentName: "Parent",
  status: "Active",
  fee: 2500,
  phone: "",
  whatsapp: "",
  dateOfBirth: "",
  email: "",
  paid: false,
  monthStatus: "Pending",
  joinMonth: 0,
};

describe("getStudentRowStatus", () => {
  it("announces paid rows before describing the receipt action", () => {
    const status = getStudentRowStatus({
      ...baseStudent,
      paid: true,
      monthStatus: "Paid",
      receiptId: "RCP-2026-001",
    });

    expect(status).toEqual({
      word: "Paid",
      statusLabel: "Fee paid; receipt available.",
      tone: "paid",
    });
  });

  it("distinguishes installment and receipt-unavailable paid rows", () => {
    expect(
      getStudentRowStatus({
        ...baseStudent,
        paid: true,
        monthStatus: "Paid",
        isExamInstallment: true,
        receiptId: null,
      }),
    ).toMatchObject({ word: "Paid", tone: "paid" });

    expect(
      getStudentRowStatus({
        ...baseStudent,
        paid: true,
        monthStatus: "Paid",
        receiptId: null,
      }).statusLabel,
    ).toBe("Fee paid; receipt unavailable.");
  });

  it("keeps the status word aligned with the rendered payment orb", () => {
    expect(
      getStudentRowStatus({
        ...baseStudent,
        paid: true,
        monthStatus: "Break",
        receiptId: "RCP-2026-002",
      }),
    ).toMatchObject({ word: "Paid", tone: "paid" });
  });

  it("gives verification, break, discontinued and due rows a word", () => {
    expect(
      getStudentRowStatus({ ...baseStudent, monthStatus: "Pending Verification" }),
    ).toMatchObject({ word: "Verifying", tone: "pending" });
    expect(
      getStudentRowStatus({ ...baseStudent, monthStatus: "Break" }),
    ).toMatchObject({ word: "Break", tone: "neutral" });
    expect(
      getStudentRowStatus({ ...baseStudent, monthStatus: "Discontinued" }),
    ).toMatchObject({ word: "Discontinued", tone: "neutral" });
    expect(getStudentRowStatus(baseStudent)).toMatchObject({
      word: "Due",
      tone: "pending",
    });
  });
});

describe("shouldOpenStudentActions", () => {
  it("maps both keyboard equivalents to the long-press action menu", () => {
    expect(shouldOpenStudentActions({ key: "F10", shiftKey: true })).toBe(true);
    expect(shouldOpenStudentActions({ key: "ContextMenu", shiftKey: false })).toBe(true);
    expect(shouldOpenStudentActions({ key: "Enter", shiftKey: false })).toBe(false);
    expect(shouldOpenStudentActions({ key: "F10", shiftKey: false })).toBe(false);
  });
});
