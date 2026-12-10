import type { EventParticipant, EventResultRecord } from "@/lib/api";

const TOURNAMENT_CATEGORIES = new Set(["kata-individual", "kata-team", "kumite-individual", "kumite-team", "mixed"]);

/**
 * Keep existing outcomes intact and add empty rows for registered categories.
 * Rows without an explicitly recorded outcome are excluded from the payload.
 */
export function buildTournamentResultDrafts(
  participants: EventParticipant[],
  existing: EventResultRecord[],
): EventResultRecord[] {
  const consumed = new Set<EventResultRecord>();
  const drafts = participants.flatMap((participant) => {
    const matching = existing.filter((result) => !consumed.has(result) && (
      result.participantId === participant.id ||
      Boolean(result.skfId && result.skfId === participant.skfId) ||
      Boolean(result.athleteId && result.athleteId === participant.athleteId)
    ));
    const categories = [...new Set(participant.registrationCategories ?? [])]
      .filter((category) => TOURNAMENT_CATEGORIES.has(category));
    const missing = categories.filter((category) => !matching.some((result) => result.category === category));
    const blankCategories = missing.length > 0 ? missing : matching.length === 0 ? [""] : [];
    const identity = {
      participantId: participant.id,
      athleteId: participant.athleteId,
      athleteName: participant.athleteName,
      skfId: participant.skfId,
      branchName: participant.branchName,
      belt: participant.belt,
      photoUrl: participant.photoUrl,
    };
    for (const result of matching) consumed.add(result);
    return [
      ...matching.map((result) => ({ ...identity, ...result })),
      ...(participant.registrationWithdrawn || participant.registrationAttendance === "absent"
        ? []
        : blankCategories.map((category) => ({
            ...identity,
            id: `res_${(participant.id || participant.skfId).slice(0, 55)}_${category || "open"}`,
            category,
            ageGroup: participant.registrationAgeGroup,
            weightCategory: category.startsWith("kumite") ? participant.registrationWeightCategory : undefined,
          }))),
    ];
  });
  return [...drafts, ...existing.filter((result) => !consumed.has(result))];
}

export function recordedTournamentResults(drafts: EventResultRecord[]): EventResultRecord[] {
  return drafts.filter((draft) => Boolean(draft.result || draft.medal));
}
