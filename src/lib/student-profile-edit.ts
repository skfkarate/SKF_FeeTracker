import type {
  StudentProfile,
  StudentProfileExpected,
  StudentProfileUpdate,
} from "@/lib/api";

export type StudentProfileDraft = {
  name: string;
  parentName: string;
  phone: string;
  email: string;
  dateOfBirth: string;
  gender: string;
};

/**
 * Build the minimal profile patch for one save.
 *
 * Only edited fields are sent, and only those fields receive a concurrency
 * guard. First and last name are treated as one logical field because the
 * server splits the display name; guarding just one half would let a
 * concurrent surname correction be overwritten.
 *
 * Returns null when nothing has changed.
 */
export function buildStudentProfilePatch(
  profile: StudentProfile,
  initial: StudentProfileDraft,
  draft: StudentProfileDraft,
): { patch: StudentProfileUpdate; expected: StudentProfileExpected } | null {
  const patch: StudentProfileUpdate = {};
  const expected: StudentProfileExpected = {};

  const name = draft.name.trim();
  if (name !== initial.name.trim()) {
    patch.name = name;
    expected.first_name = profile.meta.expected.first_name ?? "";
    expected.last_name = profile.meta.expected.last_name ?? "";
  }

  if (draft.parentName.trim() !== initial.parentName.trim()) {
    patch.parentName = draft.parentName.trim();
    expected.parent_name = profile.meta.expected.parent_name ?? "";
  }

  if (draft.phone.trim() !== initial.phone.trim()) {
    patch.phone = draft.phone.trim();
    expected.phone = profile.meta.expected.phone ?? "";
  }

  if (draft.email.trim() !== initial.email.trim()) {
    patch.email = draft.email.trim();
    expected.email = profile.meta.expected.email ?? "";
  }

  if (draft.dateOfBirth !== initial.dateOfBirth) {
    patch.dateOfBirth = draft.dateOfBirth;
    expected.date_of_birth = profile.meta.expected.date_of_birth ?? "";
  }

  if (draft.gender !== initial.gender) {
    patch.gender = draft.gender;
    expected.gender = profile.meta.expected.gender ?? "";
  }

  if (Object.keys(patch).length === 0) return null;
  return { patch, expected };
}
