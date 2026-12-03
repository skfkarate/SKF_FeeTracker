/**
 * Pure helpers for the tournament and examination workspaces.
 * Unit-tested in tests/lib/tournament-workspace.test.ts.
 */

import type { TournamentWorkspaceItem } from "@/lib/tournament-workspace-api";

export type RegistrationStatus = "draft" | "confirmed" | "approved" | "withdrawn";

export interface RegistrationInput {
  categories: string[];
  belt: string;
  ageGroup: string;
  weightCategory: string;
  weightVerified: boolean | null;
  parentConfirmed: boolean | null;
  approved: boolean | null;
  attendance: "present" | "absent" | null;
  withdrawn: boolean;
  /** Fee obligation family chosen for this registration. */
  feeCategory?: string;
  notes?: string;
}

export const KATA_KUMITE_CATEGORIES = [
  "kata-individual",
  "kata-team",
  "kumite-individual",
  "kumite-team",
] as const;

export function registrationStatus(registration: RegistrationInput): RegistrationStatus {
  if (registration.withdrawn) return "withdrawn";
  if (registration.approved === true) return "approved";
  if (registration.parentConfirmed === true && registration.weightVerified !== null) return "confirmed";
  return "draft";
}

export function registrationStatusLabel(status: RegistrationStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function registrationBlockers(registration: RegistrationInput): string[] {
  const blockers: string[] = [];
  if (registration.categories.length === 0) blockers.push("Choose Kata, Kumite or both");
  if (registration.parentConfirmed !== true) blockers.push("Parent confirmation outstanding");
  if (registration.weightVerified === null) blockers.push("Weight not verified");
  return blockers;
}

/** A withdrawal must never delete result history. */
export function canWithdraw(input: { resultsRecorded: number }): { allowed: boolean; reason: string } {
  if (input.resultsRecorded > 0) {
    return {
      allowed: true,
      reason: "The recorded result is kept as history and only marked withdrawn.",
    };
  }
  return { allowed: true, reason: "No result exists yet." };
}

export function isRegistrationComplete(registration: RegistrationInput): boolean {
  return registrationStatus(registration) === "approved";
}

/* ────────────────────────────────────────────────────────────────────────────
 * Results
 * ──────────────────────────────────────────────────────────────────────────── */

export type ResultFieldState = "unknown" | "confirmed-zero" | "value";

export function resultFieldState(value: number | null | undefined): ResultFieldState {
  if (value === null || value === undefined) return "unknown";
  if (Number(value) === 0) return "confirmed-zero";
  return "value";
}

export function describeResultFieldState(state: ResultFieldState): string {
  if (state === "unknown") return "Not recorded";
  if (state === "confirmed-zero") return "Confirmed zero";
  return "Recorded";
}

export function placementOptions(): Array<{ value: string; label: string }> {
  return [
    { value: "gold", label: "Gold" },
    { value: "silver", label: "Silver" },
    { value: "bronze", label: "Bronze" },
    { value: "5th-place", label: "5th place" },
    { value: "quarterfinalist", label: "Quarterfinalist" },
    { value: "round-of-16", label: "Round of 16" },
    { value: "first-round", label: "First round" },
    { value: "participation", label: "Participation" },
    { value: "dns", label: "Did not start" },
    { value: "dq", label: "Disqualified" },
  ];
}

/* ────────────────────────────────────────────────────────────────────────────
 * Examinations
 * ──────────────────────────────────────────────────────────────────────────── */

export const EXAM_OUTCOMES = [
  "pass",
  "pass-merit",
  "pass-distinction",
  "fail",
  "provisional",
  "absent",
  "withheld",
] as const;

export type ExamOutcome = (typeof EXAM_OUTCOMES)[number];

export const EXAM_OUTCOME_LABELS: Record<ExamOutcome, string> = {
  pass: "Pass",
  "pass-merit": "Pass — merit",
  "pass-distinction": "Pass — distinction",
  fail: "Fail",
  provisional: "Provisional",
  absent: "Absent",
  withheld: "Withheld",
};

export interface GradingAttempt {
  id: string;
  skfId: string;
  examDate: string;
  attemptedBelt: string;
  outcome: ExamOutcome;
  score: number | null;
  examiner: string;
  promotedTo: string | null;
  isDoublePromotion: boolean;
}

/** One row per attempt: a repeat never overwrites an earlier legitimate attempt. */
export function groupAttemptsByBelt(attempts: GradingAttempt[]): Array<{
  belt: string;
  attempts: GradingAttempt[];
  latestOutcome: ExamOutcome | null;
}> {
  const byBelt = new Map<string, GradingAttempt[]>();
  for (const attempt of attempts) {
    const belt = attempt.attemptedBelt || "unknown";
    byBelt.set(belt, [...(byBelt.get(belt) ?? []), attempt]);
  }

  return [...byBelt.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([belt, rows]) => ({
      belt,
      attempts: [...rows].sort((a, b) => a.examDate.localeCompare(b.examDate)),
      latestOutcome: rows.length > 0
        ? [...rows].sort((a, b) => a.examDate.localeCompare(b.examDate)).at(-1)!.outcome
        : null,
    }));
}

export function attemptHistorySummary(attempts: GradingAttempt[]): {
  total: number;
  passed: number;
  failed: number;
  outstanding: number;
} {
  return {
    total: attempts.length,
    passed: attempts.filter((attempt) => attempt.outcome.startsWith("pass")).length,
    failed: attempts.filter((attempt) => attempt.outcome === "fail").length,
    outstanding: attempts.filter((attempt) => attempt.outcome === "provisional" || attempt.outcome === "withheld")
      .length,
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Workspace summaries
 * ──────────────────────────────────────────────────────────────────────────── */

export interface TournamentSummary {
  participantCount: number;
  resultCount: number;
  recognitionCount: number;
  feeState: "none" | "pending" | "partial" | "complete" | "settled";
  publicationState: "draft" | "results-hidden" | "published";
  difficultyLocked: boolean;
}

export function summariseTournament(item: TournamentWorkspaceItem): TournamentSummary {
  const publicationState: TournamentSummary["publicationState"] = item.isResultsPublished
    ? "published"
    : item.isPublished
      ? "results-hidden"
      : "draft";

  const feeState: TournamentSummary["feeState"] = item.pending <= 0
    ? item.expected > 0
      ? "settled"
      : "none"
    : item.collected > 0
      ? "partial"
      : "pending";

  return {
    participantCount: item.participants,
    resultCount: item.resultsRecorded,
    recognitionCount: item.recognitions,
    feeState,
    publicationState,
    difficultyLocked: item.difficulty !== null,
  };
}

export function workspaceHealth(summary: TournamentSummary): Array<{ label: string; ok: boolean }> {
  return [
    { label: "Participants registered", ok: summary.participantCount > 0 },
    { label: "Results recorded", ok: summary.resultCount > 0 },
    { label: "Difficulty locked before results", ok: summary.difficultyLocked },
    { label: "Fees resolved", ok: summary.feeState === "settled" || summary.feeState === "none" },
    { label: "Results published", ok: summary.publicationState === "published" },
  ];
}