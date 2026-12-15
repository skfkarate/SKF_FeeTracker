
import { getCurrentFeeYear } from "@/lib/fee-year";
/**
 * Tournament workspace API client.
 *
 * Creation and listing reuse the existing authoritative event endpoints. The
 * detail workspace lives in /tournaments/[eventId] and links into the fields
 * the existing event records already own.
 */

import {
  createEvent,
  getEventCollections,
  type EventCreateInput,
  type EventCollectionItem,
} from "@/lib/api";

export interface TournamentWorkspaceItem {
  eventId: string;
  name: string;
  level: string;
  date: string;
  venue: string;
  city: string;
  hostingBranch: string;
  status: string;
  participants: number;
  resultsRecorded: number;
  recognitions: number;
  isPublished: boolean;
  isResultsPublished: boolean;
  expected: number;
  collected: number;
  pending: number;
  difficulty: number | null;
}

export async function listTournamentWorkspace(year?: number): Promise<TournamentWorkspaceItem[]> {
  const data = await getEventCollections("Overall", year ?? getCurrentFeeYear());
  return (data?.events ?? [])
    .filter((item) => item?.event?.type === "tournament")
    .map(mapItem)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function mapItem(item: EventCollectionItem): TournamentWorkspaceItem {
  return {
    eventId: item.event.id,
    name: item.event.name,
    level: item.event.level || "",
    date: item.event.date,
    venue: item.event.venue || "",
    city: item.event.city || "",
    hostingBranch: item.event.hostingBranch || "",
    status: item.event.status,
    participants: (item.event.participants ?? []).length,
    resultsRecorded: (item.event.results ?? []).length,
    recognitions: (item.event.results ?? []).filter(
      (result) => Boolean(result.specialAward || result.award),
    ).length,
    isPublished: Boolean(item.event.isPublished),
    isResultsPublished: item.event.isResultsPublished === true,
    expected: item.collection?.expected ?? 0,
    collected: item.collection?.collected ?? 0,
    pending: item.collection?.pending ?? 0,
    difficulty: eventDifficulty(item.event),
  };
}

/** Difficulty is stored on the event record as `difficultyLevel`. */
function eventDifficulty(event: EventCollectionItem["event"]): number | null {
  const raw = (event as unknown as { difficultyLevel?: number | string | null }).difficultyLevel;
  if (raw === null || raw === undefined || raw === "") return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export interface TournamentDraft {
  name: string;
  level: string;
  date: string;
  endDate: string;
  venue: string;
  city: string;
  hostingBranch: string;
  description: string;
  feeMode: "fixed" | "kata" | "kumite" | "combined";
  feeAmount: number;
}

export const TOURNAMENT_LEVELS = [
  { value: "inter-dojo", label: "Inter-dojo" },
  { value: "district", label: "District" },
  { value: "state", label: "State" },
  { value: "national", label: "National" },
  { value: "international", label: "International" },
];

/** Difficulty must be locked before results are known, so it is a creation field. */
export const DIFFICULTY_BANDS = [
  { value: 1, label: "1 — Very easy" },
  { value: 2, label: "2 — Easy" },
  { value: 3, label: "3 — Moderate" },
  { value: 4, label: "4 — Difficult" },
  { value: 5, label: "5 — Elite" },
];

export function draftToCreateInput(draft: TournamentDraft): EventCreateInput {
  return {
    name: draft.name.trim(),
    type: "tournament",
    level: draft.level,
    date: draft.date,
    endDate: draft.endDate || undefined,
    venue: draft.venue.trim(),
    city: draft.city.trim(),
    hostingBranch: draft.hostingBranch || undefined,
    description: draft.description.trim(),
    status: "draft",
  };
}

export async function createTournament(draft: TournamentDraft) {
  return createEvent(draftToCreateInput(draft));
}

/* ────────────────────────────────────────────────────────────────────────────
 * Fee obligation helpers (pure)
 * ──────────────────────────────────────────────────────────────────────────── */

export type FeeMode = "fixed" | "kata" | "kumite" | "combined";

export interface FeeLine {
  label: string;
  amount: number;
}

/**
 * One coherent event obligation with itemised detail. Payment status is never
 * stored here and never conflated with participation.
 */
export function tournamentFeeLines(input: {
  mode: FeeMode;
  fixed: number;
  kata: number;
  kumite: number;
  combinedDiscount: number;
}): FeeLine[] {
  if (input.mode === "fixed") return [{ label: "Tournament entry fee", amount: input.fixed }];
  if (input.mode === "kata") return [{ label: "Kata entry", amount: input.kata }];
  if (input.mode === "kumite") return [{ label: "Kumite entry", amount: input.kumite }];

  const lines: FeeLine[] = [];
  if (input.kata > 0) lines.push({ label: "Kata entry", amount: input.kata });
  if (input.kumite > 0) lines.push({ label: "Kumite entry", amount: input.kumite });
  if (input.combinedDiscount > 0) {
    lines.push({ label: "Combined entry discount", amount: -input.combinedDiscount });
  }
  return lines;
}

export function totalFee(lines: FeeLine[]): number {
  return lines.reduce((sum, line) => sum + line.amount, 0);
}

/**
 * A participation change after payment is an explicit adjustment workflow, not
 * an overwrite of a paid record.
 */
export function feeAdjustment(input: {
  lines: FeeLine[];
  previouslyPaid: boolean;
}): { requiresAdjustment: boolean; message: string } {
  if (!input.previouslyPaid) {
    return { requiresAdjustment: false, message: "No paid record to adjust." };
  }
  return {
    requiresAdjustment: true,
    message: "A paid record exists. Create an explicit adjustment; never edit or overwrite the original charge.",
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Result credibility helpers (pure)
 * ──────────────────────────────────────────────────────────────────────────── */

export interface ResultInput {
  placement: string;
  wins: number | null;
  bouts: number | null;
  contested: boolean;
  judgedPerformance: boolean;
}

export function resultCredibility(result: ResultInput): {
  counts: boolean;
  warning: string | null;
} {
  if (!result.contested && !result.judgedPerformance) {
    return {
      counts: false,
      warning: "Confirmed uncontested category without qualifying judged performance: no competitive credibility.",
    };
  }
  if (result.wins === null) {
    return {
      counts: true,
      warning: "Unknown win information is recorded as unknown, never as zero or as a fabricated count.",
    };
  }
  return { counts: true, warning: null };
}