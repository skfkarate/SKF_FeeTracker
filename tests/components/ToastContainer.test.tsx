// Value: protects=change notifications stay consistent, bounded and self-dismissing; fails_when=toasts stack without limit, duplicate messages repeat, manual dismiss breaks or auto-dismiss never fires; why_new=status changes now share one toast surface; seam=none; no_claim=visual styling and real mutation flows (component test only)
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastContainer } from "@/components/common/ToastContainer";
import { ToastProvider, useToast } from "@/lib/use-toast";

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

    const status = screen.getByRole("status");
    expect(status.querySelectorAll(".toast-card")).toHaveLength(3);
    expect(screen.getAllByText("Saved")).toHaveLength(1);
    expect(screen.getByText("Failed")).toBeDefined();
    expect(screen.getByText("Note")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "another" }));
    expect(status.querySelectorAll(".toast-card")).toHaveLength(3);
    expect(screen.queryByText("Saved")).toBeNull();
    expect(screen.getByText("Note")).toBeDefined();
    expect(screen.getByText("Another")).toBeDefined();
  });

  it("dismisses on click and after the timeout", () => {
    render(<ToastProvider><Harness /></ToastProvider>);

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    fireEvent.click(screen.getByRole("button", { name: "fail" }));

    fireEvent.click(screen.getAllByRole("button", { name: "Dismiss notification" })[0]);
    expect(screen.queryByText("Saved")).toBeNull();
    expect(screen.getByText("Failed")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByText("Failed")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
