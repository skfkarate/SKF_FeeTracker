/**
 * FeeTrack ranking administration API client.
 *
 * Talks to FeeTrack's own proxy routes, which attach the integration key and
 * the backend-issued staff token. No secret is ever exposed to the browser.
 *
 * The pure helpers at the bottom are exported so permission and display rules
 * are unit-testable without a network.
 */

export type RecognitionStatus = "pending" | "approved" | "rejected" | "withdrawn" | "all";

export interface DiagnosticEntry {
  id: string;
  date: string;
  type: string;
  title: string;
  points: number;
  sourceEventId: string | null;
  publicationState: "legacy" | "pending" | "published" | "unpublished";
  counted: boolean;
  reason: string;
}

export interface LegacyDiagnostics {
  skfId: string;
  athleteName: string;
  branchName: string;
  currentBelt: string;
  totalAchievementPoints: number;
  countedPoints: number;
  excludedPoints: number;
  breakdown: Array<{ category: string; points: number; entries: number }>;
  entries: DiagnosticEntry[];
  rewardPointsExcluded: number;
  policy: string;
  activation: string;
}

export interface ShadowRow {
  athleteId: string;
  skfId: string;
  athleteName: string;
  branchName: string;
  currentBelt: string;
  beltOrder: number;
  legacyAchievementPoints: number;
  shadowTotalPoints: number;
  rank: number;
  byCategory: {
    qualification: number;
    competition: number;
    examination: number;
    outstandingMerit: number;
    development: number;
  };
  unresolvedCodes: string[];
  reviewRequired: boolean;
  earliestScoredDate: string | null;
}

export interface ShadowPreview {
  policyVersion: string;
  activation: string;
  ranksFollowPolicyOrder: boolean;
  rows: ShadowRow[];
  comparison: Array<{
    athleteId: string;
    skfId?: string;
    athleteName?: string;
    legacyTotalPoints: number;
    shadowTotalPoints: number;
    legacyRank: number | null;
    shadowRank: number;
    rankMovement: number | null;
    divergence: number;
    divergenceFlag: "none" | "notable" | "major";
  }>;
}

export interface V3AthletePreview {
  policyVersion: string;
  activation: string;
  athleteId: string;
  skfId: string;
  athleteName: string;
  branchName: string;
  currentBelt: string;
  currentBeltOrder: number;
  legacyAchievementPoints: number;
  summary: {
    totalPoints: number;
    qualificationPoints: number;
    competitionPoints: number;
    examinationPoints: number;
    outstandingMeritPoints: number;
    developmentPoints: number;
    goldCount: number;
    silverCount: number;
    bronzeCount: number;
    scoredWinCount: number;
    bestSingleCompetition: number;
    currentBelt: string | null;
    unresolvedCodes: string[];
    unresolvedDan: string[];
    unresolvedExamLevels: string[];
    developmentPointsByYear: Record<string, number>;
  };
  reviewRequired: boolean;
}

export interface RecognitionNomination {
  id: string;
  eventId: string;
  eventType: string;
  participantId: string | null;
  skfId: string | null;
  athleteName: string;
  branchName: string;
  context: "tournament" | "examination" | "other";
  category: string;
  observedTechnicalExcellence: string;
  challengeOrExpectation: string;
  reason: string;
  evidence: string[];
  status: Exclude<RecognitionStatus, "all">;
  nominatedByStaffId: string;
  nominatedByName: string;
  approvedByStaffId: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

async function postJson(path: string, body: Record<string, unknown>) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

async function getJson(path: string) {
  const response = await fetch(path, { cache: "no-store" });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value);
}

