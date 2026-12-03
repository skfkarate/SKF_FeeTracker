"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Loader2, Trophy } from "lucide-react";
import { useParams } from "next/navigation";

import PageShell from "@/components/ui/PageShell";
import SegmentedTabs from "@/components/ui/SegmentedTabs";
import Sheet from "@/components/ui/Sheet";
import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { formatINR } from "@/lib/money";
import { useToast } from "@/lib/use-toast";
import { getEventCollections, getEventCertificates, publishEventResults, saveEventResults } from "@/lib/api";
import {
  registrationBlockers,
  registrationStatusLabel,
  workspaceHealth,
  type RegistrationInput,
} from "@/components/tournament/workspace-model";
import { totalFee, tournamentFeeLines, type FeeMode } from "@/lib/tournament-workspace-api";
import { summariseTournament, type TournamentSummary } from "@/components/tournament/workspace-model";
import { KYU_EXAM_BELTS, beltLabel } from "@/lib/belt-registry";

type Section = "overview" | "registrations" | "fees" | "results" | "performers" | "publication" | "activity";

interface Registration extends RegistrationInput {
  id: string;
  skfId: string;
  athleteName: string;
  branchName: string;
  belt: string;
}

interface EventDetail {
  id: string;
  name: string;
  type: string;
  level: string;
  date: string;
  status: string;
  venue: string;
  city: string;
  hostingBranch: string;
  isPublished: boolean;
  isResultsPublished: boolean;
  resultsAppliedAt: string;
  participants: Registration[];
  results: Array<Record<string, unknown>>;
  difficultyLevel: number | null;
  expected: number;
  collected: number;
  pending: number;
}

const SECTIONS: Array<{ value: Section; label: string }> = [
  { value: "overview", label: "Overview" },
  { value: "registrations", label: "Registrations" },
  { value: "fees", label: "Fees" },
  { value: "results", label: "Results" },
  { value: "performers", label: "Performers" },
  { value: "publication", label: "Publication" },
  { value: "activity", label: "Activity" },
];

/**
 * Tournament management workspace.
 *
 * Registration metadata is written through the FeeTrack event participants
 * record, so no parallel registration table is introduced and existing event
 * records stay compatible.
 */
