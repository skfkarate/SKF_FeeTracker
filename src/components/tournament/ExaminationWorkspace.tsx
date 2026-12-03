"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, GraduationCap, Loader2 } from "lucide-react";

import SegmentedTabs from "@/components/ui/SegmentedTabs";
import Sheet from "@/components/ui/Sheet";
import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import { useToast } from "@/lib/use-toast";
import { getEventCollections, getEventCertificates } from "@/lib/api";
import { beltExamFeeDescription, beltExamSyncConfirmation } from "@/lib/exam-policy";
import { KYU_EXAM_BELTS, beltLabel } from "@/lib/belt-registry";
import { BELT_EXAM_MIN_TRAINING_MONTHS } from "@/lib/exam-policy";
import { workspaceHealth, summariseTournament } from "@/components/tournament/workspace-model";

type Section = "overview" | "eligibility" | "fees" | "assessment" | "promotions" | "performers" | "publication" | "activity";

interface Attempt {
  id: string;
  skfId: string;
  attemptedBelt: string;
  awardedBelt: string | null;
  examDate: string;
  examinerName: string | null;
  assessmentScore: number | null;
  grade: string | null;
  remarks: string | null;
  resultStatus: string;
  promotionType: string;
  appliedToQualification: boolean;
  needsReview: boolean;
}

const SECTIONS: Array<{ value: Section; label: string }> = [
  { value: "overview", label: "Overview" },
  { value: "eligibility", label: "Eligibility" },
  { value: "fees", label: "Fees" },
  { value: "assessment", label: "Assessment" },
  { value: "promotions", label: "Promotions" },
  { value: "performers", label: "Performers" },
  { value: "publication", label: "Publication" },
  { value: "activity", label: "Activity" },
];

const OUTCOMES = [
  { value: "pass", label: "Pass" },
  { value: "pass-merit", label: "Pass — merit" },
  { value: "pass-distinction", label: "Pass — distinction" },
  { value: "fail", label: "Fail" },
  { value: "provisional", label: "Provisional" },
  { value: "absent", label: "Absent" },
  { value: "withheld", label: "Withheld" },
];

const PROMOTIONS = [
  { value: "single", label: "Single grade" },
  { value: "double", label: "Double grade (authorized)" },
  { value: "triple", label: "Triple grade (authorized)" },
  { value: "multiple", label: "Multiple grades (authorized)" },
];

/**
 * Belt examination management workspace.
 *
 * Assessment and promotion controls post to the grading-attempt endpoints, so
 * every attempt is authoritative history and a promotion is applied exactly
 * once. The existing five-month minimum training rule and the Black Belt
 * programme pathway are preserved.
 */
