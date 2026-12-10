import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchShadowAthletePreview, fetchShadowRows } from "@/lib/ranking-admin-api";

const row = {
  athleteId: "qa-athlete", athleteName: "QA Athlete", skfId: "QA-SKF-001", currentBelt: "green",
  shadowTotalPoints: 630, rank: 1, unresolvedCodes: [],
};
const comparison = {
  athleteId: "qa-athlete", legacyTotalPoints: 90, legacyRank: 4, shadowRank: 1,
  rankMovement: 3, divergenceFlag: "notable",
};
const policy = { policyVersion: "v3-shadow-candidate", activation: "not_activated" };

function mockResponse(data: unknown) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: true, data })));
}

afterEach(() => vi.unstubAllGlobals());

describe("Karate ranking preview contract", () => {
  it("reads canonical movement and totals from the nested Karate comparison", async () => {
    mockResponse({ ...policy, rows: [row], comparison: { ...policy, ranksFollowPolicyOrder: true, rows: [comparison] } });
    const response = await fetchShadowRows();

    expect(response.ok).toBe(true);
    expect(response.data.data.comparison).toEqual([comparison]);
    expect(response.data.data.activation).toBe("not_activated");
    expect(response.data.data.ranksFollowPolicyOrder).toBe(true);
  });

  it("reports an invalid response as unavailable", async () => {
    mockResponse({ ...policy, rows: [row], comparison: {} });

    const response = await fetchShadowRows();
    expect(response.ok).toBe(false);
    expect(response.status).toBe(502);
  });

  it("accepts a shadow row with no active legacy position", async () => {
    const unranked = { ...comparison, legacyRank: null, rankMovement: null };
    mockResponse({ ...policy, rows: [row], comparison: { ...policy, rows: [unranked] } });

    expect((await fetchShadowRows()).data.data.comparison).toEqual([unranked]);
  });

  it("keeps legacy response scores available without marking historical positions as verified", async () => {
    mockResponse({ ...policy, rows: [row], comparison: { ...policy, rows: [comparison] } });

    const response = await fetchShadowRows();
    expect(response.data.data.comparison[0].legacyTotalPoints).toBe(90);
    expect(response.data.data.ranksFollowPolicyOrder).toBe(false);
  });

  it.each([
    { unresolvedDan: null },
    { unresolvedCodes: [5] },
    { developmentPointsByYear: null },
  ])("rejects unsafe fields in an athlete contribution response (%j)", async (invalidSummary) => {
    mockResponse({
      ...policy, skfId: row.skfId, currentBelt: row.currentBelt, legacyAchievementPoints: 90,
      summary: {
        totalPoints: 630, qualificationPoints: 600, competitionPoints: 20, examinationPoints: 0,
        outstandingMeritPoints: 0, developmentPoints: 10, currentBelt: row.currentBelt,
        unresolvedCodes: [], unresolvedDan: [], unresolvedExamLevels: [], developmentPointsByYear: { 2026: 10 },
        ...invalidSummary,
      },
    });

    expect(await fetchShadowAthletePreview(row.skfId)).toMatchObject({ ok: false, status: 502 });
  });
});
