"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Cake,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  HandCoins,
  Loader2,
  RefreshCw,
  Trophy,
  UserPlus,
} from "lucide-react";

import NotificationBell from "@/components/common/NotificationBell";
import { PageTransition } from "@/components/common/PageTransition";
import { SkeletonDashboard } from "@/components/common/Skeleton";
import {
  buildActionQueue,
  examinationApprovalQueue,
  tournamentResultQueue,
  countBlackBeltAttention,
  upcomingEvents,
  type ActionQueueItem,
  type UpcomingEvent,
} from "@/components/dashboard/operations";
import PageShell from "@/components/ui/PageShell";
import StatusPill, { type LedgerStatus } from "@/components/ui/StatusPill";
import {
  getAdmissionDashboard,
  getBBCandidates,
  getStudents,
  summarizeMonthlyRoster,
  getEventCollections,
  getShopOrders,
  getPaymentVerifications,
  type DashboardStats,
  type EventCollectionItem,
} from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { canCreateEvents, canWriteFinance } from "@/lib/navigation";
import { feeRosterBranch, isGlobalBranchScope } from "@/lib/fee-roster-link";
import { branchLabel, buildBirthdayItems, dateKey, startOfToday, type TimelineItem } from "@/lib/timeline";
import { normalizeFeeYear } from "@/lib/fee-year";
import { formatINR, formatIndianNumber } from "@/lib/money";

type BranchSummary = DashboardStats & {
  branch: "MPSC" | "Herohalli";
  label: string;
  href: string;
};


type OperationsState = {
  loading: boolean;
  year: number;
  eventItems: EventCollectionItem[] | null;
  eventPendingAmount: number | null;
  paymentProofs: number | null;
  admissions: number | null;
  examApprovals: ActionQueueItem[] | null;
  blackBeltAttention: number | null;
  orders: number | null;
};

const num = formatIndianNumber;

