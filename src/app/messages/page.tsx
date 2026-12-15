"use client";
import WhatsAppPreview from "@/components/ui/WhatsAppPreview";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bold,
  CheckCircle2,
  CheckSquare,
  Code2,
  Copy,
  Eye,
  HelpCircle,
  Italic,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Square,
  Strikethrough,
  Users,
  X,
} from "lucide-react";

import FeeYearSelector from "@/components/common/FeeYearSelector";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import { getStudents, type Student } from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { remindableMonthlyAmount } from "@/lib/fee-status";
import { normalizeFeeYear, normalizeFeeMonth } from "@/lib/fee-year";
import { useSearchParams } from "next/navigation";
import { feeRosterBranch, isGlobalBranchScope } from "@/lib/fee-roster-link";
import { startOfToday } from "@/lib/timeline";
import { formatINR } from "@/lib/money";
import {
  cleanIndianPhone,
  feeReminderWhatsAppUrl,
  MONTHS,
  MONTHS_SHORT,
  phoneValue,
  readFeeReminderTemplate,
  replaceFeeReminderPlaceholders,
  studentName,
  unresolvedPlaceholders,
  writeFeeReminderTemplate,
} from "@/lib/fee-reminder-message";

const BRANCH_OPTIONS = [
  { value: "Herohalli", label: "Herohalli" },
  { value: "MPSC", label: "MP" },
];

const PLACEHOLDERS = [
  { key: "{student_name}", label: "Student", example: "Arjun Kumar" },
  { key: "{parent_name}", label: "Parent", example: "Mr. Sharma" },
  { key: "{pending_amount}", label: "Amount", example: "₹500" },
  { key: "{month}", label: "Month", example: "June" },
  { key: "{branch}", label: "Branch", example: "HEROHALLI" },
  { key: "{skf_id}", label: "SKF ID", example: "HH-001" },
];

const MESSAGE_GENERATION_PROMPT = `Create a WhatsApp message template for SKF Karate.

Purpose: [write the exact purpose here, for example monthly fee reminder, event notice, timetable update, result announcement, portal video update, admission follow-up].

Audience: parents or athletes connected to SKF Karate.

Rules:
- Output only the final WhatsApp message template. Do not add explanation.
- Keep the message clear, respectful, and short enough to send manually on WhatsApp.
- Use WhatsApp formatting where useful: *bold* for key details, _italic_ for student names or gentle emphasis, ~strikethrough~ only when correcting old information, and \`\`\`monospace\`\`\` only for codes or IDs.
- Keep placeholders exactly as written when needed: {student_name}, {parent_name}, {pending_amount}, {month}, {branch}, {skf_id}.
- Do not invent dates, fees, links, phone numbers, venues, or results. Use placeholders or ask me for the missing detail.
- Start politely, make the action needed very clear, and end with "SKF Karate - {branch}".
- Avoid overexplaining, excessive emojis, and marketing-style language.

Current draft or details:
[paste the rough message or required details here]`;

const BATCH_SIZE = 1;

type ChatOpenResult = "opened" | "navigated" | "blocked";

export default function MessagesPage() {
  return <Suspense fallback={<p role="status">Loading messages…</p>}><MessagesContent /></Suspense>;
}

