"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, GraduationCap, Loader2 } from "lucide-react";

import SegmentedTabs from "@/components/ui/SegmentedTabs";
import Sheet from "@/components/ui/Sheet";
import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import { useToast } from "@/lib/use-toast";
import {
  getEventCollections,
  getEventCertificates,
  publishEventResults,
  saveEventResults,
  previewEventFees,
  generateEventFees,
  upsertEventRegistration,
  listGradingAttempts,
  recordGradingAttempt,
  approveGradingPromotion,
  syncBeltExamParticipants,
  type EventFeePreviewRow,
  type GradingAttempt,
  type GradingPromotionStatus,
  type EventParticipant,
} from "@/lib/api";
import { beltExamFeeDescription, beltExamSyncConfirmation } from "@/lib/exam-policy";
import { BELT_EXAM_MIN_TRAINING_MONTHS } from "@/lib/exam-policy";
import { KYU_EXAM_BELTS, beltLabel } from "@/lib/belt-registry";
import { workspaceHealth, summariseTournament } from "@/components/tournament/workspace-model";
import { formatINR } from "@/lib/money";

type Section =
  | "overview"
  | "eligibility"
  | "registration"
  | "fees"
  | "assessment"
  | "promotions"
  | "publication"
  | "activity";

interface Participant {
  id: string;
  skfId: string;
  athleteName: string;
  branchName: string;
  belt: string;
  attendance: "present" | "absent" | null;
  withdrawn: boolean;
}

interface PromotionAttempt extends GradingAttempt {
  promotionState: "proposed" | "approved" | "awarded";
  assessmentRevision: string;
  approvalReason: string;
}

/**
 * Load one student's persisted attempts and fold in the independent approval
 * state. Applied attempts are "awarded"; an approved-but-unapplied attempt is
 * "approved"; everything else is still a proposal.
 */
async function fetchPromotionAttempts(studentId: string): Promise<PromotionAttempt[]> {
  const data = await listGradingAttempts(studentId);
  const promotionsByKey = new Map<string, GradingPromotionStatus>(
    (data.promotions ?? []).map((promotion) => [promotion.attemptKey, promotion])
  );
  return (data.attempts ?? []).map((attempt) => {
    const promotion = promotionsByKey.get(attempt.attemptKey);
    return {
      ...attempt,
      promotionState: attempt.appliedToQualification
        ? "awarded"
        : promotion && promotion.promotionState === "approved"
          ? "approved"
          : "proposed",
      assessmentRevision: promotion?.assessmentRevision ?? "",
      approvalReason: promotion?.approvalReason ?? "",
    };
  });
}

function mergePromotionAttempts(groups: PromotionAttempt[][]): PromotionAttempt[] {
  const byKey = new Map<string, PromotionAttempt>();
  for (const attempt of groups.flat()) {
    const key = attempt.attemptKey || attempt.id || `${attempt.skfId}:${attempt.examDate}:${attempt.attemptedBelt}`;
    byKey.set(key, attempt);
  }
  return Array.from(byKey.values());
}

const SECTIONS: Array<{ value: Section; label: string }> = [
  { value: "overview", label: "Overview" },
  { value: "eligibility", label: "Eligibility" },
  { value: "registration", label: "Registration" },
  { value: "fees", label: "Fees" },
  { value: "assessment", label: "Assessment" },
  { value: "promotions", label: "Promotions" },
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
];

