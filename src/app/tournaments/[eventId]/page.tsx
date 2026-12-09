"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Loader2, Trophy, UserPlus } from "lucide-react";
import { useParams } from "next/navigation";

import PageShell from "@/components/ui/PageShell";
import SegmentedTabs from "@/components/ui/SegmentedTabs";
import Sheet from "@/components/ui/Sheet";
import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { formatINR } from "@/lib/money";
import { useToast } from "@/lib/use-toast";
import {
  getEventCollections,
  publishEventResults,
  saveEventResults,
  getEventCertificates,
  searchEventAthletes,
  assignEventStudent,
  upsertEventRegistration,
  upsertEventFeeConfig,
  previewEventFees,
  generateEventFees,
  listRecognitionNominations,
  createRecognitionNomination,
  reviewRecognitionNomination,
  type EventFeeConfig,
  type EventFeePreviewRow,
  type EventParticipant,
  type RecognitionNomination,
} from "@/lib/api";
import {
  registrationBlockers,
  registrationStatusLabel,
  workspaceHealth,
  type RegistrationInput,
} from "@/components/tournament/workspace-model";
import { summariseTournament, type TournamentSummary } from "@/components/tournament/workspace-model";
import { KYU_EXAM_BELTS, beltLabel } from "@/lib/belt-registry";

type Section = "overview" | "registrations" | "fees" | "results" | "performers" | "publication" | "activity";

interface Registration extends RegistrationInput {
  id: string;
  skfId: string;
  athleteName: string;
  branchName: string;
  belt: string;
  ageAtEvent: number | null;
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
  feeConfig: EventFeeConfig | null;
}

const SECTIONS: Array<{ value: Section; label: string }> = [
  { value: "overview", label: "Overview" },
  { value: "registrations", label: "Registrations" },
  { value: "fees", label: "Fees" },
  { value: "results", label: "Results" },
  { value: "performers", label: "Recognition" },
  { value: "publication", label: "Publication" },
  { value: "activity", label: "Activity" },
];

