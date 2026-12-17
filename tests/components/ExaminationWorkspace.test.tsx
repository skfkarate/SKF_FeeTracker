import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ExaminationWorkspace from "@/components/tournament/ExaminationWorkspace";

const api = vi.hoisted(() => ({
  getEventCollections: vi.fn(),
  listGradingAttempts: vi.fn().mockResolvedValue({ attempts: [], promotions: [] }),
  recordGradingAttempt: vi.fn().mockResolvedValue({ alreadyRecorded: false }),
  approveGradingPromotion: vi.fn(),
  reviewPriorQualification: vi.fn(),
  syncBeltExamParticipants: vi.fn(),
}));

vi.mock("@/lib/api", () => api);
vi.mock("@/lib/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

function openAssessment(qualificationTarget: string | null) {
  api.getEventCollections.mockResolvedValue({
    events: [{ event: {
      id: "exam", name: "Dan exam", date: "2026-12-21", certificateCategory: "D",
      participants: [
        { id: "p", skfId: "A", athleteName: "Test A", belt: "black", qualificationTarget },
        { id: "q", skfId: "B", athleteName: "Test B", qualificationTarget: "Shodan", registrationWithdrawn: true },
      ],
    } }],
  });
  render(<ExaminationWorkspace eventId="exam" year={2026} role="admin" initialSection="assessment" />);
}

describe("Dan assessment", () => {
  it("requires a real outcome and explicit predecessor, then records only the roster target", async () => {
    openAssessment("Nidan");
    const selector = await screen.findByLabelText("Registered candidate");
    expect(selector.textContent).not.toContain("Test B");
    fireEvent.change(selector, { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Record assessment" }));
    const record = await screen.findByRole("button", { name: "Record attempt" });
    fireEvent.click(record);
    expect(api.recordGradingAttempt).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Outcome/), { target: { value: "pass" } });
    fireEvent.click(record);
    expect(api.recordGradingAttempt).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Verified previous/), { target: { value: "Shodan" } });
    fireEvent.click(record);
    await waitFor(() => expect(api.recordGradingAttempt).toHaveBeenCalledWith("exam", expect.objectContaining({
      skfId: "A", previousBelt: "Shodan", attemptedBelt: "Nidan", resultStatus: "pass", promotionType: "single",
    })));
    expect(api.reviewPriorQualification).not.toHaveBeenCalled();
    expect(api.approveGradingPromotion).not.toHaveBeenCalled();
    expect(api.syncBeltExamParticipants).not.toHaveBeenCalled();
  });

  it("does not derive a missing Dan target from a generic black belt", async () => {
    openAssessment(null);
    fireEvent.change(await screen.findByLabelText("Registered candidate"), { target: { value: "A" } });
    expect(screen.getByRole("button", { name: "Record assessment" }).hasAttribute("disabled")).toBe(true);
  });
});
