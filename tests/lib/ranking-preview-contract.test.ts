import { describe, expect, it, vi } from "vitest";
import { fetchShadowRows } from "@/lib/ranking-admin-api";

const row = { athleteId: "qa-athlete", shadowTotalPoints: 630, unresolvedCodes: [] };
const comparison = { athleteId: "qa-athlete", legacyTotalPoints: 90, shadowRank: 1, rankMovement: 3 };

describe("Karate ranking preview contract", () => {
  it("reads canonical movement and totals from the nested Karate comparison", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      success: true,
      data: {
        activation: "not_activated",
        rows: [row],
        comparison: { activation: "not_activated", rows: [comparison] },
      },
    })));
    const response = await fetchShadowRows();

    expect(response.ok).toBe(true);
    expect(response.data.data.comparison).toEqual([comparison]);
    expect(response.data.data.activation).toBe("not_activated");
  });

  it("reports an invalid response as unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      success: true, data: { activation: "not_activated", rows: [row], comparison: {} },
    })));

    const response = await fetchShadowRows();
    expect(response.ok).toBe(false);
    expect(response.status).toBe(502);
  });
});
