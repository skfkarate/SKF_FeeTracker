"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  UserRound,
} from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import FeeYearSelector from "@/components/common/FeeYearSelector";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import SegmentedTabs, { type SegmentOption } from "@/components/ui/SegmentedTabs";
import WhatsAppPreview from "@/components/ui/WhatsAppPreview";
import Sheet from "@/components/ui/Sheet";
import { getStudents, type Student } from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { remindableMonthlyAmount } from "@/lib/fee-status";
import {
  cleanIndianPhone,
  manualWhatsAppUrl,
  MONTHS,
  MONTHS_SHORT,
  phoneValue,
  readFeeReminderTemplate,
  replaceFeeReminderPlaceholders,
  studentName,
  unresolvedPlaceholders,
} from "@/lib/fee-reminder-message";
import { FEE_START_YEAR, normalizeFeeMonth, normalizeFeeYear, shiftFeePeriod } from "@/lib/fee-year";
import { formatINR, formatIndianNumber } from "@/lib/money";
import { feeRosterBranch, isGlobalBranchScope } from "@/lib/fee-roster-link";
import { feeWorkspaceHref } from "@/lib/fee-workspace-link";
import { startOfToday } from "@/lib/timeline";

type BranchFilter = "Overall" | "MPSC" | "Herohalli";
type PendingMonthDue = {
  monthIndex: number;
  year: number;
  label: string;
  shortLabel: string;
  sourceId?: string;
  amount: number;
};
type PendingStudent = Student & {
  branch: "MPSC" | "Herohalli";
  pendingMonths: PendingMonthDue[];
  totalPending: number;
};

type FeeScope = "month" | "overdue" | "no_phone" | "additional" | "events";

const BRANCH_OPTIONS: Array<{ value: BranchFilter; label: string }> = [
  { value: "Overall", label: "All branches" },
  { value: "MPSC", label: "MP Sports Club" },
  { value: "Herohalli", label: "Herohalli" },
];

const FEE_SCOPES: SegmentOption<FeeScope>[] = [
  { value: "month", label: "This month" },
  { value: "overdue", label: "Previous dues" },
  { value: "additional", label: "Student charges" },
  { value: "events", label: "Event fees" },
  { value: "no_phone", label: "Missing contact" },
];

function normalizePendingBranch(value: string | null): BranchFilter {
  const normalized = String(value || "").trim().toLowerCase();
  return BRANCH_OPTIONS.find((option) => option.value.toLowerCase() === normalized)?.value ?? "Overall";
}

function normalizePendingScope(value: string | null): FeeScope {
  const normalized = String(value || "").trim().toLowerCase().replace("-", "_");
  return FEE_SCOPES.find((option) => option.value === normalized)?.value ?? "month";
}

function telHref(student: Student) {
  const phone = cleanIndianPhone(phoneValue(student));
  return phone ? `tel:+${phone}` : "";
}

// Wrap in Suspense so useSearchParams can be used during static rendering.
export default function PendingFeesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen text-[color:var(--color-text)]"><div className="flex min-h-screen items-center justify-center"><Loader2 className="h-[24px] w-[24px] animate-spin text-[color:var(--color-text-dim)]" /></div></div>}>
      <PendingFeesRoute />
    </Suspense>
  );
}

function PendingFeesRoute() {
  const searchParams = useSearchParams();
  return <PendingFeesContent key={searchParams.toString()} searchParams={searchParams} />;
}

