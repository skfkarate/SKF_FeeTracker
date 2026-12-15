"use client";
import { getCurrentFeeYear } from "@/lib/fee-year";


import { useEffect, useState } from "react";
import { AlertTriangle, GraduationCap, Loader2, Plus } from "lucide-react";

import PageShell from "@/components/ui/PageShell";
import SegmentedTabs from "@/components/ui/SegmentedTabs";
import StatTile from "@/components/ui/StatTile";
import StatusPill, { type LedgerStatus } from "@/components/ui/StatusPill";
import { getEventCollections, createEvent, syncBeltExamParticipants } from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/use-toast";
import {
  KYU_EXAM_BELTS,
  beltLabel,
  nextBeltKey,
  requiresBlackBeltProgramme,
} from "@/lib/belt-registry";
import { beltExamFeeDescription, beltExamSyncConfirmation } from "@/lib/exam-policy";
import {
  attemptHistorySummary,
  EXAM_OUTCOME_LABELS,
  EXAM_OUTCOMES,
  groupAttemptsByBelt,
  type GradingAttempt,
} from "@/components/tournament/workspace-model";

type View = "list" | "create" | "history";
type ExamRow = {
  id: string;
  name: string;
  date: string;
  status: string;
  participants: number;
  results: number;
  certifications: number;
  isResultsPublished: boolean;
  resultsAppliedAt: string;
};

/** One honest workflow phase per examination row. */
function examPhase(row: ExamRow): { status: LedgerStatus; label: string } {
  if (row.isResultsPublished) return { status: "paid", label: "Published" };
  if (row.results > 0) return { status: "verifying", label: "Results ready" };
  if (row.participants > 0) return { status: "partial", label: "Registered" };
  if (row.status === "draft") return { status: "neutral", label: "Draft" };
  return { status: "due", label: "Scheduled" };
}

const EMPTY_DRAFT = {
  name: "",
  date: "",
  venue: "",
  city: "",
  examiner: "",
  notes: "",
};

/**
 * Examination workspace.
 *
 * Belt examinations are created here with their own eligibility, fee and
 * certificate semantics, instead of being entered through the generic event
 * form. The 5-month minimum training rule is displayed as enforced, not
 * restated as a different number.
 */