export default function ExaminationWorkspace({ eventId, role }: { eventId: string; role: string }) {
  const { toast } = useToast();
  const [section, setSection] = useState<Section>("overview");
  const [detail, setDetail] = useState<{ id: string; name: string; date: string; participants: number; results: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [skfId, setSkfId] = useState("");
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [editing, setEditing] = useState<Participant | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError("");
    try {
      const data = await getEventCollections("Overall", new Date().getFullYear());
      const item = (data?.events ?? []).find((entry) => entry.event.id === eventId);
      if (!item) {
        setError("This examination could not be found in the current fee year.");
        setLoading(false);
        return;
      }
      setDetail({
        id: item.event.id,
        name: item.event.name,
        date: item.event.date,
        participants: (item.event.participants ?? []).length,
        results: (item.event.results ?? []).length,
      });
    } catch {
      setError("The examination could not be loaded. The backend is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await load();
      if (!active) return;
    };
    void run();
    return () => {
      active = false;
    };
  }, [load]);

  async function postEventAction(body: Record<string, unknown>, successMessage: string) {
    try {
      const response = await fetch("/api/feetrack/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success === false) {
        toast(typeof payload?.error === "string" ? payload.error : "The action could not be completed.", "error");
        return null;
      }
      toast(successMessage);
      return payload;
    } catch {
      toast("The action could not be completed.", "error");
      return null;
    }
  }

  async function syncEligible() {
    setSyncing(true);
    await postEventAction({ action: "sync_belt_exam_participants", eventId }, "Eligible students synchronised.");
    setSyncing(false);
    await load();
  }

  async function loadHistory(studentId: string) {
    setHistoryLoading(true);
    try {
      const response = await fetch("/api/feetrack/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ action: "list_grading_attempts", skfId: studentId }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success === false) {
        toast(
          typeof payload?.error === "string" ? payload.error : "Grading history is unavailable.",
          "error",
        );
        return;
      }
      setAttempts(((payload.data?.attempts ?? []) as Attempt[]));
    } catch {
      toast("Grading history is unavailable.", "error");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function saveAttempt() {
    if (!editing) return;
    setSaving(true);
    const payload = await postEventAction(
      {
        action: "record_grading_attempt",
        eventId,
        attempt: {
          skfId: editing.skfId,
          attemptedBelt: editing.attemptedBelt,
          awardedBelt: editing.awardedBelt,
          resultStatus: editing.resultStatus,
          promotionType: editing.promotionType,
          examinerName: editing.examinerName,
          assessmentScore: editing.assessmentScore,
          grade: editing.grade,
          remarks: editing.remarks,
          needsReview: editing.needsReview,
          attemptNumber: editing.attemptNumber,
        },
      },
      editing.resultStatus.startsWith("pass") ? "Assessment recorded and qualification applied." : "Assessment recorded as history.",
    );
    if (payload) {
      setEditing(null);
      await loadHistory(editing.skfId);
    }
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="flex items-center gap-[8px] text-xs text-[color:var(--color-text-faint)]">
        <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading the examination workspace…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-xs text-[color:var(--color-text)]">
        <AlertTriangle className="mr-[6px] inline h-[14px] w-[14px]" /> {error}
      </div>
    );
  }

  const summary = detail
    ? summariseTournament({
        eventId: detail.id,
        name: detail.name,
        level: "grading",
        date: detail.date,
        venue: "",
        city: "",
        hostingBranch: "",
        status: "completed",
        participants: detail.participants,
        resultsRecorded: detail.results,
        recognitions: 0,
        isPublished: false,
        isResultsPublished: false,
        expected: 0,
        collected: 0,
        pending: 0,
        difficulty: null,
      })
    : null;

  return (
    <div className="space-y-[16px]">
      {detail ? (
        <header className="space-y-[4px]">
          <h1 className="flex items-center gap-[10px] text-lg font-semibold text-[color:var(--color-text)]">
            <GraduationCap className="h-[18px] w-[18px] text-[color:var(--accent-text)]" /> {detail.name}
          </h1>
          <p className="text-xs text-[color:var(--color-text-faint)]">{detail.date}</p>
        </header>
      ) : null}

      <SegmentedTabs ariaLabel="Examination section" value={section} onChange={setSection} options={SECTIONS} />

      <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-4">
        <StatTile label="Participants" value={String(detail?.participants ?? 0)} />
        <StatTile label="Assessments" value={String(detail?.results ?? 0)} />
        <StatTile label="Attempts loaded" value={String(attempts.length)} />
        <StatTile label="Applied promotions" value={String(attempts.filter((a) => a.appliedToQualification).length)} />
      </div>

      {section === "overview" && summary ? (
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
            Eligibility requires {BELT_EXAM_MIN_TRAINING_MONTHS} months minimum training by the examination
            date; examination frequency is a separate scheduling decision. Brown I routes to the authorized
            Black Belt programme, and advanced Dan progression remains unresolved policy.
          </p>
        </section>
      ) : null}

      {section === "eligibility" ? (
        <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Eligible students</h3>
          <p className="text-[11px] text-[color:var(--color-text-faint)]">{beltExamSyncConfirmation()}</p>
          <button
            type="button"
            onClick={() => void syncEligible()}
            disabled={syncing}
            className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
          >
            {syncing ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : null} Sync eligible students
          </button>
        </section>
      ) : null}

      {section === "fees" ? (
        <section className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Grading fees</h3>
          <p className="text-xs text-[color:var(--color-text)]">{beltExamFeeDescription()}</p>
        </section>
      ) : null}

      {section === "assessment" || section === "promotions" ? (
        <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">
            {section === "assessment" ? "Assessment" : "Promotions and attempt history"}
          </h3>
          <div className="flex flex-wrap items-center gap-[8px]">
            <input
              value={skfId}
              onChange={(event) => setSkfId(event.target.value)}
              placeholder="Student SKF ID"
              className="min-w-[200px] flex-1 rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
            />
            <button
              type="button"
              onClick={() => {
                const student = skfId.trim();
                if (!student) {
                  toast("Enter a student SKF ID.", "error");
                  return;
                }
                void loadHistory(student);
              }}
              disabled={historyLoading}
              className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[12px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
            >
              {historyLoading ? "Loading…" : "Load grading history"}
            </button>
          </div>

          {attempts.length === 0 ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              No attempts loaded for this student. Every attempt is permanent history; a repeat attempt is a
              new record rather than an overwrite.
            </p>
          ) : (
            <ul className="space-y-[6px]">
              {attempts.map((attempt) => (
                <li
                  key={attempt.id}
                  className="flex flex-wrap items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px]"
                >
                  <span className="text-xs font-semibold text-[color:var(--color-text)]">{attempt.examDate}</span>
                  <StatusPill
                    status={
                      attempt.resultStatus.startsWith("pass")
                        ? "paid"
                        : attempt.resultStatus === "fail"
                          ? "rejected"
                          : "verifying"
                    }
                    label={attempt.resultStatus}
                  />
                  <span className="text-[11px] text-[color:var(--color-text-faint)]">
                    {beltLabel(attempt.attemptedBelt)} → {attempt.awardedBelt ? beltLabel(attempt.awardedBelt) : "—"}
                    {attempt.assessmentScore !== null ? ` · ${attempt.assessmentScore}` : ""}
                    {attempt.appliedToQualification ? " · applied to qualification" : " · history only"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        skfId: attempt.skfId,
                        attemptedBelt: attempt.attemptedBelt,
                        awardedBelt: attempt.awardedBelt ?? "",
                        resultStatus: attempt.resultStatus,
                        promotionType: attempt.promotionType,
                        examinerName: attempt.examinerName ?? "",
                        assessmentScore: attempt.assessmentScore,
                        grade: attempt.grade ?? "",
                        remarks: attempt.remarks ?? "",
                        needsReview: attempt.needsReview,
                        attemptNumber: attempts.length + 1,
                      })
                    }
                    className="tap-target ml-auto rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--color-text)]"
                  >
                    Record a new attempt
                  </button>
                </li>
              ))}
            </ul>
          )}

          {role === "admin" || role === "instructor" ? (
            <button
              type="button"
              onClick={() =>
                setEditing({
                  skfId: skfId.trim(),
                  attemptedBelt: "",
                  awardedBelt: "",
                  resultStatus: "pass",
                  promotionType: "single",
                  examinerName: "",
                  assessmentScore: null,
                  grade: "",
                  remarks: "",
                  needsReview: false,
                  attemptNumber: attempts.length + 1,
                })
              }
              disabled={!skfId.trim()}
              className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
            >
              Record assessment
            </button>
          ) : (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Only an administrator or instructor may record an assessment.
            </p>
          )}
        </section>
      ) : null}

      {section === "performers" ? (
        <section className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Outstanding performers</h3>
          <p className="text-xs text-[color:var(--color-text)]">
            Examination recognition is nominated and approved in the Recognition workspace. Only an approved
            outstanding-performance nomination contributes sporting merit; an examination score alone never
            does.
          </p>
        </section>
      ) : null}

      {section === "publication" ? (
        <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Publication and certificates</h3>
          <div className="flex flex-wrap gap-[8px]">
            <button
              type="button"
              onClick={() =>
                void postEventAction(
                  {
                    action: "save_event_results",
                    eventId,
                    results: [],
                  },
                  "Examination results saved while still hidden.",
                )
              }
              className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--color-text)]"
            >
              Save results (hidden)
            </button>
            <button
              type="button"
              onClick={() =>
                void postEventAction(
                  { action: "publish_event_results", eventId, results: [] },
                  "Examination published through the atomic commit.",
                )
              }
              className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
            >
              Publish examination
            </button>
          </div>
          <Certificates eventId={eventId} />
        </section>
      ) : null}

      {section === "activity" ? (
        <section className="space-y-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Activity history</h3>
          <ul className="space-y-[4px] text-[11px] text-[color:var(--color-text)]">
            <li>Participants recorded: {detail?.participants ?? 0}</li>
            <li>Outcomes recorded: {detail?.results ?? 0}</li>
            <li>Attempts loaded: {attempts.length}</li>
            <li>Applied promotions: {attempts.filter((a) => a.appliedToQualification).length}</li>
          </ul>
          <p className="text-[11px] text-[color:var(--color-text-faint)]">
            Only real records are listed.
          </p>
        </section>
      ) : null}

      <Sheet
        open={editing !== null}
        title={editing ? `Record assessment for ${editing.skfId}` : ""}
        onClose={() => setEditing(null)}
        footer={
          editing ? (
            <button
              type="button"
              onClick={() => void saveAttempt()}
              disabled={saving}
              className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[16px] py-[10px] text-xs font-semibold text-[color:var(--accent-text)]"
            >
              {saving ? "Saving…" : "Record attempt"}
            </button>
          ) : null
        }
      >
        {editing ? (
          <div className="space-y-[10px] text-xs text-[color:var(--color-text)]">
            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Attempted belt
              </span>
              <select
                value={editing.attemptedBelt}
                onChange={(event) => setEditing({ ...editing, attemptedBelt: event.target.value })}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
              >
                <option value="">Select a belt</option>
                {KYU_EXAM_BELTS.map((belt) => (
                  <option key={belt.key} value={belt.key}>{beltLabel(belt.key)}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Awarded belt (pass only)
              </span>
              <select
                value={editing.awardedBelt}
                onChange={(event) => setEditing({ ...editing, awardedBelt: event.target.value })}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
              >
                <option value="">Not awarded</option>
                {KYU_EXAM_BELTS.map((belt) => (
                  <option key={belt.key} value={belt.key}>{beltLabel(belt.key)}</option>
                ))}
                <option value="black">Black Belt (authorized programme)</option>
              </select>
            </label>

            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Outcome
              </span>
              <select
                value={editing.resultStatus}
                onChange={(event) => setEditing({ ...editing, resultStatus: event.target.value })}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
              >
                {OUTCOMES.map((outcome) => (
                  <option key={outcome.value} value={outcome.value}>{outcome.label}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Promotion type
              </span>
              <select
                value={editing.promotionType}
                onChange={(event) => setEditing({ ...editing, promotionType: event.target.value })}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
              >
                {PROMOTIONS.map((promotion) => (
                  <option key={promotion.value} value={promotion.value}>{promotion.label}</option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-[8px]">
              <label className="block space-y-[6px]">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                  Assessment score
                </span>
                <input
                  type="number"
                  value={editing.assessmentScore ?? ""}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      assessmentScore: event.target.value === "" ? null : Number(event.target.value),
                    })
                  }
                  className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[10px] py-[8px] text-xs"
                />
              </label>
              <label className="block space-y-[6px]">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                  Examiner
                </span>
                <input
                  value={editing.examinerName}
                  onChange={(event) => setEditing({ ...editing, examinerName: event.target.value })}
                  className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[10px] py-[8px] text-xs"
                />
              </label>
            </div>

            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Examiner remarks
              </span>
              <textarea
                value={editing.remarks}
                onChange={(event) => setEditing({ ...editing, remarks: event.target.value })}
                rows={3}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
              />
            </label>

            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Attempt number {editing.attemptNumber}. A repeat attempt is a new permanent record; a failed
              attempt never removes an existing qualification, and a promotion is applied exactly once per
              student per awarded belt. A multiple-grade promotion is authorized by the recording
              administrator.
            </p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

interface Participant {
  skfId: string;
  attemptedBelt: string;
  awardedBelt: string;
  resultStatus: string;
  promotionType: string;
  examinerName: string;
  assessmentScore: number | null;
  grade: string;
  remarks: string;
  needsReview: boolean;
  attemptNumber: number;
}

function Certificates({ eventId }: { eventId: string }) {
  const [summary, setSummary] = useState<{ preparedCount: number; issuedCount: number; totalResults: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getEventCertificates(eventId)
      .then((result) => {
        if (!active || !result?.certificateSummary) return;
        const value = result.certificateSummary;
        setSummary({
          preparedCount: value.preparedCount ?? 0,
          issuedCount: value.issuedCount ?? 0,
          totalResults: value.totalResults ?? 0,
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
  if (!summary) return <p className="text-[11px] text-[color:var(--color-text-faint)]">Loading certificate summary…</p>;

  return (
    <p className="text-[11px] text-[color:var(--color-text)]">
      Certificates: {summary.preparedCount} prepared · {summary.issuedCount} issued of {summary.totalResults}{" "}
      outcomes.
    </p>
  );
}