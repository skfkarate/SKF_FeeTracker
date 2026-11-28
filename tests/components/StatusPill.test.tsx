// Value: protects=status pill screen reader labels; fails_when=non-payment statuses are announced as payment status; why_new=shared status pills are used by ledger and non-payment surfaces; seam=none; no_claim=visual styling (component test only)
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import StatusPill from "@/components/ui/StatusPill";

describe("StatusPill", () => {
  it("announces payment statuses as payment status", () => {
    render(<StatusPill status="paid" />);
    expect(screen.getByText("Paid").getAttribute("aria-label")).toBe("Paid payment status");
  });

  it("announces non-payment statuses without the payment qualifier", () => {
    render(<StatusPill status="verifying" />);
    expect(screen.getByText("Verifying").getAttribute("aria-label")).toBe("Verifying status");
  });

  it("keeps an explicit aria label when supplied", () => {
    render(<StatusPill status="neutral" label="Live" ariaLabel="Live gallery" />);
    expect(screen.getByText("Live").getAttribute("aria-label")).toBe("Live gallery");
  });
});
