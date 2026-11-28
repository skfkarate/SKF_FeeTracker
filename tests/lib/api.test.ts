// Value: protects=verified student payloads, 2027 month/year wire format and cache invalidation after scoped fee edits; fails_when=force refresh stops replacing stale paid state or edit leaves cached students stale; why_new=payment verification depends on these boundaries; seam=none; no_claim=backend persistence and receipt generation (fetch mocked)
import { beforeEach, describe, expect, it, vi } from "vitest";

import { editMonthlyFee, getStudents, invalidateCache } from "@/lib/api";

type FetchMock = ReturnType<typeof vi.fn>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function studentPayload(status: string) {
  return {
    success: true,
    students: [
      {
        id: "stu-1",
        name: "Test Student",
        parentName: "Parent",
        status: "Active",
        fee: 1200,
        phone: "9876543210",
        whatsapp: "9876543210",
        dateOfBirth: "2015-01-01",
        email: "",
        paid: status === "Paid",
        monthStatus: status,
        joinMonth: 0,
      },
    ],
  };
}

describe("FeeTrack API cache and verification flow", () => {
  let fetchMock: FetchMock;

  beforeEach(() => {
    invalidateCache();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("reads top-level students and sends the requested 2027 month and year", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(studentPayload("Pending")));

    const students = await getStudents("Herohalli", 11, true, 2027);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);

    expect(body).toMatchObject({ action: "get_students", branch: "Herohalli", month: 11, year: 2027 });
    expect(students).toHaveLength(1);
    expect(students[0].monthStatus).toBe("Pending");
  });

  it("force refresh replaces cached payment status with the verified status", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(studentPayload("Pending")))
      .mockResolvedValueOnce(jsonResponse(studentPayload("Paid")));

    const before = await getStudents("MPSC", 5, true, 2027);
    const after = await getStudents("MPSC", 5, true, 2027);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(before[0].paid).toBe(false);
    expect(after[0].paid).toBe(true);
    expect(after[0].monthStatus).toBe("Paid");
  });

  it("ignores a stale in-flight fetch that settles after a forced refresh", async () => {
    let resolveOld!: (response: Response) => void;
    fetchMock
      .mockImplementationOnce(
        () => new Promise<Response>((resolve) => { resolveOld = resolve; }),
      )
      .mockResolvedValueOnce(jsonResponse(studentPayload("Paid")));

    const stale = getStudents("MPSC", 5, true, 2027);
    const verified = await getStudents("MPSC", 5, true, 2027);

    resolveOld(jsonResponse(studentPayload("Pending")));
    await stale;

    const cached = await getStudents("MPSC", 5, false, 2027);
    expect(verified[0].paid).toBe(true);
    expect(cached[0].paid).toBe(true);
    expect(cached[0].monthStatus).toBe("Paid");
  });

  it("editMonthlyFee sends the scoped edit and invalidates cached students", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(studentPayload("Pending")))
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          data: {
            amount: 1500,
            previousAmount: 1200,
            feeRecordId: "fee-1",
            entry: { status: "pending" },
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse(studentPayload("Paid")));

    await getStudents("MPSC", 7, false, 2026);

    const result = await editMonthlyFee({
      studentId: "stu-1",
      branch: "MPSC",
      month: 7,
      year: 2026,
      amount: 1500,
      reason: "Correction",
    });

    const editBody = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(editBody).toMatchObject({
      action: "edit_monthly_fee",
      id: "stu-1",
      branch: "MPSC",
      month: 7,
      year: 2026,
      amount: 1500,
      reason: "Correction",
    });
    expect(result).toMatchObject({ amount: 1500, previousAmount: 1200, feeRecordId: "fee-1" });

    const refreshed = await getStudents("MPSC", 7, false, 2026);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(refreshed[0].paid).toBe(true);
  });
});
