import { describe, expect, it } from "vitest";
import type { Student } from "@/lib/api";
import { beltColorKey, beltKey } from "@/lib/belt-registry";
import { summarizeMonthlyRoster } from "@/lib/api";
import { remindableMonthlyAmount } from "@/lib/fee-status";
import { cleanIndianPhone, DEFAULT_FEE_REMINDER_TEMPLATE, feeReminderWhatsAppUrl } from "@/lib/fee-reminder-message";
import { buildBirthdayItems, dateKey, startOfToday } from "@/lib/timeline";

const student: Student = {
  id: "QA-1", name: "Anika Rao", parentName: "Asha", status: "Active",
  fee: 1200, originalFee: 1600, creditApplied: 400, paid: false, monthStatus: "Pending",
  phone: "+91 98765 43210", whatsapp: "", dateOfBirth: "2012-01-01", email: "", joinMonth: 0,
  pendingFees: [
    { feeType: "monthly", status: "partial", amount: 1200, remainingAmount: 700, monthIndex: 0, year: 2027 },
    { feeType: "monthly", status: "due", amount: 450, monthIndex: 11, year: 2026 },
    { feeType: "tournament", status: "due", amount: 3000, monthIndex: 0, year: 2027 },
  ],
};

describe("mobile reminder eligibility and amounts", () => {
  it("uses the remaining monthly amount and isolates event fees and other periods", () => {
    expect(remindableMonthlyAmount(student, 0, 2027)).toBe(700);
    expect(remindableMonthlyAmount(student, 11, 2026)).toBe(450);
    expect(remindableMonthlyAmount(student, 0, 2026)).toBe(0);
    expect(summarizeMonthlyRoster([student], 0, 2027)).toMatchObject({ pendingCount: 1, pendingAmount: 700 });
  });

  it("respects proof review, paid and waived states without double-subtracting adjustments", () => {
    expect(remindableMonthlyAmount({ ...student, monthStatus: "Pending Verification" }, 0, 2027)).toBe(0);
    expect(remindableMonthlyAmount({ ...student, paid: true }, 0, 2027)).toBe(0);
    expect(remindableMonthlyAmount({ ...student, pendingFees: [], monthStatus: "N/A" }, 0, 2027)).toBe(0);
    expect(remindableMonthlyAmount({ ...student, pendingFees: undefined }, 0, 2027)).toBe(1200);
  });

  it("uses the validated recipient and exact amount, branch and year in the message", () => {
    const context = { branch: "MPSC", monthIndex: 0, year: 2027 };
    const url = new URL(feeReminderWhatsAppUrl(DEFAULT_FEE_REMINDER_TEMPLATE + "\n{branch}", student, context));
    expect(url.origin + url.pathname).toBe("https://wa.me/919876543210");
    expect(url.searchParams.get("text")).toContain("*₹700* for *Anika Rao* is pending for January 2027.");
    expect(url.searchParams.get("text")).toContain("MP SPORTS CLUB");
    expect(feeReminderWhatsAppUrl(DEFAULT_FEE_REMINDER_TEMPLATE, { ...student, whatsapp: "012345" }, context)).toBe("");
  });

  it.each(["+44 9876543210", "9876543210 ext 7", "9198765432101", "8976", "9876543210,9876543211", "1112345678"])("rejects malformed or foreign number %s", (phone) => {
    expect(cleanIndianPhone(phone)).toBe("");
  });
});

it("compares birthday dates at the India year boundary and keeps contact details out of timeline items", () => {
  const today = startOfToday(new Date("2026-12-31T18:31:00Z"));
  expect(dateKey(today)).toBe("2027-01-01");
  const [item] = buildBirthdayItems(today.getFullYear(), "MPSC", [student]);
  expect(item).toMatchObject({ dateKey: "2027-01-01", studentId: student.id, turning: 15 });
  expect(JSON.stringify(item)).not.toContain(student.phone);
});

it("shows legacy belt colors without resolving an ambiguous rank", () => {
  expect(beltColorKey("Green Belt")).toBe("green");
  expect(beltColorKey("Brown")).toBe("brown");
  expect(beltKey("Green Belt")).toBe("");
});