export default function TournamentDetailPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = String(params?.eventId ?? "");
  const { user, checking } = useFeeTrackAuth();
  const { toast } = useToast();

  const [section, setSection] = useState<Section>("overview");
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Registration | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [feeMode, setFeeMode] = useState<FeeMode>("fixed");
  const [feeAmount, setFeeAmount] = useState(500);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError("");
    try {
      const data = await getEventCollections("Overall", new Date().getFullYear());
      const item = (data?.events ?? []).find((entry) => entry.event.id === eventId);
      if (!item) {
        setError("This tournament could not be found in the current fee year.");
        setLoading(false);
        return;
      }
      const participants: Registration[] = (item.event.participants ?? []).map((participant, index) => {
        const raw = participant as unknown as Record<string, unknown>;
        return {
          id: participant.id ?? `p_${index}`,
          skfId: participant.skfId ?? "",
          athleteName: participant.athleteName ?? "",
          branchName: participant.branchName ?? "",
          belt: participant.belt ?? "",
          categories: Array.isArray(raw.registrationCategories) ? (raw.registrationCategories as string[]) : [],
          ageGroup: String(raw.registrationAgeGroup ?? ""),
          weightCategory: String(raw.registrationWeightCategory ?? ""),
          weightVerified: (raw.registrationWeightVerified as boolean | null) ?? null,
          parentConfirmed: (raw.registrationParentConfirmed as boolean | null) ?? null,
          approved: (raw.registrationApproved as boolean | null) ?? null,
          attendance: (raw.registrationAttendance as "present" | "absent" | null) ?? null,
          withdrawn: Boolean(raw.registrationWithdrawn),
          feeCategory: String(raw.registrationFeeCategory ?? "combined"),
          notes: String(raw.registrationNotes ?? ""),
        };
      });

      setDetail({
        id: item.event.id,
        name: item.event.name,
        type: item.event.type,
        level: item.event.level ?? "",
        date: item.event.date,
        status: item.event.status,
        venue: item.event.venue ?? "",
        city: item.event.city ?? "",
        hostingBranch: item.event.hostingBranch,
        isPublished: item.event.isPublished,
        isResultsPublished: item.event.isResultsPublished === true,
        resultsAppliedAt: item.event.resultsAppliedAt ?? "",
        participants,
        results: (item.event.results ?? []) as Array<Record<string, unknown>>,
        difficultyLevel:
          typeof (item.event as unknown as { difficultyLevel?: unknown }).difficultyLevel === "number"
            ? ((item.event as unknown as { difficultyLevel: number }).difficultyLevel)
            : null,
        expected: item.collection?.expected ?? 0,
        collected: item.collection?.collected ?? 0,
        pending: item.collection?.pending ?? 0,
      });
    } catch {
      setError("The tournament could not be loaded. The backend is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const run = async () => {
      await load();
      if (!active) return;
    };
    void run();
    return () => {
      active = false;
    };
  }, [user, load]);

  if (checking) {
    return <PageShell hud={{ title: "Tournament" }}><p className="text-xs text-[color:var(--color-text-faint)]">Checking your session…</p></PageShell>;
  }
  if (!user) return null;

  const summary: TournamentSummary | null = detail
    ? summariseTournament({
        eventId: detail.id,
        name: detail.name,
        level: detail.level,
        date: detail.date,
        venue: detail.venue,
        city: detail.city,
        hostingBranch: detail.hostingBranch,
        status: detail.status,
        participants: detail.participants.length,
        resultsRecorded: detail.results.length,
        recognitions: detail.results.filter((r) => Boolean(r.specialAward || r.award)).length,
        isPublished: detail.isPublished,
        isResultsPublished: detail.isResultsPublished,
        expected: detail.expected,
        collected: detail.collected,
        pending: detail.pending,
        difficulty: detail.difficultyLevel,
      })
    : null;

  async function saveRegistration(registration: Registration) {
    setSaving(true);
    try {
      const response = await fetch("/api/feetrack/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          action: "upsert_event_registration",
          eventId,
          registration: {
            participantId: registration.id,
            athleteId: registration.id,
            skfId: registration.skfId,
            athleteName: registration.athleteName,
            branchName: registration.branchName,
            belt: registration.belt,
            ageGroup: registration.ageGroup,
            weightCategory: registration.weightCategory,
            categories: registration.categories,
            weightVerified: registration.weightVerified,
            parentConfirmed: registration.parentConfirmed,
            registrationApproved: registration.approved,
            attendance: registration.attendance ?? "",
            registrationWithdrawn: registration.withdrawn,
            registrationFeeCategory: registration.feeCategory,
          },
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success === false) {
        toast(
          typeof payload?.error === "string" ? payload.error : "The registration could not be saved.",
          "error",
        );
        return;
      }
      toast("Registration saved.");
      setEditing(null);
      await load();
    } catch {
      toast("The registration could not be saved.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function publish() {
    setPublishing(true);
    try {
      const results = detail?.results ?? [];
      if (results.length === 0) {
        toast("Record results before publishing.", "error");
        return;
      }
      const response = await publishEventResults(eventId, results as never);
      if (!response) {
        toast("Publication was not confirmed.", "error");
        return;
      }
      toast(`Published (${response.event?.isResultsPublished === true ? "results visible" : "results hidden"}).`);
      await load();
    } catch (publishError) {
      toast(publishError instanceof Error ? publishError.message : "Publication failed.", "error");
    } finally {
      setPublishing(false);
    }
  }

  async function saveResults() {
    try {
      const response = await saveEventResults(eventId, (detail?.results ?? []) as never);
      if (!response) {
        toast("Results were not saved.", "error");
        return;
      }
      toast("Results saved while still hidden.");
      await load();
    } catch (saveError) {
      toast(saveError instanceof Error ? saveError.message : "Results could not be saved.", "error");
    }
  }

  return (
    <PageShell hud={{ title: "Tournament" }}>
      <div className="space-y-[16px]">
        {loading ? (
          <div className="flex items-center gap-[8px] text-xs text-[color:var(--color-text-faint)]">
            <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading the tournament workspace…
          </div>
        ) : null}

        {error ? (
          <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-xs text-[color:var(--color-text)]">
            <AlertTriangle className="mr-[6px] inline h-[14px] w-[14px]" /> {error}
          </div>
        ) : null}

        {detail && summary ? (
          <>
            <header className="space-y-[4px]">
              <h1 className="flex items-center gap-[10px] text-lg font-semibold text-[color:var(--color-text)]">
                <Trophy className="h-[18px] w-[18px] text-[color:var(--accent-text)]" /> {detail.name}
              </h1>
              <p className="text-xs text-[color:var(--color-text-faint)]">
                {detail.level} · {detail.date} · {detail.hostingBranch || "All branches"}
              </p>
            </header>

            <SegmentedTabs ariaLabel="Workspace section" value={section} onChange={setSection} options={SECTIONS} />

            <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-4">
              <StatTile label="Participants" value={String(detail.participants.length)} />
              <StatTile label="Results" value={String(detail.results.length)} />
              <StatTile label="Fee pending" value={formatINR(detail.pending)} />
              <StatTile label="Difficulty" value={detail.difficultyLevel === null ? "Not locked" : String(detail.difficultyLevel)} />
            </div>

            {section === "overview" ? (
              <section className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
                <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Workspace state</h3>
                <ul className="space-y-[4px] text-[11px]">
                  {workspaceHealth(summary).map((check) => (
                    <li
                      key={check.label}
                      className={check.ok ? "text-[color:var(--color-text)]" : "text-[color:var(--color-text-faint)]"}
                    >
                      {check.ok ? "✓" : "•"} {check.label}
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Difficulty is locked at creation and never changed after results are known; a retrospective
                  classification needs authorization and justification.
                </p>
              </section>
            ) : null}

            {section === "registrations" ? (
              <section className="space-y-[10px]">
                {detail.participants.length === 0 ? (
                  <p className="text-xs text-[color:var(--color-text-faint)]">
                    No registrations yet. Add students on the events workspace, then manage categories,
                    weight verification, parent confirmation, approval and attendance here.
                  </p>
                ) : null}
                {detail.participants.map((registration) => (
                  <article
                    key={registration.id}
                    className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]"
                  >
                    <div className="flex flex-wrap items-center gap-[8px]">
                      <h3 className="text-sm font-semibold text-[color:var(--color-text)]">
                        {registration.athleteName || registration.skfId}
                      </h3>
                      <StatusPill
                        status={
                          registration.withdrawn
                            ? "break"
                            : registration.approved === true
                              ? "paid"
                              : registration.parentConfirmed === true
                                ? "verifying"
                                : "due"
                        }
                        label={registrationStatusLabel(
                          registration.withdrawn
                            ? "withdrawn"
                            : registration.approved === true
                              ? "approved"
                              : registration.parentConfirmed === true
                                ? "confirmed"
                                : "draft",
                        )}
                      />
                      <span className="text-[11px] text-[color:var(--color-text-faint)]">
                        {registration.belt || "Belt not recorded"} · {registration.branchName || "All branches"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditing(registration)}
                        className="tap-target ml-auto rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass)] px-[12px] py-[6px] text-xs font-semibold text-[color:var(--accent-text)]"
                      >
                        Manage
                      </button>
                    </div>
                    <p className="text-[11px] text-[color:var(--color-text-faint)]">
                      {registration.categories.length > 0
                        ? registration.categories.join(", ")
                        : "Kata / Kumite not selected"}
                      {registration.ageGroup ? ` · ${registration.ageGroup}` : ""}
                      {registration.weightCategory ? ` · ${registration.weightCategory}` : ""}
                      {registration.attendance ? ` · ${registration.attendance}` : ""}
                    </p>
                    {registrationBlockers(registration).length > 0 ? (
                      <p className="text-[11px] text-[color:var(--color-text-faint)]">
                        Outstanding: {registrationBlockers(registration).join(" · ")}
                      </p>
                    ) : null}
                  </article>
                ))}
              </section>
            ) : null}

            {section === "fees" ? (
              <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
                <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Event obligation</h3>
                <div className="grid grid-cols-3 gap-[8px]">
                  <StatTile label="Expected" value={formatINR(detail.expected)} />
                  <StatTile label="Collected" value={formatINR(detail.collected)} />
                  <StatTile label="Pending" value={formatINR(detail.pending)} />
                </div>
                <label className="block space-y-[6px]">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                    Fee configuration
                  </span>
                  <select
                    value={feeMode}
                    onChange={(event) => setFeeMode(event.target.value as FeeMode)}
                    className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
                  >
                    <option value="fixed">Fixed event fee</option>
                    <option value="kata">Kata only</option>
                    <option value="kumite">Kumite only</option>
                    <option value="combined">Kata and Kumite (combined)</option>
                  </select>
                </label>
                {feeMode === "fixed" ? (
                  <label className="block space-y-[6px]">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                      Amount
                    </span>
                    <input
                      type="number"
                      value={feeAmount}
                      onChange={(event) => setFeeAmount(Number(event.target.value))}
                      className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
                    />
                  </label>
                ) : null}
                <div className="flex justify-between border-t border-[color:var(--color-hairline)] pt-[8px] text-xs font-semibold text-[color:var(--color-text)]">
                  <span>Per-participant obligation</span>
                  <span>
                    {formatINR(
                      totalFee(
                        tournamentFeeLines({
                          mode: feeMode,
                          fixed: feeAmount,
                          kata: feeMode === "combined" ? 300 : feeAmount,
                          kumite: feeMode === "combined" ? 300 : feeAmount,
                          combinedDiscount: 0,
                        }),
                      ),
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Fees are collected through the authoritative financial ledger with the existing event
                  source keys. Paid records are never overwritten: a participation change after payment is an
                  explicit adjustment.
                </p>
              </section>
            ) : null}

            {section === "results" ? (
              <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
                <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Results</h3>
                <p className="text-xs text-[color:var(--color-text)]">
                  {detail.results.length} outcome(s) recorded. Use the events workspace for entry; this
                  section records, saves (hidden) and publishes through the same atomic commit as every
                  other event.
                </p>
                <div className="flex flex-wrap gap-[8px]">
                  <button
                    type="button"
                    onClick={() => void saveResults()}
                    className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--color-text)]"
                  >
                    Save results (hidden)
                  </button>
                  <button
                    type="button"
                    onClick={() => void publish()}
                    disabled={publishing}
                    className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
                  >
                    {publishing ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : null}
                    Publish results
                  </button>
                </div>
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Unknown win information is preserved as unknown and never treated as a confirmed zero or a
                  fabricated count. A confirmed uncontested category without qualifying judged performance
                  receives no competitive credibility.
                </p>
              </section>
            ) : null}

            {section === "performers" ? (
              <section className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
                <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Outstanding performers</h3>
                <p className="text-xs text-[color:var(--color-text)]">
                  {detail.results.filter((r) => Boolean(r.specialAward || r.award)).length} award(s) recorded
                  on results.
                </p>
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Nomination, evidence and approval are managed in the Recognition workspace. Only an
                  approved outstanding-performance nomination carries sporting merit; a medal alone is not
                  sufficient.
                </p>
              </section>
            ) : null}

            {section === "publication" ? (
              <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
                <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Publication and certificates</h3>
                <div className="flex flex-wrap items-center gap-[8px]">
                  <StatusPill
                    status={detail.isResultsPublished ? "paid" : detail.isPublished ? "verifying" : "due"}
                    label={
                      detail.isResultsPublished
                        ? "Results published"
                        : detail.isPublished
                          ? "Results hidden"
                          : "Draft"
                    }
                  />
                  <span className="text-[11px] text-[color:var(--color-text-faint)]">
                    {detail.resultsAppliedAt ? `Applied ${detail.resultsAppliedAt}` : "Applied time not stamped"}
                  </span>
                </div>
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Publication is a single atomic statement with an operation lease, a bound result signature
                  and an optimistic revision check. Withdrawal hides results without invalidating any earned
                  credit.
                </p>
                <Certificates eventId={eventId} />
              </section>
            ) : null}

            {section === "activity" ? (
              <section className="space-y-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
                <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Activity history</h3>
                <ul className="space-y-[4px] text-[11px] text-[color:var(--color-text)]">
                  <li>Status: {detail.status}</li>
                  <li>Participants recorded: {detail.participants.length}</li>
                  <li>Outcomes recorded: {detail.results.length}</li>
                  <li>Results applied: {detail.resultsAppliedAt || "not applied"}</li>
                  <li>Difficulty locked: {detail.difficultyLevel === null ? "no" : `yes (${detail.difficultyLevel})`}</li>
                </ul>
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Only real event fields are listed. No fabricated events are shown.
                </p>
              </section>
            ) : null}
          </>
        ) : null}

        <Sheet
          open={editing !== null}
          title={editing ? `Manage ${editing.athleteName || editing.skfId}` : ""}
          onClose={() => setEditing(null)}
          footer={
            editing ? (
              <button
                type="button"
                onClick={() => void saveRegistration(editing)}
                disabled={saving}
                className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[16px] py-[10px] text-xs font-semibold text-[color:var(--accent-text)]"
              >
                {saving ? "Saving…" : "Save registration"}
              </button>
            ) : null
          }
        >
          {editing ? (
            <div className="space-y-[10px] text-xs text-[color:var(--color-text)]">
              <label className="block space-y-[6px]">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                  Categories
                </span>
                <div className="flex flex-wrap gap-[6px]">
                  {["kata-individual", "kumite-individual", "kata-team", "kumite-team"].map((category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          categories: editing.categories.includes(category)
                            ? editing.categories.filter((value) => value !== category)
                            : [...editing.categories, category],
                        })
                      }
                      className={`tap-target rounded-[var(--radius-pill)] border px-[12px] py-[6px] text-[11px] font-semibold ${
                        editing.categories.includes(category)
                          ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] text-[color:var(--accent-text)]"
                          : "border-[color:var(--color-hairline)] text-[color:var(--color-text-faint)]"
                      }`}
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </label>

              <label className="block space-y-[6px]">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                  Belt at event
                </span>
                <select
                  value={editing.belt}
                  onChange={(event) => setEditing({ ...editing, belt: event.target.value })}
                  className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
                >
                  <option value="">Not recorded</option>
                  {KYU_EXAM_BELTS.map((belt) => (
                    <option key={belt.key} value={belt.key}>{beltLabel(belt.key)}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-[6px]">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                  Age group and event weight
                </span>
                <div className="grid grid-cols-2 gap-[8px]">
                  <input
                    value={editing.ageGroup}
                    onChange={(event) => setEditing({ ...editing, ageGroup: event.target.value })}
                    placeholder="Senior"
                    className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[10px] py-[8px] text-xs"
                  />
                  <input
                    value={editing.weightCategory}
                    onChange={(event) => setEditing({ ...editing, weightCategory: event.target.value })}
                    placeholder="-60 kg"
                    className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[10px] py-[8px] text-xs"
                  />
                </div>
              </label>

              <div className="grid grid-cols-2 gap-[8px]">
                <TripleChoice
                  label="Weight verified"
                  value={editing.weightVerified}
                  onChange={(value) => setEditing({ ...editing, weightVerified: value })}
                />
                <TripleChoice
                  label="Parent confirmed"
                  value={editing.parentConfirmed}
                  onChange={(value) => setEditing({ ...editing, parentConfirmed: value })}
                />
                <TripleChoice
                  label="Registration approved"
                  value={editing.approved}
                  onChange={(value) => setEditing({ ...editing, approved: value })}
                />
                <TripleChoice
                  label="Withdrawn"
                  value={editing.withdrawn}
                  onChange={(value) => setEditing({ ...editing, withdrawn: value })}
                />
              </div>

              <label className="block space-y-[6px]">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                  Attendance
                </span>
                <select
                  value={editing.attendance ?? ""}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      attendance: event.target.value === "" ? null : (event.target.value as "present" | "absent"),
                    })
                  }
                  className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
                >
                  <option value="">Not recorded</option>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                </select>
              </label>

              <label className="block space-y-[6px]">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                  Notes
                </span>
                <textarea
                  value={editing.notes}
                  onChange={(event) => setEditing({ ...editing, notes: event.target.value })}
                  rows={3}
                  className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
                />
              </label>

              <p className="text-[11px] text-[color:var(--color-text-faint)]">
                Payment is never stored on a registration. A withdrawal keeps any recorded result as history.
              </p>
            </div>
          ) : null}
        </Sheet>
      </div>
    </PageShell>
  );
}

function TripleChoice({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="space-y-[6px]">
      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
        {label}
      </span>
      <div className="flex gap-[6px]">
        <button
          type="button"
          onClick={() => onChange(true)}
          className={`tap-target flex-1 rounded-[var(--radius-pill)] border px-[10px] py-[6px] text-[11px] font-semibold ${
            value === true
              ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] text-[color:var(--accent-text)]"
              : "border-[color:var(--color-hairline)] text-[color:var(--color-text-faint)]"
          }`}
        >
          Yes
        </button>
        <button
          type="button"
          onClick={() => onChange(false)}
          className={`tap-target flex-1 rounded-[var(--radius-pill)] border px-[10px] py-[6px] text-[11px] font-semibold ${
            value === false
              ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] text-[color:var(--accent-text)]"
              : "border-[color:var(--color-hairline)] text-[color:var(--color-text-faint)]"
          }`}
        >
          No
        </button>
      </div>
    </div>
  );
}

function Certificates({ eventId }: { eventId: string }) {
  const [summary, setSummary] = useState<{ preparedCount: number; issuedCount: number; totalResults: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getEventCertificates(eventId)
      .then((result) => {
        if (!active || !result?.certificateSummary) return;
        const summary = result.certificateSummary;
        setSummary({
          preparedCount: summary.preparedCount ?? 0,
          issuedCount: summary.issuedCount ?? 0,
          totalResults: summary.totalResults ?? 0,
        });
      })
      .catch(() => {
        if (active) setError("Certificate summary is unavailable right now.");
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  if (error) return <p className="text-[11px] text-[color:var(--color-text-faint)]">{error}</p>;
  if (!summary) {
    return <p className="text-[11px] text-[color:var(--color-text-faint)]">Loading certificate summary…</p>;
  }

  return (
    <p className="text-[11px] text-[color:var(--color-text)]">
      Certificates: {summary.preparedCount} prepared · {summary.issuedCount} issued of {summary.totalResults}{" "}
      results.
    </p>
  );
}