interface AssessmentDraft {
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

/**
 * Belt examination management workspace.
 *
 * Assessment and promotion controls post to the grading-attempt endpoints, so
 * every attempt is authoritative history. Recording an assessment is a
 * PROPOSAL; an authenticated independent approval is required before a
 * promotion is applied, and publication applies it exactly once. The existing
 * five-month minimum training rule and the Black Belt programme pathway are
 * preserved.
 */
export default function ExaminationWorkspace({ eventId, role }: { eventId: string; role: string }) {
  const { toast } = useToast();
  const [section, setSection] = useState<Section>("overview");
  const [detail, setDetail] = useState<{
    id: string;
    name: string;
    date: string;
    participants: Participant[];
    expected: number;
    collected: number;
    pending: number;
    isPublished: boolean;
    isResultsPublished: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [skfId, setSkfId] = useState("");
  const [attempts, setAttempts] = useState<PromotionAttempt[]>([]);
  const [attemptsFor, setAttemptsFor] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [editing, setEditing] = useState<AssessmentDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feePreview, setFeePreview] = useState<EventFeePreviewRow[] | null>(null);
  const [feeBusy, setFeeBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [attendanceBusy, setAttendanceBusy] = useState("");

  const canWrite = role === "admin" || role === "instructor" || role === "fee_manager";
  const canApprove = role === "admin" || role === "instructor";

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
      const participants: Participant[] = (item.event.participants ?? []).map((participant, index) => {
        const raw = (participant ?? {}) as EventParticipant;
        return {
          id: raw.id ?? `p_${index}`,
          skfId: raw.skfId ?? "",
          athleteName: raw.athleteName ?? "",
          branchName: raw.branchName ?? "",
          belt: raw.belt ?? "",
          attendance: raw.registrationAttendance ?? null,
          withdrawn: Boolean(raw.registrationWithdrawn),
        };
      });
      setDetail({
        id: item.event.id,
        name: item.event.name,
        date: item.event.date,
        participants,
        expected: item.collection?.expected ?? 0,
        collected: item.collection?.collected ?? 0,
        pending: item.collection?.pending ?? 0,
        isPublished: item.event.isPublished === true,
        isResultsPublished: item.event.isResultsPublished === true,
      });
      // Publication must see every registered student's persisted outcomes, not
      // just the last one inspected. Load them all up front; a failed fetch is
      // dropped so publication stays fail-closed until the outcome is available.
      const settled = await Promise.all(
        participants
          .filter((participant) => participant.skfId)
          .map((participant) => fetchPromotionAttempts(participant.skfId).catch(() => null))
      );
      const loaded = settled.filter((group): group is PromotionAttempt[] => group !== null);
      setAttempts(mergePromotionAttempts(loaded));
      setAttemptsFor(participants.length === 1 ? participants[0].skfId : "");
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

  const loadHistory = useCallback(async (studentId: string) => {
    const student = studentId.trim();
    if (!student) return;
    setHistoryLoading(true);
    try {
      const fresh = await fetchPromotionAttempts(student);
      const others = attempts.filter((attempt) => attempt.skfId !== student);
      setAttempts(mergePromotionAttempts([others, fresh]));
      setAttemptsFor(student);
    } catch {
      toast("Grading history is unavailable.", "error");
    } finally {
      setHistoryLoading(false);
    }
  }, [attempts, toast]);

  async function syncEligible() {
    setSyncing(true);
    try {
      const result = await syncBeltExamParticipants(eventId);
      toast(
        `Eligible students synchronised: ${result.summary.added} added, ${result.summary.alreadyAssigned} already registered.`
      );
      await load();
    } catch {
      toast("Eligibility sync failed.", "error");
    } finally {
      setSyncing(false);
    }
  }

  async function setAttendance(participant: Participant, attendance: "present" | "absent") {
    setAttendanceBusy(participant.id);
    try {
      await upsertEventRegistration(eventId, {
        participantId: participant.id,
        skfId: participant.skfId,
        categories: [],
        attendance,
      });
      toast(`Attendance recorded for ${participant.athleteName || participant.skfId}.`);
      await load();
    } catch {
      toast("Attendance could not be recorded.", "error");
    } finally {
      setAttendanceBusy("");
    }
  }

  async function previewFees() {
    setFeeBusy(true);
    try {
      const preview = await previewEventFees(eventId);
      setFeePreview(preview.rows);
      toast(`Preview: ${preview.summary.ready} ready, ${formatINR(preview.summary.totalAmount)} total.`);
    } catch {
      toast("The grading fee preview could not be calculated.", "error");
    } finally {
      setFeeBusy(false);
    }
  }

  async function generateFees() {
    setFeeBusy(true);
    try {
      const result = await generateEventFees(eventId);
      toast(`Grading fees generated: ${result.createdOrUpdated}, skipped ${result.skipped}.`);
      setFeePreview(null);
      await load();
    } catch {
      toast("Grading fee generation failed.", "error");
    } finally {
      setFeeBusy(false);
    }
  }

  async function saveAttempt() {
    if (!editing) return;
    setSaving(true);
    try {
      await recordGradingAttempt(eventId, {
        skfId: editing.skfId,
        attemptedBelt: editing.attemptedBelt,
        awardedBelt: editing.awardedBelt || undefined,
        resultStatus: editing.resultStatus,
        promotionType: editing.promotionType,
        examinerName: editing.examinerName || undefined,
        assessmentScore: editing.assessmentScore,
        grade: editing.grade || undefined,
        remarks: editing.remarks || undefined,
        needsReview: editing.needsReview,
        attemptNumber: editing.attemptNumber,
      });
      if (editing.resultStatus.startsWith("pass")) {
        toast("Assessment recorded. The promotion is proposed and awaits independent approval.");
      } else {
        toast("Assessment recorded as permanent history.");
      }
      setEditing(null);
      await loadHistory(editing.skfId);
    } catch {
      toast("The assessment could not be recorded.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function approvePromotion(attempt: PromotionAttempt) {
    setSaving(true);
    try {
      await approveGradingPromotion({
        attemptKey: attempt.attemptKey,
        promotionType: attempt.promotionType,
        proposedBelt: attempt.awardedBelt ?? undefined,
        assessmentRevision: attempt.assessmentRevision || undefined,
      });
      toast("Promotion approved. Publication applies it exactly once.");
      await loadHistory(attempt.skfId);
    } catch {
      toast("Approval rejected. Self-approval, stale revisions and unsupported transitions are refused.", "error");
    } finally {
      setSaving(false);
    }
  }

  /**
   * Publication resolves the persisted outcomes.
   *
   * Results are built from recorded attempts, never from an empty array: every
   * recorded attempt contributes its outcome (pass / fail / absent /
   * provisional / withheld) and only an APPROVED promotion carries a proposed
   * qualification. A legitimate zero-promotion examination therefore has
   * explicit outcomes, which is different from missing outcome data.
   */
  async function publishExamination() {
    setPublishing(true);
    try {
      // A student's history spans many examinations; only outcomes recorded for
      // THIS event may be published here.
      const eventAttempts = attempts.filter((attempt) => attempt.eventId === eventId);
      if (eventAttempts.length === 0) {
        toast("Record assessments before publishing.", "error");
        return;
      }
      const unrecorded = detail?.participants.filter(
        (participant) => !eventAttempts.some((attempt) => attempt.skfId === participant.skfId)
      ) ?? [];
      if (unrecorded.length > 0) {
        toast(
          `${unrecorded.length} registered student(s) have no recorded outcome. Record them (or mark absent) before publishing.`,
          "error"
        );
        return;
      }

      const results = eventAttempts.map((attempt) => {
        const participant = detail?.participants.find((p) => p.skfId === attempt.skfId);
        const base: Record<string, unknown> = {
          participantId: participant?.id,
          athleteId: participant?.skfId,
          skfId: attempt.skfId,
          athleteName: participant?.athleteName ?? attempt.skfId,
          result: attempt.resultStatus,
          examiner: attempt.examinerName ?? undefined,
          grade: attempt.grade ?? undefined,
          score: attempt.assessmentScore ?? undefined,
          category: "belt-exam",
          attemptKey: attempt.attemptKey,
        };
        if (attempt.promotionState === "approved" || attempt.promotionState === "awarded") {
          base.beltAwarded = attempt.awardedBelt ?? attempt.attemptedBelt;
          base.promotion = base.beltAwarded;
          base.promotionType = attempt.promotionType;
        }
        return base;
      });

      const saved = await saveEventResults(eventId, results as never);
      if (!saved) {
        toast("Results were not saved.", "error");
        return;
      }
      const response = await publishEventResults(eventId, results as never);
      if (!response) {
        toast("Publication was not confirmed.", "error");
        return;
      }
      const applied = eventAttempts.filter((attempt) => attempt.promotionState === "approved" || attempt.promotionState === "awarded").length;
      toast(`Published. ${applied} approved promotion(s) applied exactly once.`);
      if (attemptsFor) await loadHistory(attemptsFor);
      await load();
    } catch (publishError) {
      toast(publishError instanceof Error ? publishError.message : "Publication failed.", "error");
    } finally {
      setPublishing(false);
    }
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

  const eventAttempts = attempts.filter((attempt) => attempt.eventId === eventId);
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
        participants: detail.participants.length,
        resultsRecorded: eventAttempts.length,
        recognitions: 0,
        isPublished: detail.isPublished,
        isResultsPublished: detail.isResultsPublished,
        expected: detail.expected,
        collected: detail.collected,
        pending: detail.pending,
        difficulty: null,
      })
    : null;

  const approvedCount = eventAttempts.filter((attempt) => attempt.promotionState === "approved").length;
  const awardedCount = eventAttempts.filter((attempt) => attempt.promotionState === "awarded").length;
  const proposedCount = eventAttempts.filter((attempt) => attempt.promotionState === "proposed").length;
  const missingOutcomes = detail
    ? detail.participants.filter(
        (participant) => !eventAttempts.some((attempt) => attempt.skfId === participant.skfId)
      ).length
    : 0;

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
        <StatTile label="Participants" value={String(detail?.participants.length ?? 0)} />
        <StatTile label="Attempts loaded" value={String(eventAttempts.length)} />
        <StatTile label="Awaiting approval" value={String(proposedCount)} />
        <StatTile label="Applied promotions" value={String(awardedCount)} />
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
          {canWrite ? (
            <button
              type="button"
              onClick={() => void syncEligible()}
              disabled={syncing}
              className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
            >
              {syncing ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : null} Sync eligible students
            </button>
          ) : (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">Only an administrator, instructor or fee manager may sync participants.</p>
          )}
          {missingOutcomes > 0 ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              {missingOutcomes} registered student(s) have no recorded outcome yet.
            </p>
          ) : null}
        </section>
      ) : null}

