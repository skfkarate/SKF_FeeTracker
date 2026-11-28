// Value: protects=arrow navigation rolling across month/year boundaries; fails_when=December next stays in the same year, January previous goes below one or an out-of-range year jumps backwards; why_new=month arrows must follow calendar order on every fee page; seam=none; no_claim=visual styling and real backend navigation (component test only)
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import MonthSelector from "@/components/common/MonthSelector";
import { MAX_FEE_YEAR } from "@/lib/fee-year";

describe("MonthSelector", () => {
  it("rolls December forward into the next year", () => {
    const onPeriodChange = vi.fn();
    render(<MonthSelector selectedMonth={11} year={2026} onPeriodChange={onPeriodChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(onPeriodChange).toHaveBeenCalledWith(0, 2027);
  });

  it("rolls January backward into the previous year", () => {
    const onPeriodChange = vi.fn();
    render(<MonthSelector selectedMonth={0} year={2027} onPeriodChange={onPeriodChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(onPeriodChange).toHaveBeenCalledWith(11, 2026);
  });

  it("keeps calendar order for a future query year", () => {
    const onPeriodChange = vi.fn();
    render(<MonthSelector selectedMonth={11} year={2028} onPeriodChange={onPeriodChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(onPeriodChange).toHaveBeenCalledWith(0, 2029);
  });

  it("disables next at the normalized maximum year", () => {
    const onPeriodChange = vi.fn();
    render(
      <MonthSelector
        selectedMonth={11}
        year={MAX_FEE_YEAR}
        onPeriodChange={onPeriodChange}
      />,
    );

    const next = screen.getByRole("button", { name: "Next month" }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.click(next);
    expect(onPeriodChange).not.toHaveBeenCalled();
  });
});
