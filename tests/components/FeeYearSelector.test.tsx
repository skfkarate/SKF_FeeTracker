// Value: protects=accessible fee-year selector emits numeric years and keeps current year selectable; fails_when=option list drops current year or onChange sends a string; why_new=year selector is shared across fee pages; seam=none; no_claim=visual styling and real navigation (component test only)
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import FeeYearSelector from "@/components/common/FeeYearSelector";

describe("FeeYearSelector", () => {
  it("offers the supplied years and reports numeric changes", () => {
    const onChange = vi.fn();

    render(<FeeYearSelector year={2026} onChange={onChange} options={[2027, 2026, 2025]} />);

    const select = screen.getByRole("combobox", { name: "Fee year" });
    expect(screen.getByRole("option", { name: "FY 2027" })).toBeDefined();

    fireEvent.change(select, { target: { value: "2027" } });
    expect(onChange).toHaveBeenCalledWith(2027);
  });

  it("keeps the current year selectable when it is not in the default options", () => {
    render(<FeeYearSelector year={2028} onChange={() => {}} options={[2027, 2026]} />);

    expect(screen.getByRole("option", { name: "FY 2028" })).toBeDefined();
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Fee year" }).value).toBe("2028");
  });
});
