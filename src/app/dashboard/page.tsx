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
  Users,
  Wallet,
} from "lucide-react";

import GlobalSearch from "@/components/common/GlobalSearch";
import AccountMenu from "@/components/common/AccountMenu";
import NotificationBell from "@/components/common/NotificationBell";
import { PageTransition } from "@/components/common/PageTransition";
import { SkeletonDashboard } from "@/components/common/Skeleton";
import {
  buildActionQueue,
  countBlackBeltAttention,
  countOrdersNeedingAction,
  upcomingEvents,
  type ActionQueueItem,
  type UpcomingEvent,
} from "@/components/dashboard/operations";
import PageShell from "@/components/ui/PageShell";
import StatusPill, { type LedgerStatus } from "@/components/ui/StatusPill";
import {
  getAdmissionDashboard,
  getBBCandidates,
  getDashboardStats,
  getEventCollections,
  getPaymentVerifications,
  getShopOrders,
  type DashboardStats,
  type EventCollectionItem,
} from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { getDisplayName } from "@/lib/display-name";
import { normalizeFeeYear } from "@/lib/fee-year";
import { formatINR, formatIndianNumber } from "@/lib/money";

type BranchSummary = DashboardStats & {
  branch: "MPSC" | "Herohalli";
  label: string;
  href: string;
};

const DASHBOARD_RETRY_DELAY_MS = 5000;

type OperationsState = {
  loading: boolean;
  year: number;
  eventItems: EventCollectionItem[] | null;
  eventPendingAmount: number | null;
  paymentProofs: number | null;
  admissions: number | null;
  orders: number | null;
  blackBeltAttention: number | null;
};

