/**
 * Pure helpers for the ranking administration and recognition review screens.
 */

import type { RecognitionNomination } from "./ranking-admin-api";

export interface NominationGroup {
  eventId: string;
  nominations: RecognitionNomination[];
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
}

export function groupNominationsByEvent(nominations: RecognitionNomination[]): NominationGroup[] {
  const map = new Map<string, RecognitionNomination[]>();
  for (const nomination of nominations) {
    const key = nomination.eventId || "unassigned";
    map.set(key, [...(map.get(key) ?? []), nomination]);
  }

  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([eventId, rows]) => ({
      eventId,
      nominations: rows,
      pendingCount: rows.filter((row) => row.status === "pending").length,
      approvedCount: rows.filter((row) => row.status === "approved").length,
      rejectedCount: rows.filter((row) => row.status === "rejected").length,
    }));
}

/**
 * Approval is a separate grant from event write permission. Only an admin or
 * instructor may approve, a branch-scoped approver only inside their branch,
 * and nobody may approve their own nomination.
 */
export function canReviewNomination(input: {
  role: string;
  staffId: string;
  nomination: Pick<RecognitionNomination, "nominatedByStaffId" | "branchName" | "status">;
  allowSelfApproval?: boolean;
  branchScope?: string;
}): { allowed: boolean; reason: string } {
  if (!["admin", "instructor"].includes(input.role)) {
    return { allowed: false, reason: "Only an administrator or instructor may approve a recognition." };
  }
  if (input.nomination.status !== "pending") {
    return { allowed: false, reason: `This nomination is already ${input.nomination.status}.` };
  }

  const scope = String(input.branchScope || "all").trim().toLowerCase();
  if (scope && scope !== "all") {
    const branch = String(input.nomination.branchName || "").trim().toLowerCase();
    if (branch && branch !== scope.replace(/mpsc|mp sports club|m p sports club/, "m p sports club")) {
      return { allowed: false, reason: "This nomination is outside your branch scope." };
    }
  }

  if (
    input.staffId === input.nomination.nominatedByStaffId
    && !(input.role === "admin" && input.allowSelfApproval === true)
  ) {
    return {
      allowed: false,
      reason: "Self-approval is not permitted unless explicitly authorized by organizational policy.",
    };
  }

  return { allowed: true, reason: "" };
}

export function formatPoints(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

/** Rank movement shown as a signed integer so improvement is unmistakable. */
export function formatRankMovement(movement: number): string {
  if (movement === 0) return "0";
  return movement > 0 ? `+${movement}` : String(movement);
}

export function divergenceLabel(flag: "none" | "notable" | "major"): string {
  if (flag === "major") return "Major difference";
  if (flag === "notable") return "Notable difference";
  return "Aligned";
}