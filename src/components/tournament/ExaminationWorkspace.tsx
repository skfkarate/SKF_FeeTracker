"use client";
import { getCurrentFeeYear } from "@/lib/fee-year";


import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, GraduationCap, Loader2 } from "lucide-react";

import SegmentedTabs from "@/components/ui/SegmentedTabs";
import Sheet from "@/components/ui/Sheet";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import { useToast } from "@/lib/use-toast";
import {
  getEventCollections,
  getEventCertificates,
  publishEventResults,
  previewEventFees,
  upsertEventRegistration,
  listGradingAttempts,
  recordGradingAttempt,
  reviewPriorQualification,
  approveGradingPromotion,
  syncBeltExamParticipants,
  type EventFeePreviewRow,
  type GradingAttempt,
  type GradingPromotionStatus,
  type EventParticipant,
} from "@/lib/api";
import { beltExamFeeDescription, beltExamSyncConfirmation } from "@/lib/exam-policy";
import { BELT_EXAM_MIN_TRAINING_MONTHS } from "@/lib/exam-policy";
import Link from "next/link";
import { canonicalDanQualification } from "@/lib/dan-qualifications";
import { examinationQualificationChoices, beltLabel } from "@/lib/belt-registry";
import { formatINR } from "@/lib/money";

type Section =
  | "overview"
  | "eligibility"
  | "registration"
  | "fees"
  | "assessment"
  | "approval"
  | "publication"
  | "activity";

interface Participant {
  athleteId?: string;
  target?: string | null;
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
  { value: "registration", label: "Candidates" },
  { value: "fees", label: "Fees" },
  { value: "assessment", label: "Assessment" },
  { value: "approval", label: "Approval" },
  { value: "publication", label: "Promotions & certificates" },
  { value: "activity", label: "Activity" },
];