      {section === "registration" ? (
        <section className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Attendance</h3>
          {detail?.participants.length === 0 ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">No registered participants. Sync eligible students first.</p>
          ) : (
            <ul className="space-y-[6px]">
              {(detail?.participants ?? []).map((participant) => (
                <li
                  key={participant.id}
                  className="flex flex-wrap items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-[11px]"
                >
                  <span className="font-semibold text-[color:var(--color-text)]">
                    {participant.athleteName || participant.skfId}
                  </span>
                  <span className="text-[color:var(--color-text-faint)]">
                    {participant.skfId} · {participant.branchName || "branch unknown"} · {beltLabel(participant.belt) || "belt not recorded"}
                  </span>
                  <StatusPill
                    status={
                      participant.withdrawn
                        ? "break"
                        : participant.attendance === "present"
                          ? "paid"
                          : participant.attendance === "absent"
                            ? "rejected"
                            : "verifying"
                    }
                    label={
                      participant.withdrawn
                        ? "Withdrawn"
                        : participant.attendance === "present"
                          ? "Present"
                          : participant.attendance === "absent"
                            ? "Absent"
                            : "Registered"
                    }
                  />
                  {canWrite && !participant.withdrawn ? (
                    <span className="ml-auto flex gap-[6px]">
                      <button
                        type="button"
                        onClick={() => void setAttendance(participant, "present")}
                        disabled={attendanceBusy === participant.id}
                        className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--accent-text)]"
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        onClick={() => void setAttendance(participant, "absent")}
                        disabled={attendanceBusy === participant.id}
                        className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--color-text)]"
                      >
                        Absent
                      </button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {section === "fees" ? (
        <section className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Grading fees</h3>
          <div className="grid grid-cols-3 gap-[8px]">
            <StatTile label="Expected" value={formatINR(detail?.expected ?? 0)} />
            <StatTile label="Collected" value={formatINR(detail?.collected ?? 0)} />
            <StatTile label="Pending" value={formatINR(detail?.pending ?? 0)} />
          </div>
          <p className="text-xs text-[color:var(--color-text)]">{beltExamFeeDescription()}</p>
          {canWrite ? (
            <div className="flex flex-wrap gap-[8px]">
              <button
                type="button"
                onClick={() => void previewFees()}
                disabled={feeBusy}
                className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--color-text)]"
              >
                {feeBusy ? "Working…" : "Preview grading fees"}
              </button>
              <button
                type="button"
                onClick={() => void generateFees()}
                disabled={feeBusy}
                className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
              >
                {feeBusy ? "Working…" : "Generate grading fees"}
              </button>
            </div>
          ) : null}
          {feePreview ? (
            <ul className="space-y-[4px] text-[11px]">
              {feePreview.slice(0, 50).map((row) => (
                <li key={row.skfId} className="flex flex-wrap items-center gap-[8px]">
                  <span className="font-semibold text-[color:var(--color-text)]">{row.studentName}</span>
                  <span className="text-[color:var(--color-text-faint)]">
                    {row.currentBelt} → {row.targetBelt || "—"}
                  </span>
                  <StatusPill status={row.status === "ready" ? "paid" : row.status === "waived" ? "break" : "due"} label={row.status} />
                  <span className="ml-auto font-semibold text-[color:var(--color-text)]">{formatINR(row.finalAmount)}</span>
                  {row.existingStatus ? <span className="text-[color:var(--color-text-faint)]">existing: {row.existingStatus}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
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
                    {` · ${promotionStateLabel(attempt.promotionState)}`}
                    {attempt.needsReview ? " · needs review" : ""}
                  </span>
                  {section === "promotions" && attempt.promotionState === "proposed" && attempt.resultStatus.startsWith("pass") ? (
                    canApprove ? (
                      <button
                        type="button"
                        onClick={() => void approvePromotion(attempt)}
                        disabled={saving}
                        className="tap-target ml-auto rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--accent-text)]"
                      >
                        Approve promotion
                      </button>
                    ) : (
                      <span className="ml-auto text-[11px] text-[color:var(--color-text-faint)]">
                        Awaiting an administrator or instructor approval
                      </span>
                    )
                  ) : (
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
                  )}
                </li>
              ))}
            </ul>
          )}

          {canWrite ? (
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
              Only an administrator, instructor or fee manager may record an assessment.
            </p>
          )}
          {section === "promotions" ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Lifecycle: recorded assessment → proposed promotion → awaiting approval → approved promotion →
              awarded qualification (applied exactly once at publication). A promotion you recorded cannot be
              approved by you.
            </p>
          ) : null}
        </section>
      ) : null}

      {section === "publication" ? (
        <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Publication and certificates</h3>
          <p className="flex items-center gap-[8px] text-[11px] text-[color:var(--color-text-faint)]">
            <StatusPill
              status={detail?.isResultsPublished ? "paid" : "due"}
              label={detail?.isResultsPublished ? "results published" : "not published"}
            />
            {detail?.isResultsPublished
              ? "Athlete belts and certificates reflect the published outcomes."
              : "Outcomes are persisted but not published yet."}
          </p>
          <div className="grid grid-cols-3 gap-[8px] text-[11px]">
            <StatTile label="Proposed" value={String(proposedCount)} />
            <StatTile label="Approved" value={String(approvedCount)} />
            <StatTile label="Awarded" value={String(awardedCount)} />
          </div>
          {missingOutcomes > 0 ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Publication is blocked: {missingOutcomes} registered student(s) have no recorded outcome.
            </p>
          ) : eventAttempts.length === 0 ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              No outcomes recorded. A legitimate zero-promotion examination still needs explicit outcomes.
            </p>
          ) : (
            <p className="text-[11px] text-[color:var(--color-text)]">
              {eventAttempts.length} outcome(s) recorded · {approvedCount} approved promotion(s) will be applied
              exactly once · {proposedCount} still awaiting approval.
            </p>
          )}
          {canWrite ? (
            <div className="flex flex-wrap gap-[8px]">
              <button
                type="button"
                onClick={() => void publishExamination()}
                disabled={publishing}
                className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
              >
                {publishing ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : null}
                Publish examination
              </button>
            </div>
          ) : null}
          <p className="text-[11px] text-[color:var(--color-text-faint)]">
            Publication resolves the persisted, approved outcomes and their exact assessment revisions. An
            empty result array is never sent: missing outcome data blocks publication instead of publishing
            an empty examination.
          </p>
          <Certificates eventId={eventId} />
        </section>
      ) : null}

