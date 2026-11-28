// Value: protects=change notifications stay consistent, bounded and self-dismissing; fails_when=toasts stack without limit, duplicate messages repeat, manual dismiss breaks or auto-dismiss uses the wrong timing; why_new=status changes now share one toast surface with type-specific semantics; seam=none; no_claim=visual styling and real mutation flows (component test only)
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastContainer } from "@/components/common/ToastContainer";
import { TOAST_DURATION, ToastProvider, useToast } from "@/lib/use-toast";

function Harness() {
  const { toast } = useToast();
  return (
    <>
      <button type="button" onClick={() => toast("Saved", "success")}>save</button>
      <button type="button" onClick={() => toast("Failed", "error")}>fail</button>
      <button type="button" onClick={() => toast("Note")}>note</button>
      <button type="button" onClick={() => toast("Another")}>another</button>
      <ToastContainer />
    </>
  );
}

describe("ToastContainer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("suppresses duplicate messages and caps the stack at three", () => {
    render(<ToastProvider><Harness /></ToastProvider>);

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    fireEvent.click(screen.getByRole("button", { name: "save" }));
    fireEvent.click(screen.getByRole("button", { name: "fail" }));
    fireEvent.click(screen.getByRole("button", { name: "note" }));

    const cards = () => document.querySelectorAll(".toast-card");
    expect(cards()).toHaveLength(3);
    expect(screen.getAllByText("Saved")).toHaveLength(1);
    expect(screen.getByText("Failed")).toBeDefined();
    expect(screen.getByText("Note")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "another" }));
    expect(cards()).toHaveLength(3);
    expect(screen.queryByText("Saved")).toBeNull();
    expect(screen.getByText("Note")).toBeDefined();
    expect(screen.getByText("Another")).toBeDefined();
  });

  it("uses alert semantics for errors and status semantics elsewhere", () => {
    render(<ToastProvider><Harness /></ToastProvider>);

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    fireEvent.click(screen.getByRole("button", { name: "fail" }));

    const alert = screen.getByRole("alert");
    expect(alert.getAttribute("aria-live")).toBe("assertive");
    expect(alert.getAttribute("data-type")).toBe("error");
    expect(screen.getByText("Saved").closest("[role]")?.getAttribute("role")).toBe("status");
    expect(screen.getByText("Saved").closest("[aria-live]")?.getAttribute("aria-live")).toBe("polite");
  });

  it("dismisses manually and auto-dismisses each type on its own schedule", () => {
    render(<ToastProvider><Harness /></ToastProvider>);

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    fireEvent.click(screen.getByRole("button", { name: "fail" }));

    fireEvent.click(screen.getByRole("button", { name: "Dismiss success notification" }));
    expect(screen.queryByText("Saved")).toBeNull();
    expect(screen.getByText("Failed")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION.success - 1);
    });
    expect(screen.getByText("Failed")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByText("Failed")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION.error - TOAST_DURATION.success - 1);
    });
    expect(screen.getByText("Failed")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText("Failed")).toBeNull();
    expect(document.querySelector(".toast-card")).toBeNull();
  });
});