function MessagesContent() {
  const params = useSearchParams();
  const { user, checking, branchScope } = useFeeTrackAuth();
  const allBranches = isGlobalBranchScope(branchScope);
  const today = startOfToday();
  const [feeYear, setFeeYear] = useState(() => normalizeFeeYear(params.get("year"), today.getFullYear()));
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const [messageTemplate, setMessageTemplate] = useState<string>(() => readFeeReminderTemplate());
  const [branchChoice, setSelectedBranch] = useState(() => feeRosterBranch(params.get("branch") ?? "") ?? "Herohalli");
  const selectedBranch = allBranches ? branchChoice : feeRosterBranch(branchScope);
  const [selectedMonth, setSelectedMonth] = useState(() => normalizeFeeMonth(params.get("month"), today.getMonth()));
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [autoSelectPending, setAutoSelectPending] = useState(true);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [previewStudent, setPreviewStudent] = useState<Student | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueIndex, setQueueIndex] = useState(0);
  const remindersRequestKeyRef = useRef("");

  const loadStudents = useCallback(async (forceRefresh = false) => {
    if (!selectedBranch) return;
    const requestKey = `${feeYear}-${selectedMonth}-${selectedBranch}`;
    remindersRequestKeyRef.current = requestKey;
    setError("");
    setNotice("");
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const rows = await getStudents(selectedBranch, selectedMonth, forceRefresh, feeYear);
      if (remindersRequestKeyRef.current !== requestKey) return;
      setStudents(rows);
      if (autoSelectPending) {
        setSelectedStudents(new Set(
          rows
            .filter((student) => remindableMonthlyAmount(student, selectedMonth, feeYear) > 0)
            .map((student) => student.id),
        ));
      }
      setQueueIndex(0);
    } catch (err) {
      if (remindersRequestKeyRef.current !== requestKey) return;
      setError(err instanceof Error ? err.message : "Unable to load pending students.");
    } finally {
      if (remindersRequestKeyRef.current === requestKey) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [autoSelectPending, feeYear, selectedBranch, selectedMonth]);

  useEffect(() => {
    if (checking || !user) return;
    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      if (cancelled) return;
      void loadStudents();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [checking, loadStudents, user]);

  useEffect(() => {
    writeFeeReminderTemplate(messageTemplate);
  }, [messageTemplate]);

  const pendingStudents = useMemo(
    () => students.filter((student) => remindableMonthlyAmount(student, selectedMonth, feeYear) > 0),
    [students, selectedMonth, feeYear],
  );

  const visibleStudents = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return pendingStudents;
    return pendingStudents.filter((student) =>
      [
        student.name,
        student.parentName,
        student.id,
        student.phone,
        student.whatsapp,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [pendingStudents, query]);

  const selectedStudentsList = useMemo(
    () => pendingStudents.filter((student) => selectedStudents.has(student.id)),
    [pendingStudents, selectedStudents],
  );

  const sendableStudents = useMemo(
    () => selectedStudentsList.filter((student) => Boolean(cleanIndianPhone(phoneValue(student)))),
    [selectedStudentsList],
  );

  const missingPhoneCount = selectedStudentsList.length - sendableStudents.length;
  const totalPendingAmount = selectedStudentsList.reduce((sum, student) => sum + Number(student.fee || 0), 0);
  const selectedMonthLabel = `${MONTHS[selectedMonth]} ${feeYear}`;
  const queueDone = sendableStudents.length === 0 ? 0 : Math.min(queueIndex, sendableStudents.length);

  function replacePlaceholders(template: string, student: Student) {
    return replaceFeeReminderPlaceholders(template, student, {
      branch: selectedBranch ?? "",
      monthIndex: selectedMonth,
      year: feeYear,
    });
  }

  function whatsAppUrl(student: Student) {
    return feeReminderWhatsAppUrl(messageTemplate, student, {
      branch: selectedBranch ?? "",
      monthIndex: selectedMonth,
      year: feeYear,
    });
  }

  function insertText(text: string) {
    const textarea = textAreaRef.current;
    if (!textarea) {
      setMessageTemplate((current) => `${current}${text}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const next = `${messageTemplate.slice(0, start)}${text}${messageTemplate.slice(end)}`;
    setMessageTemplate(next);
    window.setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + text.length, start + text.length);
    }, 0);
  }

  function wrapSelection(prefix: string, suffix = prefix) {
    const textarea = textAreaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = messageTemplate.slice(start, end) || "text";
    const wrapped = `${prefix}${selected}${suffix}`;
    const next = `${messageTemplate.slice(0, start)}${wrapped}${messageTemplate.slice(end)}`;
    setMessageTemplate(next);
    window.setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  }

  function toggleStudent(student: Student) {
    setPreviewStudent(student);
    setSelectedStudents((current) => {
      const next = new Set(current);
      if (next.has(student.id)) next.delete(student.id);
      else next.add(student.id);
      return next;
    });
    setAutoSelectPending(false);
    setQueueIndex(0);
  }

  function toggleAllPending() {
    if (selectedStudents.size === pendingStudents.length && pendingStudents.length > 0) {
      setSelectedStudents(new Set());
      setAutoSelectPending(false);
    } else {
      setSelectedStudents(new Set(pendingStudents.map((student) => student.id)));
      setAutoSelectPending(true);
    }
    setQueueIndex(0);
  }

  async function copyText(text: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(successMessage);
    } catch {
      setError("Clipboard access failed. Select and copy the text manually.");
    }
  }

  function openSingle(student: Student): ChatOpenResult {
    const url = whatsAppUrl(student);
    if (!url) {
      setError(`${studentName(student)} does not have a WhatsApp number.`);
      return "blocked";
    }
    const opened = window.open("", "_blank");
    if (!opened) {
      window.location.assign(url);
      return "navigated";
    }
    opened.opener = null;
    opened.location.replace(url);
    return "opened";
  }

  function openNextBatch() {
    if (!sendableStudents.length) return;
    const batch = sendableStudents.slice(queueIndex, queueIndex + BATCH_SIZE);
    let openedCount = 0;
    let navigated = false;
    let advanced = 0;
    for (const student of batch) {
      const result = openSingle(student);
      if (result === "blocked") break;
      advanced += 1;
      if (result === "navigated") {
        navigated = true;
        break;
      }
      openedCount += 1;
    }
    if (advanced > 0) {
      setQueueIndex((current) => Math.min(current + advanced, sendableStudents.length));
    }
    const parts: string[] = [];
    if (openedCount > 0) parts.push(`Opened ${openedCount} WhatsApp chat${openedCount === 1 ? "" : "s"} in a new tab`);
    if (navigated) parts.push("navigated to WhatsApp in this tab");
    if (!parts.length) parts.push("No chat was opened. Allow pop-ups for this site and try again");
    setNotice(`${parts.join("; ")}.`);
  }

  const activePreviewStudent = previewStudent
    ? pendingStudents.find((student) => student.id === previewStudent.id) || null
    : selectedStudentsList[0] || pendingStudents[0] || null;
  const previewMessage = previewStudent ? replacePlaceholders(messageTemplate, previewStudent) : "";
  const previewIssues = unresolvedPlaceholders(previewMessage);

  if (checking || !user) {
    return (
      <div className="min-h-screen text-[color:var(--color-text)]">
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="h-[24px] w-[24px] animate-spin text-[color:var(--color-text-dim)]" />
        </div>
      </div>
    );
  }

  return (
    <PageShell
      hud={{
        title: "Messages",
        monthLabel: selectedMonthLabel,
        backHref: "/dashboard",
        bell: <NotificationBell />,
      }}
    >
        <header className="mb-[32px] flex flex-col gap-[20px] md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-[12px] flex items-center gap-[12px]">
              <span className="h-[8px] w-[8px] rounded-full bg-[color:var(--color-accent)]" />
              <p className="text-xs font-mono uppercase tracking-widest text-[color:var(--color-text-dim)]">Manual WhatsApp Queue</p>
            </div>
            <h1 className="font-sans text-[clamp(1.5rem,1.1rem+1vw,2.25rem)] font-semibold tracking-tight text-[color:var(--color-text)]">
              Fee Reminders
            </h1>
          </div>
          <div className="grid grid-cols-3 gap-[8px] rounded-xl border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[8px] text-center text-xs">
            <div className="px-[12px] py-[8px]">
              <p className="font-semibold text-[color:var(--color-text)]">{pendingStudents.length}</p>
              <p className="mt-[4px] text-[color:var(--color-text-faint)]">Pending</p>
            </div>
            <div className="border-x border-[color:var(--color-hairline)] px-[12px] py-[8px]">
              <p className="font-semibold text-[color:var(--color-text)]">{selectedStudentsList.length}</p>
              <p className="mt-[4px] text-[color:var(--color-text-faint)]">Selected</p>
            </div>
            <div className="px-[12px] py-[8px]">
              <p className="font-semibold text-[color:var(--color-text)]">{formatINR(totalPendingAmount)}</p>
              <p className="mt-[4px] text-[color:var(--color-text-faint)]">Amount</p>
            </div>
          </div>
        </header>

        <div className="mb-[20px] flex flex-wrap justify-end gap-[8px]">
          <button
            type="button"
            onClick={() => setShowPromptModal(true)}
            className="tap-target inline-flex min-w-[44px] items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs font-semibold text-[color:var(--color-text-dim)] hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)]"
            title="Message prompt"
            aria-label="Message prompt"
          >
            <Sparkles className="h-[16px] w-[16px]" aria-hidden="true" />
            Prompt
          </button>
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="tap-target inline-flex min-w-[44px] items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs font-semibold text-[color:var(--color-text-dim)] hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)]"
            title="Placeholder guide"
            aria-label="Placeholder guide"
          >
            <HelpCircle className="h-[16px] w-[16px]" aria-hidden="true" />
            Guide
          </button>
        </div>

        {error ? (
          <div className="mb-[24px] flex items-start gap-[12px] rounded-lg border border-[color:var(--color-hairline-strong)] bg-[color:var(--color-well)] p-[16px] text-sm text-[color:var(--color-text)]">
            <AlertCircle className="mt-[2px] h-[16px] w-[16px] flex-shrink-0" />
            <div className="min-w-[0px] flex-1">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void loadStudents(true)}
                className="tap-target mt-[12px] inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs font-semibold text-[color:var(--color-text-dim)] hover:text-[color:var(--color-text)]"
              >
                <RefreshCw className="h-[14px] w-[14px]" aria-hidden="true" />
                Retry
              </button>
            </div>
          </div>
        ) : null}

        {notice ? (
          <div className="mb-[24px] flex items-start gap-[12px] rounded-lg border border-[color:var(--color-hairline-strong)] bg-[color:var(--color-well)] p-[16px] text-sm text-[color:var(--color-text)]">
            <CheckCircle2 className="mt-[2px] h-[16px] w-[16px] flex-shrink-0" />
            <p>{notice}</p>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-[20px] lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="min-w-0 space-y-[20px]">
            <div className="card-panel p-[16px] sm:p-[20px]">
              <div className="mb-[16px] flex flex-col gap-[12px] sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-widest text-[color:var(--color-text-dim)]">Message Template</p>
                  <h2 className="text-lg font-semibold text-[color:var(--color-text)]">Composer</h2>
                </div>
                <div className="flex flex-wrap gap-[8px]">
                  <button type="button" onClick={() => wrapSelection("*")} className="btn-ghost flex h-[44px] w-[44px] items-center justify-center p-[0px]" title="Bold">
                    <Bold className="h-[16px] w-[16px]" />
                  </button>
                  <button type="button" onClick={() => wrapSelection("_")} className="btn-ghost flex h-[44px] w-[44px] items-center justify-center p-[0px]" title="Italic">
                    <Italic className="h-[16px] w-[16px]" />
                  </button>
                  <button type="button" onClick={() => wrapSelection("~")} className="btn-ghost flex h-[44px] w-[44px] items-center justify-center p-[0px]" title="Strikethrough">
                    <Strikethrough className="h-[16px] w-[16px]" />
                  </button>
                  <button type="button" onClick={() => wrapSelection("```", "```")} className="btn-ghost flex h-[44px] w-[44px] items-center justify-center p-[0px]" title="Monospace">
                    <Code2 className="h-[16px] w-[16px]" />
                  </button>
                </div>
              </div>

              <textarea
                ref={textAreaRef}
                id="message-template"
                aria-label="Message template"
                value={messageTemplate}
                onChange={(event) => setMessageTemplate(event.target.value)}
                className="input-minimal min-h-[288px] resize-y font-mono text-sm leading-relaxed"
                placeholder="Type the message template"
              />

              <div className="mt-[16px] flex flex-wrap gap-[8px]">
                {PLACEHOLDERS.map((placeholder) => (
                  <button
                    key={placeholder.key}
                    type="button"
                    onClick={() => insertText(placeholder.key)}
                    className="min-h-[44px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs font-semibold text-[color:var(--color-text-dim)] hover:border-[color:var(--color-hairline)] hover:text-[color:var(--color-text)]"
                  >
                    {placeholder.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="card-panel p-[16px] sm:p-[20px]">
              <div className="mb-[16px] grid gap-[12px] sm:grid-cols-[minmax(0,1fr)_140px_120px_120px_auto]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-[16px] top-[50%] h-[16px] w-[16px] -translate-y-1/2 text-[color:var(--color-text-faint)]" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    className="input-minimal min-h-[44px] pl-[44px]"
                    placeholder="Search student, SKF ID or phone"
                    aria-label="Search reminder recipients"
                  />
                </div>
                <select
                  value={selectedBranch ?? ""}
                  disabled={!allBranches}
                  onChange={(event) => {
                    setSelectedBranch(feeRosterBranch(event.target.value) ?? "Herohalli");
                    setQueueIndex(0);
                  }}
                  className="input-minimal min-h-[44px]"
                  aria-label="Branch filter"
                >
                  {BRANCH_OPTIONS.map((branchOption) => (
                    <option key={branchOption.value} value={branchOption.value}>
                      {branchOption.label}
                    </option>
                  ))}
                </select>
                <FeeYearSelector
                  year={feeYear}
                  onChange={(nextYear) => {
                    setFeeYear(nextYear);
                    setQueueIndex(0);
                  }}
                  className="w-full"
                />
                <select
                  value={selectedMonth}
                  onChange={(event) => {
                    setSelectedMonth(Number.parseInt(event.target.value, 10));
                    setQueueIndex(0);
                  }}
                  className="input-minimal min-h-[44px]"
                  aria-label="Month filter"
                >
                  {MONTHS_SHORT.map((month, index) => (
                    <option key={month} value={index}>
                      {month}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => loadStudents(true)}
                  disabled={refreshing}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-[color:var(--color-text-dim)] hover:border-[color:var(--color-hairline)] hover:text-[color:var(--color-text)] disabled:opacity-60"
                  title="Refresh students"
                >
                  <RefreshCw className={`h-[16px] w-[16px] ${refreshing ? "animate-spin" : ""}`} />
                </button>
              </div>

              <button
                type="button"
                onClick={toggleAllPending}
                className={`mb-[16px] flex min-h-[44px] w-full items-center justify-between gap-[12px] rounded-lg border px-[16px] text-left text-sm font-semibold transition-colors ${
                  selectedStudents.size === pendingStudents.length && pendingStudents.length > 0
                    ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)]"
                    : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] hover:border-[color:var(--color-hairline)] hover:text-[color:var(--color-text)]"
                }`}
              >
                <span className="inline-flex items-center gap-[8px]">
                  {selectedStudents.size === pendingStudents.length && pendingStudents.length > 0
                    ? <CheckSquare className="h-[16px] w-[16px]" />
                    : <Square className="h-[16px] w-[16px]" />}
                  All pending students
                </span>
                <span>{pendingStudents.length}</span>
              </button>

              {loading ? (
                <div className="flex min-h-[288px] items-center justify-center">
                  <Loader2 className="h-[24px] w-[24px] animate-spin text-[color:var(--color-text-dim)]" />
                </div>
              ) : visibleStudents.length === 0 ? (
                <div className="flex min-h-[288px] flex-col items-center justify-center gap-[12px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[32px] text-center">
                  <Users className="h-[32px] w-[32px] text-[color:var(--color-text-faint)]" />
                  <p className="text-sm text-[color:var(--color-text-dim)]">No pending students found for {selectedMonthLabel}.</p>
                </div>
              ) : (
                <div className="max-h-[560px] space-y-[8px] overflow-y-auto pr-[4px]">
                  {visibleStudents.map((student) => {
                    const selected = selectedStudents.has(student.id);
                    const hasPhone = Boolean(cleanIndianPhone(phoneValue(student)));
                    return (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => toggleStudent(student)}
                        className={`w-full rounded-lg border p-[12px] text-left transition-colors ${
                          selected
                            ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-well)]"
                            : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)] hover:border-[color:var(--color-hairline)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-[12px]">
                          <div className="flex min-w-[0px] items-start gap-[12px]">
                            {selected ? (
                              <CheckSquare className="mt-[2px] h-[20px] w-[20px] flex-shrink-0 text-[color:var(--color-text)]" />
                            ) : (
                              <Square className="mt-[2px] h-[20px] w-[20px] flex-shrink-0 text-[color:var(--color-text-faint)]" />
                            )}
                            <div className="min-w-[0px]">
                              <p className="truncate text-sm font-semibold text-[color:var(--color-text)]">{studentName(student)}</p>
                              <p className="mt-[4px] truncate text-[10px] uppercase tracking-wider text-[color:var(--color-text-dim)]">
                                {student.id} • {student.parentName || "Parent"}
                              </p>
                              <p className={`mt-[4px] truncate text-xs ${hasPhone ? "text-[color:var(--color-text-dim)]" : "text-[color:var(--color-text)]"}`}>
                                {phoneValue(student) || "No WhatsApp number"}
                              </p>
                            </div>
                          </div>
                          <span className="whitespace-nowrap font-mono text-sm font-semibold text-[color:var(--color-text)]">
                            {formatINR(remindableMonthlyAmount(student, selectedMonth, feeYear))}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <aside className="min-w-0 space-y-[20px]">
            <div className="card-panel p-[16px] sm:p-[20px]">
              <div className="mb-[16px] flex items-center justify-between gap-[12px]">
                <div>
                  <p className="text-xs uppercase tracking-widest text-[color:var(--color-text-dim)]">Preview</p>
                  <h2 className="text-lg font-semibold text-[color:var(--color-text)]">
                    {activePreviewStudent ? studentName(activePreviewStudent) : "No student"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => activePreviewStudent && setPreviewStudent(activePreviewStudent)}
                  disabled={!activePreviewStudent}
                  className="btn-ghost flex h-[44px] w-[44px] items-center justify-center p-[0px] disabled:opacity-50"
                  title="Open preview"
                  aria-label="Open preview"
                >
                  <Eye className="h-[16px] w-[16px]" />
                </button>
              </div>
              <div className="min-h-[288px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[16px] text-sm leading-relaxed text-[color:var(--color-text)] whitespace-pre-wrap">
                {activePreviewStudent ? replacePlaceholders(messageTemplate, activePreviewStudent) : "Select a pending student to preview the message."}
              </div>
            </div>

            <div className="card-panel p-[16px] sm:p-[20px]">
              <p className="text-xs uppercase tracking-widest text-[color:var(--color-text-dim)]">Queue</p>
              <h2 className="mt-[4px] text-lg font-semibold text-[color:var(--color-text)]">{sendableStudents.length} Ready</h2>
              <div className="mt-[16px] grid grid-cols-2 gap-[8px] text-xs">
                <div className="rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[12px]">
                  <p className="text-[color:var(--color-text-faint)]">Missing Phone</p>
                  <p className="mt-[4px] text-lg font-semibold text-[color:var(--color-text)]">{missingPhoneCount}</p>
                </div>
                <div className="rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[12px]">
                  <p className="text-[color:var(--color-text-faint)]">Opened</p>
                  <p className="mt-[4px] text-lg font-semibold text-[color:var(--color-text)]">{queueDone}/{sendableStudents.length}</p>
                </div>
              </div>

              <div className="mt-[16px] grid gap-[8px]">
                <button
                  type="button"
                  onClick={() => {
                    setQueueOpen(true);
                    setQueueIndex(0);
                  }}
                  disabled={sendableStudents.length === 0}
                  className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-[8px] disabled:opacity-50"
                >
                  <Send className="h-[16px] w-[16px]" />
                  Open Queue
                </button>
                <button
                  type="button"
                  onClick={() => activePreviewStudent && copyText(replacePlaceholders(messageTemplate, activePreviewStudent), "Preview message copied.")}
                  disabled={!activePreviewStudent}
                  className="btn-ghost inline-flex min-h-[44px] items-center justify-center gap-[8px] disabled:opacity-50"
                >
                  <Copy className="h-[16px] w-[16px]" />
                  Copy Preview
                </button>
              </div>
            </div>
          </aside>
        </div>

      {showHelpModal ? (
        <div className="glass-modal-overlay" onClick={(event) => event.target === event.currentTarget && setShowHelpModal(false)}>
          <div className="glass-modal !max-w-lg max-h-[85vh] overflow-y-auto p-[16px] sm:p-[20px]">
            <div className="mb-[16px] flex items-center justify-between gap-[12px]">
              <div>
                <p className="text-xs uppercase tracking-widest text-[color:var(--color-text-dim)]">Message Fields</p>
                <h2 className="text-lg font-semibold text-[color:var(--color-text)]">Placeholders</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-[color:var(--color-hairline)] text-[color:var(--color-text-dim)] hover:text-[color:var(--color-text)]"
              >
                <X className="h-[16px] w-[16px]" />
              </button>
            </div>
            <div className="grid gap-[12px]">
              {PLACEHOLDERS.map((placeholder) => (
                <button
                  key={placeholder.key}
                  type="button"
                  onClick={() => insertText(placeholder.key)}
                  className="rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[12px] text-left hover:border-[color:var(--color-hairline)]"
                >
                  <div className="flex items-center justify-between gap-[12px]">
                    <code className="rounded bg-[color:var(--color-well)] px-[8px] py-[4px] text-xs text-[color:var(--color-text)]">{placeholder.key}</code>
                    <span className="text-xs text-[color:var(--color-text-dim)]">{placeholder.example}</span>
                  </div>
                  <p className="mt-[8px] text-sm font-semibold text-[color:var(--color-text)]">{placeholder.label}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {showPromptModal ? (
        <div className="glass-modal-overlay" onClick={(event) => event.target === event.currentTarget && setShowPromptModal(false)}>
          <div className="glass-modal !max-w-2xl max-h-[85vh] overflow-y-auto p-[16px] sm:p-[20px]">
            <div className="mb-[16px] flex items-center justify-between gap-[12px]">
              <div>
                <p className="text-xs uppercase tracking-widest text-[color:var(--color-text-dim)]">AI Prompt</p>
                <h2 className="text-lg font-semibold text-[color:var(--color-text)]">Message Guidelines</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPromptModal(false)}
                className="flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-[color:var(--color-hairline)] text-[color:var(--color-text-dim)] hover:text-[color:var(--color-text)]"
              >
                <X className="h-[16px] w-[16px]" />
              </button>
            </div>
            <textarea
              readOnly
              value={MESSAGE_GENERATION_PROMPT}
              className="input-minimal min-h-[384px] resize-y font-mono text-xs leading-relaxed"
            />
            <div className="mt-[16px] grid gap-[8px] sm:grid-cols-2">
              <button
                type="button"
                onClick={() => copyText(MESSAGE_GENERATION_PROMPT, "Message prompt copied.")}
                className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-[8px]"
              >
                <Copy className="h-[16px] w-[16px]" />
                Copy Prompt
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPromptModal(false);
                  setShowHelpModal(true);
                }}
                className="btn-ghost inline-flex min-h-[44px] items-center justify-center gap-[8px]"
              >
                <HelpCircle className="h-[16px] w-[16px]" />
                Placeholders
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {previewStudent ? (
        <div className="glass-modal-overlay" onClick={(event) => event.target === event.currentTarget && setPreviewStudent(null)}>
          <div className="glass-modal !max-w-lg p-[16px] sm:p-[20px]">
            <div className="mb-[16px] flex items-center justify-between gap-[12px]">
              <div>
                <p className="text-xs uppercase tracking-widest text-[color:var(--color-text-dim)]">Preview</p>
                <h2 className="text-lg font-semibold text-[color:var(--color-text)]">{studentName(previewStudent)}</h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewStudent(null)}
                className="flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-[color:var(--color-hairline)] text-[color:var(--color-text-dim)] hover:text-[color:var(--color-text)]"
              >
                <X className="h-[16px] w-[16px]" />
              </button>
            </div>
            {previewIssues.length ? (
              <div className="mb-[16px] rounded-lg border border-[color:var(--color-hairline-strong)] bg-[color:var(--color-well)] p-[12px] text-sm text-[color:var(--color-text)]">
                Unknown placeholders: {previewIssues.join(", ")}
              </div>
            ) : null}
            <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[16px] text-sm leading-relaxed text-[color:var(--color-text)] whitespace-pre-wrap">
              <WhatsAppPreview message={previewMessage} />
            </div>
            <div className="mt-[16px] grid gap-[8px] sm:grid-cols-2">
              <button
                type="button"
                onClick={() => copyText(previewMessage, "Message copied.")}
                className="btn-ghost inline-flex min-h-[44px] items-center justify-center gap-[8px]"
              >
                <Copy className="h-[16px] w-[16px]" />
                Copy
              </button>
              <button
                type="button"
                onClick={() => openSingle(previewStudent)}
                className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-[8px]"
              >
                <MessageCircle className="h-[16px] w-[16px]" />
                Open WhatsApp
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {queueOpen ? (
        <div className="glass-modal-overlay" onClick={(event) => event.target === event.currentTarget && setQueueOpen(false)}>
          <div className="glass-modal !max-w-3xl max-h-[88vh] overflow-y-auto p-[16px] sm:p-[20px]">
            <div className="mb-[16px] flex flex-col gap-[12px] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-[color:var(--color-text-dim)]">Bulk Queue</p>
                <h2 className="text-lg font-semibold text-[color:var(--color-text)]">{queueDone}/{sendableStudents.length} Opened</h2>
              </div>
              <div className="flex gap-[8px]">
                <button
                  type="button"
                  onClick={openNextBatch}
                  disabled={queueIndex >= sendableStudents.length}
                  className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-[8px] px-[16px] text-sm disabled:opacity-50"
                >
                  <Send className="h-[16px] w-[16px]" />
                  Open next chat
                </button>
                <button
                  type="button"
                  onClick={() => setQueueOpen(false)}
                  className="flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-[color:var(--color-hairline)] text-[color:var(--color-text-dim)] hover:text-[color:var(--color-text)]"
                >
                  <X className="h-[16px] w-[16px]" />
                </button>
              </div>
            </div>

            <div className="space-y-[8px]">
              {sendableStudents.map((student, index) => {
                const opened = index < queueIndex;
                return (
                  <div
                    key={student.id}
                    className={`rounded-lg border p-[12px] ${
                      opened ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-well)]" : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)]"
                    }`}
                  >
                    <div className="flex flex-col gap-[12px] sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-[0px]">
                        <p className="truncate text-sm font-semibold text-[color:var(--color-text)]">{studentName(student)}</p>
                        <p className="mt-[4px] truncate text-xs text-[color:var(--color-text-dim)]">{student.id} • {phoneValue(student)}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-[8px] sm:flex">
                        <button
                          type="button"
                          onClick={() => copyText(replacePlaceholders(messageTemplate, student), `${studentName(student)} message copied.`)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[color:var(--color-hairline)] px-[12px] text-sm text-[color:var(--color-text)] hover:border-[color:var(--color-hairline)] hover:text-[color:var(--color-text)]"
                          title={`Copy ${studentName(student)} message`}
                          aria-label={`Copy ${studentName(student)} message`}
                        >
                          <Copy className="h-[16px] w-[16px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openSingle(student)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-accent-border)] bg-[color:var(--color-well)] px-[12px] text-sm font-semibold text-[color:var(--color-text)] hover:bg-[color:var(--color-well)]"
                        >
                          <MessageCircle className="h-[16px] w-[16px]" />
                          Open
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </PageShell>
  );
}
