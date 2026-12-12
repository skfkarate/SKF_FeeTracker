"use client";

import {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

import {
  Gift,

  IndianRupee,
  Target,
  TrendingDown,
  Search,
  Filter,
  Download,
  ExternalLink,
  Award,

  CheckCircle2,
  Clock,
  AlertCircle,
  Ticket,
  Shirt,
  Phone,
  MessageCircle,
  RotateCcw,
  X,
  ChevronDown,
  Loader2,
  UserRound,
} from "lucide-react";

import {
  getStudents,
  markPaid,
  markBreak,
  markDiscontinued,
  getStudentAvailableCredits,
  markPaidWithCredit,
  markEventFeePaid,
  approvePaymentVerification,
  Student,
  StudentCredits,
  EventStudentDue,
  markNonRecurringFeePaid,
  resumeStudent,
} from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { normalizeFeeMonth, normalizeFeeYear } from "@/lib/fee-year";
import {
  isPaidFeeRecordStatus,
  isPaidStudentPayment,
  isPendingMonthStatus,
  normalizeFeeStatus,
} from "@/lib/fee-status";
import { getBlackBeltOverride } from "@/lib/temporary-black-belt-override";
import { getResumeBaseMonthlyFee } from "@/lib/student-fees";
import { useToast } from "@/lib/use-toast";
import { SkeletonTable } from "@/components/common/Skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { SearchX } from "lucide-react";

import MonthlyFeeReceipt from "@/components/receipts/MonthlyFeeReceipt";
import AccountMenu from "@/components/common/AccountMenu";
import GlobalSearch from "@/components/common/GlobalSearch";
import PeriodScroller from "@/components/common/PeriodScroller";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import StudentAvatar from "@/components/ui/StudentAvatar";
import { normalizeProfilePhotoUrl } from "@/lib/profile-photo";
import {
  getStudentRowStatus,
  shouldOpenStudentActions,
} from "@/lib/student-row-status";
import FeeRowStatus from "@/components/ui/FeeRowStatus";
import { formatINR, formatIndianNumber } from "@/lib/money";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const normalizeStudentStatus = (status?: string | null) =>
  status?.trim().toLowerCase() ?? "";

const isBreakStudent = (student: Student) =>
  normalizeStudentStatus(student.monthStatus) === "break" ||
  normalizeStudentStatus(student.status) === "break";

const isDiscontinuedStudent = (student: Student) =>
  normalizeStudentStatus(student.monthStatus) === "discontinued" ||
  normalizeStudentStatus(student.status) === "discontinued";

const isFeeActiveStudent = (student: Student) =>
  normalizeStudentStatus(student.status) === "active" &&
  !isBreakStudent(student) &&
  !isDiscontinuedStudent(student);

const isUncollectedStudent = (student: Student) =>
  isPendingMonthStatus(student.monthStatus) && !isPaidStudentPayment(student);

const isPaidEventDue = (due: EventStudentDue) =>
  isPaidFeeRecordStatus(due.status);

const isHiddenFromStudentList = (student: Student) =>
  normalizeStudentStatus(student.monthStatus) === "n/a" ||
  normalizeStudentStatus(student.status) === "waived";

const isLocalPublicUrl = (value: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::|\/|$)/i.test(value);

export default function StudentList({ branch }: { branch: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, checking } = useFeeTrackAuth();
  const { toast } = useToast();
  // branch is passed as prop, so no state needed for it, but we used it in logic.
  // Actually, let's keep it simple. It's passed as prop.

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showPendingOnly, setShowPendingOnly] = useState(false);
  const [showDiscontinued, setShowDiscontinued] = useState(false);
  const [markingPaid, setMarkingPaid] = useState<string | null>(null);
  const [confirmStudent, setConfirmStudent] = useState<Student | null>(null);

  // Referral credit state for payment modal
  const [studentCredits, setStudentCredits] = useState<StudentCredits | null>(
    null,
  );
  const [loadingCredits, setLoadingCredits] = useState(false);
  const [selectedCreditId, setSelectedCreditId] = useState<string | null>(null);

  // Receipt Modal
  const [receiptStudent, setReceiptStudent] = useState<Student | null>(null);
  const [nonRecurringReceipt, setNonRecurringReceipt] = useState<{
    receiptId: string;
    studentName: string;
    type: "Admission" | "Dress";
  } | null>(null);

  // Long-press menu state
  const [longPressStudent, setLongPressStudent] = useState<Student | null>(
    null,
  );
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressActive = useRef(false);
  const rowActionTriggerRef = useRef<HTMLElement | null>(null);
  const statusMenuRef = useRef<HTMLDivElement | null>(null);
  const [showStatusMenu, setShowStatusMenu] = useState(false);

  // Break/Discontinued confirmation state
  const [confirmBreakStudent, setConfirmBreakStudent] =
    useState<Student | null>(null);
  const [confirmDiscontinuedStudent, setConfirmDiscontinuedStudent] =
    useState<Student | null>(null);
  const [confirmResumeStudent, setConfirmResumeStudent] =
    useState<Student | null>(null);

  // New Fee Payment Confirmation
  const [confirmFeePayment, setConfirmFeePayment] = useState<{
    student: Student;
    type: "Admission" | "Dress";
  } | null>(null);

  // Belt Exam Approval modal
  const [confirmBeltExam, setConfirmBeltExam] = useState<{
    student: Student;
    due: EventStudentDue;
  } | null>(null);

  const [markingStatus, setMarkingStatus] = useState<string | null>(null);

  // Detail Modal
  const [detailStudent, setDetailStudent] = useState<Student | null>(null);

  const month = normalizeFeeMonth(searchParams.get("month"));
  const selectedYear = normalizeFeeYear(searchParams.get("year"));

  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const selectedMonthName = MONTH_NAMES[month] || '';
  const appliedCredit = studentCredits?.credits.find(
    (credit) => credit.id === selectedCreditId,
  );
  const appliedCreditAmount = Number(appliedCredit?.amount || 0);

  // Track previous month to detect actual month changes (for cache invalidation)
  const prevPeriodRef = useRef(`${selectedYear}-${month}`);
  const studentRequestRef = useRef(0);

  const applyFeeYearOverrides = useCallback(
    (rows: Student[]) =>
      rows.map((student) => {
        if (student.feeEdited) return student;
        const override = getBlackBeltOverride(student.id, month, selectedYear);
        if (!override) return student;
        return {
          ...student,
          fee: override.fee,
          isExamInstallment: override.isExamInstallment,
        };
      }),
    [month, selectedYear],
  );

  const refreshStudentsFromBackend = useCallback(async () => {
    const requestToken = ++studentRequestRef.current;
    const data = await getStudents(branch, month, true, selectedYear);
    if (requestToken !== studentRequestRef.current) return null;
    const overridden = applyFeeYearOverrides(data);
    setStudents(overridden);
    setLoading(false);
    return overridden;
  }, [applyFeeYearOverrides, branch, month, selectedYear]);

  const loadStudents = useCallback(async (forceRefresh = false) => {
    if (!branch || !user || checking) return;
    const requestToken = ++studentRequestRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await getStudents(branch, month, forceRefresh, selectedYear);
      if (requestToken !== studentRequestRef.current) return;
      setStudents(applyFeeYearOverrides(data));
    } catch (err) {
      if (requestToken !== studentRequestRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load students");
    } finally {
      if (requestToken === studentRequestRef.current) setLoading(false);
    }
  }, [applyFeeYearOverrides, branch, checking, month, selectedYear, user]);

  // Force-refresh when month changes to prevent stale data from wrong month
  useEffect(() => {
    if (!user || checking) return;
    const periodKey = `${selectedYear}-${month}`;
    const periodChanged = prevPeriodRef.current !== periodKey;
    prevPeriodRef.current = periodKey;
    void loadStudents(periodChanged);
  }, [checking, loadStudents, month, selectedYear, user]);

  // Stats calculation - exclude Break and Discontinued from pending
  const stats = useMemo(() => {
    const active = students.filter(isFeeActiveStudent);
    const paid = active.filter(isPaidStudentPayment);
    const pending = active.filter(isUncollectedStudent);
    const onBreak = students.filter(isBreakStudent);
    const discontinued = students.filter(isDiscontinuedStudent);
    return {
      totalStudents: active.length,
      paidCount: paid.length,
      pendingCount: pending.length,
      onBreakCount: onBreak.length,
      discontinuedCount: discontinued.length,
      expectedAmount: active.reduce((sum, s) => sum + (s.fee || 0), 0),
      collectedAmount: paid.reduce((sum, s) => sum + (s.fee || 0), 0),
      pendingAmount: pending.reduce((sum, s) => sum + (s.fee || 0), 0),
      collectionRate:
        active.length > 0
          ? Math.round((paid.length / active.length) * 100)
          : 0,
    };
  }, [students]);

  const handleBeltExamClick = (e: React.MouseEvent, student: Student, due: EventStudentDue) => {
    e.stopPropagation();
    setConfirmBeltExam({ student, due });
  };

  const handleApproveBeltExam = async () => {
    if (!confirmBeltExam) return;
    const { student, due } = confirmBeltExam;
    setMarkingPaid(student.id);
    setConfirmBeltExam(null);
    let writeError: unknown = null;
    try {
      if (normalizeFeeStatus(due.status) === "pending_verification" && due.proofId) {
        await approvePaymentVerification(due.proofId);
      } else {
        await markEventFeePaid(student.id, branch, due.feeType, due.id, month, selectedYear);
      }
    } catch (err) {
      writeError = err;
    }

    try {
      const refreshed = await refreshStudentsFromBackend();
      if (!refreshed) return;
      const updatedStudent = refreshed.find((row) => row.id === student.id);
      const updatedDue = updatedStudent?.eventDues?.find(
        (row) => row.id === due.id ||
          (row.feeType === due.feeType && row.label === due.label),
      );
      if (!updatedDue || !isPaidEventDue(updatedDue)) {
        throw new Error(
          writeError instanceof Error
            ? writeError.message
            : `${due.label || "Fee"} payment was not verified as paid. Please try again.`,
        );
      }
      toast(`${due.label || "Fee"} payment approved`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to approve payment", "error");
    } finally {
      setMarkingPaid(null);
    }
  };

  const handleMarkPaidClick = async (e: React.MouseEvent, student: Student) => {
    e.stopPropagation();
    setConfirmStudent(student);
    setStudentCredits(null);
    setSelectedCreditId(null);
    setLoadingCredits(true);
    try {
      const credits = await getStudentAvailableCredits(student.id, branch);
      setStudentCredits(credits);
      // Auto-select first credit if available
      if (credits.credits.length > 0) {
        setSelectedCreditId(credits.credits[0].id);
      }
    } catch {
      // No credits or error - continue without
    } finally {
      setLoadingCredits(false);
    }
  };

  const handleConfirmPaid = async () => {
    if (!confirmStudent) return;
    const student = confirmStudent;
    const creditId = selectedCreditId;
    setMarkingPaid(student.id);
    setConfirmStudent(null);

    let writeError: unknown = null;
    try {
      if (creditId) {
        await markPaidWithCredit(student.id, branch, month, creditId, selectedYear);
      } else {
        await markPaid(student.id, branch, month, selectedYear);
      }
    } catch (err) {
      // The payment row can be persisted before receipt generation fails.
      // Verify the ledger instead of relying only on the write response.
      writeError = err;
    }

    try {
      const refreshed = await refreshStudentsFromBackend();
      if (!refreshed) return;
      const verifiedStudent = refreshed.find((row) => row.id === student.id);
      if (!verifiedStudent || !isPaidStudentPayment(verifiedStudent)) {
        throw new Error(
          writeError instanceof Error
            ? writeError.message
            : `${student.name}'s payment was not verified as paid. Please try again.`,
        );
      }

      const receiptId = verifiedStudent.receiptId?.trim() || null;
      const paidStudent = { ...verifiedStudent, receiptId };
      setStudents((prev) =>
        prev.map((row) => (row.id === student.id ? paidStudent : row)),
      );

      toast(
        writeError
          ? `${student.name} payment verified as paid. Receipt generation may have failed.`
          : `${student.name} marked as paid`,
        "success",
      );

      // Auto-show receipt only when a real receipt exists on the verified row.
      if (!paidStudent.isExamInstallment && receiptId) {
        setReceiptStudent(paidStudent);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to verify payment", "error");
    } finally {
      setMarkingPaid(null);
      setSelectedCreditId(null);
      setStudentCredits(null);
    }
  };

  const openStudentProfile = (student: Student) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", String(month));
    params.set("year", String(selectedYear));
    router.push(`/students/${branch}/${encodeURIComponent(student.id)}?${params.toString()}`);
  };

  const dismissStatusMenu = useCallback(() => {
    const trigger = rowActionTriggerRef.current;
    rowActionTriggerRef.current = null;
    setShowStatusMenu(false);
    trigger?.focus();
  }, [setShowStatusMenu]);

  useEffect(() => {
    if (!showStatusMenu) return;

    const focusTimer = window.setTimeout(() => {
      statusMenuRef.current?.querySelector<HTMLElement>("button, a")?.focus();
    }, 0);

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      dismissStatusMenu();
    };

    document.addEventListener("keydown", handleEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [dismissStatusMenu, showStatusMenu]);

  // Long-press handlers
  const handleLongPressEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setTimeout(() => {
      isLongPressActive.current = false;
    }, 100);
  };

  const openStatusMenu = (student: Student, trigger: HTMLElement | null = null) => {
    handleLongPressEnd();
    rowActionTriggerRef.current = trigger;
    setLongPressStudent(student);
    setShowStatusMenu(true);
  };

  const handleLongPressStart = (student: Student) => {
    isLongPressActive.current = false;
    longPressTimerRef.current = setTimeout(() => {
      isLongPressActive.current = true;
      openStatusMenu(student);
    }, 600); // 600ms is standard for long press
  };

  const handleBreakClick = () => {
    setShowStatusMenu(false);
    setConfirmBreakStudent(longPressStudent);
  };

  const handleDiscontinuedClick = () => {
    setShowStatusMenu(false);
    setConfirmDiscontinuedStudent(longPressStudent);
  };

  const handleResumeClick = () => {
    setShowStatusMenu(false);
    setConfirmResumeStudent(longPressStudent);
  };

  const handleConfirmBreak = async () => {
    if (!confirmBreakStudent) return;
    const student = confirmBreakStudent;
    setMarkingStatus(student.id);
    setConfirmBreakStudent(null);
    try {
      await markBreak(student.id, branch, month, selectedYear);
      const refreshed = await refreshStudentsFromBackend();
      if (!refreshed) return;
      const verified = refreshed.find((row) => row.id === student.id);
      if (!verified || normalizeStudentStatus(verified.monthStatus) !== "break") {
        throw new Error("Break status was not verified. Please try again.");
      }
      toast(`${student.name} marked as break`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to mark as break", "error");
    } finally {
      setMarkingStatus(null);
    }
  };

  const handleConfirmDiscontinued = async () => {
    if (!confirmDiscontinuedStudent) return;
    const student = confirmDiscontinuedStudent;
    setMarkingStatus(student.id);
    setConfirmDiscontinuedStudent(null);
    try {
      await markDiscontinued(student.id, branch, month, selectedYear);
      const refreshed = await refreshStudentsFromBackend();
      if (!refreshed) return;
      const verified = refreshed.find((row) => row.id === student.id);
      if (!verified || normalizeStudentStatus(verified.monthStatus) !== "discontinued") {
        throw new Error("Discontinued status was not verified. Please try again.");
      }
      toast(`${student.name} marked as discontinued`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to mark as discontinued", "error");
    } finally {
      setMarkingStatus(null);
    }
  };

  const handleConfirmResume = async () => {
    if (!confirmResumeStudent) return;
    setMarkingStatus(confirmResumeStudent.id);
    setConfirmResumeStudent(null);
    try {
      await resumeStudent(
        confirmResumeStudent.id,
        branch,
        month,
        selectedYear,
        getResumeBaseMonthlyFee(confirmResumeStudent),
      );
      toast(`${confirmResumeStudent.name} resumed`, "success");
      await loadStudents(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to resume student", "error");
    } finally {
      setMarkingStatus(null);
    }
  };

  const handleMarkNonRecurringPaid = async () => {
    if (!confirmFeePayment) return;
    const { student, type } = confirmFeePayment;
    setMarkingStatus(student.id);
    setConfirmFeePayment(null);

    let writeError: unknown = null;
    try {
      await markNonRecurringFeePaid(student.id, branch, type, month, selectedYear);
    } catch (err) {
      writeError = err;
    }

    try {
      const refreshed = await refreshStudentsFromBackend();
      if (!refreshed) return;
      const verified = refreshed.find((row) => row.id === student.id);
      const status = type === "Admission" ? verified?.admissionStatus : verified?.dressStatus;
      if (!verified || normalizeFeeStatus(status) !== "paid") {
        throw new Error(
          writeError instanceof Error
            ? writeError.message
            : `${type} fee payment was not verified as paid. Please try again.`,
        );
      }
      const receiptId = (
        type === "Admission" ? verified.admissionReceiptId : verified.dressReceiptId
      )?.trim() || null;
      toast(`${student.name} ${type} fee marked as paid`, "success");
      if (receiptId) {
        setNonRecurringReceipt({
          receiptId,
          studentName: student.name,
          type,
        });
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to mark as paid", "error");
    } finally {
      setMarkingStatus(null);
    }
  };



  const filteredStudents = students.filter((s) => {
    if (isHiddenFromStudentList(s)) return false;

    const matchesSearch =
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.id.toLowerCase().includes(search.toLowerCase());
    const matchesPending =
      !showPendingOnly || (isUncollectedStudent(s) && isFeeActiveStudent(s));
    return matchesSearch && matchesPending;
  });

  // Split active, break, and discontinued students, then sort each group by SKF ID.
  const { activeStudents, breakStudents, discontinuedStudents } = useMemo(() => {
    const active: typeof filteredStudents = [];
    const onBreak: typeof filteredStudents = [];
    const discontinued: typeof filteredStudents = [];
    for (const s of filteredStudents) {
      if (isDiscontinuedStudent(s)) {
        discontinued.push(s);
      } else if (isBreakStudent(s)) {
        onBreak.push(s);
      } else {
        active.push(s);
      }
    }
    const sortById = (a: typeof filteredStudents[0], b: typeof filteredStudents[0]) => {
      const idCompare = a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: "base" });
      if (idCompare !== 0) return idCompare;
      return a.name.localeCompare(b.name);
    };
    active.sort(sortById);
    onBreak.sort(sortById);
    discontinued.sort(sortById);
    return {
      activeStudents: active,
      breakStudents: onBreak,
      discontinuedStudents: discontinued,
    };
  }, [filteredStudents]);
  const visibleStudentsCount =
    activeStudents.length + breakStudents.length + discontinuedStudents.length;

  const branchName =
    branch === "MPSC" ? "MP SPORTS CLUB" : branch?.toUpperCase();
  const adminStudentsUrl = useMemo(() => {
    const configuredBase = process.env.NEXT_PUBLIC_SKF_KARATE_URL?.trim();
    const base =
      !configuredBase ||
      (process.env.NODE_ENV === "production" && isLocalPublicUrl(configuredBase))
        ? "https://www.skfkarate.org"
        : configuredBase;
    if (!base) return "";
    try {
      return new URL("/admin/students/new", base).toString();
    } catch {
      return "";
    }
  }, []);

  const handleRowKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
    student: Student,
  ) => {
    if (event.target !== event.currentTarget) return;

    if (shouldOpenStudentActions(event)) {
      event.preventDefault();
      openStatusMenu(student, event.currentTarget);
      return;
    }

    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openStudentProfile(student);
  };

  const renderStudentCard = (student: Student, index: number) => {
    const isBreak = isBreakStudent(student);
    const isDiscontinued = isDiscontinuedStudent(student);
    const isInactive = isBreak || isDiscontinued;
    const paidThisPeriod = isPaidStudentPayment(student);
    const hasReceiptId = Boolean(student.receiptId?.trim());
    const rowStatus = getStudentRowStatus(student);
    const photoUrl = normalizeProfilePhotoUrl(student.photoUrl);
    const statusStyle = isDiscontinued
      ? {
        background: "var(--color-glass-hover)",
        borderColor: "var(--color-hairline)",
      }
      : {};

    return (
      <div
        key={student.id}
        role="button"
        tabIndex={0}
        aria-label={`Open profile for ${student.name}. ${rowStatus.statusLabel}`}
        aria-haspopup="dialog"
        aria-expanded={showStatusMenu && longPressStudent?.id === student.id}
        onClick={() => {
          if (isLongPressActive.current) return;
          openStudentProfile(student);
        }}
        onKeyDown={(event) => handleRowKeyDown(event, student)}
        onMouseDown={() => handleLongPressStart(student)}
        onMouseUp={handleLongPressEnd}
        onMouseLeave={handleLongPressEnd}
        onTouchStart={() => handleLongPressStart(student)}
        onTouchEnd={handleLongPressEnd}
        onTouchMove={handleLongPressEnd}
        onContextMenu={(event) => {
          event.preventDefault();
          openStatusMenu(student, event.currentTarget);
        }}
        title="Hold, right-click, or press Shift+F10 for actions"
        className="card-panel p-[16px] animate-slide-up hover:border-[color:var(--color-hairline)] group cursor-pointer select-none"
        style={{ ...statusStyle, animationDelay: `${Math.min(index * 30, 300)}ms`, animationFillMode: "both", WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
      >
        <div className="flex items-start justify-between gap-[12px]">
          <div className="flex min-w-[0px] flex-1 items-start gap-[12px]">
            <StudentAvatar name={student.name} photoUrl={photoUrl} className="h-[44px] w-[44px]" />
            <div className="min-w-[0px] flex-1">
            <div className="flex items-center gap-[8px] mb-[4px]">
              <h3 className={`font-sans text-base tracking-wide transition-colors truncate ${
                isBreak
                  ? "text-[color:var(--color-text)] group-hover:text-[color:var(--color-text)]"
                  : "text-[color:var(--color-text)] group-hover:text-[color:var(--color-text-dim)]"
              }`}>
                {student.name}
              </h3>
            </div>

            <div className="flex items-center gap-[8px] text-[color:var(--color-text-dim)] text-xs">
              <span className="font-mono opacity-70">{student.id}</span>
              <span className="flex items-center gap-[4px]">
                <IndianRupee className="w-[12px] h-[12px]" /> {student.fee}
                {student.isExamInstallment && (
                  <span className="ml-[4px] text-xs text-[color:var(--color-text-dim)] uppercase tracking-widest border border-[color:var(--color-due-border)] bg-[color:var(--color-well)] px-[6px] py-[2px] rounded">Exam Installment</span>
                )}
              </span>
            </div>

            {(student.creditApplied || 0) > 0 && (
              <div className="mt-[8px] inline-flex items-center gap-[6px] text-xs bg-[color:var(--color-well)] text-[color:var(--color-text)] px-[8px] py-[4px] rounded-md border border-[color:var(--color-accent-border)]">
                <Gift className="w-[12px] h-[12px]" />
                <span>Credit Applied: {formatINR(student.creditApplied)}</span>
              </div>
            )}

            {/* Pending Admission/Dress/Event Badges */}
            {(student.admissionStatus === "Pending" || student.dressStatus === "Pending" || (student.eventDues || []).some((due) => !isPaidEventDue(due) && normalizeFeeStatus(due.status) !== "waived")) && (
              <div className="mt-[8px] flex gap-[8px] flex-wrap">
                {student.admissionStatus === "Pending" && (
                  <div className="inline-flex items-center gap-[6px] text-xs bg-[color:var(--color-well)] text-[color:var(--color-text)] px-[8px] py-[4px] rounded-md border border-[color:var(--color-accent-border)]">
                    <Ticket className="w-[12px] h-[12px]" />
                    <span>Adm Due</span>
                  </div>
                )}
                {student.dressStatus === "Pending" && (
                  <div className="inline-flex items-center gap-[6px] text-xs bg-[color:var(--color-well)] text-[color:var(--color-text)] px-[8px] py-[4px] rounded-md border border-[color:var(--color-accent-border)]">
                    <Shirt className="w-[12px] h-[12px]" />
                    <span>Dress Due</span>
                  </div>
                )}
                {(student.eventDues || [])
                  .filter((due) => !isPaidEventDue(due) && normalizeFeeStatus(due.status) !== "waived")
                  .slice(0, 2)
                  .map((due) => (
                    <div key={due.id || due.label} className="inline-flex items-center gap-[6px] text-xs bg-[color:var(--color-well)] text-[color:var(--color-text)] px-[8px] py-[4px] rounded-md border border-[color:var(--color-due-border)]">
                      <Ticket className="w-[12px] h-[12px]" />
                      <span>{due.label || "Event Due"} {formatINR(due.amount)}</span>
                    </div>
                  ))}
              </div>
            )}
            </div>
          </div>
          {/* Payment actions */}
          <div className="flex-shrink-0 flex items-center gap-[8px]">
            {(student.eventDues || []).filter((due) => !isPaidEventDue(due) && normalizeFeeStatus(due.status) !== 'waived' && (!due.month || due.month === selectedMonthName)).map((due) => (
              <button
                key={due.id}
                onClick={(e) => handleBeltExamClick(e, student, due)}
                disabled={markingPaid === student.id || markingStatus === student.id}
                className="w-[44px] h-[44px] rounded-full flex items-center justify-center transition-all shadow-md border border-[color:var(--color-accent-border)] bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-well)] shadow-[0_18px_45px_rgba(0,0,0,0.28)]"
                title={normalizeFeeStatus(due.status) === 'pending_verification' ? `Verify ${due.label || 'Payment'}` : `Approve ${due.label || 'Payment'}`}
                aria-label={normalizeFeeStatus(due.status) === 'pending_verification' ? `Verify ${due.label || 'payment'} for ${student.name}` : `Approve ${due.label || 'payment'} for ${student.name}`}
              >
                {markingPaid === student.id ? (
                  <div className="spinner !w-[16px] !h-[16px]" />
                ) : normalizeFeeStatus(due.status) === 'pending_verification' ? (
                  <Clock className="w-[16px] h-[16px]" />
                ) : due.feeType === 'belt_exam' ? (
                  <Award className="w-[16px] h-[16px]" />
                ) : (
                  <Ticket className="w-[16px] h-[16px]" />
                )}
              </button>
            ))}
            <div className="flex w-[56px] flex-col items-center gap-[4px]">
              <FeeRowStatus status={rowStatus} />
              {paidThisPeriod ? (
                student.isExamInstallment ? (
                  <div
                    className="status-orb status-orb--paid cursor-default"
                    title="Installment paid — no receipt"
                    aria-label={`Fee paid by installment for ${student.name}; no receipt.`}
                  >
                    <CheckCircle2 aria-hidden="true" />
                  </div>
                ) : hasReceiptId ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setReceiptStudent(student);
                    }}
                    className="status-orb status-orb--paid status-orb--interactive select-none"
                    title="View receipt"
                    aria-label={`Fee paid for ${student.name}. View receipt.`}
                  >
                    <CheckCircle2 aria-hidden="true" />
                  </button>
                ) : (
                  <div
                    className="status-orb status-orb--paid cursor-default"
                    title="Paid — receipt unavailable"
                    aria-label={`Fee paid for ${student.name}; receipt unavailable.`}
                  >
                    <CheckCircle2 aria-hidden="true" />
                  </div>
                )
              ) : normalizeFeeStatus(student.monthStatus) === "pending verification" ? (
                <Link
                  href={`/pending-fees?year=${selectedYear}&month=${month}&branch=${encodeURIComponent(branch)}`}
                  className="status-orb status-orb--pending status-orb--interactive"
                  title="Payment proof waiting in notifications"
                  aria-label={`Payment proof waiting for ${student.name}. Review pending fees.`}
                >
                  <Clock className="animate-pulse" aria-hidden="true" />
                </Link>
              ) : isInactive ? (
                <div
                  className="status-orb status-orb--muted cursor-default"
                  title={isBreak ? "On break" : "Discontinued"}
                  aria-label={`${student.name} is ${isBreak ? "on break" : "discontinued"}.`}
                >
                  <AlertCircle aria-hidden="true" />
                </div>
              ) : (
                <button
                  onClick={(e) => handleMarkPaidClick(e, student)}
                  disabled={
                    markingPaid === student.id ||
                    markingStatus === student.id
                  }
                  className="coin-action select-none disabled:cursor-wait disabled:opacity-60"
                  title="Mark paid"
                  aria-label={`Fee due. Mark ${student.name}'s ${MONTHS[month]} ${selectedYear} fee as paid`}
                >
                  {markingPaid === student.id || markingStatus === student.id ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <IndianRupee aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Generate and download PDF receipt logic moved to MonthlyFeeReceipt.tsx
  if (checking || !user) {
    return (
      <PageShell
        hud={{
          title: branchName,
          monthLabel: `${MONTHS[month]} ${selectedYear}`,
          backHref: "/dashboard",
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

  return (
    <PageShell
      hud={{
        title: branchName,
        monthLabel: `${MONTHS[month]} ${selectedYear}`,
        backHref: "/dashboard",
        actions: <GlobalSearch />,
        bell: <NotificationBell />,
        account: <AccountMenu />,
      }}
    >
      <div className="mb-[20px] flex flex-col gap-[16px] lg:flex-row lg:items-end lg:justify-between md:mb-[24px]">
        <div className="min-w-[0px] flex-1">
          <div className="flex items-center gap-[10px]">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[color:var(--color-text-faint)]">
              Season ledger
            </p>
            <span className="h-px flex-1 bg-[color:var(--color-hairline)]" />
            <p className="font-mono text-[11px] tabular-nums text-[color:var(--color-text-dim)]">
              {stats.paidCount}/{stats.totalStudents} paid
            </p>
          </div>
          <div className="mt-[10px] flex items-center gap-[10px]">
            <div
              className="flex flex-1 gap-[3px]"
              role="progressbar"
              aria-label={`${stats.paidCount} of ${stats.totalStudents} students paid this month`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={stats.collectionRate}
            >
              {Array.from({ length: 12 }).map((_, index) => {
                const filled = index < Math.round((stats.collectionRate / 100) * 12);
                const partial = !filled && index === 0 && stats.collectionRate > 0;
                return (
                  <span
                    key={index}
                    className="meter-seg"
                    data-filled={filled ? "true" : partial ? "partial" : "false"}
                  />
                );
              })}
            </div>
            <span className="money w-[38px] text-right text-xs text-[color:var(--color-text)]">
              {stats.collectionRate}%
            </span>
          </div>
        </div>
        <PeriodScroller
          month={month}
          year={selectedYear}
          onChange={(nextMonth, nextYear) => {
            const params = new URLSearchParams(searchParams.toString());
            params.set("month", String(nextMonth));
            params.set("year", String(nextYear));
            router.push(`/students/${branch}?${params.toString()}`);
          }}
          className="w-full lg:w-[360px]"
        />
      </div>
        {/* Stats Dashboard */}
        {!loading && !error && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-[12px] mb-[24px] animate-fade-in">
            {/* Expected */}
            <div className="card-panel p-[16px] relative overflow-hidden group">
              <div className="absolute top-[0px] right-[0px] p-[8px] opacity-5 group-hover:opacity-10 transition-opacity">
                <Target className="w-[48px] h-[48px] text-[color:var(--color-text-dim)]" />
              </div>
              <p className="text-[color:var(--color-text-dim)] text-xs uppercase tracking-widest mb-[8px] flex items-center gap-[6px] font-semibold">
                <Target className="w-[12px] h-[12px] text-[color:var(--color-text-dim)]" /> Expected
              </p>
              <p className="money text-xl sm:text-2xl text-[color:var(--color-text)] tracking-tight">
                <span className="text-[color:var(--color-text-dim)] mr-[4px]">₹</span>{formatIndianNumber(stats.expectedAmount)}
              </p>
            </div>

            {/* Collected */}
            <div className="card-panel p-[16px] relative overflow-hidden group border-[color:var(--color-paid-border)] bg-[color:var(--color-well)]">
              <div className="absolute top-[0px] right-[0px] p-[8px] opacity-5 group-hover:opacity-10 transition-opacity">
                <CheckCircle2 className="w-[48px] h-[48px] text-[color:var(--color-text-dim)]" />
              </div>
              <p className="text-[color:var(--color-text-dim)] text-xs uppercase tracking-widest mb-[8px] flex items-center gap-[6px] font-semibold">
                <CheckCircle2 className="w-[12px] h-[12px]" /> Collected
              </p>
              <p className="money text-xl sm:text-2xl text-[color:var(--color-text-dim)] tracking-tight">
                <span className="text-[color:var(--color-text-dim)] mr-[4px]">₹</span>{formatIndianNumber(stats.collectedAmount)}
              </p>
            </div>

            {/* Pending */}
            <div className="card-panel p-[16px] relative overflow-hidden group border-[color:var(--color-due-border)] bg-[color:var(--color-well)]">
              <div className="absolute top-[0px] right-[0px] p-[8px] opacity-5 group-hover:opacity-10 transition-opacity">
                <Clock className="w-[48px] h-[48px] text-[color:var(--color-text-dim)]" />
              </div>
              <p className="text-[color:var(--color-text-dim)] text-xs uppercase tracking-widest mb-[8px] flex items-center gap-[6px] font-semibold">
                <Clock className="w-[12px] h-[12px]" /> Pending
              </p>
              <p className="money text-xl sm:text-2xl text-[color:var(--color-text-dim)] tracking-tight">
                <span className="text-[color:var(--color-text-dim)] mr-[4px]">₹</span>{formatIndianNumber(stats.pendingAmount)}
              </p>
            </div>

            {/* Rate */}
            <div className="card-panel p-[16px] relative overflow-hidden group">
              <div className="absolute top-[0px] right-[0px] p-[8px] opacity-5 group-hover:opacity-10 transition-opacity">
                <TrendingDown className="w-[48px] h-[48px] text-[color:var(--color-text-dim)]" />
              </div>
              <p className="text-[color:var(--color-text-dim)] text-xs uppercase tracking-widest mb-[8px] flex items-center gap-[6px] font-semibold">
                <TrendingDown className="w-[12px] h-[12px] text-[color:var(--color-text-dim)]" /> Rate
              </p>
              <p
                className={`money text-xl sm:text-2xl tracking-tight ${
                  stats.collectionRate >= 80
                    ? "text-[color:var(--color-text)]"
                    : stats.collectionRate >= 50
                    ? "text-[color:var(--color-text-dim)]"
                    : "text-[color:var(--color-text-dim)]"
                }`}
              >
                {stats.collectionRate}<span className="text-[color:var(--color-text-faint)] text-base ml-[2px]">%</span>
              </p>
            </div>
          </div>
        )}

        {!loading && !error && stats.onBreakCount > 0 && (
          <div className="mb-[24px] mt-[-12px] flex flex-wrap gap-[8px] text-xs uppercase tracking-wider text-[color:var(--color-text-dim)] animate-fade-in">
            <span className="rounded-full border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[4px] text-[color:var(--color-text-dim)]">
              {stats.onBreakCount} break excluded
            </span>
          </div>
        )}

        {/* Search & Actions */}
        <div className="mb-[24px] space-y-[12px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-[14px] top-[50%] h-[16px] w-[16px] -translate-y-1/2 text-[color:var(--color-text-faint)]" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student by name or SKF ID…"
              aria-label="Search students in this branch"
              className="min-h-[46px] w-full rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] py-[12px] pl-[42px] pr-[52px] text-sm text-[color:var(--color-text)] transition-colors placeholder:text-[color:var(--color-text-dim)] focus:border-[color:var(--color-hairline-strong)]"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear student search"
                className="tap-target absolute right-[4px] top-[50%] grid h-[44px] w-[44px] -translate-y-1/2 place-items-center rounded-full text-[color:var(--color-text-dim)] transition-colors hover:bg-[color:var(--color-glass-hover)] hover:text-[color:var(--color-text)]"
              >
                <X className="h-[14px] w-[14px]" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-col sm:flex-row gap-[8px]">
            <button
              onClick={() => setShowPendingOnly(!showPendingOnly)}
              className={`flex-1 px-[16px] min-h-[44px] text-sm rounded-[var(--radius-row)] border transition-all duration-200 font-medium tracking-wide flex items-center justify-center gap-[8px] ${showPendingOnly
                ? "bg-[color:var(--color-well)] border-[color:var(--color-accent-border)] text-[color:var(--color-text-dim)]"
                : "bg-[color:var(--color-well)] border-[color:var(--color-hairline)] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-glass-hover)]"
                }`}
            >
              <Filter className="w-[12px] h-[12px]" />
              {showPendingOnly ? "Pending View" : "All Students"}
            </button>
            {adminStudentsUrl ? (
              <a
                href={adminStudentsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 px-[16px] min-h-[44px] text-sm rounded-[var(--radius-row)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-accent-strong)] hover:text-[color:var(--color-accent-ink)] transition-all duration-200 font-medium tracking-wide flex items-center justify-center gap-[8px]"
              >
                <ExternalLink className="w-[12px] h-[12px]" />
                <span>Add in Admin</span>
              </a>
            ) : (
              <button
                disabled
                className="flex-1 px-[16px] min-h-[44px] text-sm rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] font-medium tracking-wide flex items-center justify-center gap-[8px] cursor-not-allowed"
                title="Student creation is managed in SKF-Karate admin."
              >
                <ExternalLink className="w-[12px] h-[12px]" />
                <span>Add in Admin</span>
              </button>
            )}
          </div>
          <p className="text-center font-mono text-xs uppercase tracking-[0.16em] text-[color:var(--color-text-dim)]">
            <span className="sm:hidden">Hold a card or press Shift+F10 for actions</span>
            <span className="hidden sm:inline">Hold, right-click, or press Shift+F10 for actions</span>
          </p>
        </div>

        {/* Loading */}
        {loading && (
          <div className="py-[32px]">
            <SkeletonTable rows={8} cols={4} />
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="text-center py-[64px]">
            <p className="text-[color:var(--color-text-dim)] mb-[16px] text-sm">{error}</p>
            <button
              onClick={() => loadStudents(true)}
              className="btn-primary text-sm"
            >
              Retry
            </button>
          </div>
        )}

        {/* Student List */}
        {!loading && !error && (
          <div className="space-y-[8px]">
            {visibleStudentsCount === 0 ? (
              <EmptyState
                icon={SearchX}
                title="No students found"
                description={search.trim() ? `No results matching "${search}"` : "No students match the current filters"}
              />
            ) : (
              <>
                {activeStudents.map((student, index) => renderStudentCard(student, index))}
                {breakStudents.length > 0 && (
                  <div className={activeStudents.length > 0 ? "pt-[16px] space-y-[8px]" : "space-y-[8px]"}>
                    {breakStudents.map((student, index) =>
                      renderStudentCard(student, activeStudents.length + index),
                    )}
                  </div>
                )}

                {/* Discontinued Students Collapsible */}
                {discontinuedStudents.length > 0 && (
                  <div className="mt-[16px]">
                    <button
                      onClick={() => setShowDiscontinued((v) => !v)}
                      className="w-full flex items-center justify-between px-[16px] py-[12px] rounded-xl border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] hover:bg-[color:var(--color-well)] transition-colors text-sm"
                    >
                      <span className="flex items-center gap-[8px] text-[color:var(--color-text-dim)] font-medium">
                        <AlertCircle className="w-[16px] h-[16px]" />
                        Discontinued ({discontinuedStudents.length})
                      </span>
                      <ChevronDown className={`w-[16px] h-[16px] text-[color:var(--color-text-dim)] transition-transform duration-200 ${showDiscontinued ? "rotate-180" : ""}`} />
                    </button>
                    {showDiscontinued && (
                      <div className="space-y-[8px] mt-[8px]">
                        {discontinuedStudents.map((student, index) =>
                          renderStudentCard(student, activeStudents.length + breakStudents.length + index),
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

      {/* Confirm Payment Modal (Keep existing logic, just check styles if needed) */}
      {confirmStudent && (
        <div className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]">
          <div className="card-panel max-w-sm w-full p-[24px]">
            <div className="p-[24px]">
              <h2 className="font-sans text-xl tracking-wider mb-[16px] text-center">
                CONFIRM PAYMENT
              </h2>
              <div className="surface-glass p-[16px] mb-[16px]">
                <p className="text-[color:var(--color-text-dim)] text-xs mb-[4px]">Student</p>
                <p className="font-sans text-lg">
                  {confirmStudent.name}
                </p>
                <p className="text-[color:var(--color-text-dim)] text-xs font-mono">
                  {confirmStudent.id}
                </p>
                <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[color:var(--color-text-dim)] text-xs mb-[4px]">{confirmStudent.isExamInstallment ? "Black Belt Exam Installment" : "Original Fee"}</p>
                  <p className="text-xl font-bold text-[color:var(--color-text)]">
                    {formatINR(confirmStudent.fee)}
                  </p>
                </div>

                {/* Referral Credit Section */}
                {loadingCredits ? (
                  <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                    <p className="text-[color:var(--color-text-dim)] text-sm">
                      Checking for credits...
                    </p>
                  </div>
                ) : studentCredits && studentCredits.credits.length > 0 ? (
                  <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                    <label
                      htmlFor="apply-referral-credit"
                      className="mb-[8px] flex items-center gap-[8px] text-sm text-[color:var(--color-text-dim)]"
                    >
                      <Gift className="w-[12px] h-[12px]" /> Apply referral credit
                    </label>
                    <select
                      id="apply-referral-credit"
                      value={selectedCreditId || ""}
                      onChange={(event) =>
                        setSelectedCreditId(event.target.value || null)
                      }
                      className="input-minimal min-h-[44px] text-sm"
                    >
                      <option value="">Don&apos;t apply a credit</option>
                      {studentCredits.credits.map((credit) => (
                        <option key={credit.id} value={credit.id}>
                          {formatINR(credit.amount)} · {credit.reason || "Referral credit"}
                        </option>
                      ))}
                    </select>
                    {appliedCredit && (
                      <p className="mt-[8px] text-xs text-[color:var(--color-text-dim)]">
                        {formatINR(-appliedCreditAmount)} will be applied from this credit.
                      </p>
                    )}
                  </div>
                ) : null}

                <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[var(--text-muted)] text-xs mb-[4px]">Amount to Collect</p>
                  <p className="text-2xl font-bold text-[color:var(--color-text-dim)]">
                    {formatINR(
                      appliedCredit
                        ? Math.max(0, confirmStudent.fee - appliedCreditAmount)
                        : confirmStudent.fee,
                    )}
                  </p>
                </div>
                <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[var(--text-muted)] text-xs mb-[4px]">Month</p>
                  <p className="text-[color:var(--color-text)]">{MONTHS[month]} {selectedYear}</p>
                </div>
              </div>
              <p className="text-[var(--text-secondary)] text-center text-sm mb-[16px]">
                {appliedCredit
                  ? `Collect ${formatINR(Math.max(0, confirmStudent.fee - appliedCreditAmount))} (${formatINR(appliedCreditAmount)} credit applied)`
                  : `Collect ${formatINR(confirmStudent.fee)}?`}
              </p>
              <div className="flex gap-[12px]">
                <button
                  onClick={() => {
                    setConfirmStudent(null);
                    setSelectedCreditId(null);
                    setStudentCredits(null);
                  }}
                  className="btn-ghost flex-1 font-sans tracking-wider text-sm"
                >
                  CANCEL
                </button>
                <button
                  onClick={handleConfirmPaid}
                  className="flex-1 py-[12px] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)] rounded-lg font-sans tracking-wider text-sm hover:bg-[color:var(--color-accent-strong)] transition-colors"
                >
                  ✓ CONFIRM
                </button>
              </div>
            </div>
          </div>
        </div>
      )}



      {/* Belt Exam Approval Modal */}
      {confirmBeltExam && (
        <div className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]">
          <div className="card-panel max-w-sm w-full p-[24px]">
            <div className="p-[24px]">
              <h2 className="font-sans text-xl tracking-wider mb-[16px] text-center">
                {normalizeFeeStatus(confirmBeltExam.due.status) === 'pending_verification' ? 'VERIFY PAYMENT' : 'APPROVE PAYMENT'}
              </h2>
              <div className="surface-glass p-[16px] mb-[16px] space-y-[12px]">
                <div>
                  <p className="text-[color:var(--color-text-dim)] text-xs mb-[4px]">Student</p>
                  <p className="font-sans text-lg">{confirmBeltExam.student.name}</p>
                  <p className="text-[color:var(--color-text-dim)] text-xs font-mono">{confirmBeltExam.student.id}</p>
                </div>
                <div className="pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[color:var(--color-text-dim)] text-xs mb-[4px]">{confirmBeltExam.due.feeType === 'belt_exam' ? 'Belt Examination' : 'Fee'}</p>
                  <p className="text-[color:var(--color-text)] font-medium">{confirmBeltExam.due.label}</p>
                </div>
                <div className="pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[color:var(--color-text-dim)] text-xs mb-[4px]">Amount</p>
                  <p className="text-xl font-bold text-[color:var(--color-text-dim)]">{formatINR(confirmBeltExam.due.amount)}</p>
                </div>
                <div className="pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[color:var(--color-text-dim)] text-xs mb-[4px]">Status</p>
                  <p className="text-[color:var(--color-text)]">
                    {normalizeFeeStatus(confirmBeltExam.due.status) === 'pending_verification' ? 'Pending Verification (student submitted proof)' : 'Due - Awaiting Payment'}
                  </p>
                </div>
                {confirmBeltExam.due.dueDate && (
                  <div className="pt-[12px] border-t border-[var(--border)]">
                    <p className="text-[color:var(--color-text-dim)] text-xs mb-[4px]">Due Date</p>
                    <p className="text-[color:var(--color-text)]">{confirmBeltExam.due.dueDate}</p>
                  </div>
                )}
              </div>
              <div className="flex gap-[12px]">
                <button
                  onClick={() => setConfirmBeltExam(null)}
                  className="btn-ghost flex-1 font-sans tracking-wider text-sm"
                  disabled={markingPaid === confirmBeltExam.student.id}
                >
                  CANCEL
                </button>
                <button
                  onClick={handleApproveBeltExam}
                  disabled={markingPaid === confirmBeltExam.student.id}
                  className="flex-1 py-[12px] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)] rounded-lg font-sans tracking-wider text-sm hover:bg-[color:var(--color-accent-strong)] transition-colors flex items-center justify-center gap-[8px]"
                >
                  {markingPaid === confirmBeltExam.student.id ? (
                    <><div className="spinner !w-[16px] !h-[16px]" /> Approving...</>
                  ) : (
                    <>{confirmBeltExam.due.feeType === 'belt_exam' ? <Award className="w-[16px] h-[16px]" /> : <Ticket className="w-[16px] h-[16px]" />} APPROVE PAYMENT</>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Student Detail Modal */}
      {detailStudent && (
        <div className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]" onClick={() => setDetailStudent(null)}>
          <div className="card-panel max-w-sm w-full p-[24px]" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start mb-[24px]">
              <div className="flex min-w-[0px] items-center gap-[12px]">
                <StudentAvatar
                  name={detailStudent.name}
                  photoUrl={normalizeProfilePhotoUrl(detailStudent.photoUrl)}
                  className="h-[48px] w-[48px]"
                />
                <div className="min-w-[0px]">
                  <h2 className="truncate font-sans text-xl tracking-wider text-[color:var(--color-text)]">
                    {detailStudent.name}
                  </h2>
                  <p className="text-[var(--text-muted)] text-sm font-mono mt-[4px]">
                    {detailStudent.id}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDetailStudent(null)}
                className="p-[8px] hover:bg-[color:var(--color-well)] rounded-full transition-colors"
              >
                <X className="w-[20px] h-[20px] text-[var(--text-muted)]" />
              </button>
            </div>

            <div className="space-y-[16px]">
              {/* Contact Actions */}
              <div className="flex gap-[12px] mb-[24px]">
                <a
                  href={`tel:${String(detailStudent.phone || '')}`}
                  className="flex-1 py-[12px] bg-[color:var(--color-well)] border border-[color:var(--color-hairline-strong)] text-[color:var(--color-text-dim)] rounded-lg flex items-center justify-center gap-[8px] hover:bg-[color:var(--color-well)] transition-colors"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Phone className="w-[16px] h-[16px]" /> Call
                </a>
                <a
                  href={`https://wa.me/${String(detailStudent.whatsapp || detailStudent.phone || '').replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-[12px] bg-[color:var(--color-well)] border border-[color:var(--color-hairline)] text-[color:var(--color-text)] rounded-lg flex items-center justify-center gap-[8px] hover:bg-[color:var(--color-well)] transition-colors"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MessageCircle className="w-[16px] h-[16px]" /> WhatsApp
                </a>
              </div>

              <Link
                href={`/student-workspace/${encodeURIComponent(detailStudent.id)}`}
                className="tap-target mb-[16px] flex items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] text-sm font-semibold text-[color:var(--accent-text)]"
                onClick={(e) => e.stopPropagation()}
              >
                <UserRound className="w-[16px] h-[16px]" /> Open student workspace
              </Link>

              <div className="surface-glass p-[16px] space-y-[12px]">
                <div className="flex justify-between border-b border-[color:var(--color-hairline)] pb-[8px]">
                  <span className="text-[var(--text-muted)] text-sm">Parent</span>
                  <span className="text-[color:var(--color-text)] text-sm font-medium">{detailStudent.parentName || "-"}</span>
                </div>
                <div className="flex justify-between border-b border-[color:var(--color-hairline)] pb-[8px]">
                  <span className="text-[var(--text-muted)] text-sm">DOB</span>
                  <span className="text-[color:var(--color-text)] text-sm font-medium">{detailStudent.dateOfBirth && detailStudent.dateOfBirth !== '' ? (() => { try { const d = new Date(detailStudent.dateOfBirth); return isNaN(d.getTime()) ? '-' : d.toLocaleDateString(); } catch { return '-'; } })() : "-"}</span>
                </div>
                <div className="flex justify-between border-b border-[color:var(--color-hairline)] pb-[8px]">
                  <span className="text-[var(--text-muted)] text-sm">Join Month</span>
                  <span className="text-[color:var(--color-text)] text-sm font-medium">{MONTHS[detailStudent.joinMonth] ?? '-'}</span>
                </div>
                <div className="flex justify-between border-b border-[color:var(--color-hairline)] pb-[8px]">
                  <span className="text-[var(--text-muted)] text-sm">Training Experience</span>
                  <span className="text-[color:var(--color-text)] text-sm font-medium">{detailStudent.trainingExperience || "0m"}</span>
                </div>
                <div className="flex justify-between border-b border-[color:var(--color-hairline)] pb-[8px]">
                  <span className="text-[var(--text-muted)] text-sm">{detailStudent.isExamInstallment ? "Black Belt Exam Installment" : "Monthly Fee"}</span>
                  <span className="text-[color:var(--color-text)] text-sm font-medium">{formatINR(detailStudent.fee ?? 0)}</span>
                </div>
                {(detailStudent.eventDues || []).length > 0 && (
                  <div className="border-b border-[color:var(--color-hairline)] pb-[8px]">
                    <span className="text-[var(--text-muted)] text-sm">Event Dues</span>
                    <div className="mt-[8px] space-y-[4px]">
                      {(detailStudent.eventDues || []).map((due) => (
                        <div key={due.id || due.label} className="flex justify-between gap-[12px] text-xs">
                          <span className="text-[color:var(--color-text-dim)] truncate">{due.label}</span>
                          <span className="flex items-center gap-[8px] text-[color:var(--color-text-dim)]">
                            <span className="text-xs uppercase tracking-wider text-[color:var(--color-text-faint)]">
                              {isPaidEventDue(due) ? "Paid" : "Pending"}
                            </span>
                            {formatINR(due.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)] text-sm">Status</span>
                  <span className={`text-sm font-medium ${isDiscontinuedStudent(detailStudent)
                    ? "text-[color:var(--color-text-dim)]"
                    : isBreakStudent(detailStudent)
                      ? "text-[color:var(--color-text-dim)]"
                      : normalizeStudentStatus(detailStudent.status) === "active"
                        ? "text-[color:var(--color-text-dim)]"
                        : "text-[color:var(--color-text-dim)]"
                    }`}>
                    {isDiscontinuedStudent(detailStudent)
                      ? "Discontinued"
                      : isBreakStudent(detailStudent)
                        ? "Break"
                        : detailStudent.status}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Long Press Status Menu */}
      {showStatusMenu && longPressStudent && (
        <div
          className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]"
          onClick={dismissStatusMenu}
        >
          <div
            ref={statusMenuRef}
            className="glass-modal !max-w-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-actions-title"
            onClick={(e) => e.stopPropagation()}
          >
            <p
              id="student-actions-title"
              className="text-[var(--text-muted)] text-xs uppercase tracking-wider p-[16px] border-b border-[var(--border)]"
            >
              {longPressStudent.name}
            </p>
            <button
              onClick={() => {
                setShowStatusMenu(false);
                const params = new URLSearchParams(searchParams.toString());
                params.set("month", String(month));
                params.set("year", String(selectedYear));
                router.push(`/students/${branch}/${encodeURIComponent(longPressStudent.id)}?${params.toString()}`);
              }}
              className="w-full text-left px-[16px] py-[16px] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-well)] transition-colors flex items-center gap-[12px] border-t border-[var(--border)]"
            >
              <IndianRupee className="w-[20px] h-[20px]" />
              <div>
                <p className="font-sans tracking-wider text-sm">
                  MANAGE MONTHLY FEE
                </p>
                <p className="text-[var(--text-muted)] text-xs">
                  Edit {MONTHS[month]} {selectedYear} amount
                </p>
              </div>
            </button>

            {!isBreakStudent(longPressStudent) && !isDiscontinuedStudent(longPressStudent) && (
              <button
                onClick={handleBreakClick}
                className="w-full text-left px-[16px] py-[16px] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-well)] transition-colors flex items-center gap-[12px]"
              >
                <span className="text-xl">⏸</span>
                <div>
                  <p className="font-sans tracking-wider text-sm">
                    MARK AS BREAK
                  </p>
                  <p className="text-[var(--text-muted)] text-xs">
                    Student on leave this month
                  </p>
                </div>
              </button>
            )}

            {(isBreakStudent(longPressStudent) || isDiscontinuedStudent(longPressStudent)) && (
              <button
                onClick={handleResumeClick}
                className="w-full text-left px-[16px] py-[16px] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-well)] transition-colors flex items-center gap-[12px] border-t border-[var(--border)]"
              >
                <RotateCcw className="w-[20px] h-[20px]" />
                <div>
                  <p className="font-sans tracking-wider text-sm">
                    RESUME BILLING
                  </p>
                  <p className="text-[var(--text-muted)] text-xs">
                    Rejoin from {MONTHS[month]} {selectedYear}
                  </p>
                </div>
              </button>
            )}

            {longPressStudent.admissionStatus === "Pending" && (
              <button
                onClick={() => {
                  setShowStatusMenu(false);
                  setConfirmFeePayment({ student: longPressStudent, type: "Admission" });
                }}
                className="w-full text-left px-[16px] py-[16px] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-well)] transition-colors flex items-center gap-[12px] border-t border-[var(--border)]"
              >
                <Ticket className="w-[20px] h-[20px]" />
                <div>
                  <p className="font-sans tracking-wider text-sm">
                    MARK ADMISSION PAID
                  </p>
                  <p className="text-[var(--text-muted)] text-xs">
                    Collect {formatINR(longPressStudent.admissionFee || 0)}
                  </p>
                </div>
              </button>
            )}

            {longPressStudent.dressStatus === "Pending" && (
              <button
                onClick={() => {
                  setShowStatusMenu(false);
                  setConfirmFeePayment({ student: longPressStudent, type: "Dress" });
                }}
                className="w-full text-left px-[16px] py-[16px] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-well)] transition-colors flex items-center gap-[12px] border-t border-[var(--border)]"
              >
                <Shirt className="w-[20px] h-[20px]" />
                <div>
                  <p className="font-sans tracking-wider text-sm">
                    MARK DRESS PAID
                  </p>
                  <p className="text-[var(--text-muted)] text-xs">
                    Collect {formatINR(longPressStudent.dressFee || 0)}
                  </p>
                </div>
              </button>
            )}

            {longPressStudent.admissionStatus === "Paid" && longPressStudent.admissionReceiptId && (
              <a
                href={`/api/feetrack/receipts/${encodeURIComponent(longPressStudent.admissionReceiptId)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full text-left px-[16px] py-[16px] text-[color:var(--color-text)] hover:bg-[color:var(--color-well)] transition-colors flex items-center gap-[12px] border-t border-[var(--border)]"
                onClick={() => setShowStatusMenu(false)}
              >
                <Download className="w-[20px] h-[20px]" />
                <div>
                  <p className="font-sans tracking-wider text-sm">
                    ADMISSION RECEIPT
                  </p>
                  <p className="text-[var(--text-muted)] text-xs">
                    {longPressStudent.admissionReceiptId}
                  </p>
                </div>
              </a>
            )}

            {longPressStudent.dressStatus === "Paid" && longPressStudent.dressReceiptId && (
              <a
                href={`/api/feetrack/receipts/${encodeURIComponent(longPressStudent.dressReceiptId)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full text-left px-[16px] py-[16px] text-[color:var(--color-text)] hover:bg-[color:var(--color-well)] transition-colors flex items-center gap-[12px] border-t border-[var(--border)]"
                onClick={() => setShowStatusMenu(false)}
              >
                <Download className="w-[20px] h-[20px]" />
                <div>
                  <p className="font-sans tracking-wider text-sm">
                    DRESS RECEIPT
                  </p>
                  <p className="text-[var(--text-muted)] text-xs">
                    {longPressStudent.dressReceiptId}
                  </p>
                </div>
              </a>
            )}

            {!isDiscontinuedStudent(longPressStudent) && (
              <button
                onClick={handleDiscontinuedClick}
                className="w-full text-left px-[16px] py-[16px] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-well)] transition-colors flex items-center gap-[12px] border-t border-[var(--border)]"
              >
                <span className="text-xl">⛔</span>
                <div>
                  <p className="font-sans tracking-wider text-sm">
                    DISCONTINUED
                  </p>
                  <p className="text-[var(--text-muted)] text-xs">
                    Student left permanently
                  </p>
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Confirm Break Modal */}
      {confirmBreakStudent && (
        <div className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]">
          <div className="card-panel max-w-sm w-full p-[24px]">
            <div className="p-[24px]">
              <h2 className="font-sans text-xl tracking-wider mb-[16px] text-center text-[color:var(--color-text-dim)]">
                MARK AS BREAK
              </h2>
              <div className="surface-glass p-[16px] mb-[24px]">
                <p className="text-[var(--text-muted)] text-xs mb-[4px]">Student</p>
                <p className="font-sans text-lg">
                  {confirmBreakStudent.name}
                </p>
                <p className="text-[var(--text-muted)] text-xs font-mono">
                  {confirmBreakStudent.id}
                </p>
                <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[var(--text-muted)] text-xs mb-[4px]">Month</p>
                  <p className="text-[color:var(--color-text)]">{MONTHS[month]} {selectedYear}</p>
                </div>
              </div>
              <p className="text-[var(--text-secondary)] text-center text-sm mb-[24px]">
                This student will not be counted in pending fees for this month.
              </p>
              <div className="flex gap-[12px]">
                <button
                  onClick={() => setConfirmBreakStudent(null)}
                  className="btn-ghost flex-1 font-sans tracking-wider text-sm"
                >
                  CANCEL
                </button>
                <button
                  onClick={handleConfirmBreak}
                  className="flex-1 py-[12px] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)] rounded-lg font-sans tracking-wider text-sm hover:bg-[color:var(--color-accent-strong)] transition-colors"
                >
                  ⏸ CONFIRM
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Discontinued Modal */}
      {confirmDiscontinuedStudent && (
        <div className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]">
          <div className="card-panel max-w-sm w-full p-[24px]">
            <div className="p-[24px]">
              <h2 className="font-sans text-xl tracking-wider mb-[16px] text-center text-[color:var(--color-text-dim)]">
                MARK AS DISCONTINUED
              </h2>
              <div className="surface-glass p-[16px] mb-[24px]">
                <p className="text-[var(--text-muted)] text-xs mb-[4px]">Student</p>
                <p className="font-sans text-lg">
                  {confirmDiscontinuedStudent.name}
                </p>
                <p className="text-[var(--text-muted)] text-xs font-mono">
                  {confirmDiscontinuedStudent.id}
                </p>
                <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[var(--text-muted)] text-xs mb-[4px]">From Month</p>
                  <p className="text-[color:var(--color-text)]">{MONTHS[month]} {selectedYear}</p>
                </div>
              </div>
              <p className="text-[var(--text-secondary)] text-center text-sm mb-[24px]">
                This student will be marked as discontinued and moved to the
                bottom of the list.
              </p>
              <div className="flex gap-[12px]">
                <button
                  onClick={() => setConfirmDiscontinuedStudent(null)}
                  className="btn-ghost flex-1 font-sans tracking-wider text-sm"
                >
                  CANCEL
                </button>
                <button
                  onClick={handleConfirmDiscontinued}
                  className="flex-1 py-[12px] bg-[color:var(--color-panel-strong)] text-[color:var(--color-text)] rounded-lg font-sans tracking-wider text-sm hover:bg-[color:var(--color-panel-strong)] transition-colors"
                >
                  ⛔ CONFIRM
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Resume Modal */}
      {confirmResumeStudent && (
        <div className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]">
          <div className="card-panel max-w-sm w-full p-[24px]">
            <div className="p-[24px]">
              <h2 className="font-sans text-xl tracking-wider mb-[16px] text-center text-[color:var(--color-text-dim)]">
                RESUME BILLING
              </h2>
              <div className="surface-glass p-[16px] mb-[24px]">
                <p className="text-[var(--text-muted)] text-xs mb-[4px]">Student</p>
                <p className="font-sans text-lg">
                  {confirmResumeStudent.name}
                </p>
                <p className="text-[var(--text-muted)] text-xs font-mono">
                  {confirmResumeStudent.id}
                </p>
                <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[var(--text-muted)] text-xs mb-[4px]">Resume From</p>
                  <p className="text-[color:var(--color-text)]">{MONTHS[month]} {selectedYear}</p>
                </div>
                <div className="mt-[12px] pt-[12px] border-t border-[var(--border)]">
                  <p className="text-[var(--text-muted)] text-xs mb-[4px]">{confirmResumeStudent.isExamInstallment ? "Black Belt Exam Installment (this month)" : "Base Monthly Fee"}</p>
                  <p className="text-[color:var(--color-text)]">
                    {formatINR(
                      confirmResumeStudent.isExamInstallment
                        ? confirmResumeStudent.originalFee ?? confirmResumeStudent.fee ?? 0
                        : getResumeBaseMonthlyFee(confirmResumeStudent) ?? 0,
                    )}
                  </p>
                  {confirmResumeStudent.isExamInstallment && getResumeBaseMonthlyFee(confirmResumeStudent) ? (
                    <p className="text-[var(--text-muted)] text-xs mt-[6px]">
                      Base monthly fee after resume: {formatINR(getResumeBaseMonthlyFee(confirmResumeStudent))}
                    </p>
                  ) : null}
                </div>
              </div>
              <p className="text-[var(--text-secondary)] text-center text-sm mb-[24px]">
                Fee tracking will restart from this month. Earlier break or discontinued months stay excluded. Month-specific fee edits stay on their own month.
              </p>
              <div className="flex gap-[12px]">
                <button
                  onClick={() => setConfirmResumeStudent(null)}
                  className="btn-ghost flex-1 font-sans tracking-wider text-sm"
                >
                  CANCEL
                </button>
                <button
                  onClick={handleConfirmResume}
                  className="flex-1 py-[12px] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)] rounded-lg font-sans tracking-wider text-sm hover:bg-[color:var(--color-accent-strong)] transition-colors"
                >
                  RESUME
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {receiptStudent && (
        <MonthlyFeeReceipt
          student={receiptStudent}
          month={month}
          year={selectedYear}
          branch={branch}
          onClose={() => {
            setReceiptStudent(null);
          }}
        />
      )}
      {/* Confirm Fee Payment Modal */}
      {confirmFeePayment && (
        <div className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]">
          <div className="card-panel max-w-sm w-full p-[24px]">
            <div className="p-[24px]">
              <h2 className="font-sans text-xl tracking-wider mb-[16px] text-center">
                CONFIRM {confirmFeePayment.type.toUpperCase()} FEE
              </h2>
              <div className="surface-glass p-[16px] mb-[24px]">
                <p className="text-[var(--text-muted)] text-xs mb-[4px]">Student</p>
                <p className="font-sans text-lg">
                  {confirmFeePayment.student.name}
                </p>
                <div className="mt-[16px] pt-[16px] border-t border-[var(--border)]">
                  <p className="text-[var(--text-muted)] text-xs mb-[4px]">Amount to Collect</p>
                  <p className="text-2xl font-bold text-[color:var(--color-text-dim)]">
                    {formatINR(confirmFeePayment.type === "Admission" ? confirmFeePayment.student.admissionFee : confirmFeePayment.student.dressFee)}
                  </p>
                </div>
              </div>
              <div className="flex gap-[12px]">
                <button
                  onClick={() => setConfirmFeePayment(null)}
                  className="btn-ghost flex-1 font-sans tracking-wider text-sm"
                >
                  CANCEL
                </button>
                <button
                  onClick={handleMarkNonRecurringPaid}
                  className="flex-1 py-[12px] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)] rounded-lg font-sans tracking-wider text-sm hover:bg-[color:var(--color-accent-strong)] transition-colors"
                >
                  ✓ CONFIRM PAID
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {nonRecurringReceipt && (
        <div className="glass-modal-overlay">
          <div className="glass-modal !max-w-sm">
            <div className="p-[24px]">
              <h2 className="font-sans text-xl tracking-wider mb-[16px] text-center text-[color:var(--color-text-dim)]">
                {nonRecurringReceipt.type.toUpperCase()} PAID
              </h2>
              <div className="glass-surface p-[16px] mb-[24px]">
                <p className="text-[var(--text-muted)] text-xs mb-[4px]">Student</p>
                <p className="font-sans text-lg">
                  {nonRecurringReceipt.studentName}
                </p>
                <div className="mt-[16px] pt-[16px] border-t border-[var(--border)]">
                  <p className="text-[var(--text-muted)] text-xs mb-[4px]">Receipt</p>
                  <p className="text-[color:var(--color-text)] text-sm font-mono break-all">
                    {nonRecurringReceipt.receiptId}
                  </p>
                </div>
              </div>
              <div className="flex gap-[12px]">
                <button
                  onClick={() => setNonRecurringReceipt(null)}
                  className="btn-ghost flex-1 font-sans tracking-wider text-sm"
                >
                  CLOSE
                </button>
                <a
                  href={`/api/feetrack/receipts/${encodeURIComponent(nonRecurringReceipt.receiptId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-[12px] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)] rounded-lg font-sans tracking-wider text-sm hover:bg-[color:var(--color-accent-strong)] transition-colors flex items-center justify-center gap-[8px]"
                >
                  <Download className="w-[16px] h-[16px]" />
                  RECEIPT
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

    </PageShell>
  );
}
