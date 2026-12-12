"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  CalendarDays,
  ChevronRight,
  FileText,
  GraduationCap,
  IndianRupee,
  Loader2,
  Pencil,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
} from "lucide-react";

import SegmentedTabs from "@/components/ui/SegmentedTabs";
import Sheet from "@/components/ui/Sheet";
import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import StudentAvatar from "@/components/ui/StudentAvatar";
import ContributionBreakdown from "@/components/ranking/ContributionBreakdown";
import { formatINR } from "@/lib/money";
import { formatPoints } from "@/lib/ranking-admin-helpers";
import { buildStudentProfilePatch } from "@/lib/student-profile-edit";
import {
  fetchLegacyDiagnostics,
  fetchShadowAthletePreview,
  type LegacyDiagnostics,
  type V3AthletePreview,
} from "@/lib/ranking-admin-api";
import {
  getStudentDocuments,
  getStudentFinance,
  getStudentProfile,
  getStudentSporting,
  updateStudentProfile,
  type StudentDocuments,
  type StudentFinance,
  type StudentFinanceEntry,
  type StudentProfile,
  type StudentSporting,
} from "@/lib/api";

type Section = "overview" | "finance" | "journey" | "documents";

const SECTIONS: Array<{ value: Section; label: string }> = [
  { value: "overview", label: "Overview" },
  { value: "finance", label: "Finance" },
  { value: "journey", label: "Journey" },
  { value: "documents", label: "Documents" },
];

