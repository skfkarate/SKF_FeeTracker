import { describe, expect, it } from "vitest";

import type { EventParticipant, EventResultRecord } from "@/lib/api";
import { buildTournamentResultDrafts, recordedTournamentResults } from "@/lib/tournament-result-drafts";

const participant: EventParticipant = {
  id: "p-1",
  skfId: "SKF-1",
  athleteName: "Synthetic Athlete",
  registrationCategories: ["kata-individual", "kumite-individual"],
};

describe("tournament result drafts", () => {
  it("keeps existing Kata and Kumite outcomes for the same participant", () => {
    const existing: EventResultRecord[] = [
      { id: "kata", participantId: "p-1", category: "kata-individual", medal: "bronze" },
      { id: "kumite", skfId: "SKF-1", category: "kumite-individual", medal: "silver", wins: 0 },
    ];
    const results = recordedTournamentResults(buildTournamentResultDrafts([participant], existing));

    expect(results.map(({ id, medal, wins }) => [id, medal, wins])).toEqual([
      ["kata", "bronze", undefined],
      ["kumite", "silver", 0],
    ]);
  });

  it("prepares categories without manufacturing an outcome or win count", () => {
    const drafts = buildTournamentResultDrafts([participant], []);
    expect(drafts.map(({ category, wins }) => [category, wins])).toEqual([
      ["kata-individual", undefined],
      ["kumite-individual", undefined],
    ]);
    expect(recordedTournamentResults(drafts)).toEqual([]);
  });

  it("preserves unmatched history and omits blank rows for withdrawn or absent participants", () => {
    const historical = { id: "historical", skfId: "SKF-2", medal: "gold", category: "kata-team" };
    expect(buildTournamentResultDrafts([
      { ...participant, registrationWithdrawn: true },
      { ...participant, id: "p-3", registrationAttendance: "absent" },
    ], [historical])).toEqual([historical]);
  });
});