/**
 * Tournament management workspace.
 *
 * Registration metadata is written through the FeeTrack event participants
 * record, so no parallel registration table is introduced and existing event
 * records stay compatible. Identity fields (name, branch, belt) are resolved
 * server-side from the authoritative student repository; this workspace only
 * records operational participation facts.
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
  const [discovering, setDiscovering] = useState(false);
  const [studentQuery, setStudentQuery] = useState("");
  const [discovered, setDiscovered] = useState<Array<{ id: string; skfId: string; firstName: string; lastName: string; branchName?: string; currentBelt?: string }>>([]);

  // Fee configuration: the authoritative values live in the backend config row.
  const [feeKata, setFeeKata] = useState("");
  const [feeKumite, setFeeKumite] = useState("");
  const [feeBoth, setFeeBoth] = useState("");
  const [feeKataTeam, setFeeKataTeam] = useState("");
  const [feeKumiteTeam, setFeeKumiteTeam] = useState("");
  const [feeSaving, setFeeSaving] = useState(false);
  const [feePreview, setFeePreview] = useState<EventFeePreviewRow[] | null>(null);
  const [feePreviewing, setFeePreviewing] = useState(false);
  const [feeGenerating, setFeeGenerating] = useState(false);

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
        return mapParticipantToRegistration((participant ?? {}) as EventParticipant, raw, index);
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
        feeConfig: item.config ?? null,
      });

      const config = item.config ?? null;
      if (config) {
        setFeeKata(config.participationPrices?.kata != null ? String(config.participationPrices.kata) : "");
        setFeeKumite(config.participationPrices?.kumite != null ? String(config.participationPrices.kumite) : "");
        setFeeBoth(config.participationPrices?.both != null ? String(config.participationPrices.both) : "");
        setFeeKataTeam(config.participationPrices?.kataTeam != null ? String(config.participationPrices.kataTeam) : "");
        setFeeKumiteTeam(config.participationPrices?.kumiteTeam != null ? String(config.participationPrices.kumiteTeam) : "");
      }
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
      await upsertEventRegistration(eventId, {
        participantId: registration.id,
        skfId: registration.skfId,
        categories: registration.categories,
        ageGroup: registration.ageGroup,
        weightCategory: registration.weightCategory,
        weightVerified: registration.weightVerified,
        parentConfirmed: registration.parentConfirmed,
        approved: registration.approved,
        attendance: registration.attendance ?? "",
        withdrawn: registration.withdrawn,
        feeCategory: registration.feeCategory,
        notes: registration.notes,
      });
      toast("Registration saved.");
      setEditing(null);
      await load();
    } catch {
      toast("The registration could not be saved.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function discoverStudents() {
    const query = studentQuery.trim();
    if (query.length < 2) {
      toast("Enter at least two characters to search students.", "error");
      return;
    }
    setDiscovering(true);
    try {
      setDiscovered(await searchEventAthletes(query));
    } catch {
      toast("Student discovery is unavailable right now.", "error");
    } finally {
      setDiscovering(false);
    }
  }

  async function registerStudent(athlete: { id: string; skfId: string }) {
    try {
      await assignEventStudent(eventId, athlete);
      toast("Student registered. Record categories, weight and confirmation next.");
      await load();
    } catch {
      toast("The student could not be registered.", "error");
    }
  }

  async function saveFeeConfiguration() {
    setFeeSaving(true);
    try {
      const participationPrices: NonNullable<EventFeeConfig["participationPrices"]> = {};
      if (feeKata.trim()) participationPrices.kata = Number(feeKata);
      if (feeKumite.trim()) participationPrices.kumite = Number(feeKumite);
      if (feeBoth.trim()) participationPrices.both = Number(feeBoth);
      if (feeKataTeam.trim()) participationPrices.kataTeam = Number(feeKataTeam);
      if (feeKumiteTeam.trim()) participationPrices.kumiteTeam = Number(feeKumiteTeam);
      await upsertEventFeeConfig({
        eventId,
        feeCategory: detail?.type === "tournament" ? "tournament" : "event",
        targetingMode: detail?.feeConfig?.targetingMode ?? "participants_only",
        pricingMode: detail?.feeConfig?.pricingMode ?? "fixed",
        defaultAmount: detail?.feeConfig?.defaultAmount ?? 0,
        branchScope: detail?.feeConfig?.branchScope ?? [],
        beltScope: detail?.feeConfig?.beltScope ?? [],
        branchPrices: detail?.feeConfig?.branchPrices ?? {},
        beltPrices: detail?.feeConfig?.beltPrices ?? {},
        branchBeltPrices: detail?.feeConfig?.branchBeltPrices ?? {},
        participationPrices,
        studentOverrides: detail?.feeConfig?.studentOverrides ?? [],
        status: detail?.feeConfig?.status ?? "active",
      });
      toast("Fee configuration saved.");
      setFeePreview(null);
      await load();
    } catch {
      toast("The fee configuration could not be saved.", "error");
    } finally {
      setFeeSaving(false);
    }
  }

  async function previewFees() {
    setFeePreviewing(true);
    try {
      const participationPrices: NonNullable<EventFeeConfig["participationPrices"]> = {};
      if (feeKata.trim()) participationPrices.kata = Number(feeKata);
      if (feeKumite.trim()) participationPrices.kumite = Number(feeKumite);
      if (feeBoth.trim()) participationPrices.both = Number(feeBoth);
      if (feeKataTeam.trim()) participationPrices.kataTeam = Number(feeKataTeam);
      if (feeKumiteTeam.trim()) participationPrices.kumiteTeam = Number(feeKumiteTeam);
      const preview = await previewEventFees(eventId, { participationPrices });
      setFeePreview(preview.rows);
      toast(`Preview: ${preview.summary.ready} ready, ${formatINR(preview.summary.totalAmount)} total.`);
    } catch {
      toast("The fee preview could not be calculated.", "error");
    } finally {
      setFeePreviewing(false);
    }
  }

  async function generateFees() {
    setFeeGenerating(true);
    try {
      const result = await generateEventFees(eventId, detail?.feeConfig?.studentOverrides ?? []);
      toast(`Obligations generated: ${result.createdOrUpdated}, waived ${result.waived}, skipped ${result.skipped}.`);
      setFeePreview(null);
      await load();
    } catch {
      toast("Fee generation failed. Paid obligations are never overwritten.", "error");
    } finally {
      setFeeGenerating(false);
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

  const publicationGaps: string[] = [];
  if (detail) {
    if (detail.participants.filter((p) => !p.withdrawn).length === 0) publicationGaps.push("No active registrations");
    if (detail.results.length === 0) publicationGaps.push("No outcomes recorded");
    if (!detail.feeConfig) publicationGaps.push("Fee configuration not saved");
    if (detail.pending > 0) publicationGaps.push(`${formatINR(detail.pending)} fees pending`);
    const unconfirmed = detail.participants.filter((p) => p.parentConfirmed !== true && !p.withdrawn).length;
    if (unconfirmed > 0) publicationGaps.push(`${unconfirmed} parent confirmation(s) outstanding`);
    const unverifiedWeights = detail.participants.filter((p) => p.weightVerified !== true && !p.withdrawn).length;
    if (unverifiedWeights > 0) publicationGaps.push(`${unverifiedWeights} weight(s) unverified`);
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
                {detail.level} · {detail.date} · {detail.venue || "Venue not recorded"} · {detail.hostingBranch || "All branches"}
              </p>
            </header>

            <SegmentedTabs ariaLabel="Workspace section" value={section} onChange={setSection} options={SECTIONS} />

            <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-4">
              <StatTile label="Participants" value={String(detail.participants.filter((p) => !p.withdrawn).length)} />
              <StatTile label="Results" value={String(detail.results.length)} />
              <StatTile label="Fee pending" value={formatINR(detail.pending)} />
              <StatTile label="Publication" value={detail.isResultsPublished ? "Published" : detail.isPublished ? "Hidden" : "Draft"} />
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
                {publicationGaps.length > 0 ? (
                  <p className="text-[11px] text-[color:var(--color-text-faint)]">
                    Missing information: {publicationGaps.join(" · ")}
                  </p>
                ) : (
                  <p className="text-[11px] text-[color:var(--color-text)]">
                    No missing information for publication.
                  </p>
                )}
              </section>
            ) : null}

            {section === "registrations" ? (
              <section className="space-y-[10px]">
                <div className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
                  <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Register a student</h3>
                  <div className="flex flex-wrap gap-[8px]">
                    <input
                      value={studentQuery}
                      onChange={(event) => setStudentQuery(event.target.value)}
                      placeholder="Search by name or SKF ID"
                      className="min-w-[200px] flex-1 rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
                    />
                    <button
                      type="button"
                      onClick={() => void discoverStudents()}
                      disabled={discovering}
                      className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
                    >
                      {discovering ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : <UserPlus className="h-[14px] w-[14px]" />}
                      Find students
                    </button>
                  </div>
                  {discovered.length === 0 ? (
                    <p className="text-[11px] text-[color:var(--color-text-faint)]">
                      Identity comes from the authoritative student directory; only registration facts are recorded here.
                    </p>
                  ) : (
                    <ul className="space-y-[6px]">
                      {discovered.map((athlete) => {
                        const name = [athlete.firstName, athlete.lastName].filter(Boolean).join(" ") || athlete.skfId;
                        return (
                          <li key={athlete.skfId} className="flex flex-wrap items-center gap-[8px] text-[11px]">
                            <span className="font-semibold text-[color:var(--color-text)]">{name}</span>
                            <span className="text-[color:var(--color-text-faint)]">
                              {athlete.skfId} · {athlete.branchName || "branch unknown"} · {athlete.currentBelt || "belt unknown"}
                            </span>
                            <button
                              type="button"
                              onClick={() => void registerStudent(athlete)}
                              className="tap-target ml-auto rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--accent-text)]"
                            >
                              Register
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {detail.participants.length === 0 ? (
                  <p className="text-xs text-[color:var(--color-text-faint)]">No registrations yet.</p>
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
                      {registration.weightCategory
                        ? ` · ${registration.weightCategory}${registration.weightVerified === true ? " (verified)" : " (unverified)"}`
                        : " · weight not recorded"}
                      {registration.attendance ? ` · ${registration.attendance}` : ""}
                    </p>
                    <p className="text-[11px] text-[color:var(--color-text-faint)]">
                      Age at event: {registration.ageAtEvent === null ? "unknown (DOB not verified)" : `${registration.ageAtEvent} years`}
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
                <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Event fee configuration</h3>
                <div className="grid grid-cols-3 gap-[8px]">
                  <StatTile label="Expected" value={formatINR(detail.expected)} />
                  <StatTile label="Collected" value={formatINR(detail.collected)} />
                  <StatTile label="Pending" value={formatINR(detail.pending)} />
                </div>
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Authoritative participation prices. Precedence: individual exception → participation →
                  branch/belt → belt → default. Leave a category empty to fall through.
                </p>
                <div className="grid grid-cols-2 gap-[8px] sm:grid-cols-3">
                  {([
                    ["Kata only", feeKata, setFeeKata],
                    ["Kumite only", feeKumite, setFeeKumite],
                    ["Kata and Kumite", feeBoth, setFeeBoth],
                    ["Kata team", feeKataTeam, setFeeKataTeam],
                    ["Kumite team", feeKumiteTeam, setFeeKumiteTeam],
                  ] as Array<[string, string, (value: string) => void]>).map(([label, value, setValue]) => (
                    <label key={label} className="block space-y-[6px]">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                        {label}
                      </span>
                      <input
                        type="number"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        placeholder="not set"
                        className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
                      />
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap gap-[8px]">
                  <button
                    type="button"
                    onClick={() => void saveFeeConfiguration()}
                    disabled={feeSaving}
                    className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
                  >
                    {feeSaving ? "Saving…" : "Save configuration"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void previewFees()}
                    disabled={feePreviewing}
                    className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--color-text)]"
                  >
                    {feePreviewing ? "Calculating…" : "Preview obligations"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void generateFees()}
                    disabled={feeGenerating}
                    className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
                  >
                    {feeGenerating ? "Generating…" : "Generate obligations"}
                  </button>
                </div>
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Generation consumes the same authoritative calculation as the preview and never overwrites a
                  paid obligation. Monthly fees are untouched.
                </p>
                {feePreview ? (
                  <ul className="space-y-[4px] text-[11px]">
                    {feePreview.slice(0, 50).map((row) => (
                      <li key={row.skfId} className="flex flex-wrap items-center gap-[8px]">
                        <span className="font-semibold text-[color:var(--color-text)]">{row.studentName}</span>
                        <span className="text-[color:var(--color-text-faint)]">
                          {row.participationKind ? `participation: ${row.participationKind}` : "no participation selected"}
                          {row.participationPrice !== null ? ` (${formatINR(row.participationPrice)})` : ""}
                        </span>
                        <StatusPill status={row.status === "ready" ? "paid" : row.status === "waived" ? "break" : "due"} label={row.status} />
                        <span className="ml-auto font-semibold text-[color:var(--color-text)]">{formatINR(row.finalAmount)}</span>
                        {row.existingStatus ? (
                          <span className="text-[color:var(--color-text-faint)]">existing: {row.existingStatus}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}

            {section === "results" ? (
              <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
                <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Attendance and results</h3>
                <p className="text-xs text-[color:var(--color-text)]">
                  {detail.results.length} outcome(s) recorded. Attendance is recorded per registration in the
                  Registrations section; distinct participation states are registered, confirmed, attended,
                  withdrawn and absent.
                </p>
                <ul className="space-y-[4px] text-[11px]">
                  {detail.participants.map((registration) => (
                    <li key={registration.id} className="flex flex-wrap items-center gap-[8px]">
                      <span className="font-semibold text-[color:var(--color-text)]">
                        {registration.athleteName || registration.skfId}
                      </span>
                      <StatusPill
                        status={
                          registration.withdrawn
                            ? "break"
                            : registration.attendance === "present"
                              ? "paid"
                              : registration.attendance === "absent"
                                ? "rejected"
                                : registration.parentConfirmed === true
                                  ? "verifying"
                                  : "due"
                        }
                        label={
                          registration.withdrawn
                            ? "Withdrawn"
                            : registration.attendance === "present"
                              ? "Attended"
                              : registration.attendance === "absent"
                                ? "Absent"
                                : registration.parentConfirmed === true
                                  ? "Confirmed"
                                  : "Registered"
                        }
                      />
                    </li>
                  ))}
                </ul>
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
              <RecognitionPanel eventId={eventId} participants={detail.participants} />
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
                {publicationGaps.length > 0 ? (
                  <p className="text-[11px] text-[color:var(--color-text-faint)]">
                    Not ready to publish: {publicationGaps.join(" · ")}
                  </p>
                ) : (
                  <p className="text-[11px] text-[color:var(--color-text)]">Publication readiness checks pass.</p>
                )}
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
                  <li>Fee configuration: {detail.feeConfig ? `saved (${detail.feeConfig.status ?? "active"})` : "not saved"}</li>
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
                  Belt at event (authoritative, read-only here)
                </span>
                <select
                  value={editing.belt}
                  disabled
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

function mapParticipantToRegistration(
  participant: EventParticipant,
  raw: Record<string, unknown>,
  index: number
): Registration {
  return {
    id: participant.id ?? `p_${index}`,
    skfId: participant.skfId ?? "",
    athleteName: participant.athleteName ?? "",
    branchName: participant.branchName ?? "",
    belt: participant.belt ?? "",
    categories: Array.isArray(participant.registrationCategories) ? participant.registrationCategories : [],
    ageGroup: String(participant.registrationAgeGroup ?? ""),
    ageAtEvent: typeof participant.registrationAgeAtEvent === "number" ? participant.registrationAgeAtEvent : null,
    weightCategory: String(participant.registrationWeightCategory ?? ""),
    weightVerified: participant.registrationWeightVerified ?? null,
    parentConfirmed: participant.registrationParentConfirmed ?? null,
    approved: participant.registrationApproved ?? null,
    attendance: participant.registrationAttendance ?? null,
    withdrawn: Boolean(participant.registrationWithdrawn),
    feeCategory: String(participant.registrationFeeCategory ?? "combined"),
    notes: String(participant.registrationNotes ?? ""),
  };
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

/**
 * Recognition operations for this event.
 *
 * Nominations bind to the stored event (classification, occurrence date) and
 * the actual participant. Approval is independent: the nominator cannot
 * approve their own nomination, and every deserving recipient is nominated
 * separately.
 */