function formatDate(value?: string | null) {
  const raw = String(value || "").trim();
  if (!raw) return "—";
  const parsed = /^\d{4}-\d{2}-\d{2}/.test(raw) ? new Date(`${raw.slice(0, 10)}T00:00:00Z`) : new Date(raw);
  if (!Number.isFinite(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function titleize(value?: string | null) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function money(value?: number | null) {
  return formatINR(Number(value || 0));
}

function feeStatusPill(entry: Pick<StudentFinanceEntry, "status"> | null) {
  const status = String(entry?.status || "").toLowerCase();
  if (status === "paid") return <StatusPill status="paid" label="Paid" />;
  if (status === "partial") return <StatusPill status="partial" label="Partial" />;
  if (status === "waived") return <StatusPill status="credit" label="Waived" />;
  if (status === "break") return <StatusPill status="break" label="Break" />;
  if (status === "discontinued") return <StatusPill status="discontinued" label="Stopped" />;
  if (status === "pending" || status === "due" || status === "unpaid") {
    return <StatusPill status="due" label={titleize(status)} />;
  }
  return <StatusPill status="neutral" label={titleize(status) || "Not recorded"} />;
}

function resultPill(status: string) {
  const key = status.toLowerCase();
  if (key === "pass") return <StatusPill status="paid" label="Passed" />;
  if (key === "fail") return <StatusPill status="rejected" label="Failed" />;
  if (key === "provisional") return <StatusPill status="verifying" label="Provisional" />;
  if (key === "absent") return <StatusPill status="neutral" label="Absent" />;
  if (key === "withheld") return <StatusPill status="overdue" label="Withheld" />;
  return <StatusPill status="verifying" label={titleize(key) || "Pending"} />;
}

function statusPill(status: string) {
  const key = status.toLowerCase();
  if (key === "active") return <StatusPill status="paid" label="Active" />;
  if (key === "inactive") return <StatusPill status="neutral" label="Inactive" />;
  if (key === "break") return <StatusPill status="break" label="Break" />;
  if (key === "discontinued") return <StatusPill status="discontinued" label="Stopped" />;
  return <StatusPill status="neutral" label={titleize(key) || "Status"} />;
}

function SectionHeading({ icon, title, hint }: { icon: React.ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-[10px]">
      <span className="mt-[2px] text-[color:var(--accent-text)]">{icon}</span>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold leading-snug text-[color:var(--color-text)]">{title}</h2>
        {hint ? <p className="mt-[2px] text-sm leading-relaxed text-[color:var(--color-text-dim)]">{hint}</p> : null}
      </div>
    </div>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return <p className="text-sm leading-relaxed text-[color:var(--color-text-dim)]">{children}</p>;
}

export default function StudentWorkspace({
  skfId,
  canEditProfile = false,
}: {
  skfId: string;
  canEditProfile?: boolean;
}) {
  const [section, setSection] = useState<Section>("overview");

  // The current student id is tracked outside state so an in-flight response
  // from a previously selected student cannot overwrite the current record.
  const activeSkfId = useRef(skfId.trim());
  useEffect(() => {
    activeSkfId.current = skfId.trim();
  }, [skfId]);

  const thisYear = new Date().getFullYear();
  const [financeYear, setFinanceYear] = useState(thisYear);

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");

  const [finance, setFinance] = useState<StudentFinance | null>(null);
  const [financeLoading, setFinanceLoading] = useState(true);
  const [financeError, setFinanceError] = useState("");

  const [sporting, setSporting] = useState<StudentSporting | null>(null);
  const [sportingLoading, setSportingLoading] = useState(true);
  const [sportingError, setSportingError] = useState("");

  const [documents, setDocuments] = useState<StudentDocuments | null>(null);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState("");

  const [legacy, setLegacy] = useState<LegacyDiagnostics | null>(null);
  const [shadow, setShadow] = useState<V3AthletePreview | null>(null);
  const [rankingError, setRankingError] = useState("");

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({
    name: "",
    parentName: "",
    phone: "",
    email: "",
    dateOfBirth: "",
    gender: "",
  });
  const [initialDraft, setInitialDraft] = useState(draft);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  const joinYear = profile?.joinDate ? Number(profile.joinDate.slice(0, 4)) : NaN;

  const yearOptions = useMemo(() => {
    const start =
      Number.isFinite(joinYear) && joinYear > 1900 && joinYear <= thisYear
        ? joinYear
        : thisYear - 5;
    const years: number[] = [];
    for (let year = thisYear; year >= start; year -= 1) years.push(year);
    return years;
  }, [joinYear, thisYear]);

  const loadProfile = useCallback(async () => {
    const id = skfId.trim();
    if (!id) return;
    await Promise.resolve();
    if (activeSkfId.current !== id) return;
    setProfileLoading(true);
    setProfileError("");
    try {
      const result = await getStudentProfile(id);
      if (activeSkfId.current !== id) return;
      setProfile(result);
    } catch (error) {
      if (activeSkfId.current !== id) return;
      setProfile(null);
      setProfileError(
        error instanceof Error ? error.message : "The student record is unavailable right now.",
      );
    } finally {
      if (activeSkfId.current === id) setProfileLoading(false);
    }
  }, [skfId]);

  const loadFinance = useCallback(async () => {
    const id = skfId.trim();
    if (!id) return;
    await Promise.resolve();
    if (activeSkfId.current !== id) return;
    setFinanceLoading(true);
    setFinanceError("");
    try {
      const result = await getStudentFinance(id, financeYear);
      if (activeSkfId.current !== id) return;
      setFinance(result);
    } catch (error) {
      if (activeSkfId.current !== id) return;
      // Never convert a failed financial read into a zero balance.
      setFinance(null);
      setFinanceError(error instanceof Error ? error.message : "Financial history is unavailable right now.");
    } finally {
      if (activeSkfId.current === id) setFinanceLoading(false);
    }
  }, [skfId, financeYear]);

  const loadSporting = useCallback(async () => {
    const id = skfId.trim();
    if (!id) return;
    await Promise.resolve();
    if (activeSkfId.current !== id) return;
    setSportingLoading(true);
    setSportingError("");
    try {
      const result = await getStudentSporting(id);
      if (activeSkfId.current !== id) return;
      setSporting(result);
    } catch (error) {
      if (activeSkfId.current !== id) return;
      setSporting(null);
      setSportingError(error instanceof Error ? error.message : "Sporting history is unavailable right now.");
    } finally {
      if (activeSkfId.current === id) setSportingLoading(false);
    }
  }, [skfId]);

  const loadDocuments = useCallback(async () => {
    const id = skfId.trim();
    if (!id) return;
    await Promise.resolve();
    if (activeSkfId.current !== id) return;
    setDocumentsLoading(true);
    setDocumentsError("");
    try {
      const result = await getStudentDocuments(id);
      if (activeSkfId.current !== id) return;
      setDocuments(result);
    } catch (error) {
      if (activeSkfId.current !== id) return;
      setDocuments(null);
      setDocumentsError(error instanceof Error ? error.message : "Documents are unavailable right now.");
    } finally {
      if (activeSkfId.current === id) setDocumentsLoading(false);
    }
  }, [skfId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProfile();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProfile]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadFinance();
      void loadSporting();
      void loadDocuments();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadFinance, loadSporting, loadDocuments]);

  useEffect(() => {
    const id = skfId.trim();
    if (!id) return;
    let active = true;
    void Promise.allSettled([fetchLegacyDiagnostics(id), fetchShadowAthletePreview(id)]).then(
      ([legacyResult, shadowResult]) => {
        if (!active) return;
        let failed = false;
        if (legacyResult.status === "fulfilled" && legacyResult.value.ok) {
          setLegacy((legacyResult.value.data?.data ?? null) as LegacyDiagnostics | null);
        } else {
          failed = true;
        }
        if (shadowResult.status === "fulfilled" && shadowResult.value.ok) {
          setShadow((shadowResult.value.data?.data ?? null) as V3AthletePreview | null);
        } else {
          failed = true;
        }
        if (failed) setRankingError("Ranking diagnostics are partially unavailable.");
      },
    );
    return () => {
      active = false;
    };
  }, [skfId]);

  function openEditor() {
    if (!profile) return;
    const nextDraft = {
      name: profile.name ?? "",
      parentName: profile.parentName ?? "",
      phone: profile.phone ?? "",
      email: profile.email ?? "",
      dateOfBirth: profile.dateOfBirth ?? "",
      gender: profile.gender ?? "",
    };
    setDraft(nextDraft);
    setInitialDraft(nextDraft);
    setSaveError("");
    setEditing(true);
  }

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(initialDraft),
    [draft, initialDraft],
  );

  async function saveProfile() {
    if (!profile || !dirty) return;
    setSaving(true);
    setSaveError("");
    setSaveSuccess("");
    try {
      // Send only the fields the editor actually changed, and guard only those
      // fields. Sending every field would (a) write untouched columns and
      // (b) make an unrelated concurrent edit fail this save.
      const change = buildStudentProfilePatch(profile, initialDraft, draft);
      if (!change) {
        setEditing(false);
        return;
      }

      const updated = await updateStudentProfile(profile.skfId, change.patch, change.expected);
      if (updated) setProfile(updated);
      setEditing(false);
      setSaveSuccess("Student profile updated.");
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "The profile could not be saved. Reload the record and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (profileLoading) {
    return (
      <div className="flex items-center gap-[10px] text-sm text-[color:var(--color-text-dim)]">
        <Loader2 className="h-[16px] w-[16px] animate-spin" aria-hidden="true" /> Loading the student workspace…
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="hud-panel space-y-[12px] p-[20px]" role="alert">
        <SectionHeading
          icon={<AlertTriangle className="h-[18px] w-[18px]" aria-hidden="true" />}
          title="This student record could not be opened"
          hint={profileError || `No student matches ${skfId}.`}
        />
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="tap-target inline-flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[16px] text-sm font-semibold text-[color:var(--accent-text)]"
        >
          <RefreshCw className="h-[14px] w-[14px]" aria-hidden="true" /> Try again
        </button>
      </div>
    );
  }

  const qualificationBelt = sporting?.qualification.awardedBelt || profile.belt;
  const currentMonth = finance?.summary.currentMonth ?? null;
  const currentMonthApplicable = finance?.summary.currentMonthApplicable ?? true;
  const documentCount = (documents?.receipts.length ?? 0) + (documents?.certificates.length ?? 0);
  const outstandingLabel = finance
    ? finance.summary.outstandingCount > 0
      ? `${money(finance.summary.outstandingPayableTotal)} due`
      : "Nothing due"
    : "Unavailable";

  const currentYear = finance?.year ?? financeYear;
  const monthlyRows = finance?.monthly ?? [];
  const eventRows = finance?.events ?? [];

  return (
    <div className="space-y-[18px]">
      {/* Persistent identity header */}
      <header className="hud-panel space-y-[14px] p-[16px] sm:p-[20px]">
        <div className="flex items-start gap-[14px]">
          <StudentAvatar
            name={profile.name}
            photoUrl={profile.photoPath}
            className="h-[64px] w-[64px] sm:h-[72px] sm:w-[72px]"
            initialClassName="text-xl"
          />
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-display text-xl leading-tight text-[color:var(--color-text)] sm:text-2xl">
              {profile.name || profile.skfId}
            </h1>
            <p className="mt-[4px] break-words text-sm text-[color:var(--color-text-dim)]">
              {profile.skfId}
              {profile.branch ? ` · ${profile.branch}` : ""}
            </p>
            <div className="mt-[8px] flex flex-wrap items-center gap-[6px]">
              {statusPill(profile.status)}
              <span className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[9px] py-[3px] text-xs text-[color:var(--color-text-dim)]">
                {titleize(qualificationBelt) || "Belt not recorded"}
              </span>
              {profile.joinDate ? (
                <span className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[9px] py-[3px] text-xs text-[color:var(--color-text-dim)]">
                  Joined {formatDate(profile.joinDate)}
                </span>
              ) : null}
            </div>
          </div>
          {canEditProfile ? (
            <button
              type="button"
              onClick={openEditor}
              aria-label="Edit profile"
              className="tap-target inline-flex shrink-0 items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] text-sm font-semibold text-[color:var(--accent-text)]"
            >
              <Pencil className="h-[14px] w-[14px]" aria-hidden="true" />
              <span className="hidden sm:inline">Edit profile</span>
            </button>
          ) : null}
        </div>
        {saveSuccess ? (
          <p className="flex items-center gap-[6px] text-sm text-[color:var(--accent-text)]" role="status">
            <BadgeCheck className="h-[15px] w-[15px]" aria-hidden="true" /> {saveSuccess}
          </p>
        ) : null}
      </header>

      <SegmentedTabs
        ariaLabel="Student workspace section"
        value={section}
        onChange={setSection}
        options={SECTIONS}
      />

      {/* At-a-glance strip is always visible so context never disappears. */}
      <div className="grid grid-cols-2 gap-[10px] lg:grid-cols-4">
        <button type="button" onClick={() => setSection("finance")} className="text-left">
          <StatTile
            label="Current month"
            value={
              !currentMonthApplicable
                ? "Not applicable"
                : currentMonth
                  ? money(currentMonth.amount)
                  : finance
                    ? "Not recorded"
                    : "—"
            }
            hint={
              !currentMonthApplicable
                ? `No current month in ${currentYear}`
                : currentMonth
                  ? `${currentMonth.month} ${currentMonth.year} · ${titleize(currentMonth.status)}`
                  : finance
                    ? "No current-month fee row"
                    : financeError
                      ? "Financial read failed"
                      : "Loading finance"
            }
            tone={currentMonth && currentMonth.status === "paid" ? "settled" : "action"}
            icon={<IndianRupee className="h-[14px] w-[14px]" />}
          />
        </button>
        <button type="button" onClick={() => setSection("finance")} className="text-left">
          <StatTile
            label="Outstanding"
            value={outstandingLabel}
            hint={finance ? `${finance.summary.outstandingCount} payable item(s)` : "Not reported as zero"}
            tone={finance && finance.summary.outstandingCount > 0 ? "overdue" : "neutral"}
            icon={<ReceiptText className="h-[14px] w-[14px]" />}
          />
        </button>
        <button type="button" onClick={() => setSection("journey")} className="text-left">
          <StatTile
            label="Qualification"
            value={titleize(qualificationBelt) || "Not recorded"}
            hint={sporting?.qualification.examDate ? `Awarded ${formatDate(sporting.qualification.examDate)}` : "From grading records"}
            tone="brand"
            icon={<GraduationCap className="h-[14px] w-[14px]" />}
          />
        </button>
        <button type="button" onClick={() => setSection("documents")} className="text-left">
          <StatTile
            label="Documents"
            value={documents ? String(documentCount) : "—"}
            hint={documents ? `${documents.receipts.length} receipt(s) · ${documents.certificates.length} certificate(s)` : "Loading documents"}
            tone="neutral"
            icon={<FileText className="h-[14px] w-[14px]" />}
          />
        </button>
      </div>

      {section === "overview" ? (
        <div className="space-y-[14px]">
          <section className="hud-panel space-y-[14px] p-[16px] sm:p-[20px]">
            <SectionHeading
              icon={<User className="h-[18px] w-[18px]" aria-hidden="true" />}
              title="Profile"
              hint="Ordinary contact details only. SKF ID, belt, branch, status, fees and sporting history are controlled by their own authorized workflows."
            />
            <dl className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
              {[
                { label: "Student", value: profile.name || "—" },
                { label: "SKF ID", value: profile.skfId || "—" },
                { label: "Parent or guardian", value: profile.parentName || "—" },
                { label: "Training branch", value: profile.branch || "—" },
                { label: "Phone", value: profile.phone || "—" },
                { label: "Email", value: profile.email || "—" },
                { label: "Date of birth", value: profile.dateOfBirth ? formatDate(profile.dateOfBirth) : "—" },
                { label: "Gender", value: titleize(profile.gender) || "—" },
                { label: "Joined", value: profile.joinDate ? formatDate(profile.joinDate) : "—" },
                { label: "Enrollment status", value: titleize(profile.status) || "—" },
              ].map((row) => (
                <div key={row.label} className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-dim)]">
                    {row.label}
                  </dt>
                  <dd className="mt-[3px] break-words text-sm text-[color:var(--color-text)]">{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs leading-relaxed text-[color:var(--color-text-dim)]">
              Last updated {formatDate(profile.updatedAt)}. A private profile photograph is never exposed through a public storage link.
            </p>
          </section>

          <section className="hud-panel p-[16px] sm:p-[20px]">
            <SectionHeading
              icon={<Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />}
              title="Journey, points and documents"
              hint="Qualification, tournament history, the distinct points authorities and issued documents are kept together on the Journey and Documents tabs."
            />
            <button
              type="button"
              onClick={() => setSection("journey")}
              className="tap-target mt-[12px] inline-flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] text-sm font-semibold text-[color:var(--accent-text)]"
            >
              Open Journey <ChevronRight className="h-[15px] w-[15px]" aria-hidden="true" />
            </button>
          </section>
        </div>
      ) : null}

      {section === "finance" ? (
        <div className="space-y-[14px]">
          <section className="hud-panel space-y-[14px] p-[16px] sm:p-[20px]">
            <SectionHeading
              icon={<IndianRupee className="h-[18px] w-[18px]" aria-hidden="true" />}
              title={`Finance · ${currentYear}`}
              hint="Read directly from the existing fee ledger. Opening this workspace never creates or changes an obligation."
            />
            <label className="flex flex-wrap items-center gap-[8px] text-sm text-[color:var(--color-text)]">
              <span className="font-semibold">Year</span>
              <select
                value={financeYear}
                onChange={(event) => setFinanceYear(Number(event.target.value))}
                aria-label="Finance year"
                className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-sm text-[color:var(--color-text)] outline-none focus:border-[color:var(--color-accent-border)]"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
              <span className="text-xs text-[color:var(--color-text-dim)]">
                Selected year only; other years are not implied.
              </span>
            </label>
            {financeLoading ? (
              <div className="flex items-center gap-[8px] text-sm text-[color:var(--color-text-dim)]">
                <Loader2 className="h-[15px] w-[15px] animate-spin" aria-hidden="true" /> Loading financial history…
              </div>
            ) : financeError || !finance ? (
              <div className="space-y-[10px]" role="alert">
                <EmptyLine>{financeError || "Financial history is unavailable right now."}</EmptyLine>
                <button
                  type="button"
                  onClick={() => void loadFinance()}
                  className="tap-target inline-flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] text-sm font-semibold text-[color:var(--accent-text)]"
                >
                  <RefreshCw className="h-[14px] w-[14px]" aria-hidden="true" /> Retry finance
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-[10px] lg:grid-cols-4">
                  <StatTile label="Obligations" value={money(finance.summary.obligationsTotal)} hint={`${finance.year} payable rows`} />
                  <StatTile label="Paid" value={money(finance.summary.paidTotal)} tone="settled" />
                  <StatTile
                    label="Outstanding payable"
                    value={money(finance.summary.outstandingPayableTotal)}
                    hint={`${finance.summary.outstandingCount} row(s) · break/waived excluded`}
                    tone={finance.summary.outstandingCount > 0 ? "overdue" : "neutral"}
                  />
                  <StatTile label="Monthly billed" value={money(finance.summary.monthlyBilled)} hint={`Event fees ${money(finance.summary.eventBilled)}`} />
                </div>

                {!finance.summary.currentMonthApplicable ? (
                  <p className="rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-sm text-[color:var(--color-text)]">
                    The current month is not part of {finance.year}, so no current-month status is shown for this year.
                  </p>
                ) : finance.summary.currentMonthRecorded ? (
                  <div className="flex flex-wrap items-center justify-between gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]">
                    <span className="text-sm text-[color:var(--color-text)]">
                      {finance.summary.currentMonth?.month} {finance.summary.currentMonth?.year}:{" "}
                      <strong className="font-semibold">{money(finance.summary.currentMonth?.amount)}</strong>
                    </span>
                    {feeStatusPill(finance.monthly.find((entry) => entry.month === finance.summary.currentMonth?.month) ?? null)}
                  </div>
                ) : (
                  <p className="rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-sm text-[color:var(--color-text)]">
                    No fee row has been recorded for the current month. This is reported as missing, not as a zero balance,
                    and it does not mean the account is settled.
                  </p>
                )}

                <div className="space-y-[8px]">
                  <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Monthly fee history</h3>
                  {monthlyRows.length === 0 ? (
                    <EmptyLine>No monthly fee rows recorded for {finance.year}.</EmptyLine>
                  ) : (
                    <ul className="space-y-[6px]">
                      {monthlyRows.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]"
                        >
                          <span className="min-w-0 text-sm text-[color:var(--color-text)]">
                            <strong className="font-semibold">{entry.month}</strong> {entry.year}
                            <span className="ml-[8px] text-[color:var(--color-text-dim)]">{money(entry.amount)}</span>
                            {entry.paidDate ? (
                              <span className="ml-[8px] text-xs text-[color:var(--color-text-dim)]">
                                Paid {formatDate(entry.paidDate)}
                              </span>
                            ) : null}
                          </span>
                          <span className="flex items-center gap-[8px]">
                            {feeStatusPill(entry)}
                            {entry.receiptId ? (
                              <a
                                href={`/api/feetrack/receipts/${encodeURIComponent(entry.receiptId)}`}
                                className="inline-flex items-center gap-[4px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[10px] py-[4px] text-xs font-semibold text-[color:var(--accent-text)]"
                              >
                                Receipt
                              </a>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {eventRows.length > 0 ? (
                  <div className="space-y-[8px]">
                    <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Event and examination fees</h3>
                    <ul className="space-y-[6px]">
                      {eventRows.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]"
                        >
                          <span className="min-w-0 text-sm text-[color:var(--color-text)]">
                            {entry.sourceLabel || titleize(entry.feeType)}
                            <span className="ml-[8px] text-[color:var(--color-text-dim)]">{money(entry.amount)}</span>
                          </span>
                          {feeStatusPill(entry)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {finance.receipts.length > 0 ? (
                  <div className="space-y-[8px]">
                    <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Receipts for {finance.year}</h3>
                    <ul className="space-y-[6px]">
                      {finance.receipts.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]"
                        >
                          <span className="min-w-0 text-sm text-[color:var(--color-text)]">
                            {entry.label}
                            <span className="ml-[8px] text-[color:var(--color-text-dim)]">{money(entry.amount)}</span>
                          </span>
                          <a
                            href={entry.href}
                            className="inline-flex items-center gap-[4px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[10px] py-[4px] text-xs font-semibold text-[color:var(--accent-text)]"
                          >
                            Receipt
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <EmptyLine>No receipts recorded for {finance.year}.</EmptyLine>
                )}
              </>
            )}
          </section>
        </div>
      ) : null}

      {section === "journey" ? (
        <div className="space-y-[14px]">
          <section className="hud-panel space-y-[14px] p-[16px] sm:p-[20px]">
            <SectionHeading
              icon={<GraduationCap className="h-[18px] w-[18px]" aria-hidden="true" />}
              title="Qualification and grading"
              hint="Awarded qualification comes from the authoritative latest-qualification resolver, not from the newest history row."
            />
            {sportingLoading ? (
              <div className="flex items-center gap-[8px] text-sm text-[color:var(--color-text-dim)]">
                <Loader2 className="h-[15px] w-[15px] animate-spin" aria-hidden="true" /> Loading journey…
              </div>
            ) : sportingError || !sporting ? (
              <div className="space-y-[10px]" role="alert">
                <EmptyLine>{sportingError || "Sporting history is unavailable right now."}</EmptyLine>
                <button
                  type="button"
                  onClick={() => void loadSporting()}
                  className="tap-target inline-flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] text-sm font-semibold text-[color:var(--accent-text)]"
                >
                  <RefreshCw className="h-[14px] w-[14px]" aria-hidden="true" /> Retry journey
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-[10px] rounded-[var(--radius-card)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[16px] py-[12px]">
                  <ShieldCheck className="h-[20px] w-[20px] text-[color:var(--accent-text)]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-dim)]">
                      Awarded qualification
                    </p>
                    <p className="text-base font-semibold text-[color:var(--color-text)]">
                      {titleize(sporting.qualification.awardedBelt) || "No verified qualification recorded"}
                    </p>
                    {sporting.qualification.examDate ? (
                      <p className="text-sm text-[color:var(--color-text-dim)]">
                        Exam date {formatDate(sporting.qualification.examDate)}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-[8px]">
                  <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Grading attempts</h3>
                  {!sporting.attemptsAvailable ? (
                    <EmptyLine>Grading history could not be read. It is not shown as an empty history.</EmptyLine>
                  ) : sporting.attempts.length === 0 ? (
                    <EmptyLine>No grading attempts recorded for this student.</EmptyLine>
                  ) : (
                    <ul className="space-y-[6px]">
                      {sporting.attempts.map((attempt) => (
                        <li
                          key={attempt.id}
                          className="space-y-[6px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]"
                        >
                          <div className="flex flex-wrap items-center gap-[8px]">
                            <span className="text-sm font-semibold text-[color:var(--color-text)]">{formatDate(attempt.examDate)}</span>
                            {resultPill(attempt.resultStatus)}
                            {attempt.appliedToQualification ? (
                              <span className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[8px] py-[2px] text-xs text-[color:var(--color-text-dim)]">
                                Counted for qualification
                              </span>
                            ) : null}
                          </div>
                          <p className="text-sm text-[color:var(--color-text)]">
                            {titleize(attempt.attemptedBelt)}
                            {attempt.awardedBelt ? ` → ${titleize(attempt.awardedBelt)}` : ""}
                            {attempt.assessmentScore !== null ? ` · score ${attempt.assessmentScore}` : ""}
                            {attempt.examinerName ? ` · ${attempt.examinerName}` : ""}
                          </p>
                          {attempt.remarks ? (
                            <p className="text-sm text-[color:var(--color-text-dim)]">{attempt.remarks}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-[8px]">
                  <h3 className="flex items-center gap-[8px] text-sm font-semibold text-[color:var(--color-text)]">
                    <Trophy className="h-[15px] w-[15px]" aria-hidden="true" /> Tournaments and results
                  </h3>
                  {sporting.tournaments.length === 0 ? (
                    <EmptyLine>No published tournament results recorded for this student.</EmptyLine>
                  ) : (
                    <ul className="space-y-[6px]">
                      {sporting.tournaments.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]"
                        >
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-semibold text-[color:var(--color-text)]">
                              {entry.title || titleize(entry.type)}
                            </span>
                            <span className="block text-sm text-[color:var(--color-text-dim)]">
                              {formatDate(entry.date)}
                              {entry.result ? ` · ${titleize(entry.result)}` : ""}
                              {entry.eventCategory ? ` · ${entry.eventCategory}` : ""}
                              {entry.points ? ` · ${formatPoints(entry.points)} pts` : ""}
                            </span>
                          </span>
                          {entry.medal ? (
                            <StatusPill status="credit" label={titleize(entry.medal)} />
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="text-xs leading-relaxed text-[color:var(--color-text-dim)]">
                    These entries are the achievements recorded on the athlete profile. Full event, nomination and
                    publication history belongs to the events lane and is not claimed as complete here; reconciliation
                    with that lane remains an integration requirement.
                  </p>
                </div>

                <div className="space-y-[8px]">
                  <h3 className="flex items-center gap-[8px] text-sm font-semibold text-[color:var(--color-text)]">
                    <Award className="h-[15px] w-[15px]" aria-hidden="true" /> Recognition
                  </h3>
                  {sporting.recognitions.length === 0 ? (
                    <EmptyLine>No approved recognition recorded.</EmptyLine>
                  ) : (
                    <ul className="space-y-[6px]">
                      {sporting.recognitions.map((entry) => (
                        <li
                          key={entry.id}
                          className="rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]"
                        >
                          <p className="text-sm font-semibold text-[color:var(--color-text)]">
                            {entry.title || titleize(entry.recognitionType || "Recognition")}
                          </p>
                          <p className="text-sm text-[color:var(--color-text-dim)]">
                            {formatDate(entry.date)}
                            {entry.description ? ` · ${entry.description}` : ""}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <details className="rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]">
                  <summary className="cursor-pointer text-sm font-semibold text-[color:var(--color-text)]">
                    Points and ranking diagnostics
                  </summary>
                  <p className="mt-[6px] text-xs leading-relaxed text-[color:var(--color-text-dim)]">
                    These figures are different authorities. They are never combined into one score, and an
                    unreadable source is shown as unavailable rather than as zero.
                  </p>
                  <dl className="mt-[10px] grid grid-cols-1 gap-[10px] sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-dim)]">Legacy stored athletics</dt>
                      <dd className="display-number mt-[4px] text-[20px] text-[color:var(--color-text)]">
                        {legacy ? formatPoints(legacy.totalAchievementPoints) : "Unavailable"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-dim)]">Canonical stored achievement</dt>
                      <dd className="display-number mt-[4px] text-[20px] text-[color:var(--color-text)]">
                        {sporting?.pointsAuthorities.canonicalStored.available &&
                        sporting.pointsAuthorities.canonicalStored.points !== null
                          ? formatPoints(sporting.pointsAuthorities.canonicalStored.points)
                          : "Unavailable"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-dim)]">Durable lifetime ledger</dt>
                      <dd className="display-number mt-[4px] text-[20px] text-[color:var(--color-text)]">
                        {sporting?.pointsAuthorities.durableLedger.available &&
                        sporting.pointsAuthorities.durableLedger.points !== null
                          ? formatPoints(sporting.pointsAuthorities.durableLedger.points)
                          : "Unavailable"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-dim)]">Reward points (excluded)</dt>
                      <dd className="display-number mt-[4px] text-[20px] text-[color:var(--color-text)]">
                        {sporting?.pointsAuthorities.reward.available &&
                        sporting.pointsAuthorities.reward.points !== null
                          ? formatPoints(sporting.pointsAuthorities.reward.points)
                          : legacy
                            ? formatPoints(legacy.rewardPointsExcluded)
                            : "Unavailable"}
                      </dd>
                      <p className="mt-[2px] text-xs text-[color:var(--color-text-dim)]">
                        Never counted toward athletic ranking.
                      </p>
                    </div>
                  </dl>
                </details>

                <div className="space-y-[8px]">
                  <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Shadow contribution preview</h3>
                  <ContributionBreakdown preview={shadow} />
                  <p className="text-xs leading-relaxed text-[color:var(--color-text-dim)]">
                    Shadow values are a diagnostic preview only. They are not live standings and no ranking activation occurs here.
                    {rankingError ? ` ${rankingError}` : ""}
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}

      {section === "documents" ? (
        <div className="space-y-[14px]">
          <section className="hud-panel space-y-[14px] p-[16px] sm:p-[20px]">
            <SectionHeading
              icon={<FileText className="h-[18px] w-[18px]" aria-hidden="true" />}
              title="Documents"
              hint="Receipts are served through an authorized proxy. Certificates link to public verification, never to private storage."
            />
            {documentsLoading ? (
              <div className="flex items-center gap-[8px] text-sm text-[color:var(--color-text-dim)]">
                <Loader2 className="h-[15px] w-[15px] animate-spin" aria-hidden="true" /> Loading documents…
              </div>
            ) : documentsError || !documents ? (
              <div className="space-y-[10px]" role="alert">
                <EmptyLine>{documentsError || "Documents are unavailable right now."}</EmptyLine>
                <button
                  type="button"
                  onClick={() => void loadDocuments()}
                  className="tap-target inline-flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[14px] text-sm font-semibold text-[color:var(--accent-text)]"
                >
                  <RefreshCw className="h-[14px] w-[14px]" aria-hidden="true" /> Retry documents
                </button>
              </div>
            ) : (
              <>
                {documents.partial ? (
                  <p className="text-sm text-[color:var(--color-text)]">
                    Some document sources could not be read. The lists below are partial, not empty.
                  </p>
                ) : null}
                <ul className="space-y-[4px] text-xs text-[color:var(--color-text-dim)]">
                  <li>
                    Fee receipts: {documents.sources.receipts === "ok" ? "read" : documents.sources.receipts === "error" ? "read failed" : "unavailable"}
                  </li>
                  <li>
                    Certificates: {documents.sources.certificates === "ok" ? "read" : documents.sources.certificates === "error" ? "read failed" : "unavailable"}
                  </li>
                </ul>

                <div className="space-y-[8px]">
                  <h3 className="flex items-center gap-[8px] text-sm font-semibold text-[color:var(--color-text)]">
                    <ReceiptText className="h-[15px] w-[15px]" aria-hidden="true" /> Fee receipts
                  </h3>
                  {documents.receipts.length === 0 ? (
                    <EmptyLine>No fee receipts recorded.</EmptyLine>
                  ) : (
                    <ul className="space-y-[6px]">
                      {documents.receipts.map((entry) => (
                        <li key={entry.id}>
                          <a
                            href={entry.href}
                            className="flex min-h-[56px] flex-wrap items-center justify-between gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] transition-colors hover:border-[color:var(--color-accent-border)]"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-[color:var(--color-text)]">
                                {entry.label}
                              </span>
                              <span className="block text-sm text-[color:var(--color-text-dim)]">
                                {money(entry.amount)}
                                {entry.paidDate ? ` · ${formatDate(entry.paidDate)}` : ""}
                              </span>
                            </span>
                            <ChevronRight className="h-[16px] w-[16px] text-[color:var(--color-text-dim)]" aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-[8px]">
                  <h3 className="flex items-center gap-[8px] text-sm font-semibold text-[color:var(--color-text)]">
                    <Award className="h-[15px] w-[15px]" aria-hidden="true" /> Issued certificates
                  </h3>
                  {documents.certificates.length === 0 ? (
                    <EmptyLine>No issued certificates recorded.</EmptyLine>
                  ) : (
                    <ul className="space-y-[6px]">
                      {documents.certificates.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex min-h-[56px] flex-wrap items-center justify-between gap-[8px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px]"
                        >
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-semibold text-[color:var(--color-text)]">
                              {titleize(entry.certificateType) || entry.label}
                            </span>
                            <span className="block text-sm text-[color:var(--color-text-dim)]">
                              {entry.certificateNumber ? `${entry.certificateNumber} · ` : ""}
                              Issued {formatDate(entry.issuedAt)}
                            </span>
                          </span>
                          {entry.verifyUrl || entry.verifyPath ? (
                            <a
                              href={entry.verifyUrl || entry.verifyPath || undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-[4px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[10px] py-[4px] text-xs font-semibold text-[color:var(--accent-text)]"
                            >
                              Verify
                            </a>
                          ) : (
                            <StatusPill status="paid" label={titleize(entry.status)} />
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}

      <Sheet
        open={editing}
        title="Edit student profile"
        onClose={() => {
          if (!saving) setEditing(false);
        }}
        footer={(
          <div className="flex items-center justify-between gap-[8px]">
            <span className="text-xs text-[color:var(--color-text-dim)]">
              {dirty ? "Unsaved changes" : "No changes yet"}
            </span>
            <div className="flex items-center gap-[8px]">
              <button
                type="button"
                onClick={() => setEditing(false)}
                disabled={saving}
                className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[16px] text-sm font-semibold text-[color:var(--color-text)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveProfile()}
                disabled={saving || !dirty}
                className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[16px] text-sm font-semibold text-[color:var(--accent-text)] disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save profile"}
              </button>
            </div>
          </div>
        )}
      >
        <form
          className="space-y-[14px] pb-[8px]"
          onSubmit={(event) => {
            event.preventDefault();
            void saveProfile();
          }}
        >
          {saveError ? (
            <p className="rounded-[var(--radius-card)] border border-[color:var(--color-danger,#b42318)] px-[12px] py-[8px] text-sm text-[color:var(--color-danger,#b42318)]" role="alert">
              {saveError}
            </p>
          ) : null}

          <label className="block space-y-[5px]">
            <span className="text-sm font-semibold text-[color:var(--color-text)]">Student name</span>
            <input
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              autoComplete="name"
              className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-sm text-[color:var(--color-text)] outline-none focus:border-[color:var(--color-accent-border)]"
            />
            <span className="text-xs text-[color:var(--color-text-dim)]">A single-word name is allowed. Initials and Unicode are accepted.</span>
          </label>
          <label className="block space-y-[5px]">
            <span className="text-sm font-semibold text-[color:var(--color-text)]">Parent or guardian</span>
            <input
              value={draft.parentName}
              onChange={(event) => setDraft({ ...draft, parentName: event.target.value })}
              className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-sm text-[color:var(--color-text)] outline-none focus:border-[color:var(--color-accent-border)]"
            />
          </label>
          <label className="block space-y-[5px]">
            <span className="text-sm font-semibold text-[color:var(--color-text)]">Phone</span>
            <input
              value={draft.phone}
              onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
              inputMode="tel"
              autoComplete="tel"
              className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-sm text-[color:var(--color-text)] outline-none focus:border-[color:var(--color-accent-border)]"
            />
          </label>
          <label className="block space-y-[5px]">
            <span className="text-sm font-semibold text-[color:var(--color-text)]">Email</span>
            <input
              value={draft.email}
              onChange={(event) => setDraft({ ...draft, email: event.target.value })}
              inputMode="email"
              autoComplete="email"
              className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-sm text-[color:var(--color-text)] outline-none focus:border-[color:var(--color-accent-border)]"
            />
          </label>
          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
            <label className="block space-y-[5px]">
              <span className="text-sm font-semibold text-[color:var(--color-text)]">Date of birth</span>
              <input
                type="date"
                value={draft.dateOfBirth}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(event) => setDraft({ ...draft, dateOfBirth: event.target.value })}
                className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-sm text-[color:var(--color-text)] outline-none focus:border-[color:var(--color-accent-border)]"
              />
              <span className="text-xs text-[color:var(--color-text-dim)]">A real calendar date; future dates are rejected.</span>
            </label>
            <label className="block space-y-[5px]">
              <span className="text-sm font-semibold text-[color:var(--color-text)]">Gender</span>
              <select
                value={draft.gender}
                onChange={(event) => setDraft({ ...draft, gender: event.target.value })}
                className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-sm text-[color:var(--color-text)] outline-none focus:border-[color:var(--color-accent-border)]"
              >
                <option value="" disabled>
                  Select gender
                </option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>
          <p className="flex items-start gap-[6px] text-xs leading-relaxed text-[color:var(--color-text-dim)]">
            <CalendarDays className="mt-[1px] h-[13px] w-[13px] shrink-0" aria-hidden="true" />
            SKF ID, belt, branch, enrollment status, fees and sporting records cannot be changed here. If another administrator
            changed the same field while you were editing, saving is refused so nothing is silently overwritten.
          </p>
        </form>
      </Sheet>
    </div>
  );
}
