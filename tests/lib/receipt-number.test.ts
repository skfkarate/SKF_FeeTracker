// Value: protects=official receipt links using a real trimmed receipt id; fails_when=whitespace-only or padded receipt ids produce a broken PDF link; why_new=receipt modal and PDF share this receipt number; seam=none; no_claim=PDF rendering and network fetch (unit test only)
import { describe, expect, it } from "vitest";

import { getReceiptNumber } from "@/lib/receipts/monthly";

describe("getReceiptNumber", () => {
  it("uses a trimmed verified receipt id", () => {
    expect(getReceiptNumber({ id: "stu-1", receiptId: "  REC-123  " }, "MPSC", 9, 2026)).toBe("REC-123");
  });

  it("falls back when the receipt id is whitespace only", () => {
    expect(getReceiptNumber({ id: "stu-1", receiptId: "   " }, "MPSC", 9, 2026)).toBe(
      "SKF-FEE-2026-10-MON-STU1",
    );
  });
});