      {section === "activity" ? (
        <section className="space-y-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Activity history</h3>
          <ul className="space-y-[4px] text-[11px] text-[color:var(--color-text)]">
            <li>Participants recorded: {detail?.participants.length ?? 0}</li>
            <li>Outcomes recorded: {eventAttempts.length}</li>
            <li>History attempts loaded: {attempts.length}</li>
            <li>Applied promotions: {awardedCount}</li>
            {attemptsFor ? <li>Attempt history loaded for: {attemptsFor}</li> : null}
          </ul>
          <p className="text-[11px] text-[color:var(--color-text-faint)]">Only real records are listed.</p>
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
                Proposed awarded belt (pass only)
              </span>
              <select
                value={editing.awardedBelt}
                onChange={(event) => setEditing({ ...editing, awardedBelt: event.target.value })}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs"
              >
                <option value="">Not proposed</option>
                {KYU_EXAM_BELTS.map((belt) => (
                  <option key={belt.key} value={belt.key}>{beltLabel(belt.key)}</option>
                ))}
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
                Promotion type (proposed)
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
              Attempt number {editing.attemptNumber}. Recording is a proposal: a failed or absent attempt is
              permanent history, and a pass awaits independent approval before publication applies it.
            </p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

function promotionStateLabel(state: PromotionAttempt["promotionState"]): string {
  if (state === "awarded") return "awarded qualification";
  if (state === "approved") return "approved promotion";
  return "proposed, awaiting approval";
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
  if (!summary) {
    return <p className="text-[11px] text-[color:var(--color-text-faint)]">Loading certificate summary…</p>;
  }

  return (
    <p className="text-[11px] text-[color:var(--color-text)]">
      Certificates: {summary.preparedCount} prepared · {summary.issuedCount} issued of {summary.totalResults}{" "}
      outcomes.
    </p>
  );
}