const OUTCOMES = [
  { value: "pass", label: "Pass" },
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
  previousBelt?: string;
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
 * five-month minimum training rule for Kyu examinations is preserved. Dan
 * candidates are event-specific registrations and are assessed against their
 * intended Dan grade.
 */
export default function ExaminationWorkspace({ year = getCurrentFeeYear(), eventId, role, initialSection = "overview" }: { year?: number; eventId: string; role: string; initialSection?: Section }) {
  const { toast } = useToast();
  const [section, setSection] = useState<Section>(initialSection);
  const [detail, setDetail] = useState<{
    id: string;
    name: string;
    date: string;
    dan: boolean;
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
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [certificateRevision, setCertificateRevision] = useState(0);
  const [attendanceBusy, setAttendanceBusy] = useState("");

  const canWrite = role === "admin" || role === "instructor" || role === "fee_manager";
  const canApprove = role === "admin" || role === "instructor";

  const dan = detail?.dan === true;
  const candidates = detail?.participants.filter(p=>!p.withdrawn && p.skfId) ?? [];
  const candidate = candidates.find(p=>p.skfId === skfId);
  const target = candidate?.target;
  const grades = examinationQualificationChoices(dan ? "D" : "C");
  const previous = grades[grades.findIndex(g=>g.key === target)-1]?.key || (target === "Shodan" ? "brown-i" : "");
  const rosterHref = `/events?event=${encodeURIComponent(eventId)}&view=students&year=${year}`;
  const [historyIncomplete,setHistoryIncomplete] = useState(false);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError("");
    try {
      const data = await getEventCollections("Overall", year, true);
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
          athleteId: raw.athleteId,
          skfId: raw.skfId ?? "",
          athleteName: raw.athleteName ?? "",
          branchName: raw.branchName ?? "",
          target: canonicalDanQualification(item.event.qualificationTarget || raw.qualificationTarget),
          belt: raw.belt ?? "",
          attendance: raw.registrationAttendance ?? null,
          withdrawn: Boolean(raw.registrationWithdrawn),
        };
      });
      setDetail({
        id: item.event.id,
        name: item.event.name,
        date: item.event.date,
        dan: item.event.certificateCategory === "D",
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
          .filter((participant) => participant.skfId && !participant.withdrawn)
          .map((participant) => fetchPromotionAttempts(participant.skfId).catch(() => null))
      );
      const loaded = settled.filter((group): group is PromotionAttempt[] => group !== null);
      setHistoryIncomplete(loaded.length !== settled.length);
      setAttempts(mergePromotionAttempts(loaded));
      setAttemptsFor(participants.length === 1 ? participants[0].skfId : "");
    } catch {
      setError("The examination could not be loaded. The backend is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }, [eventId, year]);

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
      setAttempts(current => mergePromotionAttempts([current.filter(attempt => attempt.skfId !== student), fresh]));
      setAttemptsFor(student);
    } catch {
      setHistoryIncomplete(true);
      toast("Grading history is unavailable.", "error");
    } finally {
      setHistoryLoading(false);
    }
  }, [toast]);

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
    setFeePreview(null);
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

  async function saveAttempt() {
    if (!editing || saving) return;
    if (dan && (!target || editing.skfId !== skfId || !editing.resultStatus ||
      (editing.resultStatus === "pass" && editing.previousBelt !== previous))) {
      toast("Select an outcome and verify the previous qualification before proposing promotion.", "error");
      return;
    }
    setSaving(true);
    try {
      const recorded = await recordGradingAttempt(eventId, {
        skfId: editing.skfId,
        attemptedBelt: dan ? target! : editing.attemptedBelt,
        previousBelt: dan ? editing.previousBelt : undefined,
        awardedBelt: editing.resultStatus.startsWith("pass") ? (dan ? target! : editing.awardedBelt || undefined) : undefined,
        resultStatus: editing.resultStatus,
        promotionType: editing.promotionType,
        examinerName: editing.examinerName || undefined,
        assessmentScore: editing.assessmentScore,
        grade: editing.grade || undefined,
        remarks: editing.remarks || undefined,
        needsReview: editing.needsReview,
        attemptNumber: editing.attemptNumber,
      });
      if (recorded.alreadyRecorded) {
        toast("This attempt already exists. Check the saved assessment before continuing.");
      } else if (editing.resultStatus.startsWith("pass")) {
        toast("Assessment recorded. The promotion is proposed and awaits independent approval.");
      } else {
        toast("Assessment recorded as permanent history.");
      }
      setEditing(null);
      await loadHistory(editing.skfId);
    } catch (error) {
      toast(error instanceof Error ? error.message : "The assessment could not be recorded.", "error");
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
    if (!canWrite || publishing) return;
    setPublishing(true);
    try {
      // A student's history spans many examinations; only outcomes recorded for
      // THIS event may be published here.
      const eventAttempts = attempts.filter((attempt) => attempt.eventId === eventId && candidates.some(p=>p.skfId === attempt.skfId));
      if (eventAttempts.some(a=>!["pass","fail","absent"].includes(a.resultStatus))) {
        toast("Review provisional and withheld assessments before publication.", "error");
        return;
      }
      if (historyIncomplete || eventAttempts.some(a=>a.resultStatus.startsWith("pass") && a.promotionState === "proposed")) {
        toast("Resolve missing history and outstanding pass approvals before publishing.", "error");
        return;
      }
      if (eventAttempts.length === 0) {
        toast("Record assessments before publishing.", "error");
        return;
      }
      const unrecorded = candidates.filter(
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
          athleteId: participant?.athleteId,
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

      // The publication action claims the operation before it saves the outcomes.
      const response = await publishEventResults(eventId, results as never);
      if (!response) {
        toast("Publication was not confirmed.", "error");
        return;
      }

      setCertificateRevision((revision) => revision + 1);
      toast("Results published. Refreshing qualification status…");
      if (attemptsFor) await loadHistory(attemptsFor);
      await load();
    } catch (publishError) {
      toast(publishError instanceof Error ? publishError.message : "Publication failed.", "error");
    } finally {
      setPublishing(false);
      setConfirmPublish(false);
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

  const eventAttempts = attempts.filter((attempt) => attempt.eventId === eventId && candidates.some(p=>p.skfId === attempt.skfId));
  const historyRows = (section === "approval" ? eventAttempts : attempts)
    .filter(attempt => !dan || !skfId || attempt.skfId === skfId);
  const approvedCount = eventAttempts.filter((attempt) => attempt.promotionState === "approved").length;
  const awardedCount = eventAttempts.filter((attempt) => attempt.promotionState === "awarded").length;
  const proposedCount = eventAttempts.filter((attempt) => attempt.promotionState === "proposed" && attempt.resultStatus.startsWith("pass") && attempt.awardedBelt).length;
  const missingOutcomes = detail
    ? candidates.filter(
        (participant) => !eventAttempts.some((attempt) => attempt.skfId === participant.skfId)
      ).length
    : 0;

  return (
    <div className="space-y-[16px]">
      {detail ? (
        <header className="surface-card p-[16px] sm:p-[24px]">
          <div className="flex flex-wrap items-start justify-between gap-[16px]">
            <div className="min-w-0">
              <p className="mb-[8px] flex items-center gap-[8px] text-sm text-[color:var(--text-secondary)]"><GraduationCap size={16} aria-hidden="true" /> {dan ? "Dan examination" : "Colour belt examination"}</p>
              <h1 className="ws-title break-words">{detail.name}</h1>
              <p className="ws-sub">{detail.date}</p>
              {canWrite && <Link className="btn-ghost mt-[12px]" href={rosterHref}>Candidate roster</Link>}
            </div>
            <StatusPill status={detail.isResultsPublished ? "paid" : "neutral"} label={detail.isResultsPublished ? "Results published" : "Results draft"} />
          </div>
        </header>
      ) : null}

      {historyIncomplete && <p role="alert" className="inline-notice">Some assessment histories are unavailable. Counts are incomplete. <button onClick={()=>void load()}>Retry</button></p>}
      <SegmentedTabs ariaLabel="Examination section" value={section} onChange={setSection} options={SECTIONS} />

      {section === "overview" && detail && (
        <section className="surface-card" aria-labelledby="exam-readiness">
          <div className="surface-head"><h2 id="exam-readiness" className="surface-title">Examination readiness</h2></div>
          <dl className="grid gap-[16px] p-[16px] sm:grid-cols-3 sm:p-[24px]">
            <div><dt className="surface-meta">Registered candidates</dt><dd className="numeric text-xl">{candidates.length}</dd></div>
            <div><dt className="surface-meta">Candidates without an outcome</dt><dd className="numeric text-xl">{missingOutcomes}</dd></div>
            <div><dt className="surface-meta">Proposals awaiting approval</dt><dd className="numeric text-xl">{proposedCount}</dd></div>
          </dl>
          <p className="border-t border-[color:var(--border)] p-[16px] text-sm text-[color:var(--text-secondary)] sm:p-[24px]">
            Kyu candidates need {BELT_EXAM_MIN_TRAINING_MONTHS} months of training by the examination date. Dan candidates are registered explicitly for this event and assessed against their intended Dan grade.
          </p>
        </section>
      )}

      {section === "eligibility" && dan ? <section className="surface-card p-[16px]">
          <h2 className="surface-title">Qualification review</h2>
          <p>Check the immediate previous grade against an approved, applied attempt or dated original evidence. A general Black Belt entry cannot establish a Dan grade.</p>
          <Link href={rosterHref} className="btn-ghost">Select candidates and targets</Link>
        </section> : section === "eligibility" ? (
        <section className="surface-card space-y-[12px] p-[16px] sm:p-[24px]">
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
        <section className="surface-card space-y-[12px] p-[16px] sm:p-[24px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Attendance</h3>
          {detail?.participants.length === 0 ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">No registered participants. Open the candidate roster to assign students.</p>
          ) : (
            <ul className="space-y-[6px]">
              {(detail?.participants ?? []).map((participant) => (
                <li
                  key={participant.id}
                  className="flex flex-wrap items-center gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-[11px]"
                >
                  <span className="font-semibold text-[color:var(--color-text)]">
                    {participant.athleteName || participant.skfId}
                  </span>
                  <span className="text-[color:var(--color-text-faint)]">
                    {participant.skfId} · {participant.branchName || "branch unknown"} · {beltLabel(participant.belt) || "belt not recorded"}{dan && ` · Intended grade ${participant.target || "missing"}`}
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
        <section className="surface-card space-y-[12px] p-[16px] sm:p-[24px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Grading fees</h3>
          <div className="grid grid-cols-3 gap-[8px]">
            <StatTile label="Expected" value={formatINR(detail?.expected ?? 0)} />
            <StatTile label="Collected" value={formatINR(detail?.collected ?? 0)} />
            <StatTile label="Pending" value={formatINR(detail?.pending ?? 0)} />
          </div>
          <p className="text-xs text-[color:var(--color-text)]">{beltExamFeeDescription(dan)}</p>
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
              <Link className="btn-ghost" href={`/events?event=${encodeURIComponent(eventId)}&view=fees&year=${year}`}>
                Manage fees and settlement
              </Link>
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

      {section === "assessment" || section === "approval" ? (
        <section className="surface-card space-y-[12px] p-[16px] sm:p-[24px]">
          <h2 className="surface-title">{section === "assessment" ? "Assessment history" : "Independent approval"}</h2>
          {section === "approval" && <p className="surface-meta">Review proposed promotions for this examination. The assessor and approver must be different staff members.</p>}
          <div className="flex flex-wrap items-center gap-[8px]">
            {dan ? <select aria-label="Registered candidate" className="input-minimal" value={skfId} onChange={e=>setSkfId(e.target.value)}>
              <option value="">Choose a registered candidate</option>
              {candidates.map(p=><option key={p.skfId} value={p.skfId}>{p.athleteName} · {p.skfId} · {p.target || "Review target"}</option>)}
            </select> : <input
              aria-label="Student SKF ID"
              value={skfId}
              onChange={(event) => setSkfId(event.target.value)}
              placeholder="Student SKF ID"
              className="min-w-[200px] flex-1 rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
            />}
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

          {dan && candidate && <div className="space-y-[8px]">
            <p>Intended grade · {target || "Review missing target"} · Required prior grade · {beltLabel(previous)}</p>
            {canApprove && previous && <EvidenceReview key={skfId} skfId={skfId} previous={previous} examDate={detail?.date} />}
          </div>}
          {historyRows.length === 0 ? (
            <p className="surface-meta">{section === "approval" ? "No assessments for this examination are awaiting review." : "No grading history is loaded. Select a candidate or enter their SKF ID."}</p>
          ) : (
            <ul className="space-y-[6px]">
              {historyRows.map((attempt) => (
                <li
                  key={attempt.id}
                  className="flex flex-wrap items-center gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px]"
                >
                  <span className="text-xs font-semibold text-[color:var(--color-text)]">{attempt.skfId} · {attempt.examDate}</span>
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
                    {attempt.resultStatus === "pass" && ` · ${promotionStateLabel(attempt.promotionState)}`}
                    {attempt.needsReview ? " · needs review" : ""}
                    {attempt.resultStatus === "pass" && attempt.approvalReason && attempt.promotionState === "proposed" && ` · ${attempt.approvalReason.replaceAll("_", " ")}`}
                  </span>
                  {section === "approval" && attempt.promotionState === "proposed" && attempt.resultStatus.startsWith("pass") ? (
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
                  ) : section === "assessment" && canWrite && !dan ? (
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
                          attemptNumber: attempts.filter(a=>a.eventId === eventId && a.skfId === attempt.skfId).length + 1,
                        })
                      }
                      className="tap-target ml-auto rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--color-text)]"
                    >
                      Record a new attempt
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {section === "assessment" && canWrite ? (
            <button
              type="button"
              onClick={() =>
                setEditing({
                  skfId: skfId.trim(),
                  attemptedBelt: target || "",
                  awardedBelt: "",
                  resultStatus: dan ? "" : "pass",
                  promotionType: "single",
                  examinerName: "",
                  assessmentScore: null,
                  grade: "",
                  remarks: "",
                  needsReview: false,
                  attemptNumber: attempts.filter(a=>a.eventId === eventId && a.skfId === skfId.trim()).length + 1,
                })
              }
              disabled={!skfId.trim() || (dan && !target) || historyIncomplete}
              className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
            >
              Record assessment
            </button>
          ) : null}
        </section>
      ) : null}

      {section === "publication" ? (
        <section className="surface-card space-y-[12px] p-[16px] sm:p-[24px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Publication and certificates</h3>
          <p className="flex items-center gap-[8px] text-[11px] text-[color:var(--color-text-faint)]">
            <StatusPill
              status={detail?.isResultsPublished ? "paid" : "due"}
              label={detail?.isResultsPublished ? "results published" : "not published"}
            />
            {detail?.isResultsPublished
              ? "Results published. Check applied promotions and certificate status separately."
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
                onClick={() => setConfirmPublish(true)}
                disabled={publishing || historyIncomplete || !!missingOutcomes || !!proposedCount || !eventAttempts.length}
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
          {canApprove && <><Link className="btn-ghost" href="/academy/certificates">Certificate registry</Link><Certificates key={certificateRevision} eventId={eventId} /></>}
        </section>
      ) : null}

      {section === "activity" ? (
        <section className="surface-card space-y-[12px] p-[16px] sm:p-[24px]">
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

      <ConfirmModal
        open={confirmPublish}
        title="Publish examination results?"
        message="Publish the recorded outcomes and apply independently approved promotions for this examination?"
        confirmLabel="Publish results"
        loading={publishing}
        onConfirm={() => void publishExamination()}
        onCancel={() => { if (!publishing) setConfirmPublish(false); }}
      />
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
            {dan ? <div className="space-y-[8px]">
              <p>Intended grade · {target} · Single promotion only</p>
              {editing.resultStatus === "pass" && <label>Verified previous qualification
                <select className="input-minimal" value={editing.previousBelt || ""} onChange={e=>setEditing({...editing,previousBelt:e.target.value})}>
                  <option value="">Check dated evidence first</option>
                  <option value={previous}>{beltLabel(previous)}</option>
                </select>
              </label>}
              <p>Recording an assessment awards no qualification. Approval requires independent verification.</p>
            </div> : <><label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Attempted belt
              </span>
              <select
                value={editing.attemptedBelt}
                onChange={(event) => setEditing({ ...editing, attemptedBelt: event.target.value })}
                className="input-minimal"
              >
                <option value="">Select a belt</option>
                {grades.map((belt) => (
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
                className="input-minimal"
              >
                <option value="">Not proposed</option>
                {grades.map((belt) => (
                  <option key={belt.key} value={belt.key}>{beltLabel(belt.key)}</option>
                ))}
              </select>
            </label>

            </>}
            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Outcome
              </span>
              <select
                value={editing.resultStatus}
                onChange={(event) => setEditing({ ...editing, resultStatus: event.target.value })}
                className="input-minimal"
              >
                {dan && <option value="">Select actual outcome</option>}
                {OUTCOMES.filter(o=>!dan || ["pass","fail","absent"].includes(o.value)).map((outcome) => (
                  <option key={outcome.value} value={outcome.value}>{outcome.label}</option>
                ))}
              </select>
            </label>

            {!dan && <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Promotion type (proposed)
              </span>
              <select
                value={editing.promotionType}
                onChange={(event) => setEditing({ ...editing, promotionType: event.target.value })}
                className="input-minimal"
              >
                {PROMOTIONS.map((promotion) => (
                  <option key={promotion.value} value={promotion.value}>{promotion.label}</option>
                ))}
              </select>
            </label>}

            <label className="block">Examiner grade (optional)
              <input className="input-minimal" value={editing.grade} onChange={event=>setEditing({...editing,grade:event.target.value})} />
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
                  className="input-minimal"
                />
              </label>
              <label className="block space-y-[6px]">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                  Examiner
                </span>
                <input
                  value={editing.examinerName}
                  onChange={(event) => setEditing({ ...editing, examinerName: event.target.value })}
                  className="input-minimal"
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
                className="input-minimal"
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
        if (!active) return;
        const value = result?.certificateSummary;
        if (!value) {
          setError("Certificate summary is unavailable right now.");
          return;
        }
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

function EvidenceReview({skfId,previous,examDate}:{skfId:string;previous:string;examDate?:string}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  return <details className="surface-card p-[12px]">
    <summary className="cursor-pointer">Record reviewed prior evidence</summary>
    <form className="space-y-[12px]" onSubmit={async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const fields=new FormData(form);
      if(busy)return;
      setBusy(true);
      setMessage("");
      try {
        await reviewPriorQualification({skfId,qualification:previous,qualifiedOn:String(fields.get("date")),evidenceReference:String(fields.get("reference")).trim()});
        form.reset();
        setMessage("Prior evidence recorded. Current grade unchanged.");
      } catch(error) {
        setMessage(error instanceof Error ? error.message : "Review could not be confirmed. Check the record before retrying.");
      } finally { setBusy(false); }
    }}>
      <label>Qualification date<input type="date" name="date" className="input-minimal" required max={examDate}/></label>
      <label>Original register or certificate reference<input className="input-minimal" name="reference" required minLength={10} maxLength={1000}/></label>
      <label className="flex items-center gap-[8px]"><input type="checkbox" required/>I verified {beltLabel(previous)} for {skfId} against the original record.</label>
      <button disabled={busy} className="btn-ghost">Save evidence review</button>
      <p role="status">{message}</p>
    </form>
  </details>
}
