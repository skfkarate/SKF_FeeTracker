import { describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { parseTreasuryAmount, treasuryRequest } from "@/lib/treasury";

describe("Treasury amount entry", () => {
  it.each([
    ["1500", 1500],
    ["1.5k", 1500],
    ["15k", 15000],
    ["1.5l", 150000],
    ["1,50,000", 150000],
    ["₹ 1,500", 1500],
    ["100.00", 100],
  ])("reads %s precisely", (raw, amount) => {
    expect(parseTreasuryAmount(raw)).toBe(amount);
  });
  it.each([
    "-20",
    "0",
    "1,5,00",
    "1.1",
    "1.5001k",
    "Infinity",
    "1e3",
    "10kk",
    "1000001",
    "1 500",
  ])("rejects %s", (raw) => {
    expect(parseTreasuryAmount(raw)).toBeNaN();
  });
  it("retains a retry identifier until confirmation and separates payloads and accounts", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const first = await treasuryRequest("account-a", "charge", { amount: 735 });
    expect(
      (await treasuryRequest("account-a", "charge", { amount: 735 })).id,
    ).toBe(first.id);
    expect(
      (await treasuryRequest("account-a", "charge", { amount: 736 })).id,
    ).not.toBe(first.id);
    expect(
      (await treasuryRequest("account-b", "charge", { amount: 735 })).id,
    ).not.toBe(first.id);
    first.confirmed();
    expect(
      (await treasuryRequest("account-a", "charge", { amount: 735 })).id,
    ).not.toBe(first.id);
    expect(Object.values(sessionStorage).join()).not.toContain("amount");
    vi.unstubAllGlobals();
  });
});
