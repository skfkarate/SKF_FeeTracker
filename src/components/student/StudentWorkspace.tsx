"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, GraduationCap, Loader2, Trophy, User } from "lucide-react";

import SegmentedTabs from "@/components/ui/SegmentedTabs";
import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import ContributionBreakdown from "@/components/ranking/ContributionBreakdown";
import { formatINR } from "@/lib/money";
import { formatPoints } from "@/lib/ranking-admin-helpers";
import {
  fetchLegacyDiagnostics,
  fetchShadowAthletePreview,
  type LegacyDiagnostics,
  type V3AthletePreview,
} from "@/lib/ranking-admin-api";
import { getStudents, type Student } from "@/lib/api";
import { normalizeFeeYear } from "@/lib/fee-year";

type Section = "profile" | "grading" | "tournaments" | "recognition" | "fees" | "ranking";

interface GradingAttempt {
  id: string;
  examDate: string;
  attemptedBelt: string;
  awardedBelt: string | null;
  resultStatus: string;
  assessmentScore: number | null;
  examinerName: string | null;
  appliedToQualification: boolean;
  remarks: string | null;
}

interface EventRow {
  id: string;
  name: string;
  date: string;
  status: string;
  isResultsPublished: boolean;
}

const SECTIONS: Array<{ value: Section; label: string }> = [
  { value: "profile", label: "Profile" },
  { value: "grading", label: "Qualification" },
  { value: "tournaments", label: "Tournaments" },
  { value: "recognition", label: "Recognition" },
  { value: "fees", label: "Fees" },
  { value: "ranking", label: "Ranking" },
];

/**
 * Administrative student workspace.
 *
 * Reads existing authoritative services only: student records, grading attempts,
 * event collections, ranking diagnostics and the shadow preview. No student
 * record is duplicated and no financial figure is recomputed here.
 */
