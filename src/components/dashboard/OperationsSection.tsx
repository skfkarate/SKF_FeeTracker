"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  GraduationCap,
  HandCoins,
  Loader2,
  RefreshCw,
  Trophy,
  UserPlus,
} from "lucide-react";

import LedgerRow from "@/components/ui/LedgerRow";
import StatusPill, { type LedgerStatus } from "@/components/ui/StatusPill";
import { daysUntil } from "@/lib/timeline";

import type { ActionQueueItem, UpcomingEvent } from "./operations";

const QUICK_ACTIONS = [
  // The events workspace does not read query hints, so both creation actions
  // land on /events and rely on the page's own create form.
  { href: "/events", label: "New tournament", icon: Trophy },
  { href: "/events", label: "New examination", icon: GraduationCap },
  { href: "/admissions", label: "New admission", icon: UserPlus },
  { href: "/pending-fees", label: "Record payment", icon: HandCoins },
];

function titleCase(value: string) {
  return value
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function eventStatus(status: string): { status: LedgerStatus; label: string } {
  const normalized = status.toLowerCase();
  if (normalized === "completed") return { status: "paid", label: titleCase(status) };
  if (normalized === "ongoing") return { status: "verifying", label: titleCase(status) };
  if (normalized === "draft") return { status: "neutral", label: titleCase(status) };
  if (normalized === "cancelled" || normalized === "canceled") {
    return { status: "rejected", label: titleCase(status) };
  }
  return { status: "due", label: titleCase(status) };
}

function relativeDay(date: Date) {
  const days = daysUntil(date);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `In ${days} days`;
  return "";
}

function ScheduleGroup({
  title,
  icon,
  events,
  emptyText,
  onOpen,
}: {
  title: string;
  icon: ReactNode;
  events: UpcomingEvent[];
  emptyText: string;
  onOpen: () => void;
}) {
  return (
    <div className="min-w-[0px]">
      <div className="mb-[8px] flex items-center gap-[8px]">
        <span className="text-[color:var(--color-text-dim)]">{icon}</span>
        <h3 className="eyebrow text-[color:var(--color-text-faint)]">{title}</h3>
      </div>
      {events.length ? (
        <div className="space-y-[8px]">
          {events.map((event, index) => {
            const pill = eventStatus(event.status);
            const relative = relativeDay(event.date);
            return (
              <LedgerRow
                key={event.id}
                index={index}
                title={event.name}
                subtitle={`${event.typeLabel} · ${event.branch}${relative ? ` · ${relative}` : ""}`}
                idLabel={event.dateLabel.toUpperCase()}
                trailing={<StatusPill status={pill.status} label={pill.label} />}
                onClick={onOpen}
              />
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[16px] py-[20px] text-sm text-[color:var(--color-text-dim)]">
          {emptyText}
        </p>
      )}
    </div>
  );
}

export default function OperationsSection({
  loading,
  eventsAvailable,
  tournaments,
  examinations,
  queue,
  queueIncomplete,
  year,
  onRefresh,
}: {
  loading: boolean;
  eventsAvailable: boolean;
  tournaments: UpcomingEvent[];
  examinations: UpcomingEvent[];
  queue: ActionQueueItem[];
  queueIncomplete: boolean;
  year: number;
  onRefresh: () => void;
}) {
  const router = useRouter();

  return (
    <section className="mt-[24px]">
      <div className="mb-[12px] flex flex-wrap items-end justify-between gap-[12px]">
        <div className="min-w-[0px]">
          <p className="eyebrow text-[color:var(--color-text-faint)]">Operations</p>
          <h2 className="font-display mt-[4px] text-[clamp(1.05rem,1rem+0.35vw,1.3rem)] text-[color:var(--color-text)]">
            Tournaments, examinations and approvals
          </h2>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="tap-target inline-flex min-h-[44px] items-center justify-center gap-[8px] rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-xs font-semibold text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)] disabled:opacity-60"
        >
          <RefreshCw className={`h-[14px] w-[14px] ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      <div className="mb-[12px] flex flex-wrap gap-[8px]">
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.label}
              href={action.href}
              className="tap-target inline-flex min-h-[44px] items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] text-xs font-semibold text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)]"
            >
              <Icon className="h-[14px] w-[14px]" aria-hidden="true" />
              {action.label}
            </Link>
          );
        })}
      </div>

      {loading ? (
        <div className="hud-panel flex min-h-[180px] items-center justify-center gap-[10px] p-[20px] text-sm text-[color:var(--color-text-dim)]">
          <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
          Loading operations...
        </div>
      ) : (
        <div className="grid min-w-[0px] grid-cols-[minmax(0,1fr)] gap-[12px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="hud-panel space-y-[20px] p-[16px] sm:p-[20px]">
            <ScheduleGroup
              title="Upcoming tournaments"
              icon={<Trophy className="h-[15px] w-[15px]" aria-hidden="true" />}
              events={tournaments}
              emptyText={eventsAvailable
                ? `No upcoming tournaments in ${year}.`
                : "Tournament schedule could not be loaded. Refresh to try again."}
              onOpen={() => router.push("/events")}
            />
            <ScheduleGroup
              title="Upcoming examinations"
              icon={<GraduationCap className="h-[15px] w-[15px]" aria-hidden="true" />}
              events={examinations}
              emptyText={eventsAvailable
                ? `No upcoming examinations in ${year}.`
                : "Examination schedule could not be loaded. Refresh to try again."}
              onOpen={() => router.push("/events")}
            />
          </div>

          <div className="hud-panel p-[16px] sm:p-[20px]">
            <div className="mb-[8px] flex items-center justify-between gap-[8px]">
              <h3 className="eyebrow text-[color:var(--color-text-faint)]">Action queue</h3>
              {queue.length ? (
                <span className="eyebrow text-[color:var(--color-text-faint)]">{queue.length} open</span>
              ) : null}
            </div>
            {queue.length ? (
              <div className="space-y-[8px]">
                {queue.map((item, index) => (
                  <LedgerRow
                    key={item.key}
                    index={index}
                    title={item.label}
                    subtitle={item.detail}
                    amount={item.value}
                    amountLabel={item.valueLabel}
                    trailing={
                      <ArrowUpRight
                        className="h-[16px] w-[16px] text-[color:var(--color-text-faint)]"
                        aria-hidden="true"
                      />
                    }
                    onClick={() => router.push(item.href)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[16px] py-[20px] text-sm text-[color:var(--color-text-dim)]">
                {queueIncomplete
                  ? "Some operational queues could not be loaded. Refresh to try again."
                  : "No pending operational reviews right now."}
              </p>
            )}
            {queue.length > 0 && queueIncomplete ? (
              <p className="mt-[8px] text-xs text-[color:var(--color-text-faint)]">
                Some queues could not be loaded. Refresh to try again.
              </p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
