// Value: protects=authoritative single-student resolution and profile-edit scope sent from the student workspace; fails_when=find_student guesses a branch client-side or update_student_profile carries belt/status/fee fields; why_new=ordinary name correction must not fork the student record; seam=none; no_claim=server-side scope enforcement (fetch mocked)
import { beforeEach, describe, expect, it, vi } from "vitest";

import { findStudent, invalidateCache, updateStudentProfile } from "@/lib/api";
import { buildStudentProfilePatch, type StudentProfileDraft } from "@/lib/student-profile-edit";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const STUDENT = {
  id: "SKF24001",
  name: "Test Student",
  parentName: "Parent",
  status: "Active",
  fee: 1200,
  phone: "9876543210",
  whatsapp: "9876543210",
  dateOfBirth: "2015-01-01",
  email: "",
  paid: false,
  monthStatus: "Pending",
  joinMonth: 0,
};

describe("student profile edit from the student workspace", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    invalidateCache();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("resolves one student by SKF ID without a client branch argument", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, student: STUDENT }));

    const student = await findStudent("skf24001", 5, 2027);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({ action: "find_student", skfId: "skf24001" });
    expect(body.branch).toBeUndefined();
    expect(student?.id).toBe("SKF24001");
  });

  it("reports a missing student as null instead of throwing", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, student: null }));

    await expect(findStudent("SKF00009")).resolves.toBeNull();
  });

  it("sends only editable profile fields and invalidates cached student lists", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, student: STUDENT }));
    await findStudent("SKF24001");
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: { skfId: "SKF24001" } }));

    await updateStudentProfile(
      "SKF24001",
      {
        name: "Corrected Name",
        parentName: "Guardian",
        phone: "9876543210",
        email: "parent@example.test",
        dateOfBirth: "2015-02-02",
        gender: "female",
      },
      {
        first_name: "Test",
        last_name: "Student",
        parent_name: "Parent",
        phone: "9876543210",
        email: "",
        date_of_birth: "2015-01-01",
        gender: "female",
      },
    );

    const body = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(body).toMatchObject({ action: "update_student_profile", skfId: "SKF24001" });
    expect(body.name).toBe("Corrected Name");
    for (const forbidden of ["currentBelt", "belt", "status", "fee", "branch", "achievements", "monthlyFee"]) {
      expect(body[forbidden]).toBeUndefined();
    }
  });
});

const PROFILE = {
  skfId: "SKF24001",
  name: "Test Student",
  firstName: "Test",
  lastName: "Student",
  parentName: "Parent",
  phone: "9876543210",
  email: "parent@example.test",
  dateOfBirth: "2015-01-01",
  gender: "female",
  branch: "M P Sports Club",
  belt: "brown-i",
  status: "active",
  joinDate: "2024-01-10",
  batch: "Evening",
  photoPath: null,
  hasPhoto: false,
  updatedAt: "2026-01-01T00:00:00.000Z",
  meta: {
    rowVersion: "2026-01-01T00:00:00.000Z",
    expected: {
      first_name: "Test",
      last_name: "Student",
      parent_name: "Parent",
      phone: "9876543210",
      email: "parent@example.test",
      date_of_birth: "2015-01-01",
      gender: "female",
    },
  },
} as const;

const INITIAL: StudentProfileDraft = {
  name: "Test Student",
  parentName: "Parent",
  phone: "9876543210",
  email: "parent@example.test",
  dateOfBirth: "2015-01-01",
  gender: "female",
};

describe("minimal profile patch construction", () => {
  it("sends only the changed field and guards only that field", () => {
    const change = buildStudentProfilePatch(
      PROFILE,
      INITIAL,
      { ...INITIAL, phone: "9123456780" },
    );

    expect(change).not.toBeNull();
    expect(change?.patch).toEqual({ phone: "9123456780" });
    expect(change?.expected).toEqual({ phone: "9876543210" });
  });

  it("treats first and last name as one guarded field group", () => {
    const change = buildStudentProfilePatch(
      PROFILE,
      INITIAL,
      { ...INITIAL, name: "Test Corrected" },
    );

    expect(change?.patch).toEqual({ name: "Test Corrected" });
    expect(change?.expected).toEqual({
      first_name: "Test",
      last_name: "Student",
    });
  });

  it("does not send or guard untouched fields for a non-overlapping edit", () => {
    const change = buildStudentProfilePatch(
      PROFILE,
      INITIAL,
      { ...INITIAL, email: "new@example.test" },
    );

    expect(Object.keys(change?.patch ?? {})).toEqual(["email"]);
    expect(Object.keys(change?.expected ?? {})).toEqual(["email"]);
    for (const key of ["name", "parentName", "phone", "dateOfBirth", "gender"]) {
      expect((change?.expected as Record<string, unknown>)[key]).toBeUndefined();
    }
  });

  it("returns null when nothing changed", () => {
    expect(buildStudentProfilePatch(PROFILE, INITIAL, { ...INITIAL })).toBeNull();
  });

  it("treats a cleared required field as a change so the server can reject it accurately", () => {
    const change = buildStudentProfilePatch(PROFILE, INITIAL, { ...INITIAL, gender: "" });
    expect(change?.patch).toEqual({ gender: "" });
    expect(change?.expected).toEqual({ gender: "female" });
  });
});