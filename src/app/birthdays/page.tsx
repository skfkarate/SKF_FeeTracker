"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  ChevronRight,
  Gift,
  Loader2,
  RefreshCw,
  Sparkles,
  Trophy,
} from "lucide-react";

import AccountMenu from "@/components/common/AccountMenu";
import FeeYearSelector from "@/components/common/FeeYearSelector";
import GlobalSearch from "@/components/common/GlobalSearch";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import {
  getEventCollections,
  getStudents,
  type EventCollectionItem,
  type Student,
} from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { getCurrentFeeYear } from "@/lib/fee-year";
import {
  buildBirthdayItems,
  buildEventItems,
  daysUntil,
  formatDate,
  startOfToday,
  type TimelineItem,
} from "@/lib/timeline";

type BranchFilter = "all" | "MPSC" | "Herohalli";

const BRANCH_FILTERS: Array<{ value: BranchFilter; label: string }> = [
  { value: "all", label: "All branches" },
  { value: "MPSC", label: "MPSC" },
  { value: "Herohalli", label: "Herohalli" },
];

function relativeLabel(date: Date) {
  const days = daysUntil(date);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `In ${days} days`;
  return `${Math.abs(days)} days ago`;
}

function eventMatchesBranch(item: TimelineItem, branch: BranchFilter) {
  if (branch === "all") return true;
  const label = item.meta.split("•")[0]?.trim();
  return label === branch || label === "All Branch";
}

function sortByDate(items: TimelineItem[]) {
  return [...items].sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.title.localeCompare(b.title),
  );
}

