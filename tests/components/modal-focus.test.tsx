// Value: protects=modal overlays keep keyboard focus inside and return it to the opener; fails_when=Tab escapes into the page behind a dialog or Escape drops focus on the body; why_new=shared Sheet and GlobalSearch overlays need the same focus contract; seam=none; no_claim=visual motion and production data loading (component tests only)
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import GlobalSearch from "@/components/common/GlobalSearch";
import Sheet from "@/components/ui/Sheet";

function SheetHarness({ onClose = () => {} }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>open sheet</button>
      <Sheet open={open} title="Row actions" onClose={() => { onClose(); setOpen(false); }}>
        <button type="button">inside one</button>
        <button type="button">inside two</button>
      </Sheet>
    </>
  );
}

const routerMock = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerMock.push }),
}));

vi.mock("@/lib/api", () => ({
  getStudents: vi.fn().mockResolvedValue([]),
}));

describe("modal focus behavior", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.style.overflow = "";
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.style.overflow = "";
  });

  it("keeps Tab inside a Sheet and restores focus on Escape", () => {
    const onClose = vi.fn();
    render(<SheetHarness onClose={onClose} />);
    const opener = screen.getByRole("button", { name: "open sheet" });
    opener.focus();
    fireEvent.click(opener);

    act(() => {
      vi.advanceTimersByTime(0);
    });

    const closeButton = screen.getByRole("button", { name: "Close sheet" });
    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "inside two" }));

    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(document.activeElement).toBe(opener);
  });

  it("focuses the GlobalSearch input and returns focus to the trigger on Escape", async () => {
    render(<GlobalSearch />);
    const trigger = screen.getByRole("button", { name: "Open student search" });
    trigger.focus();
    fireEvent.click(trigger);

    await act(async () => {
      vi.advanceTimersByTime(80);
      await Promise.resolve();
    });

    const input = screen.getByLabelText("Search by name or SKF ID");
    expect(document.activeElement).toBe(input);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(0);
      await Promise.resolve();
    });
    expect(document.activeElement).toBe(trigger);
  });
});
