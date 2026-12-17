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
  Save,

  IndianRupee,
  Target,
  TrendingDown,
  Search,
  Filter,
  Download,
  Award,

  CheckCircle2,
  Clock,
  AlertCircle,
  Ticket,
  Shirt,
  RotateCcw,
  X,
  ChevronDown,
  Loader2,
} from "lucide-react";

import {
  getStudents,
  markPaid,
  markBreak,
  markDiscontinued,
  getStudentAvailableCredits,
  markPaidWithCredit,
  markEventFeePaid,
  editMonthlyFee,
  type StudentFinanceEntry,
  Student,
  StudentCredits,
  EventStudentDue,
  markNonRecurringFeePaid,
  resumeStudent,
} from "@/lib/api";
import { feeWorkspaceHref, readFeeWorkspaceContext, safeFeeReturn } from "@/lib/fee-workspace-link";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { normalizeFeeMonth, normalizeFeeYear } from "@/lib/fee-year";
import { canWriteFinance } from "@/lib/navigation";
import {
  isPaidFeeRecordStatus,
  isPaidStudentPayment,
  isPendingMonthStatus,
  normalizeFeeStatus,
} from "@/lib/fee-status";
import { getResumeBaseMonthlyFee } from "@/lib/student-fees";
import { useToast } from "@/lib/use-toast";
import { SkeletonTable } from "@/components/common/Skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { SearchX } from "lucide-react";

import MonthlyFeeReceipt from "@/components/receipts/MonthlyFeeReceipt";
import PeriodScroller from "@/components/common/PeriodScroller";
import NotificationBell from "@/components/common/NotificationBell";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import Sheet from "@/components/ui/Sheet";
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

const hasProof = (status?: string | null) =>
  ["pending_verification", "pending verification"].includes(normalizeFeeStatus(status));

const canCollect = (student: Student) => isFeeActiveStudent(student) &&
  !isPaidStudentPayment(student) && !hasProof(student.monthStatus) &&
  ["pending", "due", "rejected", "overdue"].includes(normalizeFeeStatus(student.monthStatus));

const isPaidEventDue = (due: EventStudentDue) =>
  isPaidFeeRecordStatus(due.status);

const isHiddenFromStudentList = (student: Student) =>
  normalizeStudentStatus(student.monthStatus) === "n/a" ||
  normalizeStudentStatus(student.status) === "waived";