export default function StudentWorkspace({ skfId, branch }: { skfId: string; branch?: string }) {
  const [section, setSection] = useState<Section>("profile");
  const [student, setStudent] = useState<Student | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  const [attempts, setAttempts] = useState<GradingAttempt[]>([]);
  const [attemptsError, setAttemptsError] = useState("");
  const [attemptsLoading, setAttemptsLoading] = useState(false);

  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [legacy, setLegacy] = useState<LegacyDiagnostics | null>(null);
  const [shadow, setShadow] = useState<V3AthletePreview | null>(null);

  const loadStudent = useCallback(async () => {
    const id = skfId.trim();
    if (!id) return;
    setLoading(true);
    setLoadError("");
    try {
      const branchToUse = (branch || "MPSC") as "MPSC" | "Herohalli";
      const year = normalizeFeeYear(String(new Date().getFullYear()));
      const students = await getStudents(branchToUse, new Date().getMonth(), true, year);
      const match = (students || []).find((entry) =>
        entry.id.toUpperCase() === id.toUpperCase()
      );
      if (!match) {
        setLoadError(`No student matches ${id} in the current branch list.`);
        return;
      }
      setStudent(match);
    } catch {
      setLoadError("Student records are unavailable right now.");
    } finally {
      setLoading(false);
    }
  }, [skfId, branch]);

  useEffect(() => {
    let active = true;

    const run = async () => {
      await loadStudent();
      if (active) return;
    };

    void run();
    return () => {
      active = false;
    };
  }, [loadStudent]);

  useEffect(() => {
    const id = skfId.trim();
    if (!id) return;
    let active = true;

    const run = async () => {
      setAttemptsLoading(true);
      setAttemptsError("");
      try {
        const response = await fetch("/api/feetrack/data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ action: "list_grading_attempts", skfId: id }),
        });
        const payload = await response.json().catch(() => null);
        if (!active) return;
        if (response.ok && payload?.success !== false) {
          setAttempts(((payload.data?.attempts ?? []) as GradingAttempt[]));
        } else if (typeof payload?.error === "string") {
          setAttemptsError(payload.error);
        }
      } catch {
        if (active) setAttemptsError("Grading history is unavailable right now.");
      } finally {
        if (active) setAttemptsLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [skfId]);

  useEffect(() => {
    const id = skfId.trim();
    if (!id) return;
    let active = true;

    async function loadRanking() {
      const [legacyResult, shadowResult] = await Promise.allSettled([
        fetchLegacyDiagnostics(id),
        fetchShadowAthletePreview(id),
      ]);
      if (!active) return;
      if (legacyResult.status === "fulfilled" && legacyResult.value.ok) {
        setLegacy((legacyResult.value.data?.data ?? null) as LegacyDiagnostics | null);
      }
      if (shadowResult.status === "fulfilled" && shadowResult.value.ok) {
        setShadow((shadowResult.value.data?.data ?? null) as V3AthletePreview | null);
      }
    }

    void loadRanking();
    return () => {
      active = false;
    };
  }, [skfId]);

  useEffect(() => {
    let active = true;
    async function loadEvents() {
      try {
        const { getEventCollections } = await import("@/lib/api");
        const data = await getEventCollections("Overall", new Date().getFullYear());
        if (!active) return;
        const rows: EventRow[] = (data?.events ?? []).map((item) => ({
          id: item.event.id,
          name: item.event.name,
          date: item.event.date,
          status: item.event.status,
          isResultsPublished: item.event.isResultsPublished === true,
        }));
        setEvents(rows);
      } catch {
        if (active) setEvents([]);
      }
    }
    void loadEvents();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-[8px] text-xs text-[color:var(--color-text-faint)]">
        <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading the student workspace…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-xs text-[color:var(--color-text)]">
        <AlertTriangle className="mr-[6px] inline h-[14px] w-[14px]" /> {loadError}
      </div>
    );
  }

  const qualAttempt = attempts.find((attempt) => attempt.appliedToQualification) ?? null;

  return (
    <div className="space-y-[16px]">
      {student ? (
        <header className="space-y-[4px]">
          <h1 className="flex items-center gap-[10px] text-lg font-semibold text-[color:var(--color-text)]">
            <User className="h-[18px] w-[18px] text-[color:var(--accent-text)]" /> {student.name}
          </h1>
          <p className="text-xs text-[color:var(--color-text-faint)]">
            {student.id} · {student.status}
          </p>
        </header>
      ) : null}

      <SegmentedTabs ariaLabel="Student workspace section" value={section} onChange={setSection} options={SECTIONS} />

      <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-4">
        <StatTile label="Belt" value={qualAttempt?.awardedBelt ?? "Not recorded"} />
        <StatTile label="Attempts" value={String(attempts.length)} />
        <StatTile label="Shadow total" value={shadow ? formatPoints(shadow.summary.totalPoints) : "—"} />
        <StatTile label="Legacy points" value={legacy ? formatPoints(legacy.totalAchievementPoints) : "—"} />
      </div>

      {section === "profile" ? (
        <section className="space-y-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Profile</h3>
          <ul className="space-y-[4px] text-[11px] text-[color:var(--color-text)]">
            <li>Student: {student?.name ?? "—"}</li>
            <li>Parent: {student?.parentName || "—"}</li>
            <li>Status: {student?.status ?? "—"}</li>
            <li>Joined: {student?.joinMonth !== undefined ? `Month ${student.joinMonth + 1}` : "—"}</li>
          </ul>
          <p className="text-[11px] text-[color:var(--color-text-faint)]">
            Editing happens on the existing student screens so there is only ever one student record.
          </p>
        </section>
      ) : null}

      {section === "grading" ? (
        <section className="space-y-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="flex items-center gap-[8px] text-sm font-semibold text-[color:var(--color-text)]">
            <GraduationCap className="h-[16px] w-[16px]" /> Qualification and grading history
          </h3>
          {attemptsLoading ? (
            <div className="flex items-center gap-[8px] text-[11px] text-[color:var(--color-text-faint)]">
              <Loader2 className="h-[13px] w-[13px] animate-spin" /> Loading attempts…
            </div>
          ) : attemptsError ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">{attemptsError}</p>
          ) : attempts.length === 0 ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              No grading attempts recorded for this student.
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
                    {attempt.attemptedBelt}
                    {attempt.awardedBelt ? ` → ${attempt.awardedBelt}` : ""}
                    {attempt.assessmentScore !== null ? ` · ${attempt.assessmentScore}` : ""}
                    {attempt.appliedToQualification ? " · applied" : " · history"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {section === "tournaments" ? (
        <section className="space-y-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="flex items-center gap-[8px] text-sm font-semibold text-[color:var(--color-text)]">
            <Trophy className="h-[16px] w-[16px]" /> Tournament registrations and results
          </h3>
          {events === null ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">Loading events…</p>
          ) : events.length === 0 ? (
            <p className="text-[11px] text-[color:var(--color-text-faint)]">No events available.</p>
          ) : (
            <ul className="space-y-[4px] text-[11px] text-[color:var(--color-text)]">
              {events.slice(0, 12).map((event) => (
                <li key={event.id} className="flex justify-between gap-[8px]">
                  <span>
                    {event.name} · {event.date}
                  </span>
                  <StatusPill
                    status={event.isResultsPublished ? "paid" : "verifying"}
                    label={event.isResultsPublished ? "Published" : "Hidden"}
                  />
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-[color:var(--color-text-faint)]">
            Registration detail for one student is managed in the tournament workspace.
          </p>
        </section>
      ) : null}

      {section === "recognition" ? (
        <section className="space-y-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Outstanding recognition</h3>
          <p className="text-[11px] text-[color:var(--color-text)]">
            {shadow && shadow.summary.outstandingMeritPoints > 0
              ? `Approved outstanding merit: ${formatPoints(shadow.summary.outstandingMeritPoints)}`
              : "No approved outstanding-performance recognition recorded."}
          </p>
          <p className="text-[11px] text-[color:var(--color-text-faint)]">
            Only an approved nomination carries merit. Evidence and examiner remarks stay administrative and
            are never shown publicly.
          </p>
        </section>
      ) : null}

      {section === "fees" ? (
        <section className="space-y-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Fees and payments</h3>
          <ul className="space-y-[4px] text-[11px] text-[color:var(--color-text)]">
            <li>Monthly fee: {student ? formatINR(student.fee ?? 0) : "—"}</li>
            <li>Month status: {student?.monthStatus ?? "—"}</li>
            <li>Receipts, event fees and adjustments are managed on the existing fee screens.</li>
          </ul>
        </section>
      ) : null}

      {section === "ranking" ? (
        <section className="space-y-[10px]">
          {legacy ? (
            <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
              <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Legacy ranking total</h3>
              <p className="text-[11px] text-[color:var(--color-text)]">
                {formatPoints(legacy.totalAchievementPoints)} stored achievement points · counted{" "}
                {formatPoints(legacy.countedPoints)} · excluded {formatPoints(legacy.excludedPoints)} · reward
                points excluded {formatPoints(legacy.rewardPointsExcluded)}
              </p>
            </div>
          ) : null}
          <ContributionBreakdown preview={shadow} />
          <p className="text-[11px] text-[color:var(--color-text-faint)]">
            Shadow values are labelled as such and are not live standings. Activation is not authorized.
          </p>
        </section>
      ) : null}
    </div>
  );
}