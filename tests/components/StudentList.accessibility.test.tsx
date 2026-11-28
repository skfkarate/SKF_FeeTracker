// Value: fee rows keep long-press/right-click actions while gaining visible status and keyboard access; fails_when=status is action-only or keyboard users cannot open row actions; why_new=circular orbs replaced worded status pills; seam=rendered StudentList with mocked data services; no_claim=real payments, receipts and backend verification
import { createElement, type ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import StudentList from "@/app/students/[branch]/StudentList";

const { push, getStudents, getStudentAvailableCredits } = vi.hoisted(() => ({
  push: vi.fn(),
  getStudents: vi.fn(),
  getStudentAvailableCredits: vi.fn(),
}));

const paidStudent = {
  id: "SKF25MP001",
  name: "Asha Rao",
  parentName: "Parent",
  status: "Active",
  fee: 2500,
  phone: "",
  whatsapp: "",
  dateOfBirth: "",
  email: "",
  paid: true,
  monthStatus: "Paid",
  joinMonth: 0,
  receiptId: "RCP-2026-001",
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams("month=10&year=2026"),
}));

vi.mock("@/lib/client-auth", () => ({
  useFeeTrackAuth: () => ({ user: { username: "tester" }, checking: false }),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    getStudents,
    getStudentAvailableCredits,
  };
});

vi.mock("@/lib/use-toast", () => ({
  useToast: () => ({ toast: vi.fn(), dismiss: vi.fn(), toasts: [] }),
}));

vi.mock("@/components/ui/PageShell", () => ({
  default: ({ children }: { children: ReactNode }) =>
    createElement("main", null, children),
}));

vi.mock("@/components/common/AccountMenu", () => ({ default: () => null }));
vi.mock("@/components/common/GlobalSearch", () => ({ default: () => null }));
vi.mock("@/components/common/NotificationBell", () => ({ default: () => null }));
vi.mock("@/components/common/PeriodScroller", () => ({ default: () => null }));
vi.mock("@/components/receipts/MonthlyFeeReceipt", () => ({ default: () => null }));

async function renderPaidRow() {
  render(<StudentList branch="MPSC" />);
  return screen.findByRole("button", {
    name: "Open profile for Asha Rao. Fee paid; receipt available.",
  });
}

describe("StudentList accessible fee rows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getStudents.mockResolvedValue([paidStudent]);
    getStudentAvailableCredits.mockResolvedValue({ credits: [] });
  });

  it("shows the payment status word and announces status on the row and orb", async () => {
    const row = await renderPaidRow();

    expect(screen.getByText("Paid")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Fee paid for Asha Rao. View receipt." }),
    ).toBeDefined();

    fireEvent.keyDown(row, { key: "Enter" });
    expect(push).toHaveBeenCalledWith(
      expect.stringContaining("/students/MPSC/SKF25MP001"),
    );
  });

  it("opens the existing row actions with Shift+F10", async () => {
    const row = await renderPaidRow();
    row.focus();

    fireEvent.keyDown(row, { key: "F10", shiftKey: true });

    const dialog = await screen.findByRole("dialog", { name: "Asha Rao" });
    expect(dialog.textContent).toContain("MANAGE MONTHLY FEE");
    await waitFor(() => {
      expect(document.activeElement?.textContent).toContain("MANAGE MONTHLY FEE");
    });

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Asha Rao" })).toBeNull();
  });

  it("preserves right-click access to row actions", async () => {
    const row = await renderPaidRow();

    fireEvent.contextMenu(row);
    expect(await screen.findByRole("dialog", { name: "Asha Rao" })).toBeDefined();
  });

  it("preserves long-press access to row actions", async () => {
    const row = await renderPaidRow();

    fireEvent.mouseDown(row);
    await waitFor(
      () => expect(screen.getByRole("dialog", { name: "Asha Rao" })).toBeDefined(),
      { timeout: 1000 },
    );
  });
});
