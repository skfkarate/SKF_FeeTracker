// Value: protects=sideways fee-period rail keeps years numeric, offers 2027 and moves month with year; fails_when=year rail drops 2027, renders an FY label, sends a string year or ignores month selection; why_new=branch list replaced the FY/month control with this rail; seam=none; no_claim=visual styling and real URL navigation (component test only)
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import PeriodScroller from "@/components/common/PeriodScroller";

describe("PeriodScroller", () => {
  it("renders numeric years without an FY label and keeps 2027 selectable", () => {
    render(<PeriodScroller month={10} year={2026} onChange={() => {}} />);

    expect(screen.getByRole("listbox", { name: "Fee year" })).toBeDefined();
    expect(screen.getByRole("option", { name: "Year 2027" })).toBeDefined();
    expect(screen.queryByText(/FY /)).toBeNull();
  });

  it("reports numeric year and month changes", () => {
    const onChange = vi.fn();
    render(<PeriodScroller month={10} year={2026} onChange={onChange} />);

    fireEvent.click(screen.getByRole("option", { name: "Year 2027" }));
    expect(onChange).toHaveBeenCalledWith(10, 2027);

    fireEvent.click(screen.getByRole("option", { name: "Mar 2026" }));
    expect(onChange).toHaveBeenCalledWith(2, 2026);
  });

  it("marks the selected year and month", () => {
    render(<PeriodScroller month={10} year={2027} onChange={() => {}} />);

    expect(screen.getByRole("option", { name: "Year 2027" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("option", { name: "Nov 2027" }).getAttribute("aria-selected")).toBe("true");
  });
});
