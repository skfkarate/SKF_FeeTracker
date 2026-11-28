"use client";

import { use, Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Phone,
  MessageCircle,
  Trophy,
  AlertCircle,
  History,
  IndianRupee,
  Pencil,
  Save,
  X,
  RotateCcw,
} from "lucide-react";
import GlobalSearch from "@/components/common/GlobalSearch";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import AccountMenu from "@/components/common/AccountMenu";
import { editMonthlyFee, getStudents, Student } from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { normalizeFeeYear } from "@/lib/fee-year";
import { isPaidMonthStatus, isPendingMonthStatus } from "@/lib/fee-status";
import { formatINR } from "@/lib/money";
import { getBlackBeltOverride } from "@/lib/temporary-black-belt-override";
import { avatarTintStyle, initials, normalizeProfilePhotoUrl } from "@/lib/profile-photo";
import { useToast } from "@/lib/use-toast";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Wrap in Suspense to avoid sync rendering issues
export default function StudentProfilePage({
  params,
}: {
  params: Promise<{ branch: string; id: string[] }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="w-[32px] h-[32px] border-2 border-[color:var(--color-hairline)] border-t-zinc-400 rounded-full animate-spin" /></div>}>
      <StudentProfileContent params={params} />
    </Suspense>
  );
}

function StudentProfileContent({
  params,
}: {
  params: Promise<{ branch: string; id: string[] }>;
}) {
  const { user, checking } = useFeeTrackAuth();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const [student, setStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feeEditorOpen, setFeeEditorOpen] = useState(false);
  const [feeAmount, setFeeAmount] = useState("");
  const [feeReason, setFeeReason] = useState("");
  const [feeError, setFeeError] = useState("");
  const [savingFee, setSavingFee] = useState(false);
  const requestRef = useRef(0);
  const unwrappedParams = use(params);

  const branch = unwrappedParams.branch;
  const studentId = decodeURIComponent(unwrappedParams.id.join("/"));
  const monthParam = searchParams.get("month");
  const yearParam = searchParams.get("year");
  const parsedMonth = Number.parseInt(monthParam || "", 10);
  const hasValidPeriod =
    monthParam !== null &&
    monthParam.trim() !== "" &&
    yearParam !== null &&
    yearParam.trim() !== "" &&
    Number.isInteger(parsedMonth) &&
    parsedMonth >= 0 &&
    parsedMonth <= 11;
  const month = hasValidPeriod ? parsedMonth : new Date().getMonth();
  const year = hasValidPeriod ? normalizeFeeYear(yearParam) : normalizeFeeYear(null);

  const applyFeeOverride = (row: Student | undefined): Student | undefined => {
    if (!row || row.feeEdited) return row;
    const override = getBlackBeltOverride(row.id, month, year);
    if (!override) return row;
    return { ...row, fee: override.fee, isExamInstallment: override.isExamInstallment };
  };

  const loadStudent = async (forceRefresh = false) => {
    if (checking || !user) return;
    const token = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const rows = await getStudents(branch, month, forceRefresh, year);
      if (token !== requestRef.current) return;
      setStudent(applyFeeOverride(rows.find((row) => row.id === studentId)) || null);
    } catch (err) {
      if (token !== requestRef.current) return;
      setStudent(null);
      setError(err instanceof Error ? err.message : "Failed to load student");
    } finally {
      if (token === requestRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    // Defer state updates out of the effect body; request tokens discard stale loads.
    Promise.resolve().then(() => loadStudent());
    // loadStudent is intentionally recreated with the period/auth inputs below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, checking, branch, studentId, month, year]);

  const openFeeEditor = () => {
    if (!student || !hasValidPeriod) return;
    setFeeAmount(String(student.fee ?? 0));
    setFeeReason("");
    setFeeError("");
    setFeeEditorOpen(true);
  };

  const saveFee = async () => {
    if (!student || savingFee) return;
    if (!hasValidPeriod) {
      setFeeError("Choose a fee month and year from the fee list before editing.");
      return;
    }
    const amount = Number(feeAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFeeError("Enter a valid amount greater than zero.");
      return;
    }

    setSavingFee(true);
    setFeeError("");
    try {
      await editMonthlyFee({
        studentId: student.id,
        branch,
        month,
        year,
        amount,
        reason: feeReason.trim() || undefined,
      });

      const rows = await getStudents(branch, month, true, year);
      const verified = rows.find((row) => row.id === student.id);
      if (!verified || Number(verified.fee) !== amount) {
        throw new Error("Fee update could not be verified. Refresh and try again.");
      }
      setStudent(applyFeeOverride(verified) || null);
      setFeeEditorOpen(false);
      setFeeReason("");
      toast(
        `${student.name}'s fee for ${MONTH_NAMES[month]} ${year} is now ${formatINR(amount)}.`,
        "success",
      );
    } catch (err) {
      setFeeError(err instanceof Error ? err.message : "Failed to update monthly fee");
    } finally {
      setSavingFee(false);
    }
  };

  if (checking || !user) {
    return (
      <PageShell
        hud={{
          title: "Student Profile",
          backHref: `/students/${branch}`,
          actions: <GlobalSearch />,
          bell: <NotificationBell />,
          account: <AccountMenu />,
        }}
      >
        <div className="flex justify-center items-center h-[256px]">
          <div className="w-[32px] h-[32px] border-2 border-[color:var(--color-hairline)] border-t-zinc-400 rounded-full animate-spin" />
        </div>
      </PageShell>
    );
  }
  const studentPhotoUrl = student ? normalizeProfilePhotoUrl(student.photoUrl) : "";
  const status = (student?.status || "").trim().toLowerCase();
  const feeLocked =
    !student ||
    !hasValidPeriod ||
    isPaidMonthStatus(student.monthStatus) ||
    isPendingMonthStatus(student.monthStatus) ||
    status === "discontinued";

  return (
    <PageShell
      hud={{
        title: "Student Profile",
        monthLabel: `${MONTH_NAMES[month]} ${year}`,
        backHref: `/students/${branch}?month=${month}&year=${year}`,
        actions: <GlobalSearch />,
        bell: <NotificationBell />,
        account: <AccountMenu />,
      }}
    >
      {loading ? (
        <div className="flex justify-center items-center h-[256px]">
          <div className="w-[32px] h-[32px] border-2 border-[color:var(--color-hairline)] border-t-zinc-400 rounded-full animate-spin" />
        </div>
      ) : error ? (
        <div className="card-panel p-[24px] text-center animate-fade-in">
          <AlertCircle className="w-[40px] h-[40px] text-[color:var(--color-text-faint)] mx-auto mb-[12px]" />
          <h2 className="text-lg font-medium text-[color:var(--color-text)] mb-[8px]">
            Couldn&apos;t load this student
          </h2>
          <p className="text-sm text-[color:var(--color-text-dim)] mb-[16px]">{error}</p>
          <button
            type="button"
            onClick={() => loadStudent(true)}
            className="btn-primary inline-flex items-center gap-[8px] min-h-[44px]"
          >
            <RotateCcw className="w-[16px] h-[16px]" /> Retry
          </button>
        </div>
      ) : !student ? (
        <div className="text-center py-[80px] animate-fade-in">
          <AlertCircle className="w-[48px] h-[48px] text-[color:var(--color-text-faint)] mx-auto mb-[16px]" />
          <h2 className="text-xl font-medium text-[color:var(--color-text)] mb-[8px]">Student Not Found</h2>
          <p className="text-[color:var(--color-text-dim)]">
            We couldn&apos;t locate {studentId} in the {branch} database for {MONTH_NAMES[month]} {year}.
          </p>
        </div>
      ) : (
        <div className="animate-slide-up space-y-[32px]">
          {/* Header Profile Card */}
          <div className="card-panel p-[32px] relative overflow-hidden">
            <div className="absolute top-[0px] right-[0px] w-[256px] h-[256px] bg-[color:var(--color-well)] rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-[24px] relative z-10">
              <div className="w-[80px] h-[80px] overflow-hidden rounded-2xl bg-[color:var(--color-well)] border border-[color:var(--color-hairline)] flex items-center justify-center flex-shrink-0 shadow-xl">
                {studentPhotoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={studentPhotoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-lg font-bold" style={avatarTintStyle(student.name)}>{initials(student.name)}</span>
                )}
              </div>
              <div>
                <div className="flex items-center gap-[12px] mb-[4px]">
                  <h2 className="text-3xl font-semibold text-[color:var(--color-text)] font-sans tracking-tight">
                    {student.name}
                  </h2>
                  <span className={`text-[10px] uppercase tracking-widest px-[10px] py-[4px] rounded-md border ${
                    status === "active"
                      ? "bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] border-[color:var(--color-accent-border)]"
                      : "bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] border-[color:var(--color-hairline)]"
                  }`}>
                    {student.status}
                  </span>
                </div>
                <p className="text-[color:var(--color-text-dim)] font-mono text-sm tracking-widest uppercase">{student.id}</p>
                <p className="mt-[4px] text-xs font-mono uppercase tracking-widest text-[color:var(--color-text-faint)]">
                  {MONTH_NAMES[month]} {year}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Actions & Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[16px]">
            <a
              href={`tel:${student.phone}`}
              className="card-panel p-[16px] flex items-center gap-[16px] hover:bg-[color:var(--color-well)] transition-all group"
            >
              <div className="w-[40px] h-[40px] rounded-full bg-[color:var(--color-well)] border border-[color:var(--color-hairline)] flex items-center justify-center text-[color:var(--color-text-dim)] group-hover:text-[color:var(--color-text)] transition-colors">
                <Phone className="w-[16px] h-[16px]" />
              </div>
              <div>
                <p className="text-xs text-[color:var(--color-text-dim)]">Primary Contact</p>
                <p className="text-sm font-medium text-[color:var(--color-text)]">{student.phone || "Not provided"}</p>
              </div>
            </a>
            <a
              href={`https://wa.me/91${student.whatsapp?.replace(/\D/g, "") || student.phone?.replace(/\D/g, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="card-panel p-[16px] flex items-center gap-[16px] hover:bg-[color:var(--color-well)] transition-all group border-[color:var(--color-hairline-strong)]"
            >
              <div className="w-[40px] h-[40px] rounded-full bg-[color:var(--color-well)] border border-[color:var(--color-hairline-strong)] flex items-center justify-center text-[color:var(--color-text-dim)] group-hover:text-[color:var(--color-text-dim)] transition-colors">
                <MessageCircle className="w-[16px] h-[16px]" />
              </div>
              <div>
                <p className="text-xs text-[color:var(--color-text-dim)]">WhatsApp</p>
                <p className="text-sm font-medium text-[color:var(--color-text-dim)]">Message Parent</p>
              </div>
            </a>
          </div>

          {/* Details Grid */}
          <div className="card-panel p-[0px] overflow-hidden">
            <div className="p-[16px] border-b border-[color:var(--color-hairline)] bg-[color:var(--color-well)]">
              <h3 className="text-sm font-medium text-[color:var(--color-text)] flex items-center gap-[8px]">
                <History className="w-[16px] h-[16px] text-[color:var(--color-text-dim)]" /> Administrative Details
              </h3>
            </div>
            <div className="divide-y divide-[color:var(--color-hairline)]">
              <div className="p-[16px] flex justify-between items-center hover:bg-[color:var(--color-well)] transition-colors">
                <span className="text-[color:var(--color-text-dim)] text-sm">Parent/Guardian Name</span>
                <span className="text-[color:var(--color-text)] text-sm font-medium">{student.parentName || "—"}</span>
              </div>
              <div className="p-[16px] flex justify-between items-center gap-[12px] hover:bg-[color:var(--color-well)] transition-colors">
                <div className="min-w-[0px]">
                  <span className="text-[color:var(--color-text-dim)] text-sm">
                    {student.isExamInstallment ? "Black Belt Exam Installment" : "Monthly Fee"}
                  </span>
                  <p className="mt-[4px] text-xs uppercase tracking-widest text-[color:var(--color-text-faint)]">
                    {MONTH_NAMES[month]} {year}
                  </p>
                </div>
                <div className="flex flex-shrink-0 items-center gap-[8px]">
                  <span className="text-[color:var(--color-text)] text-sm font-medium flex items-center gap-[4px]">
                    <IndianRupee className="w-[14px] h-[14px] text-[color:var(--color-text-dim)]" /> {student.fee}
                  </span>
                  {feeLocked ? (
                    <span className="text-xs uppercase tracking-wider text-[color:var(--color-text-faint)]">
                      {hasValidPeriod ? "Locked" : "Select period"}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={openFeeEditor}
                      className="btn-ghost inline-flex min-h-[44px] items-center gap-[6px] px-[12px] text-xs"
                      aria-label={`Edit monthly fee for ${student.name} in ${MONTH_NAMES[month]} ${year}`}
                    >
                      <Pencil className="w-[14px] h-[14px]" /> Edit fee
                    </button>
                  )}
                </div>
              </div>
              <div className="p-[16px] flex justify-between items-center hover:bg-[color:var(--color-well)] transition-colors">
                <span className="text-[color:var(--color-text-dim)] text-sm">Training Experience</span>
                <span className="text-[color:var(--color-text)] text-sm font-medium flex items-center gap-[8px]">
                  <Trophy className="w-[14px] h-[14px] text-[color:var(--color-text-dim)]" /> {student.trainingExperience || "—"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {feeEditorOpen && student && (
        <div
          className="fixed inset-[0px] z-[100] flex items-center justify-center bg-[color:var(--color-well)] p-[16px] backdrop-blur-sm"
          onClick={() => !savingFee && setFeeEditorOpen(false)}
        >
          <div
            className="glass-modal card-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-monthly-fee-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-[20px] flex items-start justify-between gap-[12px]">
              <div>
                <h2 id="edit-monthly-fee-title" className="text-lg font-semibold text-[color:var(--color-text)]">
                  Edit monthly fee
                </h2>
                <p className="mt-[4px] text-xs text-[color:var(--color-text-dim)]">
                  {student.name} · {MONTH_NAMES[month]} {year}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFeeEditorOpen(false)}
                disabled={savingFee}
                className="tap-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition-colors hover:bg-[color:var(--color-well)] disabled:opacity-50"
                aria-label="Close monthly fee editor"
              >
                <X className="w-[20px] h-[20px] text-[color:var(--color-text-dim)]" />
              </button>
            </div>

            <div className="space-y-[16px]">
              <div>
                <label htmlFor="monthly-fee-amount" className="mb-[8px] block text-xs font-medium uppercase tracking-wider text-[color:var(--color-text-dim)]">
                  Fee amount (₹)
                </label>
                <input
                  id="monthly-fee-amount"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={feeAmount}
                  onChange={(event) => setFeeAmount(event.target.value)}
                  className="input-minimal"
                  autoFocus
                />
              </div>
              <div>
                <label htmlFor="monthly-fee-reason" className="mb-[8px] block text-xs font-medium uppercase tracking-wider text-[color:var(--color-text-dim)]">
                  Reason (optional)
                </label>
                <textarea
                  id="monthly-fee-reason"
                  rows={3}
                  value={feeReason}
                  onChange={(event) => setFeeReason(event.target.value)}
                  className="input-minimal resize-none py-[10px]"
                  placeholder="e.g. Corrected as per updated fee structure"
                />
              </div>
              {feeError && (
                <p className="text-xs text-[color:var(--color-text)]" role="alert">
                  {feeError}
                </p>
              )}
              <div className="flex flex-col gap-[8px] sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setFeeEditorOpen(false)}
                  disabled={savingFee}
                  className="btn-ghost min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveFee}
                  disabled={savingFee}
                  className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-[8px]"
                >
                  {savingFee ? (
                    <div className="spinner !h-[16px] !w-[16px]" />
                  ) : (
                    <Save className="h-[16px] w-[16px]" />
                  )}
                  Save fee
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