function isStringArray(value: unknown) {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

async function getRankingJson(path: string, isValid: (value: unknown) => boolean) {
  const result = await getJson(path);
  if (!result.ok || (result.data?.success === true && isValid(result.data.data))) return result;
  return {
    ok: false,
    status: 502,
    data: { error: "The ranking service returned incomplete data." },
  };
}

export async function fetchLegacyDiagnostics(skfId: string) {
  return getRankingJson(
    `/api/feetrack/ranking?view=legacy&skfId=${encodeURIComponent(skfId)}`,
    (value) => isRecord(value) && typeof value.skfId === "string"
      && [value.totalAchievementPoints, value.countedPoints, value.excludedPoints, value.rewardPointsExcluded].every(isFiniteNumber)
      && Array.isArray(value.breakdown) && value.breakdown.every(isRecord)
      && Array.isArray(value.entries) && value.entries.every(isRecord),
  );
}

export async function fetchShadowRows() {
  const result = await getRankingJson(
    "/api/feetrack/ranking?view=v3",
    (value) => {
      if (!isRecord(value) || value.activation !== "not_activated" || typeof value.policyVersion !== "string") return false;
      const comparison = isRecord(value.comparison) ? value.comparison.rows : value.comparison;
      return Array.isArray(value.rows) && value.rows.every((row) =>
        isRecord(row) && [row.athleteId, row.athleteName, row.skfId, row.currentBelt].every((field) => typeof field === "string")
          && isFiniteNumber(row.shadowTotalPoints) && isFiniteNumber(row.rank) && isStringArray(row.unresolvedCodes),
      ) && Array.isArray(comparison) && comparison.every((row) =>
        isRecord(row) && typeof row.athleteId === "string" && isFiniteNumber(row.legacyTotalPoints)
          && isFiniteNumber(row.shadowRank)
          && (row.legacyRank === null ? row.rankMovement === null : isFiniteNumber(row.legacyRank) && isFiniteNumber(row.rankMovement))
          && (row.divergenceFlag === "none" || row.divergenceFlag === "notable" || row.divergenceFlag === "major"),
      );
    },
  );
  if (!result.ok) return result;

  const { comparison, ...preview } = result.data.data;
  return {
    ...result,
    data: {
      ...result.data,
      data: {
        ...preview,
        comparison: comparison.rows ?? comparison,
        ranksFollowPolicyOrder: comparison.ranksFollowPolicyOrder === true,
      },
    },
  };
}

export async function fetchShadowAthletePreview(skfId: string) {
  return getRankingJson(
    `/api/feetrack/ranking?view=v3&skfId=${encodeURIComponent(skfId)}`,
    (value) => {
      if (!isRecord(value) || value.activation !== "not_activated" || typeof value.skfId !== "string"
        || typeof value.currentBelt !== "string" || !isFiniteNumber(value.legacyAchievementPoints) || !isRecord(value.summary)) return false;
      const summary = value.summary;
      return [summary.totalPoints, summary.qualificationPoints, summary.competitionPoints, summary.examinationPoints,
        summary.outstandingMeritPoints, summary.developmentPoints].every(isFiniteNumber)
        && (summary.currentBelt === null || typeof summary.currentBelt === "string")
        && isStringArray(summary.unresolvedCodes) && isStringArray(summary.unresolvedDan) && isStringArray(summary.unresolvedExamLevels)
        && isRecord(summary.developmentPointsByYear) && Object.values(summary.developmentPointsByYear).every(isFiniteNumber);
    },
  );
}

export async function fetchRecognitionNominations(status: RecognitionStatus = "pending", eventId?: string) {
  return postJson("/api/feetrack/recognition", {
    action: "list_nominations",
    status,
    ...(eventId ? { eventId } : {}),
  });
}

export async function reviewRecognition(input: {
  nominationId: string;
  decision: "approve" | "reject" | "withdraw";
  reason?: string;
}) {
  return postJson("/api/feetrack/recognition", {
    action: input.decision === "withdraw" ? "withdraw_nomination" : "review_nomination",
    nominationId: input.nominationId,
    decision: input.decision,
    reason: input.reason ?? "",
  });
}

/** Durable shadow ledger reads and authorized corrections. */
export interface DurableLedger {
  available: boolean;
  totalPoints: number;
  byContributionType: Record<string, number>;
}

export interface DurableLedgerSource {
  stableSourceId: string;
  categoryKey: string;
  contributionType: string;
  occurredOn: string;
  points: number;
  revision: number;
}

export interface LedgerWriteResult {
  applied: boolean;
  mode?: "correction" | "reversal";
  amount?: number;
  reason?: string;
}

export async function readDurableLedger(skfId: string, includeSources: boolean) {
  const result = await postJson("/api/feetrack/ranking-admin", { action: "read_score", skfId, includeSources });
  if (!result.ok) return result;
  const { durable, sources } = result.data?.data ?? {};
  if (isRecord(durable) && typeof durable.available === "boolean" && isFiniteNumber(durable.totalPoints)
    && isRecord(durable.byContributionType) && Object.values(durable.byContributionType).every(isFiniteNumber)
    && (sources === undefined || (Array.isArray(sources) && sources.every((entry) =>
      isRecord(entry) && [entry.stableSourceId, entry.categoryKey, entry.contributionType, entry.occurredOn]
        .every((value) => typeof value === "string") && isFiniteNumber(entry.points)
        && typeof entry.revision === "number" && Number.isInteger(entry.revision) && entry.revision > 0,
    )))) return result;
  return { ok: false, status: 502, data: { error: "The ranking service returned incomplete ledger data." } };
}

export async function projectShadowLedger(skfId: string) {
  return postJson("/api/feetrack/ranking-admin", { action: "project_athlete", skfId });
}

export async function reverseLedgerEntry(input: {
  skfId: string;
  stableSourceId: string;
  categoryKey: string;
  reason: string;
  amount?: number;
}) {
  return postJson("/api/feetrack/ranking-admin", { action: "reverse_entry", ...input });
}

export async function correctLedgerEntry(input: {
  skfId: string;
  stableSourceId: string;
  categoryKey: string;
  expectedRevision: number;
  reason: string;
}) {
  return postJson("/api/feetrack/ranking-admin", { action: "correct_entry", ...input });
}

export async function createRecognition(input: Record<string, unknown>) {
  return postJson("/api/feetrack/recognition", { action: "create_nomination", ...input });
}

/* ────────────────────────────────────────────────────────────────────────────
 * Pure helpers (unit-tested)
 * ──────────────────────────────────────────────────────────────────────────── */

export type ShadowCategory = "qualification" | "competition" | "examination" | "outstandingMerit" | "development";

export const SHADOW_CATEGORY_LABELS: Record<ShadowCategory, string> = {
  qualification: "Qualification credibility",
  competition: "Competition",
  examination: "Examination merit",
  outstandingMerit: "Outstanding merit",
  development: "Development",
};

/** Breakdown rows for the contribution panel, largest first. */
export function contributionBreakdown(preview: V3AthletePreview): Array<{
  category: ShadowCategory;
  label: string;
  points: number;
  share: number;
}> {
  const summary = preview.summary;
  const values: Array<[ShadowCategory, number]> = [
    ["qualification", summary.qualificationPoints],
    ["competition", summary.competitionPoints],
    ["examination", summary.examinationPoints],
    ["outstandingMerit", summary.outstandingMeritPoints],
    ["development", summary.developmentPoints],
  ];
  const total = summary.totalPoints || 0;

  return values
    .sort((a, b) => b[1] - a[1])
    .map(([category, points]) => ({
      category,
      label: SHADOW_CATEGORY_LABELS[category],
      points,
      share: total > 0 ? Math.round((points / total) * 100) : 0,
    }));
}

/** Review flags presented to a staff member, in plain language. */
export function reviewFlags(preview: V3AthletePreview | null): Array<{ code: string; label: string }> {
  if (!preview) return [];
  const labels: Record<string, string> = {
    unknown_difficulty: "Difficulty band was not recorded before the event",
    legacy_missing_wins: "Historical medal without win detail (placement retained)",
    unapproved_recognition: "Recognition is not approved; no sporting credit",
    unsupported_assessment: "No assessment score or grade recorded",
    uncontested_without_judged_performance: "Uncontested category without qualifying judged performance",
    no_debit_evidence: "No durable debit evidence",
  };

  const codes = [
    ...preview.summary.unresolvedCodes,
    ...preview.summary.unresolvedDan.map((dan) => `dan_${dan}`),
    ...preview.summary.unresolvedExamLevels.map((level) => `exam_${level}`),
  ];
  const unique = [...new Set(codes)];

  return unique.map((code) => ({
    code,
    label: labels[code]
      ?? (code.startsWith("dan_")
        ? `${code.replace("dan_", "Dan ")} value is unresolved policy`
        : code.startsWith("exam_")
          ? `Examination level ${code.slice(5)} is unresolved policy`
          : code.replace(/_/g, " ")),
  }));
}

/**
 * The comparator prioritises total lifetime credibility, never belt order.
 * Belt order is only consulted as a late tie-break.
 */
export function describeComparator(): string[] {
  return [
    "1. Total lifetime credibility (highest first)",
    "2. Gold, silver, bronze count",
    "3. Best single competition score",
    "4. Highest approved examination level",
    "5. Earliest scored achievement date",
    "6. Belt order — a late tie-break only, never the primary order",
  ];
}

export { groupNominationsByEvent, canReviewNomination, formatPoints } from "./ranking-admin-helpers";