export default function BirthdaysPage() {
  const { user, checking } = useFeeTrackAuth();
  const [year, setYear] = useState(getCurrentFeeYear());
  const [branch, setBranch] = useState<BranchFilter>("all");
  const [events, setEvents] = useState<EventCollectionItem[]>([]);
  const [mpscStudents, setMpscStudents] = useState<Student[]>([]);
  const [herohalliStudents, setHerohalliStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const requestYearRef = useRef(0);

  const loadData = useCallback(async (force = false) => {
    if (!user) return;
    requestYearRef.current = year;
    if (force) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const currentMonth = new Date().getMonth();
      const [eventData, mpsc, herohalli] = await Promise.all([
        getEventCollections("Overall", year, force),
        getStudents("MPSC", currentMonth, force, year),
        getStudents("Herohalli", currentMonth, force, year),
      ]);
      if (requestYearRef.current !== year) return;
      setEvents(eventData.events || []);
      setMpscStudents(mpsc);
      setHerohalliStudents(herohalli);
    } catch (err) {
      if (requestYearRef.current !== year) return;
      setError(err instanceof Error ? err.message : "Birthdays could not be loaded.");
    } finally {
      if (requestYearRef.current === year) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [user, year]);

  useEffect(() => {
    if (checking || !user) return;
    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      if (cancelled) return;
      void loadData(false);
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [checking, loadData, user]);

  const birthdays = useMemo(() => {
    const all = [
      ...buildBirthdayItems(year, "MPSC", mpscStudents),
      ...buildBirthdayItems(year, "Herohalli", herohalliStudents),
    ];
    return sortByDate(all.filter((item) => branch === "all" || item.branch === branch));
  }, [branch, herohalliStudents, mpscStudents, year]);

  const upcomingEvents = useMemo(() => {
    const items = buildEventItems(events).filter(
      (item) => item.date >= startOfToday() && eventMatchesBranch(item, branch),
    );
    return sortByDate(items);
  }, [branch, events]);

  const todayBirthdays = useMemo(
    () => birthdays.filter((item) => daysUntil(item.date) === 0),
    [birthdays],
  );
  const weekBirthdays = useMemo(
    () => birthdays.filter((item) => {
      const days = daysUntil(item.date);
      return days > 0 && days <= 7;
    }),
    [birthdays],
  );
  const laterBirthdays = useMemo(
    () => birthdays.filter((item) => daysUntil(item.date) > 7),
    [birthdays],
  );
  const pastBirthdays = useMemo(
    () => [...birthdays].reverse().filter((item) => daysUntil(item.date) < 0),
    [birthdays],
  );

  const stats = useMemo(() => ({
    today: todayBirthdays.length,
    week: weekBirthdays.length,
    nextThirtyDays: birthdays.filter((item) => {
      const days = daysUntil(item.date);
      return days >= 0 && days <= 30;
    }).length,
    events: upcomingEvents.length,
  }), [birthdays, todayBirthdays.length, upcomingEvents.length, weekBirthdays.length]);

  return (
    <PageShell
      hud={{
        title: "Birthdays",
        monthLabel: `Season ${year}`,
        backHref: "/dashboard",
        actions: <GlobalSearch />,
        bell: <NotificationBell />,
        account: <AccountMenu />,
      }}
    >
      <header className="mb-[24px] flex flex-col gap-[20px] lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[color:var(--color-text-dim)]">
            Student celebrations
          </p>
          <h2 className="mt-[8px] font-sans text-[clamp(1.35rem,1rem+1vw,2rem)] font-semibold text-[color:var(--color-text)]">
            Wish the athlete, plan the event
          </h2>
          <p className="mt-[8px] max-w-xl text-sm text-[color:var(--color-text-dim)]">
            Every student birthday for {year} alongside the upcoming SKF events.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-[8px] sm:grid-cols-4">
          <Metric label="Today" value={stats.today} />
          <Metric label="This week" value={stats.week} />
          <Metric label="Next 30 days" value={stats.nextThirtyDays} />
          <Metric label="Upcoming events" value={stats.events} />
        </div>
      </header>

      <section className="card-panel mb-[24px] p-[16px]">
        <div className="grid min-w-[0px] grid-cols-[minmax(0,1fr)] gap-[12px] md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="flex min-w-[0px] flex-wrap gap-[8px]" role="group" aria-label="Filter by branch">
            {BRANCH_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setBranch(item.value)}
                aria-pressed={branch === item.value}
                className={`min-h-[44px] whitespace-nowrap rounded-full border px-[16px] text-xs font-semibold transition-colors ${
                  branch === item.value
                    ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)]"
                    : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] hover:border-[color:var(--color-hairline)] hover:text-[color:var(--color-text)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <FeeYearSelector year={year} onChange={setYear} className="w-full min-w-[0px]" />
          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={refreshing}
            className="inline-flex min-h-[44px] items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[16px] text-sm font-semibold text-[color:var(--color-text)] hover:border-[color:var(--color-hairline)] disabled:opacity-60"
          >
            <RefreshCw className={`h-[16px] w-[16px] ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </section>

      {error ? (
        <div className="mb-[24px] flex items-start gap-[12px] rounded-lg border border-[color:var(--color-hairline-strong)] bg-[color:var(--color-well)] p-[16px] text-sm text-[color:var(--color-text)]">
          <AlertCircle className="mt-[2px] h-[16px] w-[16px] flex-shrink-0" />
          <div className="min-w-[0px] flex-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void loadData(true)}
              className="tap-target mt-[12px] inline-flex min-h-[44px] items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs font-semibold text-[color:var(--color-text-dim)] hover:text-[color:var(--color-text)]"
            >
              <RefreshCw className="h-[14px] w-[14px]" aria-hidden="true" />
              Retry
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-[color:var(--color-hairline)] bg-[color:var(--color-well)]">
          <Loader2 className="h-[24px] w-[24px] animate-spin text-[color:var(--color-text-dim)]" />
        </div>
      ) : (
        <div className="grid min-w-[0px] grid-cols-[minmax(0,1fr)] gap-[24px] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="space-y-[24px]">
            <BirthdaySection
              title="Today"
              icon={<Sparkles className="h-[16px] w-[16px]" />}
              items={todayBirthdays}
              emptyText="No birthdays today."
            />
            <BirthdaySection
              title="Next 7 days"
              icon={<Gift className="h-[16px] w-[16px]" />}
              items={weekBirthdays}
              emptyText="No birthdays in the next week."
            />
            <BirthdaySection
              title="Later this year"
              icon={<CalendarDays className="h-[16px] w-[16px]" />}
              items={laterBirthdays}
              emptyText={`No more birthdays recorded for ${year}.`}
            />
            {pastBirthdays.length ? (
              <BirthdaySection
                title="Earlier this year"
                icon={<Gift className="h-[16px] w-[16px]" />}
                items={pastBirthdays}
                emptyText="No earlier birthdays."
              />
            ) : null}
          </div>

          <section className="min-w-[0px]">
            <div className="mb-[12px] flex items-center gap-[12px]">
              <Trophy className="h-[16px] w-[16px] text-[color:var(--color-text-dim)]" />
              <h2 className="text-sm font-semibold uppercase tracking-widest text-[color:var(--color-text-dim)]">
                Upcoming events
              </h2>
            </div>
            {upcomingEvents.length ? (
              <div className="space-y-[12px]">
                {upcomingEvents.map((item) => (
                  <EventRow key={item.id} item={item} />
                ))}
              </div>
            ) : (
              <EmptyCard text={`No upcoming events for ${branch === "all" ? "any branch" : branch}.`} />
            )}
            <Link
              href="/notification-timeline"
              className="mt-[12px] inline-flex min-h-[44px] items-center gap-[6px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[16px] text-xs font-semibold text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)]"
            >
              Full notification timeline
              <ChevronRight className="h-[14px] w-[14px]" aria-hidden="true" />
            </Link>
          </section>
        </div>
      )}
    </PageShell>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[16px] py-[12px] text-right">
      <p className="text-lg font-semibold text-[color:var(--color-text)]">{value}</p>
      <p className="mt-[4px] text-xs font-semibold uppercase tracking-widest text-[color:var(--color-text-faint)]">
        {label}
      </p>
    </div>
  );
}

function BirthdaySection({
  title,
  icon,
  items,
  emptyText,
}: {
  title: string;
  icon: ReactNode;
  items: TimelineItem[];
  emptyText: string;
}) {
  return (
    <section className="min-w-[0px]">
      <div className="mb-[12px] flex items-center gap-[12px]">
        <span className="text-[color:var(--color-text-dim)]">{icon}</span>
        <h2 className="text-sm font-semibold uppercase tracking-widest text-[color:var(--color-text-dim)]">
          {title}
        </h2>
        <span className="rounded-full border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[8px] py-[2px] text-[10px] font-semibold text-[color:var(--color-text-dim)]">
          {items.length}
        </span>
      </div>
      {items.length ? (
        <div className="space-y-[12px]">
          {items.map((item) => (
            <BirthdayRow key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <EmptyCard text={emptyText} />
      )}
    </section>
  );
}

function BirthdayRow({ item }: { item: TimelineItem }) {
  const relative = relativeLabel(item.date);
  const highlight = daysUntil(item.date) === 0;
  return (
    <Link
      href={item.href || "/dashboard"}
      className={`group flex min-w-[0px] items-start gap-[12px] rounded-xl border p-[16px] transition-colors ${
        highlight
          ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-accent-dim)]"
          : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)] hover:border-[color:var(--color-accent-border)]"
      }`}
    >
      <span className="flex h-[44px] w-[44px] flex-shrink-0 items-center justify-center rounded-lg border border-[color:var(--color-accent-border)] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)]">
        <Gift className="h-[16px] w-[16px]" aria-hidden="true" />
      </span>
      <span className="min-w-[0px] flex-1">
        <span className="flex flex-wrap items-center gap-[8px]">
          <span className="text-base font-semibold text-[color:var(--color-text)]">{item.title}</span>
          <span className="rounded-full border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[8px] py-[2px] text-[10px] font-semibold uppercase tracking-widest text-[color:var(--color-text-dim)]">
            {item.branch}
          </span>
        </span>
        <span className="mt-[4px] block text-xs text-[color:var(--color-text-dim)]">
          {formatDate(item.date)}
          {item.turning ? ` • Turns ${item.turning}` : ""}
          {item.detail ? ` • ${item.detail}` : ""}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-[6px] text-right">
        <span className={`text-xs font-semibold ${highlight ? "text-[color:var(--color-text)]" : "text-[color:var(--color-text-dim)]"}`}>
          {relative}
        </span>
        <ChevronRight
          className="h-[14px] w-[14px] text-[color:var(--color-text-faint)] transition-transform group-hover:translate-x-[2px]"
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}

function EventRow({ item }: { item: TimelineItem }) {
  return (
    <Link
      href={item.href || "/events"}
      className="group flex min-w-[0px] flex-col gap-[12px] rounded-xl border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[16px] transition-colors hover:border-[color:var(--color-accent-border)] sm:flex-row sm:items-start"
    >
      <span className="flex h-[44px] w-[44px] flex-shrink-0 items-center justify-center rounded-lg border border-[color:var(--color-accent-border)] bg-[color:var(--color-accent)] text-[color:var(--color-accent-ink)]">
        <Trophy className="h-[16px] w-[16px]" aria-hidden="true" />
      </span>
      <span className="min-w-[0px] flex-1">
        <span className="flex flex-wrap items-center gap-[8px]">
          <span className="rounded-full border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[8px] py-[2px] text-[10px] font-semibold uppercase tracking-widest text-[color:var(--color-text-dim)]">
            {item.category}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--color-text-dim)]">
            {item.status}
          </span>
        </span>
        <span className="mt-[8px] block text-base font-semibold text-[color:var(--color-text)]">
          {item.title}
        </span>
        <span className="mt-[4px] block text-xs text-[color:var(--color-text-dim)]">{item.meta}</span>
      </span>
      <span className="flex shrink-0 items-center gap-[6px] sm:flex-col sm:items-end">
        <span className="text-sm font-semibold text-[color:var(--color-text)]">{formatDate(item.date)}</span>
        <span className="text-xs text-[color:var(--color-text-dim)]">{relativeLabel(item.date)}</span>
      </span>
    </Link>
  );
}

function EmptyCard({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[24px] text-center">
      <p className="text-xs text-[color:var(--color-text-dim)]">{text}</p>
    </div>
  );
}