function longDate() {
  return new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function studentHref(branch: string, year: number, month: number) {
  return `/students/${branch}?month=${month}&year=${year}`;
}

function relativeDay(date: Date) {
  const days = Math.ceil((date.getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

function eventStatus(status: string): { status: LedgerStatus; label: string } {
  const value = status.toLowerCase();
  if (value === "completed") return { status: "paid", label: "Completed" };
  if (value === "ongoing") return { status: "verifying", label: "Ongoing" };
  if (value === "draft") return { status: "neutral", label: "Draft" };
  if (value === "cancelled" || value === "canceled") return { status: "rejected", label: "Cancelled" };
  return { status: "due", label: "Upcoming" };
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const today = startOfToday();
  const todayKey = dateKey(today);
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();
  const selectedYear = normalizeFeeYear(searchParams.get("year"), currentYear);
  const monthParam = searchParams.get("month");
  const parsedMonth = monthParam === null ? Number.NaN : Number(monthParam);
  const selectedMonth =
    Number.isInteger(parsedMonth) && parsedMonth >= 0 && parsedMonth <= 11
      ? parsedMonth
      : currentMonth;
  const { user, role, branchScope, checking } = useFeeTrackAuth();
  const [branchFilter, setBranchFilter] = useState("Overall");
  const globalScope = isGlobalBranchScope(branchScope);
  const branch = globalScope ? branchFilter : feeRosterBranch(branchScope) ?? branchScope;
  const [dashboardError, setDashboardError] = useState("");
  const [stats, setStats] = useState<{
    loaded: boolean;
    rate: number;
    pendingStudents: number;
    pendingAmount: number;
    totalCollected: number;
    activeStudents: number;
    branches: BranchSummary[];
    birthdays: TimelineItem[];
  }>({
    loaded: false,
    rate: 0,
    pendingStudents: 0,
    pendingAmount: 0,
    totalCollected: 0,
    activeStudents: 0,
    branches: [],
    birthdays: [],
  });
  const [operations, setOperations] = useState<OperationsState>({
    loading: true,
    year: selectedYear,
    eventItems: null,
    eventPendingAmount: null,
    paymentProofs: null,
    admissions: null,
    examApprovals: [],
    blackBeltAttention: null,
    orders: null,
  });
  const [operationsReloadKey, setOperationsReloadKey] = useState(0);

  useEffect(() => {
    if (checking || !user) return;
    let active = true;

    const loadDashboardStats = async () => {
      try {
        const allowedBranches = ([
          { branch: "MPSC", label: "MP Sports Club" },
          { branch: "Herohalli", label: "Herohalli" },
        ] as const).filter((entry) => branch === "Overall" || entry.branch === branch);
        if (!allowedBranches.length) throw new Error("No fee roster is available for this branch.");
        const data = await Promise.all(allowedBranches.map(async (entry) => {
          const roster = await getStudents(entry.branch, selectedMonth, false, selectedYear);
          const birthdayRoster = selectedYear === currentYear && selectedMonth === currentMonth
            ? roster
            : await getStudents(entry.branch, currentMonth, false, currentYear).catch(() => null);
          return {
            summary: {
              ...entry, ...summarizeMonthlyRoster(roster, selectedMonth, selectedYear),
              href: studentHref(entry.branch, selectedYear, selectedMonth),
            },
            birthdays: birthdayRoster
              ? buildBirthdayItems(currentYear, entry.branch, birthdayRoster).filter((item) => item.dateKey === todayKey)
              : [],
          };
        }));
        const branches = data.map((entry) => entry.summary);
        if (!active) return;
        const totalCollected = branches.reduce((sum, entry) => sum + entry.totalCollected, 0);
        const pendingAmount = branches.reduce((sum, entry) => sum + entry.pendingAmount, 0);
        const expected = totalCollected + pendingAmount;
        setDashboardError("");
        setStats({
          loaded: true,
          rate: expected > 0 ? Math.round((totalCollected / expected) * 100) : 0,
          pendingStudents: branches.reduce((sum, entry) => sum + entry.pendingCount, 0),
          activeStudents: branches.reduce((sum, entry) => sum + entry.activeStudents, 0),
          totalCollected,
          pendingAmount,
          branches,
          birthdays: data.flatMap((entry) => entry.birthdays),
        });
      } catch (error) {
        if (!active) return;
        setDashboardError(error instanceof Error ? error.message : "Dashboard stats could not be loaded.");
        setStats((current) => ({ ...current, loaded: false }));
      }
    };

    void loadDashboardStats();
    return () => {
      active = false;
    };
  }, [branch, checking, currentMonth, currentYear, selectedMonth, selectedYear, todayKey, user, operationsReloadKey]);

  useEffect(() => {
    if (checking || !user) return;
    let active = true;
    const loadOperations = async () => {
      const results = await Promise.allSettled([
        getEventCollections(branch, selectedYear),
        getPaymentVerifications(branch),
        canCreateEvents(role) ? getAdmissionDashboard("pending") : null,
        branch === "Overall" ? getBBCandidates() : [],
        role === "admin" && branch === "Overall" ? getShopOrders() : [],
      ]);
      if (!active) return;
      const [eventResult, proofResult, admissionResult, blackBeltResult, orderResult] = results;
      setOperations({
        loading: eventResult.status === "fulfilled" && canCreateEvents(role),
        year: selectedYear,
        eventItems: eventResult.status === "fulfilled" ? eventResult.value.events || [] : null,
        eventPendingAmount:
          eventResult.status === "fulfilled" ? Number(eventResult.value.totals?.pending ?? 0) : null,
        paymentProofs: proofResult.status === "fulfilled" ? proofResult.value.length : null,
        admissions:
          admissionResult.status === "fulfilled" ? (admissionResult.value?.applications ?? [])
            .filter((item) => branch === "Overall" || feeRosterBranch(item.branchName || item.branchSlug) === branch).length : null,
        orders: orderResult.status === "fulfilled" ? orderResult.value.filter(order => ["payment-pending","pending-approval","processing"].includes(order.status.toLowerCase())).length : null,
        examApprovals: [],
        blackBeltAttention:
          blackBeltResult.status === "fulfilled" ? countBlackBeltAttention(blackBeltResult.value) : null,
      });
      if (eventResult.status === "fulfilled" && canCreateEvents(role)) {
        const examApprovals = await examinationApprovalQueue(eventResult.value.events ?? [], branch).catch(() => null);
        if (active) setOperations((state) => ({ ...state, examApprovals, loading: false }));
      }
    };
    void loadOperations();
    return () => {
      active = false;
    };
  }, [branch, checking, role, selectedYear, user, operationsReloadKey]);

  if (checking || !user) {
    return <SkeletonDashboard />;
  }

  const monthLabel = new Date(selectedYear, selectedMonth, 1).toLocaleString("en-IN", {
    month: "short",
    year: "numeric",
  });
  const branches = [...stats.branches].sort((a, b) => b.pendingAmount - a.pendingAmount);

  const tournaments = operations.eventItems
    ? upcomingEvents(operations.eventItems, "tournament")
    : [];
  const examinations = operations.eventItems
    ? upcomingEvents(operations.eventItems, "examination")
    : [];
  const queue: ActionQueueItem[] = [...buildActionQueue({
    eventItems: null,
    eventPendingAmount: operations.eventPendingAmount,
    paymentProofs: operations.paymentProofs,
    admissions: operations.admissions,
    orders: operations.orders,
    blackBeltAttention: operations.blackBeltAttention,
  }), ...tournamentResultQueue(operations.eventItems ?? []), ...(operations.examApprovals ?? [])];
  const queueIncomplete = [
    operations.eventItems,
    operations.eventPendingAmount,
    operations.paymentProofs,
    operations.orders,
    operations.admissions,
    operations.examApprovals,
    operations.blackBeltAttention,
  ].some((value) => value === null);
  const paymentHref = `/finances?section=payments&month=${selectedMonth}&year=${selectedYear}&branch=${encodeURIComponent(branch)}`;
  const collectionsHref = `/pending-fees?month=${selectedMonth}&year=${selectedYear}&branch=${encodeURIComponent(branch)}`;
  const needsReminders = stats.loaded && stats.pendingStudents > 0;
  const canRecord = canWriteFinance(role);
  const canCreate = canCreateEvents(role);

  return (
    <PageTransition>
      <PageShell
        hud={{
          title: "Team SKF",
          bell: <NotificationBell proofBranch={branch} />,
        }}
      >
        <div className="today-intro">
        <header className="today-heading">
          <div className="min-w-0">
            <p className="today-date">{longDate()}</p>
            <h1 className="ws-title">Today</h1>

          </div>
          {globalScope && (
            <select aria-label="Dashboard branch" className="input-minimal today-branch" value={branchFilter}
              onChange={(event) => {
                setStats((current) => ({ ...current, loaded: false, branches: [] }));
                setOperations((current) => ({ ...current, loading: true, eventItems: null, examApprovals: [] }));
                setBranchFilter(event.target.value);
              }}>
              <option value="Overall">All branches</option><option value="Herohalli">Herohalli</option><option value="MPSC">MP Sports Club</option>
            </select>
          )}
        </header>

        {dashboardError ? (
          <div className="inline-notice inline-notice--warning today-notice" role="alert">
            <AlertCircle className="mt-[1px] h-[15px] w-[15px] flex-shrink-0" aria-hidden="true" />
            <div className="min-w-[0px]">
              <p className="font-semibold">Fee totals are waiting for the SKF-Karate backend.</p>
              <p className="mt-[2px] break-words">{dashboardError}</p>
              <button className="btn-ghost" onClick={() => setOperationsReloadKey((key) => key + 1)}>Try again</button>
            </div>
          </div>
        ) : null}

        <section className="surface-card today-collections" aria-label="Monthly collections" aria-busy={!stats.loaded && !dashboardError}>
          <div className="today-collection-main">
            <div className="today-collection-top"><h2>Collected</h2><span>{monthLabel}</span></div>
            <p className="today-collection-value numeric">{stats.loaded ? formatINR(stats.totalCollected) : "—"}</p>
            <div className="today-progress">
              <span>Collection progress</span>
              <strong className="numeric">{stats.loaded ? `${stats.rate}%` : "—"}</strong>
              <progress aria-label="Collection progress" max={100} value={stats.loaded ? stats.rate : undefined} />
            </div>
          </div>
          <dl className="today-collection-details">
            <div><dt>Outstanding</dt><dd className="numeric">{stats.loaded ? formatINR(stats.pendingAmount) : "—"}</dd></div>
            <div><dt>Fee-active students</dt><dd className="numeric">{stats.loaded ? num(stats.activeStudents) : "—"}</dd></div>
          </dl>
        </section>

        {canRecord && (
          <Link href={paymentHref} className="btn-primary today-payment">
            <HandCoins size={16} aria-hidden="true" /> Record payment
          </Link>
        )}
        </div>
        {stats.loaded && stats.birthdays.length > 0 && (
          <section className="surface-card today-birthday" aria-label="Today's birthdays">
            <div className="surface-head"><Cake size={18} aria-hidden="true" /><h2 className="surface-title">Birthdays today</h2></div>
            {stats.birthdays.map((item) => (
              <Link key={item.id} href={`/birthdays?branch=${item.branch}&wish=${encodeURIComponent(item.studentId ?? "")}`} className="list-row">
                <span className="min-w-0 flex-1">
                  <span className="list-row-title block">{item.title}</span>
                  <span className="list-row-sub block">{item.branch === "MPSC" ? "MP Sports Club" : branchLabel(item.branch)}</span>
                </span>
                <span className="today-wishes">Send wishes <ArrowRight size={14} aria-hidden="true" /></span>
              </Link>
            ))}
          </section>
        )}
        <div className="grid gap-[16px] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {(needsReminders || queue.length > 0 || queueIncomplete || operations.loading || stats.birthdays.length === 0) && <section className="surface-card min-w-0" aria-label="Needs your attention">
            <div className="surface-head items-center">
              <div>
                <h2 className="surface-title">Needs your attention</h2>
                <Link href="/notifications" className="text-link min-h-[44px]">View action centre</Link>

              </div>
              <button
                type="button"
                onClick={() => {
                  setOperations((current) => ({ ...current, loading: true }));
                  setOperationsReloadKey((key) => key + 1);
                }}
                disabled={operations.loading}
                aria-label="Refresh operational queues"
                className="shell-icon-button"
              >
                <RefreshCw className={operations.loading ? "animate-spin" : undefined} size={15} aria-hidden="true" />
              </button>
            </div>
            {queueIncomplete && !operations.loading && queue.length > 0 && (
              <p role="status" className="inline-notice mx-[16px] my-[12px]">Some operational queues could not be loaded. Refresh to try again.</p>
            )}
            {needsReminders && (
              <Link href={collectionsHref} className="list-row today-task">
                <span className="today-task-icon"><HandCoins size={18} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="list-row-title block">Review &amp; remind parents</span>
                  <span className="list-row-sub block">{num(stats.pendingStudents)} {stats.pendingStudents === 1 ? "student" : "students"} with pending monthly fees</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
              {operations.loading ? (
                <div className="flex items-center gap-[9px] px-[18px] py-[22px] text-[12.5px] text-[color:var(--color-text-muted)]">
                  <Loader2 className="h-[15px] w-[15px] animate-spin" aria-hidden="true" />
                  Loading operational queues…
                </div>
              ) : queue.length ? (
                <ul>
                  {queue.map((item) => (
                    <li key={item.key}>
                      <button type="button" onClick={() => {
                        if (item.key === "payments") router.push(`/notifications?branch=${encodeURIComponent(branch)}`);
                        else router.push(item.key === "event-fees" ? `/finances?section=events&year=${selectedYear}&month=${selectedMonth}&branch=${encodeURIComponent(branch)}` : item.href);
                      }} className="list-row w-full text-left">
                        <span className="min-w-[0px] flex-1">
                          <span className="list-row-title block">{item.label}</span>
                          <span className="list-row-sub block">{item.detail}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-mono text-[12.5px] font-semibold text-[color:var(--color-text)]">{item.value}</span>
                          <span className="block text-[10px] uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">{item.valueLabel}</span>
                        </span>
                        <ArrowUpRight className="h-[15px] w-[15px] shrink-0 text-[color:var(--color-text-faint)]" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : queueIncomplete || (!needsReminders && stats.loaded && stats.birthdays.length === 0) ? (
                <div className="flex items-center gap-[9px] px-[18px] py-[22px] text-[12.5px] text-[color:var(--color-text-muted)]">
                  {queueIncomplete ? (
                    <>
                      <AlertCircle className="h-[15px] w-[15px]" aria-hidden="true" />
                      Some operational queues could not be loaded. Refresh to try again.
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-[15px] w-[15px] text-[color:var(--status-paid-text)]" aria-hidden="true" />
                      All clear for today.
                    </>
                  )}
                </div>
              ) : null}
          </section>}
          <section className="surface-card self-start" aria-label="Quick actions">
            <div className="surface-head"><h2 className="surface-title">Quick actions</h2></div>
            {canCreate && <Link href="/admissions" className="list-row"><UserPlus size={16} aria-hidden="true" /><span className="list-row-title flex-1">Admissions</span><ArrowRight size={15} aria-hidden="true" /></Link>}
            <Link href={canCreate ? "/events?create=event" : "/events"} className="list-row"><CalendarDays size={16} aria-hidden="true" /><span className="list-row-title flex-1">{canCreate ? "Create event" : "Browse events"}</span><ArrowRight size={15} aria-hidden="true" /></Link>
            <Link href="/birthdays" className="list-row"><Cake size={16} aria-hidden="true" /><span className="list-row-title flex-1">Birthdays</span><ArrowRight size={15} aria-hidden="true" /></Link>
          </section>
        </div>

        <div className="mt-[16px] grid gap-[16px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* Branch snapshot */}
          <section className="surface-card" aria-label="Branch snapshot" data-single-branch={branches.length === 1}>
            <div className="surface-head">
              <div>
                <p className="surface-title">Branch snapshot</p>
                <p className="surface-meta">Highest outstanding first</p>
              </div>
              <span className="chip">{monthLabel}</span>
            </div>
            <div className="divide-y divide-[color:var(--color-hairline)]">
              {!branches.length && <p className="p-[16px] text-sm text-[color:var(--text-secondary)]">Branch totals unavailable.</p>}
              {branches.map((branch) => {
                const expected = branch.totalCollected + branch.pendingAmount;
                const rate = expected > 0 ? Math.round((branch.totalCollected / expected) * 100) : 0;
                return (
                  <Link key={branch.branch} href={branch.href} className="block p-[16px] transition-colors hover:bg-[color:var(--color-glass-hover)]">
                    <div className="flex items-center justify-between gap-[10px]">
                      <span className="min-w-[0px]">
                        <span className="block truncate text-[13.5px] font-semibold text-[color:var(--color-text)]">{branch.label}</span>
                        <span className="mt-[1px] block text-[11px] text-[color:var(--color-text-muted)]">
                          {branch.paidCount} paid · {branch.pendingCount} pending
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-mono text-[13px] font-semibold text-[color:var(--status-pending-text)]">{stats.loaded ? formatINR(branch.pendingAmount) : "—"}</span>
                        <span className="block text-[10px] uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">pending</span>
                      </span>
                    </div>
                    <div className="mt-[10px] flex items-center gap-[8px]">
                      <div className="h-[4px] flex-1 overflow-hidden rounded-full bg-[color:var(--chart-track)]" aria-hidden="true">
                        <div className="h-full rounded-full bg-[color:var(--status-paid-solid)]" style={{ width: `${rate}%` }} />
                      </div>
                      <span className="numeric text-xs text-[color:var(--color-text-muted)]">{stats.loaded ? `${rate}%` : "—"}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Upcoming */}
          <section className="surface-card" aria-label="Upcoming events">
            <div className="surface-head">
              <div>
                <p className="surface-title">Upcoming</p>
                <p className="surface-meta">Tournaments and belt examinations this year</p>
              </div>
              <Link href="/events" className="text-link">
                All events <ArrowRight className="h-[12px] w-[12px]" aria-hidden="true" />
              </Link>
            </div>
            <div className="p-[16px]">
              {operations.loading ? (
                <div className="flex items-center gap-[9px] py-[10px] text-[12.5px] text-[color:var(--color-text-muted)]">
                  <Loader2 className="h-[15px] w-[15px] animate-spin" aria-hidden="true" /> Loading schedule…
                </div>
              ) : tournaments.length === 0 && examinations.length === 0 ? (
                <p className="py-[10px] text-[12.5px] text-[color:var(--color-text-muted)]">
                  {operations.eventItems ? `No upcoming events in ${selectedYear}.` : "Event schedule could not be loaded."}
                </p>
              ) : (
                <div className="space-y-[16px]">
                  <UpcomingGroup
                    title="Tournaments"
                    icon={<Trophy className="h-[13px] w-[13px]" aria-hidden="true" />}
                    events={tournaments}
                    hrefFor={(event) => `/tournaments/${encodeURIComponent(event.id)}`}
                  />
                  <UpcomingGroup
                    title="Belt examinations"
                    icon={<GraduationCap className="h-[13px] w-[13px]" aria-hidden="true" />}
                    events={examinations}
                    hrefFor={(event) => `/examinations/${encodeURIComponent(event.id)}`}
                  />
                </div>
              )}
            </div>
          </section>
        </div>

      </PageShell>
    </PageTransition>
  );
}

function UpcomingGroup({
  title,
  icon,
  events,
  hrefFor,
}: {
  title: string;
  icon: React.ReactNode;
  events: UpcomingEvent[];
  hrefFor: (event: UpcomingEvent) => string;
}) {
  return (
    <div>
      <p className="mb-[7px] flex items-center gap-[6px] text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--color-text-faint)]">
        {icon}
        {title}
      </p>
      {events.length ? (
        <div className="space-y-[1px]">
          {events.map((event) => {
            const pill = eventStatus(event.status);
            return (
              <Link key={event.id} href={hrefFor(event)} className="list-row !px-[8px] !py-[9px] rounded-[8px]">
                <span className="min-w-[0px] flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-[color:var(--color-text)]">{event.name}</span>
                  <span className="block text-[10.5px] text-[color:var(--color-text-muted)]">
                    {event.dateLabel} · {relativeDay(event.date)} · {event.branch}
                  </span>
                </span>
                <StatusPill status={pill.status} label={pill.label} />
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="rounded-[8px] border border-[color:var(--color-hairline)] px-[10px] py-[9px] text-[11.5px] text-[color:var(--color-text-muted)]">
          Nothing scheduled.
        </p>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<SkeletonDashboard />}>
      <DashboardContent />
    </Suspense>
  );
}