const num = formatIndianNumber;

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function longDate() {
  return new Date().toLocaleDateString("en-IN", {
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
  const selectedYear = normalizeFeeYear(searchParams.get("year"));
  const monthParam = searchParams.get("month");
  const parsedMonth = monthParam === null ? Number.NaN : Number(monthParam);
  const selectedMonth =
    Number.isInteger(parsedMonth) && parsedMonth >= 0 && parsedMonth <= 11
      ? parsedMonth
      : new Date().getMonth();
  const { user, checking } = useFeeTrackAuth();
  const [dashboardError, setDashboardError] = useState("");
  const [stats, setStats] = useState<{
    loaded: boolean;
    rate: number;
    pendingStudents: number;
    pendingAmount: number;
    totalCollected: number;
    activeStudents: number;
    branches: BranchSummary[];
  }>({
    loaded: false,
    rate: 0,
    pendingStudents: 0,
    pendingAmount: 0,
    totalCollected: 0,
    activeStudents: 0,
    branches: [],
  });
  const [operations, setOperations] = useState<OperationsState>({
    loading: true,
    year: selectedYear,
    eventItems: null,
    eventPendingAmount: null,
    paymentProofs: null,
    admissions: null,
    orders: null,
    blackBeltAttention: null,
  });
  const [operationsReloadKey, setOperationsReloadKey] = useState(0);

  useEffect(() => {
    if (checking || !user) return;
    let active = true;
    let retryTimeoutId: number | undefined;

    const loadDashboardStats = async () => {
      if (retryTimeoutId) {
        window.clearTimeout(retryTimeoutId);
        retryTimeoutId = undefined;
      }
      try {
        const [mp, hero] = await Promise.all([
          getDashboardStats("MPSC", selectedMonth, false, selectedYear),
          getDashboardStats("Herohalli", selectedMonth, false, selectedYear),
        ]);
        if (!active) return;
        const totalCollected = mp.totalCollected + hero.totalCollected;
        const totalPendingAmt = mp.pendingAmount + hero.pendingAmount;
        const expected = totalCollected + totalPendingAmt;
        const rate = expected > 0 ? Math.round((totalCollected / expected) * 100) : 0;
        setDashboardError("");
        setStats({
          loaded: true,
          rate,
          pendingStudents: mp.pendingCount + hero.pendingCount,
          pendingAmount: totalPendingAmt,
          totalCollected,
          activeStudents: mp.activeStudents + hero.activeStudents,
          branches: [
            { ...mp, branch: "MPSC", label: "MP Sports Club", href: studentHref("MPSC", selectedYear, selectedMonth) },
            { ...hero, branch: "Herohalli", label: "Herohalli", href: studentHref("Herohalli", selectedYear, selectedMonth) },
          ],
        });
      } catch (error) {
        if (!active) return;
        setDashboardError(error instanceof Error ? error.message : "Dashboard stats could not be loaded.");
        setStats((current) => ({ ...current, loaded: false }));
        retryTimeoutId = window.setTimeout(loadDashboardStats, DASHBOARD_RETRY_DELAY_MS);
      }
    };

    void loadDashboardStats();
    return () => {
      active = false;
      if (retryTimeoutId) window.clearTimeout(retryTimeoutId);
    };
  }, [checking, selectedMonth, selectedYear, user]);

  useEffect(() => {
    if (checking || !user) return;
    let active = true;
    const loadOperations = async () => {
      const results = await Promise.allSettled([
        getEventCollections("Overall", selectedYear),
        getPaymentVerifications("Overall"),
        getAdmissionDashboard("pending"),
        getShopOrders(),
        getBBCandidates(),
      ]);
      if (!active) return;
      const [eventResult, proofResult, admissionResult, orderResult, blackBeltResult] = results;
      setOperations({
        loading: false,
        year: selectedYear,
        eventItems: eventResult.status === "fulfilled" ? eventResult.value.events || [] : null,
        eventPendingAmount:
          eventResult.status === "fulfilled" ? Number(eventResult.value.totals?.pending ?? 0) : null,
        paymentProofs: proofResult.status === "fulfilled" ? proofResult.value.length : null,
        admissions:
          admissionResult.status === "fulfilled" ? admissionResult.value.applications.length : null,
        orders: orderResult.status === "fulfilled" ? countOrdersNeedingAction(orderResult.value) : null,
        blackBeltAttention:
          blackBeltResult.status === "fulfilled" ? countBlackBeltAttention(blackBeltResult.value) : null,
      });
    };
    void loadOperations();
    return () => {
      active = false;
    };
  }, [checking, selectedYear, user, operationsReloadKey]);

  if (checking || !user) {
    return <SkeletonDashboard />;
  }

  const monthLabel = new Date(selectedYear, selectedMonth, 1).toLocaleString("en-IN", {
    month: "short",
    year: "numeric",
  });
  const branches = (stats.branches.length
    ? stats.branches
    : ([
        { branch: "MPSC", label: "MP Sports Club", href: studentHref("MPSC", selectedYear, selectedMonth), totalCollected: 0, pendingAmount: 0, paidCount: 0, pendingCount: 0, activeStudents: 0 },
        { branch: "Herohalli", label: "Herohalli", href: studentHref("Herohalli", selectedYear, selectedMonth), totalCollected: 0, pendingAmount: 0, paidCount: 0, pendingCount: 0, activeStudents: 0 },
      ] as BranchSummary[])
  )
    .slice()
    .sort((a, b) => b.pendingAmount - a.pendingAmount);

  const tournaments = operations.eventItems
    ? upcomingEvents(operations.eventItems, "tournament")
    : [];
  const examinations = operations.eventItems
    ? upcomingEvents(operations.eventItems, "examination")
    : [];
  const queue: ActionQueueItem[] = buildActionQueue({
    eventItems: operations.eventItems,
    eventPendingAmount: operations.eventPendingAmount,
    paymentProofs: operations.paymentProofs,
    admissions: operations.admissions,
    orders: operations.orders,
    blackBeltAttention: operations.blackBeltAttention,
  });
  const queueIncomplete = [
    operations.eventItems,
    operations.eventPendingAmount,
    operations.paymentProofs,
    operations.admissions,
    operations.orders,
    operations.blackBeltAttention,
  ].some((value) => value === null);
  const attentionCount = queue.length + (stats.pendingAmount > 0 ? 1 : 0);

  return (
    <PageTransition>
      <PageShell
        hud={{
          title: "Today",
          monthLabel,
          actions: <GlobalSearch />,
          bell: <NotificationBell />,
          account: <AccountMenu />,
        }}
      >
        {/* Command header */}
        <header className="workspace-head">
          <div className="min-w-[0px]">
            <div className="ws-eyebrow">
              <CalendarDays className="h-[12px] w-[12px]" aria-hidden="true" />
              {longDate()}
            </div>
            <h2 className="ws-title">
              {greeting()}, {getDisplayName(user)}.
            </h2>
            <p className="ws-sub">
              {dashboardError
                ? "Live fee totals are reconnecting — operational queues below stay available."
                : `Academy-wide view of ${branches.map((branch) => branch.label).join(" and ")}.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-[8px]">
            <Link href="/pending-fees" className="btn-primary tap-target inline-flex items-center gap-[7px]">
              <HandCoins className="h-[15px] w-[15px]" aria-hidden="true" />
              Record payment
            </Link>
            <Link href="/admissions" className="btn-ghost tap-target inline-flex items-center gap-[7px]">
              <UserPlus className="h-[15px] w-[15px]" aria-hidden="true" />
              Add student
            </Link>
            <Link href="/events?create=tournament" className="btn-ghost tap-target inline-flex items-center gap-[7px]">
              <Trophy className="h-[15px] w-[15px]" aria-hidden="true" />
              New tournament
            </Link>
            <Link href="/events?create=examination" className="btn-ghost tap-target inline-flex items-center gap-[7px]">
              <GraduationCap className="h-[15px] w-[15px]" aria-hidden="true" />
              New belt exam
            </Link>
          </div>
        </header>

        {dashboardError ? (
          <div className="inline-notice inline-notice--warning mb-[14px]" role="alert">
            <AlertCircle className="mt-[1px] h-[15px] w-[15px] flex-shrink-0" aria-hidden="true" />
            <div className="min-w-[0px]">
              <p className="font-semibold">Fee totals are waiting for the SKF-Karate backend.</p>
              <p className="mt-[2px] break-words">{dashboardError} Retrying automatically.</p>
            </div>
          </div>
        ) : null}

        {/* Needs your attention */}
        <section className="surface-card overflow-hidden" aria-label="Needs your attention">
          <div className="grid gap-0 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
            <div className="border-b border-[color:var(--color-hairline)] p-[18px] lg:border-b-0 lg:border-r">
              <div className="flex items-center justify-between gap-[8px]">
                <p className="ws-eyebrow !text-[color:var(--color-text-faint)]">Needs your attention</p>
                <span className="chip chip-brand">{attentionCount} open</span>
              </div>
              <p className="metric-value mt-[12px] !text-[color:var(--status-pending-text)]">
                {stats.loaded ? formatINR(stats.pendingAmount) : "—"}
              </p>
              <p className="mt-[6px] text-[12px] leading-[1.5] text-[color:var(--color-text-muted)]">
                {stats.loaded
                  ? `${num(stats.pendingStudents)} student${stats.pendingStudents === 1 ? "" : "s"} still pending for ${monthLabel}.`
                  : "Calculating current-month collections…"}
              </p>
              <div className="mt-[14px] flex items-center gap-[10px]">
                <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-[color:var(--chart-track)]" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-[linear-gradient(90deg,#e9eaee,#a6abb4)] transition-[width] duration-500"
                    style={{ width: `${Math.max(0, Math.min(100, stats.rate))}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] text-[color:var(--color-text-dim)]">{stats.loaded ? `${stats.rate}%` : "—"}</span>
              </div>
            </div>

            <div className="min-w-[0px]">
              <div className="flex items-center justify-between gap-[8px] border-b border-[color:var(--color-hairline)] px-[18px] py-[12px]">
                <p className="surface-title">Review queue</p>
                <button
                  type="button"
                  onClick={() => {
                    setOperations((current) => ({ ...current, loading: true }));
                    setOperationsReloadKey((key) => key + 1);
                  }}
                  disabled={operations.loading}
                  aria-label="Refresh operational queues"
                  className="tap-target inline-flex items-center gap-[5px] text-[11px] font-semibold text-[color:var(--color-text-muted)] transition-colors hover:text-[color:var(--color-text)] disabled:opacity-50"
                >
                  <RefreshCw className={`h-[12px] w-[12px] ${operations.loading ? "animate-spin" : ""}`} aria-hidden="true" />
                  Refresh
                </button>
              </div>

              {operations.loading ? (
                <div className="flex items-center gap-[9px] px-[18px] py-[22px] text-[12.5px] text-[color:var(--color-text-muted)]">
                  <Loader2 className="h-[15px] w-[15px] animate-spin" aria-hidden="true" />
                  Loading operational queues…
                </div>
              ) : queue.length ? (
                <ul>
                  {queue.map((item) => (
                    <li key={item.key}>
                      <button type="button" onClick={() => router.push(item.href)} className="list-row w-full text-left">
                        <span className="min-w-[0px] flex-1">
                          <span className="block text-[13px] font-semibold text-[color:var(--color-text)]">{item.label}</span>
                          <span className="block text-[11px] text-[color:var(--color-text-muted)]">{item.detail}</span>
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
              ) : (
                <div className="flex items-center gap-[9px] px-[18px] py-[22px] text-[12.5px] text-[color:var(--color-text-muted)]">
                  {queueIncomplete ? (
                    <>
                      <AlertCircle className="h-[15px] w-[15px]" aria-hidden="true" />
                      Some operational queues could not be loaded. Refresh to try again.
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-[15px] w-[15px] text-[color:var(--status-paid-text)]" aria-hidden="true" />
                      No pending operational reviews right now.
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Metric strip */}
        <div className="mt-[12px] grid grid-cols-2 gap-[10px] lg:grid-cols-4">
          <div className="metric">
            <span className="metric-label"><Wallet className="h-[13px] w-[13px]" aria-hidden="true" /> Collected</span>
            <span className="metric-value">{stats.loaded ? formatINR(stats.totalCollected) : "—"}</span>
            <span className="metric-note">{stats.loaded ? `${num(stats.activeStudents)} fee-active students` : "Awaiting data"}</span>
          </div>
          <div className="metric">
            <span className="metric-label"><AlertCircle className="h-[13px] w-[13px]" aria-hidden="true" /> Outstanding</span>
            <span className="metric-value !text-[color:var(--status-pending-text)]">{stats.loaded ? formatINR(stats.pendingAmount) : "—"}</span>
            <span className="metric-note">{stats.loaded ? `${num(stats.pendingStudents)} pending` : "Awaiting data"}</span>
          </div>
          <div className="metric">
            <span className="metric-label"><Users className="h-[13px] w-[13px]" aria-hidden="true" /> Students</span>
            <span className="metric-value">{stats.loaded ? num(stats.activeStudents) : "—"}</span>
            <span className="metric-note">Across both dojos</span>
          </div>
          <div className="metric">
            <span className="metric-label"><CheckCircle2 className="h-[13px] w-[13px]" aria-hidden="true" /> Collection rate</span>
            <span className="metric-value">{stats.loaded ? `${stats.rate}%` : "—"}</span>
            <span className="metric-note">{monthLabel} · paid ÷ expected</span>
          </div>
        </div>

        <div className="mt-[12px] grid gap-[12px] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          {/* Branch snapshot */}
          <section className="surface-card" aria-label="Branch snapshot">
            <div className="surface-head">
              <div>
                <p className="surface-title">Branch snapshot</p>
                <p className="surface-meta">Highest outstanding first</p>
              </div>
              <span className="chip">{monthLabel}</span>
            </div>
            <div className="divide-y divide-[color:var(--color-hairline)]">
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
                      <span className="font-mono text-[10.5px] text-[color:var(--color-text-muted)]">{rate}%</span>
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

        {/* Footer shortcuts */}
        <div className="mt-[12px] grid gap-[10px] sm:grid-cols-2">
          <Link href="/birthdays" className="surface-card flex items-center gap-[11px] p-[14px] transition-colors hover:border-[color:var(--color-accent-border)]">
            <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)]">
              <Cake className="h-[16px] w-[16px]" aria-hidden="true" />
            </span>
            <span className="min-w-[0px] flex-1">
              <span className="block text-[13px] font-semibold text-[color:var(--color-text)]">Birthdays</span>
              <span className="block text-[11px] text-[color:var(--color-text-muted)]">Today, this week and the year ahead</span>
            </span>
            <ArrowRight className="h-[14px] w-[14px] text-[color:var(--color-text-faint)]" aria-hidden="true" />
          </Link>
          <Link href="/performance" className="surface-card flex items-center gap-[11px] p-[14px] transition-colors hover:border-[color:var(--color-accent-border)]">
            <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)]">
              <Trophy className="h-[16px] w-[16px]" aria-hidden="true" />
            </span>
            <span className="min-w-[0px] flex-1">
              <span className="block text-[13px] font-semibold text-[color:var(--color-text)]">Performance</span>
              <span className="block text-[11px] text-[color:var(--color-text-muted)]">Rankings, recognition and sporting credits</span>
            </span>
            <ArrowRight className="h-[14px] w-[14px] text-[color:var(--color-text-faint)]" aria-hidden="true" />
          </Link>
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