export default function FeeWorkspace({ branch, requestedRecord }: { branch: string; requestedRecord?: StudentFinanceEntry }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, role, checking } = useFeeTrackAuth();
  const { toast } = useToast();
  const context = readFeeWorkspaceContext(searchParams);
  const mutationInFlight = useRef(false);
  const [feeEditorStudent, setFeeEditorStudent] = useState<Student | null>(null);
  const [feeAmount, setFeeAmount] = useState('');
  const [feeReason, setFeeReason] = useState('');
  const [feeError, setFeeError] = useState('');
  const [savingFee, setSavingFee] = useState(false);

  // branch is passed as prop, so no state needed for it, but we used it in logic.
  // Actually, let's keep it simple. It's passed as prop.

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState(() => searchParams.get("student") || "");
  const [showPendingOnly, setShowPendingOnly] = useState(false);
  const [showDiscontinued, setShowDiscontinued] = useState(false);
  const [markingPaid, setMarkingPaid] = useState<string | null>(null);
  const [confirmStudent, setConfirmStudent] = useState<Student | null>(null);

  // Referral credit state for payment modal
  const [studentCredits, setStudentCredits] = useState<StudentCredits | null>(
    null,
  );
  const [loadingCredits, setLoadingCredits] = useState(false);
  const creditRequest = useRef(0);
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

  // Event payment confirmation
  const [eventPayment, setEventPayment] = useState<{
    student: Student;
    due: EventStudentDue;
  } | null>(null);

  const [markingStatus, setMarkingStatus] = useState<string | null>(null);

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

  const refreshStudentsFromBackend = useCallback(async () => {
    const requestToken = ++studentRequestRef.current;
    const data = await getStudents(branch, month, true, selectedYear);
    if (requestToken !== studentRequestRef.current) return null;
    setStudents(data);
    setLoading(false);
    return data;
  }, [branch, month, selectedYear]);

  const loadStudents = useCallback(async (forceRefresh = false) => {
    if (!branch || !user || checking) return;
    const requestToken = ++studentRequestRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await getStudents(branch, month, forceRefresh, selectedYear);
      if (requestToken !== studentRequestRef.current) return;
      setStudents(data);
    } catch (err) {
      if (requestToken !== studentRequestRef.current) return;
      setStudents([]);
      setError(err instanceof Error ? err.message : "Failed to load students");
    } finally {
      if (requestToken === studentRequestRef.current) setLoading(false);
    }
  }, [branch, checking, month, selectedYear, user]);

  useEffect(()=>()=>{studentRequestRef.current++;creditRequest.current++;},[]);
  // Force-refresh when month changes to prevent stale data from wrong month
  useEffect(() => {
    if (!user || checking) return;
    const periodKey = `${selectedYear}-${month}`;
    const periodChanged = prevPeriodRef.current !== periodKey;
    prevPeriodRef.current = periodKey;
    void loadStudents(periodChanged);
  }, [checking, loadStudents, month, selectedYear, user]);

  const openFeeEditor = (student: Student) => {
    if (!canWriteFinance(role) || !canCollect(student)) return;
    setFeeAmount(String(student.fee)); setFeeReason(''); setFeeError(''); setFeeEditorStudent(student);
  };
  const saveFee = async () => {
    const student = feeEditorStudent;
    if (!student || savingFee || !canWriteFinance(role) || mutationInFlight.current) return;
    if (!Number.isInteger(month) || !selectedYear) {
      setFeeError("Choose a fee month and year from the fee list before editing.");
      return;
    }
    const amount = Number(feeAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFeeError("Enter a valid amount greater than zero.");
      return;
    }

    mutationInFlight.current = true;
    setSavingFee(true);
    setFeeError("");
    try {
      await editMonthlyFee({
        studentId: student.id,
        branch,
        month,
        year: selectedYear,
        amount,
        reason: feeReason.trim() || undefined,
      });

      const rows = await getStudents(branch, month, true, selectedYear);
      const verified = rows.find((row) => row.id === student.id);
      if (!verified || Number(verified.fee) !== amount) {
        throw new Error("Fee update could not be verified. Refresh and try again.");
      }
      setStudents(rows);
      setFeeEditorStudent(null);
      setFeeReason("");
      toast(
        `${student.name}'s fee for ${selectedMonthName} ${selectedYear} is now ${formatINR(amount)}.`,
        "success",
      );
    } catch (err) {
      setFeeError(err instanceof Error ? err.message : "Failed to update monthly fee");
    } finally {
      mutationInFlight.current = false;
      setSavingFee(false);
    }
  };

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

  const openEventPayment = (e: React.MouseEvent, student: Student, due: EventStudentDue) => {
    e.stopPropagation();
    if (hasProof(due.status)) {
      router.push(feeWorkspaceHref({branch,studentId:student.id,proofId:due.proofId || undefined,action:'review',month,year:selectedYear}));
      return;
    }
    if (canWriteFinance(role) && !isPaidEventDue(due) && normalizeFeeStatus(due.status) !== 'waived') setEventPayment({ student, due });
  };

  const recordEventPayment = async () => {
    if (!eventPayment || !canWriteFinance(role) || mutationInFlight.current) return;
    mutationInFlight.current = true;
    const { student, due } = eventPayment;
    setMarkingPaid(student.id);
    setEventPayment(null);
    let writeError: unknown = null;
    try {
      await markEventFeePaid(student.id, branch, due.feeType, due.id, month, selectedYear);
    } catch (err) {
      writeError = err;
    }

    try {
      const refreshed = await refreshStudentsFromBackend();
      if (!refreshed) return;
      const updatedStudent = refreshed.find((row) => row.id === student.id);
      const updatedDue = updatedStudent?.eventDues?.find(
        (row) => row.id === due.id,
      );
      if (!updatedDue || !isPaidEventDue(updatedDue)) {
        throw new Error(
          writeError instanceof Error
            ? writeError.message
            : `${due.label || "Fee"} payment was not verified as paid. Please try again.`,
        );
      }
      toast(`${due.label || "Fee"} payment recorded`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to record payment", "error");
    } finally {
      mutationInFlight.current = false;
      setMarkingPaid(null);
    }
  };

  function closePayment() {
    creditRequest.current += 1;
    setConfirmStudent(null);
    setSelectedCreditId(null);
    setStudentCredits(null);
    setLoadingCredits(false);
  }

  const handleMarkPaidClick = async (e: React.MouseEvent, student: Student) => {
    e.stopPropagation();
    await openMonthlyPayment(student);
  };
  const openMonthlyPayment = async (student: Student) => {
    if (!canWriteFinance(role) || !canCollect(student)) return;
    const request = ++creditRequest.current;
    setConfirmStudent(student);
    setStudentCredits(null);
    setSelectedCreditId(null);
    setLoadingCredits(true);
    try {
      const credits = await getStudentAvailableCredits(student.id, branch);
      if (request === creditRequest.current) {
        setStudentCredits(credits);
        setSelectedCreditId(null);
      }
    } catch {
      // Staff can record an ordinary payment when the credits lookup fails.
    } finally {
      if (request === creditRequest.current) setLoadingCredits(false);
    }
  };

  const handleConfirmPaid = async () => {
    if (!confirmStudent || !canWriteFinance(role) || loadingCredits || mutationInFlight.current) return;
    mutationInFlight.current = true;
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
      if (receiptId) {
        setReceiptStudent(paidStudent);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to verify payment", "error");
    } finally {
      mutationInFlight.current = false;
      setMarkingPaid(null);
      setSelectedCreditId(null);
      setStudentCredits(null);
    }
  };

  const openStudentProfile = (student: Student) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", String(month));
    params.set("year", String(selectedYear));
    router.push(`/student-workspace/${encodeURIComponent(student.id)}?from=${encodeURIComponent(feeWorkspaceHref({...context,branch,month,year:selectedYear}))}`);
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
    if (!confirmBreakStudent || !canWriteFinance(role) || mutationInFlight.current) return;
    mutationInFlight.current = true;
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
      mutationInFlight.current = false;
      setMarkingStatus(null);
    }
  };

  const handleConfirmDiscontinued = async () => {
    if (!confirmDiscontinuedStudent || !canWriteFinance(role) || mutationInFlight.current) return;
    mutationInFlight.current = true;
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
      mutationInFlight.current = false;
      setMarkingStatus(null);
    }
  };

  const handleConfirmResume = async () => {
    if (!confirmResumeStudent || !canWriteFinance(role) || mutationInFlight.current) return;
    mutationInFlight.current = true;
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
      const refreshed = await refreshStudentsFromBackend();
      if (!refreshed) return;
      const verified = refreshed.find(row=>row.id===confirmResumeStudent.id);
      if (!verified || isBreakStudent(verified) || isDiscontinuedStudent(verified)) throw new Error('Billing resumption could not be verified. Refresh the current ledger.');
      toast(`${confirmResumeStudent.name} resumed`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to resume student", "error");
    } finally {
      mutationInFlight.current = false;
      setMarkingStatus(null);
    }
  };

  const handleMarkNonRecurringPaid = async () => {
    if (!confirmFeePayment || !canWriteFinance(role) || mutationInFlight.current) return;
    mutationInFlight.current = true;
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
      mutationInFlight.current = false;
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
    branch === "MPSC" ? "MP Sports Club" : branch;

  const handleRowKeyDown = (
    event: ReactKeyboardEvent<HTMLElement>,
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
        role="group"
        aria-label={`Fee record for ${student.name}`}
        onClick={(event) => {
          if ((event.target as Element).closest("a") || isLongPressActive.current) return;
          openStudentProfile(student);
        }}
        onMouseDown={() => handleLongPressStart(student)}
        onMouseUp={handleLongPressEnd}
        onMouseLeave={handleLongPressEnd}
        onTouchStart={() => handleLongPressStart(student)}
        onTouchEnd={handleLongPressEnd}
        onTouchMove={handleLongPressEnd}
        onContextMenu={(event) => {
          event.preventDefault();
          openStatusMenu(student, event.currentTarget.querySelector<HTMLButtonElement>("[data-student-profile]"));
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
              <h3 className={`min-w-0 font-sans text-base tracking-wide transition-colors ${
                isBreak
                  ? "text-[color:var(--color-text)] group-hover:text-[color:var(--color-text)]"
                  : "text-[color:var(--color-text)] group-hover:text-[color:var(--color-text-dim)]"
              }`}>
                <button
                  type="button"
                  data-student-profile
                  className="min-h-[44px] min-w-[44px] max-w-full break-words text-left"
                  aria-label={`Open profile for ${student.name}. ${rowStatus.statusLabel}`}
                  aria-haspopup="dialog"
                  aria-expanded={showStatusMenu && longPressStudent?.id === student.id}
                  onKeyDown={(event) => handleRowKeyDown(event, student)}
                >
                  {student.name}
                </button>
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px] text-[color:var(--color-text-dim)] text-xs">
              <span className="font-mono">{student.id}</span>
              <span className="flex items-center gap-[4px]">
                <IndianRupee className="w-[12px] h-[12px]" /> {student.fee}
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
          <div className="flex-shrink-0 flex flex-wrap justify-end max-w-[45%] items-center gap-[8px]">
            {(student.eventDues || []).filter((due) => !isPaidEventDue(due) && normalizeFeeStatus(due.status) !== 'waived' && (!due.month || due.month === selectedMonthName) && (!due.year || due.year === selectedYear)).map((due) => (
              <button
                key={due.id}
                onClick={(e) => openEventPayment(e, student, due)}
                disabled={!canWriteFinance(role) || markingPaid === student.id || markingStatus === student.id}
                className="w-[44px] h-[44px] rounded-full flex items-center justify-center transition-all shadow-md border border-[color:var(--color-accent-border)] bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] hover:bg-[color:var(--color-well)] shadow-[0_18px_45px_rgba(0,0,0,0.28)]"
                title={hasProof(due.status) ? `Verify ${due.label || 'Payment'}` : `Record ${due.label || 'Payment'}`}
                aria-label={hasProof(due.status) ? `Verify ${due.label || 'payment'} for ${student.name}` : `Record ${due.label || 'payment'} for ${student.name}`}
              >
                {markingPaid === student.id ? (
                  <div className="spinner !w-[16px] !h-[16px]" />
                ) : hasProof(due.status) ? (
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
                hasReceiptId ? (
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
              ) : hasProof(student.monthStatus) ? (
                <Link
                  href={feeWorkspaceHref({branch,studentId:student.id,month,year:selectedYear,action:'review'})}
                  className="status-orb status-orb--pending status-orb--interactive"
                  title="Review submitted payment proof"
                  aria-label={`Payment proof waiting for ${student.name}. Review the submitted proof.`}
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
              ) : canWriteFinance(role) && canCollect(student) ? (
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
              ) : (
                <span className="surface-meta">—</span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const selectedStudent = context.studentId ? students.find(row=>row.id.toUpperCase()===context.studentId?.toUpperCase()) : null;
  const selectedDue = selectedStudent?.eventDues?.find(row=>row.id===context.feeRecordId);
  const backHref = safeFeeReturn(context.returnTo) || '/finances';
  // Generate and download PDF receipt logic moved to MonthlyFeeReceipt.tsx
  if (checking || !user) {
    return (
      <PageShell
        hud={{
          title: "Fees",
          monthLabel: `${MONTHS[month]} ${selectedYear}`,
          backHref,
          bell: <NotificationBell />,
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
        title: "Fees",
        monthLabel: `${MONTHS[month]} ${selectedYear}`,
        backHref,
        bell: <NotificationBell />,
      }}
    >
      <div className="flex flex-wrap gap-[12px] mb-[16px]">
        <Link className="btn-ghost" href={feeWorkspaceHref({branch,action:'review',returnTo:feeWorkspaceHref({...context,branch})})}>Payment proofs</Link>
        <Link className="btn-ghost" href="/finances">Finance overview</Link>
      </div>
      {context.studentId && !loading && !error && <section className="card-panel p-[16px] mb-[16px]" aria-label="Selected fee context">
        {selectedStudent ? <>
          <h1 className="text-lg font-semibold">{selectedStudent.name}</h1>
          <p className="surface-meta">{selectedStudent.id} · {selectedMonthName} {selectedYear}{requestedRecord ? ` · ${requestedRecord.sourceLabel || requestedRecord.feeType}` : ''}</p>
          <p className="mt-[8px] text-sm">{selectedDue ? `${selectedDue.label} · ${selectedDue.status.replaceAll("_"," ")} · ${formatINR(selectedDue.amount)}` : !requestedRecord || requestedRecord.feeType==="monthly" ? `${getStudentRowStatus(selectedStudent).word} · ${formatINR(selectedStudent.fee)}` : null}</p>
          {context.feeRecordId && requestedRecord?.feeType!=='monthly' && !selectedDue ? <p role="alert">This fee is no longer available in the current roster. Refresh its ledger before proceeding.</p> : <div className="flex flex-wrap gap-[8px] mt-[12px]">
            {canWriteFinance(role) && (!requestedRecord || requestedRecord.feeType==='monthly') && <>
              {canCollect(selectedStudent) && <button className="btn-primary" onClick={()=>void openMonthlyPayment(selectedStudent)}>Record monthly payment</button>}
              {canCollect(selectedStudent) && <button className="btn-ghost" onClick={()=>openFeeEditor(selectedStudent)}>Edit monthly fee</button>}
              {hasProof(selectedStudent.monthStatus) && <Link className="btn-primary" href={feeWorkspaceHref({branch,studentId:selectedStudent.id,month,year:selectedYear,action:"review",returnTo:feeWorkspaceHref(context)})}>Review payment proof</Link>}
              {(isBreakStudent(selectedStudent)||isDiscontinuedStudent(selectedStudent)) && <button className="btn-ghost" onClick={()=>setConfirmResumeStudent(selectedStudent)}>Resume billing</button>}
            </>}
            {selectedDue && canWriteFinance(role) && normalizeFeeStatus(selectedDue.status) !== "waived" && !isPaidEventDue(selectedDue) && <button className="btn-primary" onClick={e=>openEventPayment(e,selectedStudent,selectedDue)}>Manage selected fee</button>}
            {selectedStudent.receiptId && (!requestedRecord || requestedRecord.feeType==='monthly') && <button className="btn-ghost" onClick={()=>setReceiptStudent(selectedStudent)}>View receipt</button>}
          </div>}
        </> : <p role="alert">This student is missing or inaccessible in the selected branch and period.</p>}
      </section>}
      <div className="mb-[20px] flex flex-col gap-[16px] lg:flex-row lg:items-end lg:justify-between md:mb-[24px]">
        {!loading && !error && <div className="min-w-[0px] flex-1">
          <div className="flex items-center gap-[10px]">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[color:var(--color-text-faint)]">
              {branchName} · Monthly fees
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
        </div>}
        <PeriodScroller
          month={month}
          year={selectedYear}
          onChange={(nextMonth, nextYear) => {
            router.push(feeWorkspaceHref({branch,studentId:context.studentId,month:nextMonth,year:nextYear,returnTo:context.returnTo}));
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
            <button type="button" className="btn-ghost flex-1" onClick={() => router.push("/admissions")}>Admissions</button>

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

      <Sheet
        open={Boolean(confirmStudent)}
        title="Record monthly payment"
        onClose={closePayment}
        footer={(
          <div className="flex flex-wrap justify-end gap-[8px]">
            <button type="button" onClick={closePayment} className="btn-ghost">Cancel</button>
            <button type="button" onClick={() => void handleConfirmPaid()} disabled={loadingCredits} className="btn-primary">
              Confirm payment
            </button>
          </div>
        )}
      >
        {confirmStudent && (
          <div className="grid gap-[16px]">
            <div className="surface-card p-[16px]">
              <p className="surface-title">{confirmStudent.name}</p>
              <p className="surface-meta">{confirmStudent.id} · {MONTHS[month]} {selectedYear}</p>
              <div className="mt-[16px] flex items-center justify-between gap-[12px] border-t border-[color:var(--border)] pt-[12px]">
                <span className="text-sm text-[color:var(--text-secondary)]">Monthly fee</span>
                <span className="numeric">{formatINR(confirmStudent.fee)}</span>
              </div>
            </div>
            {loadingCredits ? (
              <p className="surface-meta" role="status">Checking available referral credits…</p>
            ) : !studentCredits ? <p role="alert">Credits unavailable. Continuing will record payment without a credit.</p> : studentCredits.credits.length > 0 ? (
              <div>
                <label htmlFor="apply-referral-credit" className="field-label">Apply referral credit</label>
                <select id="apply-referral-credit" value={selectedCreditId ?? ""} onChange={(event) => setSelectedCreditId(event.target.value || null)} className="input-minimal min-h-[44px]">
                  <option value="">No credit</option>
                  {studentCredits.credits.map((credit) => (
                    <option key={credit.id} value={credit.id}>{formatINR(credit.amount)} · {credit.reason || "Referral credit"}</option>
                  ))}
                </select>
                {appliedCredit && <p className="surface-meta">{formatINR(appliedCreditAmount)} applied from this credit.</p>}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-[12px] border-t border-[color:var(--border)] pt-[16px]">
              <p className="text-sm font-semibold">Amount to collect</p>
              <p className="numeric text-xl">{formatINR(appliedCredit ? Math.max(0, confirmStudent.fee - appliedCreditAmount) : confirmStudent.fee)}</p>
            </div>
          </div>
        )}
      </Sheet>

      {eventPayment && (
        <ConfirmModal open title="Record event payment?"
          message={`${eventPayment.student.name} · ${eventPayment.student.id}\n${eventPayment.due.label || "Event fee"} · ${selectedMonthName} ${selectedYear}\nAmount received · ${formatINR(eventPayment.due.amount)}`}
          confirmLabel="Record payment" onConfirm={recordEventPayment}
          onCancel={() => setEventPayment(null)} />
      )}

      {/* Long Press Status Menu */}
      {showStatusMenu && longPressStudent && (
        <div
          className="fixed inset-[0px] bg-[color:var(--color-well)] backdrop-blur-sm flex items-center justify-center z-[100] p-[16px]"
          onClick={dismissStatusMenu}
        >
          <div
            ref={statusMenuRef}
            className="glass-modal !max-w-xs max-h-[85dvh] overflow-y-auto"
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
            <button className="btn-ghost w-full" onClick={() => openStudentProfile(longPressStudent)}>Open student profile</button>
            {canWriteFinance(role) && canCollect(longPressStudent) && <button
              onClick={() => {
                dismissStatusMenu();
                openFeeEditor(longPressStudent);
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
            </button>}

            {canWriteFinance(role) && !isBreakStudent(longPressStudent) && !isDiscontinuedStudent(longPressStudent) && (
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

            {canWriteFinance(role) && (isBreakStudent(longPressStudent) || isDiscontinuedStudent(longPressStudent)) && (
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

            {canWriteFinance(role) && longPressStudent.admissionStatus === "Pending" && (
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

            {canWriteFinance(role) && longPressStudent.dressStatus === "Pending" && (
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

            {canWriteFinance(role) && !isDiscontinuedStudent(longPressStudent) && (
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

      {confirmBreakStudent && (
        <ConfirmModal open title="Pause billing for this month?"
          message={`${confirmBreakStudent.name} · ${confirmBreakStudent.id}\nExclude this student from pending fees for ${selectedMonthName} ${selectedYear}.`}
          confirmLabel="Mark break" onConfirm={handleConfirmBreak} onCancel={()=>setConfirmBreakStudent(null)} />
      )}
      {confirmDiscontinuedStudent && (
        <ConfirmModal open title="Mark student as discontinued?" variant="danger"
          message={`${confirmDiscontinuedStudent.name} · ${confirmDiscontinuedStudent.id}\nMove this student to discontinued membership from ${selectedMonthName} ${selectedYear}.`}
          confirmLabel="Mark discontinued" onConfirm={handleConfirmDiscontinued} onCancel={()=>setConfirmDiscontinuedStudent(null)} />
      )}
      {confirmResumeStudent && (
        <ConfirmModal open title="Resume billing?"
          message={`${confirmResumeStudent.name} · ${confirmResumeStudent.id}\nBase monthly fee · ${formatINR(getResumeBaseMonthlyFee(confirmResumeStudent))}\nRestart in ${selectedMonthName} ${selectedYear}. Earlier breaks and discontinued months stay excluded. Fee edits stay on their original months.`}
          confirmLabel="Resume billing" onConfirm={handleConfirmResume} onCancel={()=>setConfirmResumeStudent(null)} />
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
      {confirmFeePayment && (
        <ConfirmModal open title={`Record ${confirmFeePayment.type.toLowerCase()} payment?`}
          message={`${confirmFeePayment.student.name} · ${confirmFeePayment.student.id}\n${selectedMonthName} ${selectedYear} · ${formatINR(confirmFeePayment.type === "Admission" ? confirmFeePayment.student.admissionFee : confirmFeePayment.student.dressFee)}`}
          confirmLabel="Record payment" onConfirm={handleMarkNonRecurringPaid} onCancel={()=>setConfirmFeePayment(null)} />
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

      <Sheet
        open={Boolean(feeEditorStudent)}
        title="Edit monthly fee"
        onClose={() => { if (!savingFee) setFeeEditorStudent(null); }}
        footer={(
          <div className="flex flex-wrap justify-end gap-[8px]">
            <button type="button" onClick={() => setFeeEditorStudent(null)} disabled={savingFee} className="btn-ghost">Cancel</button>
            <button type="submit" form="monthly-fee-form" disabled={savingFee} className="btn-primary inline-flex items-center gap-[8px]">
              <Save size={16} aria-hidden="true" /> {savingFee ? "Saving…" : "Save fee"}
            </button>
          </div>
        )}
      >
        <form id="monthly-fee-form" className="grid gap-[16px]" onSubmit={(event) => { event.preventDefault(); void saveFee(); }}>
          <div>
            <p className="text-sm font-semibold">{feeEditorStudent?.name} · {selectedMonthName} {selectedYear}</p>
            <p className="surface-meta">Applies to this month only. The recurring monthly fee stays the same.</p>
          </div>
          <div>
            <label htmlFor="monthly-fee-amount" className="field-label">Fee amount (₹)</label>
            <input id="monthly-fee-amount" type="number" min="1" step="1" inputMode="numeric" required
              value={feeAmount} onChange={(event) => setFeeAmount(event.target.value)} className="input-minimal" />
          </div>
          <div>
            <label htmlFor="monthly-fee-reason" className="field-label">Reason (optional)</label>
            <textarea id="monthly-fee-reason" rows={3} value={feeReason} onChange={(event) => setFeeReason(event.target.value)} className="input-minimal resize-y" />
          </div>
          {feeError && <p className="inline-notice inline-notice--error" role="alert">{feeError}</p>}
        </form>
      </Sheet>
    </PageShell>
  );
}