function PendingFeesContent({ searchParams }: { searchParams: Pick<URLSearchParams, "get"> }) {
  const { user, checking, branchScope } = useFeeTrackAuth();
  const today = startOfToday();
  const [feeYear, setFeeYear] = useState(() => normalizeFeeYear(searchParams.get("year"), today.getFullYear()));
  const [branchSelection, setBranch] = useState<BranchFilter>(() => normalizePendingBranch(searchParams.get("branch")));
  const globalScope = isGlobalBranchScope(branchScope);
  const branch = globalScope ? branchSelection : feeRosterBranch(branchScope);
  const [month, setMonth] = useState(() => normalizeFeeMonth(searchParams.get("month"), today.getMonth()));
  const [students, setStudents] = useState<PendingStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<FeeScope>(() => normalizePendingScope(searchParams.get("scope")));
  const selection = `${branch}:${feeYear}:${month}:${scope}`;
  const [loadedSelection, setLoadedSelection] = useState("");
  const loadingSelection = loading || selection !== loadedSelection;
  const [previewStudent, setPreviewStudent] = useState<PendingStudent | null>(null);
  const [previewPeriod, setPreviewPeriod] = useState<string | null>(null);
  const [previewFeedback, setPreviewFeedback] = useState("");
  const [messageTemplate, setMessageTemplate] = useState<string>(() => readFeeReminderTemplate());
  const requestId = useRef(0);

  const loadPendingStudents = useCallback(async (forceRefresh = false) => {
    if (checking || !user || !branch) return;
    const request = ++requestId.current;
    setError("");
    setLoading(true);
    setRefreshing(forceRefresh);

    try {
      const branches: Array<"MPSC" | "Herohalli"> = branch === "Overall" ? ["MPSC", "Herohalli"] : [branch];
      const priorPeriods = Math.min(12, (feeYear - FEE_START_YEAR) * 12 + month);
      const periods = scope === "overdue"
        ? Array.from({ length: priorPeriods }, (_, index) => shiftFeePeriod(month, feeYear, -priorPeriods + index))
        : [{ month, year: feeYear }];
      const requests = periods.flatMap((period) => branches.map((branchName) => ({ branchName, ...period })));
      const rows: Array<{ branchName: "MPSC" | "Herohalli"; monthIndex: number; year: number; students: Student[] }> = [];
      for (let index = 0; index < requests.length; index += 4) {
        const batch = await Promise.all(requests.slice(index, index + 4).map(async (entry) => ({
          branchName: entry.branchName,
          monthIndex: entry.month,
          year: entry.year,
          students: await getStudents(entry.branchName, entry.month, forceRefresh, entry.year),
        })));
        if (requestId.current !== request) return;
        rows.push(...batch);
      }
      const pendingByStudent = new Map<string, {
        branch: "MPSC" | "Herohalli";
        student: Student;
        pendingMonths: PendingMonthDue[];
      }>();

      rows.forEach(({ branchName, monthIndex, year, students: branchStudents }) => {
        for (const student of branchStudents) {
          const sourceDues = (scope === "additional" || scope === "events") ? (student.pendingFees || []).filter(due =>
            due.year === year && due.monthIndex === monthIndex && ["due","overdue","rejected","partial"].includes(due.status) &&
            (scope === "additional" ? due.feeType === "other" : ["tournament","event","belt_exam"].includes(due.feeType))) : null;
          const amount = sourceDues ? sourceDues.reduce((sum,due)=>sum+(due.remainingAmount ?? due.amount),0) : remindableMonthlyAmount(student, monthIndex, year);
          if (!amount) continue;
            const key = `${branchName}-${student.id}`;
            const entry = pendingByStudent.get(key) || {
              branch: branchName,
              student,
              pendingMonths: [],
            };

            entry.student = student;
            if (sourceDues) {
              for (const due of sourceDues) {
                const label = student.eventDues?.find(event => event.id === due.id)?.label;
                if (label && Number.isFinite(due.remainingAmount ?? due.amount) && (due.remainingAmount ?? due.amount) > 0)
                  entry.pendingMonths.push({monthIndex, year, sourceId: due.id, label, shortLabel: label, amount: due.remainingAmount ?? due.amount});
              }
            } else entry.pendingMonths.push({
              monthIndex,
              year,
              label: `${MONTHS[monthIndex]} ${year}`,
              shortLabel: `${MONTHS_SHORT[monthIndex]} ${year}`,
              amount,
            });
            pendingByStudent.set(key, entry);
        }
      });

      setStudents(
        Array.from(pendingByStudent.values())
          .map((entry) => {
            const pendingMonths = entry.pendingMonths.sort((a, b) => a.year - b.year || a.monthIndex - b.monthIndex);
            return {
              ...entry.student,
              branch: entry.branch,
              pendingMonths,
              totalPending: pendingMonths.reduce((sum, due) => sum + due.amount, 0),
            };
          })
          .sort((a, b) =>
            b.pendingMonths.length - a.pendingMonths.length ||
            b.totalPending - a.totalPending ||
            studentName(a).localeCompare(studentName(b)),
          ),
      );
    } catch (err) {
      if (requestId.current !== request) return;
      setStudents([]);
      setError(err instanceof Error ? err.message : "Unable to load pending fees.");
    } finally {
      if (requestId.current === request) {
        setLoadedSelection(selection);
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [branch, checking, feeYear, month, scope, selection, user]);

  useEffect(() => {
    if (checking || !user) return;
    const timeoutId = window.setTimeout(() => {
      void loadPendingStudents(false);
    }, 0);

    const resume = () => { if (document.visibilityState === "visible") void loadPendingStudents(true); };
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearTimeout(timeoutId); requestId.current += 1;
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [checking, loadPendingStudents, user]);

  const filteredStudents = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return students;
    return students.filter((student) =>
      [
        student.name,
        student.parentName,
        student.id,
        student.branch,
        student.phone,
        student.whatsapp,
        student.pendingMonths.map((due) => due.label).join(" "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [query, students]);

  const visibleStudents = loadingSelection ? [] : scope === "no_phone"
    ? filteredStudents.filter((student) => !cleanIndianPhone(phoneValue(student)))
    : filteredStudents;
  const totalPending = visibleStudents.reduce((sum, student) => sum + student.totalPending, 0);
  const selectedMonthLabel = `${MONTHS[month]} ${feeYear}`;

  const openPreview = (student: PendingStudent) => {
    setMessageTemplate(readFeeReminderTemplate());
    setPreviewPeriod(student.pendingMonths[0].sourceId || student.pendingMonths[0].label);
    setPreviewFeedback("");
    setPreviewStudent(student);
  };

  const previewDue = previewStudent?.pendingMonths.find((due) => (due.sourceId || due.label) === previewPeriod);
  const reminder = previewStudent && previewDue ? {
    branch: previewStudent.branch, monthIndex: previewDue.monthIndex, year: previewDue.year, amount: previewDue.amount,
  } : null;
  const previewMessage = previewStudent && reminder
    ? previewDue?.sourceId
      ? `Dear ${previewStudent.parentName?.trim() ? "*" + previewStudent.parentName.trim() + "*" : "Parent"},\n\nThis is a gentle reminder that *${formatINR(reminder.amount)}* for *${previewDue.label}* for *${studentName(previewStudent)}* is pending for ${MONTHS[reminder.monthIndex]} ${reminder.year}.\n\nKindly clear the pending amount at your earliest convenience.\n\nThank you for your continued support.\n\n— Team SKF`
      : replaceFeeReminderPlaceholders(messageTemplate, previewStudent, reminder)
    : "";
  const previewIssues = unresolvedPlaceholders(previewMessage);
  const whatsAppUrl = previewStudent && reminder && !previewIssues.length
    ? manualWhatsAppUrl(phoneValue(previewStudent), previewMessage)
    : "";

  async function copyMessage() {
    if (!previewMessage) return;
    try {
      await navigator.clipboard.writeText(previewMessage);
      setPreviewFeedback("Message copied.");
    } catch {
      setPreviewFeedback("Select and copy the message below.");
    }
  }

  if (checking || !user) {
    return (
      <div className="min-h-screen text-[color:var(--color-text)]">
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="h-[24px] w-[24px] animate-spin text-[color:var(--color-text-dim)]" />
        </div>
      </div>
    );
  }

  if (!branch) return <PageShell hud={{ title: "Finance" }}><p className="inline-notice">No fee roster is available for your branch.</p></PageShell>;

  return (
    <>
    <PageShell
      hud={{
        title: "Finance",
        monthLabel: `${MONTHS_SHORT[month]} ${feeYear}`,
        branchLabel: branch === "Overall" ? "All branches" : branch ?? undefined,
        backHref: "/finances",
        bell: <NotificationBell />,
      }}
    >
      <div className="reminder-heading">
        <div>
          <h1 className="ws-title">Fee reminders</h1>
          <p className="ws-sub">{selectedMonthLabel} · {branch === "Overall" ? "All branches" : branch === "MPSC" ? "MP Sports Club" : branch}</p>
        </div>
        <Link
          href={`/messages?branch=${branch ?? "Herohalli"}&month=${month}&year=${feeYear}`}
          className="btn-ghost inline-flex min-h-[44px] shrink-0 items-center justify-center gap-[8px] px-[16px]"
        >
          <MessageCircle className="h-[16px] w-[16px]" />
          Template
        </Link>
      </div>

      <div className="surface-card reminder-summary" aria-busy={loadingSelection || refreshing}>
        <div><p>Outstanding balance</p><strong className="numeric">{loadingSelection ? "—" : formatINR(totalPending)}</strong></div>
        {!loadingSelection && <p>{formatIndianNumber(visibleStudents.length)} {visibleStudents.length === 1 ? "student" : "students"}</p>}
      </div>

      <SegmentedTabs
        options={FEE_SCOPES}
        value={scope}
        onChange={setScope}
        ariaLabel="Fee ledger scope"
        className="reminder-scopes mb-[12px]"
      />

      <section className="mb-[16px]">
        <div className="reminder-filters">
          <div className="relative">
            <Search className="pointer-events-none absolute left-[16px] top-[50%] h-[16px] w-[16px] -translate-y-1/2 text-[color:var(--color-text-faint)]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="input-minimal reminder-search"
              aria-label="Search outstanding fees"
              placeholder="Search students or SKF ID"
            />
          </div>
          {globalScope && <select
            value={branch ?? "Overall"}
            onChange={(event) => setBranch(event.target.value as BranchFilter)}
            className="input-minimal min-h-[44px]"
            aria-label="Branch filter"
          >
            {BRANCH_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>}
          <FeeYearSelector
            year={feeYear}
            onChange={setFeeYear}
            className="w-full"
          />
          <select
            value={month}
            onChange={(event) => setMonth(Number.parseInt(event.target.value, 10))}
            className="input-minimal min-h-[44px]"
            aria-label="Month filter"
          >
            {MONTHS_SHORT.map((label, index) => (
              <option key={label} value={index}>{label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => loadPendingStudents(true)}
            disabled={refreshing}
            className="tap-target grid place-items-center rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text)] transition-colors hover:text-[color:var(--color-text)] disabled:opacity-50"
            title="Refresh pending fees"
            aria-label="Refresh pending fees"
          >
            <RefreshCw className={`h-[16px] w-[16px] ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </section>

      {error ? (
        <div className="mb-[20px] flex items-start gap-[12px] rounded-lg border border-[color:var(--color-hairline-strong)] bg-[color:var(--color-well)] p-[16px] text-sm text-[color:var(--color-text)]">
          <AlertCircle className="mt-[2px] h-[16px] w-[16px] flex-shrink-0" />
          <div className="min-w-[0px] flex-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void loadPendingStudents(true)}
              className="tap-target mt-[12px] inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs font-semibold text-[color:var(--color-text-dim)] hover:text-[color:var(--color-text)]"
            >
              <RefreshCw className="h-[14px] w-[14px]" aria-hidden="true" />
              Retry
            </button>
          </div>
        </div>
      ) : null}

      <section className="hud-panel overflow-hidden">
        <div className="surface-head">
          <div><h2 className="surface-title">{scope === "no_phone" ? "Missing contact" : "Students with dues"}</h2>
            {scope === "overdue" && <p className="surface-meta">Up to 12 months before {selectedMonthLabel}</p>}
          </div>
        </div>

        {loadingSelection ? (
          <div className="flex min-h-[288px] items-center justify-center">
            <Loader2 className="h-[24px] w-[24px] animate-spin text-[color:var(--color-text-dim)]" />
          </div>
        ) : visibleStudents.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No students in this ledger"
            description="Change the scope, branch, FY, or month filter to see another list."
          />
        ) : (
          <ul className="reminder-rows">
            {visibleStudents.map((student) => (
              <li key={`${student.branch}-${student.id}`}>
                <button type="button" className="list-row reminder-row" onClick={() => openPreview(student)}>
                  <span className="min-w-0 flex-1">
                    <span className="list-row-title block">{studentName(student)}</span>
                    <span className="list-row-sub block">{student.id} · {student.branch === "MPSC" ? "MP Sports Club" : student.branch}</span>
                    {!cleanIndianPhone(phoneValue(student)) && <span className="list-row-sub block">Missing contact</span>}
                  </span>
                  <span className="numeric">{formatINR(student.totalPending)}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      </PageShell>

      <Sheet
        open={Boolean(previewStudent)}
        title="Reminder preview"
        onClose={() => {
          setPreviewStudent(null);
          setPreviewPeriod(null);
        }}
        footer={
          <div className={`wish-actions grid gap-[8px] ${whatsAppUrl ? "grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]" : "grid-cols-1"}`}>
            <button
              type="button"
              onClick={() => void copyMessage()}
              className="tap-target inline-flex items-center justify-center gap-[8px] rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-sm text-[color:var(--color-text)]"
            >
              <Copy className="h-[16px] w-[16px]" />
              Copy
            </button>
            {whatsAppUrl ? (
              <a href={whatsAppUrl} target="_blank" rel="noopener noreferrer" className="btn-primary justify-center whitespace-nowrap">
                <MessageCircle size={16} aria-hidden="true" /> Open WhatsApp
              </a>
            ) : null}
          </div>
        }
      >
        {previewStudent ? (
          <div className="space-y-[16px] pt-[4px]">
            <div>
              <p className="text-[15px] font-semibold text-[color:var(--color-text)]">{studentName(previewStudent)}</p>
              <p className="font-mono text-[11px] text-[color:var(--color-text-dim)]">
                {previewStudent.id} · {previewStudent.branch} · {previewStudent.pendingMonths.length} pending month{previewStudent.pendingMonths.length === 1 ? "" : "s"}
              </p>
            </div>

            <div className="flex flex-wrap gap-[8px]">
              {telHref(previewStudent) ? (
                <a
                  href={telHref(previewStudent)}
                  className="tap-target inline-flex items-center gap-[8px] rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs text-[color:var(--color-text)]"
                >
                  <Phone className="h-[16px] w-[16px]" />
                  Call
                </a>
              ) : null}
              <Link
                href={feeWorkspaceHref({branch:previewStudent.branch,studentId:previewStudent.id,feeRecordId:previewDue?.sourceId,month:previewDue?.monthIndex ?? month,year:previewDue?.year ?? feeYear,action:"collect",returnTo:`/pending-fees?branch=${branch}&month=${month}&year=${feeYear}`})}
                className="tap-target inline-flex items-center gap-[8px] rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs text-[color:var(--color-text)]"
              >
                <ArrowRight className="h-[16px] w-[16px]" />
                Manage fees
              </Link>
              <Link
                href={`/student-workspace/${encodeURIComponent(previewStudent.id)}`}
                className="tap-target inline-flex items-center gap-[8px] rounded-[var(--radius-row)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[12px] text-xs font-semibold text-[color:var(--accent-text)]"
              >
                <UserRound className="h-[16px] w-[16px]" />
                Workspace
              </Link>
            </div>

            {previewStudent.pendingMonths.length > 1 ? <div className="rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[12px]">
              <p className="mb-[8px] eyebrow text-[color:var(--color-text-dim)]">Select pending month</p>
              <div className="grid gap-[8px] sm:grid-cols-2">
                {previewStudent.pendingMonths.map((due) => {
                  const selected = (due.sourceId || due.label) === previewPeriod;
                  return (
                    <button
                      key={due.sourceId || due.label}
                      type="button"
                      onClick={() => setPreviewPeriod(due.label)}
                      className={`tap-target rounded-[var(--radius-row)] border px-[12px] py-[8px] text-left transition-colors ${
                        selected
                          ? "border-[color:var(--color-hairline)] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)]"
                          : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text)] hover:text-[color:var(--color-text)]"
                      }`}
                    >
                      <span className="block text-xs font-semibold">{due.shortLabel}</span>
                      <span className={`mt-[4px] block numeric text-[14px] ${selected ? "text-[color:var(--color-accent-ink)]" : "text-[color:var(--color-text-dim)]"}`}>
                        {formatINR(due.amount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div> : previewDue && (
              <p className="flex items-center justify-between gap-[8px] text-sm">
                <span>{previewDue.label}</span><strong className="numeric">{formatINR(previewDue.amount)}</strong>
              </p>
            )}

            {previewIssues.length ? (
              <div className="rounded-[var(--radius-row)] border border-[color:var(--color-hairline-strong)] bg-[color:var(--color-well)] p-[12px] text-sm text-[color:var(--color-text)]">
                Unknown placeholders: {previewIssues.join(", ")}
              </div>
            ) : null}

            {!cleanIndianPhone(phoneValue(previewStudent)) && <p className="inline-notice">A valid parent WhatsApp number is needed. You can still copy the message. <Link className="text-link" href={`/student-workspace/${encodeURIComponent(previewStudent.id)}`}>Update contact</Link></p>}
            {previewFeedback && <p role="status" className="surface-meta">{previewFeedback}</p>}
            <div className="whitespace-pre-wrap rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[16px] text-sm leading-relaxed text-[color:var(--color-text)]">
              <WhatsAppPreview message={previewMessage} />
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
