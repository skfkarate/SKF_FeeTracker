"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  LayoutGrid,
  Wallet,
} from "lucide-react";

import GlobalSearch from "@/components/common/GlobalSearch";
import AccountMenu from "@/components/common/AccountMenu";
import NotificationBell from "@/components/common/NotificationBell";
import { PageTransition } from "@/components/common/PageTransition";
import { SkeletonDashboard } from "@/components/common/Skeleton";
import OperationsSection from "@/components/dashboard/OperationsSection";
import {
  buildActionQueue,
  countBlackBeltAttention,
  countOrdersNeedingAction,
  upcomingEvents,
} from "@/components/dashboard/operations";
import LedgerRow from "@/components/ui/LedgerRow";
import MeterRing from "@/components/ui/MeterRing";
import PageShell from "@/components/ui/PageShell";
import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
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

function studentHref(branch: string, year: number, month: number) {
  return `/students/${branch}?month=${month}&year=${year}`;
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedYear = normalizeFeeYear(searchParams.get("year"));
  const monthParam = searchParams.get("month");
  const parsedMonth = monthParam === null ? Number.NaN : Number(monthParam);
  const selectedMonth = Number.isInteger(parsedMonth) && parsedMonth >= 0 && parsedMonth <= 11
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
            { ...mp, branch: "MPSC", label: "MP", href: studentHref("MPSC", selectedYear, selectedMonth) },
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

  /**
   * Operational queues are sourced only from real backend responses.
   *
   * Deliberately omitted because no aggregate backend state exists:
   * - Recent administrative activity: there is no admin activity-feed API.
   * - Certificates awaiting issuance: getEventCertificates is per event, so a
   *   dashboard total would require one request per event.
   * - Eligibility reviews: only per-event fee preview/sync responses expose
   *   `needsReview`, and syncing is a write action that must not run here.
   */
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
        eventPendingAmount: eventResult.status === "fulfilled"
          ? Number(eventResult.value.totals?.pending ?? 0)
          : null,
        paymentProofs: proofResult.status === "fulfilled" ? proofResult.value.length : null,
        admissions: admissionResult.status === "fulfilled" ? admissionResult.value.applications.length : null,
        orders: orderResult.status === "fulfilled" ? countOrdersNeedingAction(orderResult.value) : null,
        blackBeltAttention: blackBeltResult.status === "fulfilled"
          ? countBlackBeltAttention(blackBeltResult.value)
          : null,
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

  const monthLabel = new Date(selectedYear, selectedMonth, 1).toLocaleString("en-IN", { month: "short", year: "numeric" });
  const branches = (stats.branches.length
    ? stats.branches
    : ([
        { branch: "MPSC", label: "MP", href: studentHref("MPSC", selectedYear, selectedMonth), totalCollected: 0, pendingAmount: 0, paidCount: 0, pendingCount: 0 },
        { branch: "Herohalli", label: "Herohalli", href: studentHref("Herohalli", selectedYear, selectedMonth), totalCollected: 0, pendingAmount: 0, paidCount: 0, pendingCount: 0 },
      ] as BranchSummary[]))
    .slice()
    .sort((a, b) => b.pendingAmount - a.pendingAmount);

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
        <header className="mb-[16px]">
          <p className="eyebrow text-[color:var(--color-text-faint)]">{monthLabel}</p>
          <h2 className="font-display mt-[8px] text-[clamp(1.45rem,1.2rem+1vw,2rem)] leading-tight text-[color:var(--color-text)]">
            {greeting()}, {getDisplayName(user)}.
          </h2>
          <p className="mt-[4px] text-sm text-[color:var(--color-text-dim)]">
            Here is what needs attention across both dojos.
          </p>
        </header>

        {dashboardError ? (
          <div className="mb-[16px] flex items-start gap-[12px] rounded-xl border border-[color:var(--color-hairline-strong)] bg-[color:var(--color-glass-hover)] p-[16px] text-sm text-[color:var(--color-text)]">
            <AlertCircle className="mt-[2px] h-[16px] w-[16px] flex-shrink-0 text-[color:var(--color-text-dim)]" />
            <div className="min-w-[0px]">
              <p className="font-semibold">Dashboard stats are waiting for the SKF-Karate backend.</p>
              <p className="mt-[4px] break-words text-[color:var(--color-text-dim)]">{dashboardError}</p>
              <p className="mt-[4px] text-xs text-[color:var(--color-text-faint)]">Retrying automatically every few seconds.</p>
            </div>
          </div>
        ) : null}

        <section className="hud-panel p-[16px] sm:p-[20px]">
          <div className="flex flex-wrap items-center justify-between gap-[16px]">
            <div className="min-w-[0px]">
              <p className="eyebrow text-[color:var(--color-text-faint)]">Needs attention</p>
              <p className="display-number mt-[12px] break-words text-[40px] leading-[44px] text-[color:var(--status-pending-text)] sm:text-[52px] sm:leading-[56px]">
                {stats.loaded ? formatINR(stats.pendingAmount) : "—"}
              </p>
              <p className="mt-[12px] text-xs leading-relaxed text-[color:var(--color-text-dim)] sm:text-sm">
                {stats.loaded
                  ? `${num(stats.pendingStudents)} students pending across MPSC and Herohalli`
                  : "Calculating current month collections..."}
              </p>
            </div>
            <MeterRing
              value={stats.rate}
              caption="collection rate"
              tone="action"
            />
          </div>
        </section>

        <div className="mt-[12px] grid grid-cols-2 lg:grid-cols-4">
          <StatTile label="Collected" value={stats.loaded ? formatINR(stats.totalCollected) : "—"} tone="settled" icon={<Wallet className="h-[16px] w-[16px]" />} />
          <StatTile label="Pending" value={stats.loaded ? formatINR(stats.pendingAmount) : "—"} tone="overdue" icon={<AlertCircle className="h-[16px] w-[16px]" />} />
          <StatTile label="Students" value={stats.loaded ? num(stats.activeStudents) : "—"} icon={<LayoutGrid className="h-[16px] w-[16px]" />} />
          <StatTile label="Rate" value={stats.loaded ? `${stats.rate}%` : "—"} tone="action" icon={<Activity className="h-[16px] w-[16px]" />} />
        </div>

        <section className="mt-[24px]">
          <div className="mb-[12px] flex flex-wrap items-baseline justify-between gap-[8px]">
            <h2 className="font-display text-[clamp(1.05rem,1rem+0.35vw,1.3rem)] text-[color:var(--color-text)]">
              Branch run list
            </h2>
            <span className="eyebrow text-[color:var(--color-text-faint)]">Highest dues first</span>
          </div>

          <div className="space-y-[8px]">
            {branches.map((branch, index) => {
              const expected = branch.totalCollected + branch.pendingAmount;
              const rate = expected > 0 ? Math.round((branch.totalCollected / expected) * 100) : 0;
              return (
                <LedgerRow
                  key={branch.branch}
                  index={index}
                  title={branch.label}
                  subtitle={`${branch.paidCount} paid · ${branch.pendingCount} pending`}
                  idLabel={`BRANCH · ${monthLabel.toUpperCase()}`}
                  amount={stats.loaded ? formatINR(branch.pendingAmount) : "—"}
                  amountLabel="pending"
                  trailing={
                    <div className="flex items-center gap-[8px]">
                      <ArrowUpRight className="h-[16px] w-[16px] text-[color:var(--color-text-faint)]" aria-hidden="true" />
                      <StatusPill status="neutral" label={stats.loaded ? `${rate}%` : "..."} ariaLabel={`${rate}% branch collection rate`} />
                    </div>
                  }
                  onClick={() => router.push(branch.href)}
                />
              );
            })}
          </div>
        </section>

        <OperationsSection
          loading={operations.loading || operations.year !== selectedYear}
          eventsAvailable={operations.eventItems !== null}
          tournaments={operations.eventItems ? upcomingEvents(operations.eventItems, "tournament") : []}
          examinations={operations.eventItems ? upcomingEvents(operations.eventItems, "examination") : []}
          queue={buildActionQueue({
            eventItems: operations.eventItems,
            eventPendingAmount: operations.eventPendingAmount,
            paymentProofs: operations.paymentProofs,
            admissions: operations.admissions,
            orders: operations.orders,
            blackBeltAttention: operations.blackBeltAttention,
          })}
          queueIncomplete={[
            operations.eventItems,
            operations.eventPendingAmount,
            operations.paymentProofs,
            operations.admissions,
            operations.orders,
            operations.blackBeltAttention,
          ].some((value) => value === null)}
          year={selectedYear}
          onRefresh={() => {
            setOperations((current) => ({ ...current, loading: true }));
            setOperationsReloadKey((key) => key + 1);
          }}
        />
      </PageShell>
    </PageTransition>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<SkeletonDashboard />}>
      <DashboardContent />
    </Suspense>
  );
}
