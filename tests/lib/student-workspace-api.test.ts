// Value: protects=server-authoritative student directory and workspace contracts; fails_when=search loses pagination/filters, a failed finance read becomes zero balance, or profile edit drops the concurrency snapshot; why_new=the student workspace reads four separate authoritative sources; seam=none; no_claim=backend authorization (fetch is mocked)
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getStudentDocuments,
  getStudentFinance,
  getStudentProfile,
  getStudentSporting,
  invalidateCache,
  listStudentBranches,
  searchStudents,
  updateStudentProfile,
} from "@/lib/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const PROFILE = {
  skfId: "SKF24001",
  name: "Test Student",
  firstName: "Test",
  lastName: "Student",
  parentName: "Parent",
  phone: "9876543210",
  email: "",
  dateOfBirth: "2015-01-01",
  gender: "female",
  branch: "M P Sports Club",
  belt: "brown-i",
  status: "active",
  joinDate: "2024-01-10",
  batch: "",
  photoPath: null,
  hasPhoto: false,
  updatedAt: "2026-01-01T00:00:00.000Z",
  meta: {
    rowVersion: "2026-01-01T00:00:00.000Z",
    expected: { first_name: "Test", last_name: "Student" },
  },
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  invalidateCache();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

describe("student directory contract", () => {
  it("sends every filter and page so the server can paginate", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: { items: [], total: 0, page: 2, pageSize: 20, hasMore: false, branches: [] },
      }),
    );

    await searchStudents({
      query: "Meera",
      branch: "M P Sports Club",
      belt: "brown-i",
      status: "active",
      page: 2,
      pageSize: 20,
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({
      action: "search_students",
      query: "Meera",
      branch: "M P Sports Club",
      belt: "brown-i",
      status: "active",
      page: 2,
      pageSize: 20,
    });
  });

  it("surfaces a failed directory read instead of an empty list", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ success: false, error: "Student search failed." }, 200),
    );
    await expect(searchStudents({ query: "Meera" })).rejects.toThrow("Student search failed.");
  });

  it("reads branch options from the authorized server list", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: { branches: [{ value: "M P Sports Club", label: "M P Sports Club" }] },
      }),
    );
    await expect(listStudentBranches()).resolves.toEqual([
      { value: "M P Sports Club", label: "M P Sports Club" },
    ]);
  });
});

describe("student workspace reads", () => {
  it("opens one student by SKF ID through the authoritative profile action", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: PROFILE }));
    const profile = await getStudentProfile("SKF24001");
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({ action: "get_student_profile", skfId: "SKF24001" });
    expect(profile.skfId).toBe("SKF24001");
  });

  it("keeps finance as a read action and never fabricates a zero balance", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ success: false, error: "Financial ledger is unavailable." }, 200),
    );
    await expect(getStudentFinance("SKF24001", 2027)).rejects.toThrow(
      "Financial ledger is unavailable.",
    );
  });

  it("requests finance for the selected fee year", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: {
          available: true,
          year: 2027,
          profile: {},
          billingProfile: null,
          summary: {
            monthlyBilled: 0,
            eventBilled: 0,
            obligationsTotal: 0,
            paidTotal: 0,
            outstandingTotal: 0,
            outstandingPayableTotal: 0,
            outstandingCount: 0,
            outstandingByStatus: {},
            currentMonthApplicable: false,
            currentMonth: null,
            currentMonthRecorded: false,
          },
          monthly: [],
          events: [],
          payments: [],
          receipts: [],
          auditTrail: [],
        },
      }),
    );
    await getStudentFinance("SKF24001", 2027);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({ action: "get_student_finance", skfId: "SKF24001", year: 2027 });
  });

  it("reads sporting history and documents as separate actions", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          data: {
            qualification: { available: true, awardedBelt: "brown-i" },
            attempts: [],
            attemptsAvailable: true,
            tournaments: [],
            examinations: [],
            recognitions: [],
            otherEvents: [],
            pointsAuthorities: {
              canonicalStored: { available: true, points: 120 },
              durableLedger: { available: false, points: null },
              reward: { available: true, points: 30 },
              lifetimeReward: { available: true, points: 90 },
            },
            storedAchievementPoints: 120,
            sportingHistoryScope: "athlete_profile_achievements_only",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          data: {
            available: true,
            partial: false,
            sources: { receipts: "ok", certificates: "ok" },
            receipts: [],
            certificates: [],
          },
        }),
      );

    await getStudentSporting("SKF24001");
    await getStudentDocuments("SKF24001");
    const actions = fetchMock.mock.calls.map(
      (call) => JSON.parse(call[1].body as string).action,
    );
    expect(actions).toEqual(["get_student_sporting", "get_student_documents"]);
  });
});

describe("student profile edit contract", () => {
  it("sends the opened snapshot so a stale correction is refused", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ success: true, data: { profile: PROFILE } }),
    );

    const updated = await updateStudentProfile(
      "SKF24001",
      { name: "Corrected Name", phone: "9999999999" },
      PROFILE.meta.expected,
    );

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({
      action: "update_student_profile",
      skfId: "SKF24001",
      name: "Corrected Name",
      expected: PROFILE.meta.expected,
    });
    for (const forbidden of ["belt", "currentBelt", "status", "fee", "branch", "achievements"]) {
      expect(body[forbidden]).toBeUndefined();
    }
    expect(updated?.skfId).toBe("SKF24001");
  });

  it("surfaces a concurrency conflict rather than reporting a successful save", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { success: false, error: "This student profile changed while you were editing." },
        200,
      ),
    );
    await expect(
      updateStudentProfile("SKF24001", { name: "Corrected Name" }, PROFILE.meta.expected),
    ).rejects.toThrow("This student profile changed while you were editing.");
  });
});