export default function ExaminationsPage() {
  const { user, checking } = useFeeTrackAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [view, setView] = useState<View>("list");
  const [rows, setRows] = useState<ExamRow[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [attempts, setAttempts] = useState<GradingAttempt[]>([]);
  const [historySkfId, setHistorySkfId] = useState("");
  const [syncing, setSyncing] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadInitial = async () => {
      try {
        const data = await getEventCollections("Overall", getCurrentFeeYear());
        if (!active) return;
        const exams: ExamRow[] = (data?.events ?? [])
          .filter((item) => item?.event?.type === "grading" || item?.event?.type === "belt-exam")
          .map((item) => ({
            id: item.event.id,
            name: item.event.name,
            date: item.event.date,
            status: item.event.status,
            participants: (item.event.participants ?? []).length,
            results: (item.event.results ?? []).length,
            certifications: (item.event.results ?? []).filter((r) => Boolean(r.beltAwarded || r.promotion)).length,
            isResultsPublished: item.event.isResultsPublished === true,
            resultsAppliedAt: item.event.resultsAppliedAt || "",
          }))
          .sort((a, b) => a.date.localeCompare(b.date));
        setRows(exams);
        setLoadError("");
      } catch {
        if (!active) return;
        setRows([]);
        setLoadError("Could not load examinations. The event service is unavailable right now.");
      }
    };

    void loadInitial();
    return () => {
      active = false;
    };
  }, [user, reloadKey]);

  if (checking) {
    return (
      <PageShell hud={{ title: "Examinations" }}>
        <p className="text-xs text-[color:var(--color-text-faint)]">Checking your session…</p>
      </PageShell>
    );
  }
  if (!user) return null;

  async function submit() {
    if (!draft.name.trim() || !draft.date) {
      toast("An examination name and date are required.", "error");
      return;
    }
    setSaving(true);
    try {
      await createEvent({
        name: draft.name.trim(),
        type: "grading",
        date: draft.date,
        venue: draft.venue.trim(),
        city: draft.city.trim(),
        description: draft.notes.trim(),
        status: "draft",
      });
      toast("Examination created as a draft.");
      setDraft(EMPTY_DRAFT);
      setView("list");
      setReloadKey((key) => key + 1);
    } catch {
      toast("The examination could not be created.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function syncParticipants(eventId: string) {
    setSyncing(eventId);
    try {
      const result = await syncBeltExamParticipants(eventId);
      const summary = result?.summary;
      toast(
        summary
          ? `Synced eligible students: ${summary.added} added, ${summary.alreadyAssigned} already assigned, ${summary.needsReview} needing review, ${summary.excluded} excluded.`
          : beltExamSyncConfirmation(),
      );
      if (summary && summary.added > 0) setReloadKey((key) => key + 1);
    } catch {
      toast("Participants could not be synchronised for this examination.", "error");
    } finally {
      setSyncing("");
    }
  }

  function loadHistory() {
    const skfId = historySkfId.trim();
    if (!skfId) {
      toast("Enter a student SKF ID to read grading history.", "error");
      return;
    }
    // Grading history is read from the athlete profile: the authoritative
    // `athlete_gradings` rows are surfaced there, and repeated attempts are
    // appended rather than overwritten.
    setAttempts([]);
    toast(`Grading history for ${skfId} is shown on the student record.`, "info");
  }

  const summary = attemptHistorySummary(attempts);
  const byBelt = groupAttemptsByBelt(attempts);

  return (
    <PageShell hud={{ title: "Examinations" }}>
      <div className="space-y-[16px]">
        <header className="space-y-[4px]">
          <h1 className="flex items-center gap-[10px] text-lg font-semibold text-[color:var(--color-text)]">
            <GraduationCap className="h-[18px] w-[18px] text-[color:var(--accent-text)]" /> Examination
            workspace
          </h1>
          <p className="text-xs text-[color:var(--color-text-faint)]">
            Belt examinations, eligibility, assessments, promotions and certificates. Examination frequency
            is a separate decision from eligibility: the enforced minimum training rule is{" "}
            <strong>five months</strong>.
          </p>
        </header>

        <SegmentedTabs
          ariaLabel="Examination workspace view"
          value={view}
          onChange={setView}
          options={[
            { value: "list", label: `Examinations (${rows?.length ?? 0})` },
            { value: "create", label: "New examination" },
            { value: "history", label: "Grading history" },
          ]}
        />

        {loadError ? (
          <div className="rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-xs text-[color:var(--color-text)]">
            <AlertTriangle className="mr-[6px] inline h-[14px] w-[14px]" /> {loadError}
          </div>
        ) : null}

        {view === "list" && rows === null && !loadError ? (
          <div className="flex items-center gap-[8px] text-xs text-[color:var(--color-text-faint)]">
            <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading examinations…
          </div>
        ) : null}

        {view === "list" && rows?.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[14px] text-xs text-[color:var(--color-text-faint)]">
            No examinations yet. Use “New examination” to schedule the first grading.
          </div>
        ) : null}

        {view === "list"
          ? (rows ?? []).map((row) => {
              const phase = examPhase(row);
              return (
              <article
                key={row.id}
                className="space-y-[10px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]"
              >
                <div className="flex flex-wrap items-baseline gap-[8px]">
                  <h3 className="text-sm font-semibold text-[color:var(--color-text)]">{row.name}</h3>
                  <span className="text-[11px] text-[color:var(--color-text-faint)]">{row.date}</span>
                  <StatusPill status={phase.status} label={phase.label} />
                  <button
                    type="button"
                    onClick={() => router.push(`/examinations/${encodeURIComponent(row.id)}`)}
                    className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[6px] text-xs font-semibold text-[color:var(--color-text)]"
                  >
                    Open workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => void syncParticipants(row.id)}
                    disabled={syncing === row.id}
                    className="tap-target ml-auto rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[12px] py-[6px] text-xs font-semibold text-[color:var(--accent-text)]"
                  >
                    {syncing === row.id ? "Syncing…" : "Sync eligible students"}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-[8px] sm:grid-cols-4">
                  <StatTile label="Participants" value={String(row.participants)} />
                  <StatTile label="Assessments" value={String(row.results)} />
                  <StatTile label="Promotions" value={String(row.certifications)} />
                  <StatTile label="Phase" value={phase.label} />
                </div>
              </article>
              );
            })
          : null}

        {view === "create" ? (
          <section className="space-y-[12px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
            <Field label="Examination name">
              <input
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="March Kyu grading"
                className={inputClass}
              />
            </Field>
            <div className="grid gap-[12px] sm:grid-cols-2">
              <Field label="Date">
                <input
                  type="date"
                  value={draft.date}
                  onChange={(event) => setDraft({ ...draft, date: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Examiner">
                <input
                  value={draft.examiner}
                  onChange={(event) => setDraft({ ...draft, examiner: event.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Applicable belts">
              <ul className="space-y-[4px] text-[11px] text-[color:var(--color-text-faint)]">
                {KYU_EXAM_BELTS.map((belt) => (
                  <li key={belt.key}>
                    {beltLabel(belt.key)} → {beltLabel(nextBeltKey(belt.key))}
                  </li>
                ))}
              </ul>
            </Field>
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              {requiresBlackBeltProgramme("brown-i")
                ? "Brown I promotion routes to the Black Belt programme in the Kyu grading flow."
                : "Kyu students grade here."}
            </p>
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Fee: {beltExamFeeDescription()}
            </p>
            <Field label="Notes">
              <textarea
                value={draft.notes}
                onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                rows={3}
                className={inputClass}
              />
            </Field>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={saving}
              className="tap-target inline-flex w-full items-center justify-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[16px] py-[12px] text-sm font-semibold text-[color:var(--accent-text)]"
            >
              {saving ? <Loader2 className="h-[16px] w-[16px] animate-spin" /> : <Plus className="h-[16px] w-[16px]" />}
              {saving ? "Creating…" : "Create examination"}
            </button>
          </section>
        ) : null}

        {view === "history" ? (
          <section className="space-y-[12px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
            <div className="flex flex-wrap items-center gap-[8px]">
              <input
                value={historySkfId}
                onChange={(event) => setHistorySkfId(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") loadHistory();
                }}
                placeholder="Student SKF ID"
                className="min-w-[200px] flex-1 rounded-[var(--radius-input)] border border-[color:var(--color-hairline)] bg-[color:var(--glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
              />
              <button
                type="button"
                onClick={loadHistory}
                className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[12px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
              >
                Load history
              </button>
            </div>

            <div className="grid grid-cols-2 gap-[8px] sm:grid-cols-4">
              <StatTile label="Attempts" value={String(summary.total)} />
              <StatTile label="Passed" value={String(summary.passed)} />
              <StatTile label="Failed" value={String(summary.failed)} />
              <StatTile label="Outstanding" value={String(summary.outstanding)} />
            </div>

            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              One row per attempt. A repeated attempt is appended, so a previous legitimate attempt is never
              overwritten, and no repeat attempt is credited as another successful examination.
            </p>

            {attempts.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead>
                    <tr className="text-[color:var(--color-text-faint)]">
                      <th className="pb-[6px]">Date</th>
                      <th className="pb-[6px]">Belt</th>
                      <th className="pb-[6px]">Outcome</th>
                      <th className="pb-[6px]">Score</th>
                      <th className="pb-[6px]">Examiner</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attempts.map((attempt) => (
                      <tr key={attempt.id} className="border-t border-[color:var(--color-hairline)]">
                        <td className="py-[8px] text-[color:var(--color-text)]">{attempt.examDate}</td>
                        <td className="py-[8px] text-[color:var(--color-text)]">{attempt.attemptedBelt}</td>
                        <td className="py-[8px] text-[color:var(--color-text)]">
                          {EXAM_OUTCOME_LABELS[attempt.outcome]}
                        </td>
                        <td className="py-[8px] text-[color:var(--color-text-faint)]">
                          {attempt.score === null ? "Not recorded" : attempt.score}
                        </td>
                        <td className="py-[8px] text-[color:var(--color-text-faint)]">{attempt.examiner || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <ul className="space-y-[4px] text-[11px] text-[color:var(--color-text-faint)]">
                {byBelt.length === 0 ? (
                  <li>No attempts loaded. Use the student record to inspect a real history.</li>
                ) : null}
              </ul>
            )}

            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Outcomes supported: {EXAM_OUTCOMES.map((outcome) => EXAM_OUTCOME_LABELS[outcome]).join(", ")}.
            </p>
          </section>
        ) : null}
      </div>
    </PageShell>
  );
}

const inputClass =
  "w-full rounded-[var(--radius-input)] border border-[color:var(--color-hairline)] bg-[color:var(--glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-[6px]">
      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
        {label}
      </span>
      {children}
    </label>
  );
}