function RecognitionPanel({
  eventId,
  participants,
}: {
  eventId: string;
  participants: Registration[];
}) {
  const { toast } = useToast();
  const [nominations, setNominations] = useState<RecognitionNomination[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [skfId, setSkfId] = useState("");
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setNominations(await listRecognitionNominations(eventId, "all"));
      setLoadError("");
    } catch {
      setLoadError("Recognition nominations are unavailable right now.");
    }
  }, [eventId]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await load();
      if (!active) setNominations(null);
    };
    void run();
    return () => {
      active = false;
    };
  }, [load]);

  async function nominate() {
    if (!skfId.trim() || !reason.trim()) {
      toast("A student and a reason are required to nominate.", "error");
      return;
    }
    setBusy(true);
    try {
      await createRecognitionNomination({
        eventId,
        skfId: skfId.trim(),
        athleteName: participants.find((p) => p.skfId === skfId.trim())?.athleteName ?? skfId.trim(),
        recognitionType: "outstanding-performance",
        reason: reason.trim(),
        evidence: evidence.split("\n").map((line) => line.trim()).filter(Boolean),
      });
      toast("Nomination recorded. It awaits independent approval.");
      setReason("");
      setEvidence("");
      await load();
    } catch {
      toast("The nomination could not be recorded.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function review(nominationId: string, decision: "approve" | "reject") {
    setBusy(true);
    try {
      // The decision is explicit on the request; the server enforces
      // independent approval and rejects self-approval.
      await reviewRecognitionNomination(nominationId, decision, decision === "reject" ? "Rejected by reviewer" : undefined);
      toast(decision === "approve" ? "Nomination approved." : "Nomination rejected.");
      await load();
    } catch {
      toast("The review could not be recorded. A nominator cannot approve their own nomination.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
      <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Outstanding performers</h3>
      <p className="text-[11px] text-[color:var(--color-text-faint)]">
        Only an approved outstanding-performance nomination carries sporting merit; a medal alone is not
        sufficient. The occurrence date and classification come from the stored event, and approval is
        independent of nomination.
      </p>

      {loadError ? <p className="text-[11px] text-[color:var(--color-text-faint)]">{loadError}</p> : null}

      <div className="space-y-[8px]">
        <select
          value={skfId}
          onChange={(event) => setSkfId(event.target.value)}
          className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
        >
          <option value="">Select a participant</option>
          {participants.map((participant) => (
            <option key={participant.id} value={participant.skfId}>
              {participant.athleteName || participant.skfId}
            </option>
          ))}
        </select>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={2}
          placeholder=" Sporting justification"
          className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
        />
        <textarea
          value={evidence}
          onChange={(event) => setEvidence(event.target.value)}
          rows={2}
          placeholder={"Evidence (one per line)\nOfficial result sheet reference"}
          className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
        />
        <button
          type="button"
          onClick={() => void nominate()}
          disabled={busy}
          className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
        >
          Nominate for outstanding performance
        </button>
      </div>

      {nominations === null ? (
        <p className="text-[11px] text-[color:var(--color-text-faint)]">Loading nominations…</p>
      ) : nominations.length === 0 ? (
        <p className="text-[11px] text-[color:var(--color-text-faint)]">No nominations yet.</p>
      ) : (
        <ul className="space-y-[6px]">
          {nominations.map((nomination) => (
            <li
              key={nomination.id}
              className="flex flex-wrap items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-[11px]"
            >
              <span className="font-semibold text-[color:var(--color-text)]">{nomination.athleteName}</span>
              <StatusPill
                status={
                  nomination.status === "approved"
                    ? "paid"
                    : nomination.status === "rejected"
                      ? "rejected"
                      : nomination.status === "withdrawn"
                        ? "break"
                        : "verifying"
                }
                label={nomination.status}
              />
              <span className="text-[color:var(--color-text-faint)]">
                {nomination.reason}
                {nomination.occurredOn ? ` · occurred ${nomination.occurredOn}` : ""}
                {nomination.eventLevel ? ` · ${nomination.eventLevel}` : ""}
              </span>
              {nomination.status === "pending" ? (
                <span className="ml-auto flex gap-[6px]">
                  <button
                    type="button"
                    onClick={() => void review(nomination.id, "approve")}
                    disabled={busy}
                    className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--accent-text)]"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void review(nomination.id, "reject")}
                    disabled={busy}
                    className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--color-text)]"
                  >
                    Reject
                  </button>
                </span>
              ) : (
                <span className="ml-auto text-[color:var(--color-text-faint)]">
                  {nomination.reviewedByName ? `reviewed by ${nomination.reviewedByName}` : ""}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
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