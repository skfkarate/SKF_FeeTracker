"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  Coins,
  GraduationCap,
  Loader2,
  Medal,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";

import GlobalSearch from "@/components/common/GlobalSearch";
import AccountMenu from "@/components/common/AccountMenu";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { getEventCollections, searchStudents, type EventCollectionItem } from "@/lib/api";
import { getCurrentFeeYear } from "@/lib/fee-year";

type Snapshot = {
  loading: boolean;
  students: number | null;
  tournaments: number | null;
  examinations: number | null;
  published: number | null;
};

const YEAR = getCurrentFeeYear();

export default function PerformancePage() {
  const { user, checking } = useFeeTrackAuth();
  const [role, setRole] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot>({
    loading: true,
    students: null,
    tournaments: null,
    examinations: null,
    published: null,
  });

  useEffect(() => {
    let active = true;
    fetch("/api/feetrack/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { authenticated?: boolean; role?: string }) => {
        if (active && data.authenticated) setRole(String(data.role || ""));
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (checking || !user) return;
    let active = true;
    Promise.allSettled([
      searchStudents({ page: 1, pageSize: 1 }),
      getEventCollections("Overall", YEAR),
    ]).then(([studentsResult, eventsResult]) => {
      if (!active) return;
      const events: EventCollectionItem[] =
        eventsResult.status === "fulfilled" ? eventsResult.value.events ?? [] : [];
      const isTournament = (type: string) => type.toLowerCase() === "tournament";
      const isExam = (type: string) => /grading|belt|exam/.test(type.toLowerCase());
      setSnapshot({
        loading: false,
        students: studentsResult.status === "fulfilled" ? studentsResult.value.total : null,
        tournaments: eventsResult.status === "fulfilled" ? events.filter((item) => isTournament(item.event.type)).length : null,
        examinations: eventsResult.status === "fulfilled" ? events.filter((item) => isExam(item.event.type)).length : null,
        published: eventsResult.status === "fulfilled"
          ? events.filter((item) => item.event.isResultsPublished || item.event.resultsAppliedAt).length
          : null,
      });
    });
    return () => {
      active = false;
    };
  }, [checking, user]);

  const isAdmin = role.toLowerCase() === "admin";

  const cards = useMemo(
    () => [
      {
        title: "Ranking authority",
        description: "Live legacy totals, contribution breakdown and a read-only V3 preview.",
        href: "/rankings",
        icon: Trophy,
        meta: "Active ranking · V3 preview inactive",
      },
      {
        title: "Recognition",
        description: "Outstanding performer nominations, evidence and approvals.",
        href: "/recognition",
        icon: Award,
        meta: "Nomination queue",
      },
      {
        title: "Belt progression",
        description: "Open a student workspace for examination attempts and earned belts.",
        href: "/students",
        icon: GraduationCap,
        meta: "Per-student journey",
      },
      {
        title: "Achievements",
        description: "Tournament medals, results and verified recognition per athlete.",
        href: "/students",
        icon: Medal,
        meta: "Historical records",
      },
      {
        title: "Sporting credits",
        description: "Reward points and spendable credits are held inside each student workspace.",
        href: "/students",
        icon: Coins,
        meta: "Spendable rewards",
      },
      {
        title: "Event results",
        description: "Publish and review tournament and examination outcomes.",
        href: "/events",
        icon: Sparkles,
        meta: `${YEAR} event year`,
      },
    ],
    [],
  );

  return (
    <PageShell
      hud={{
        title: "Performance",
        actions: <GlobalSearch />,
        bell: <NotificationBell />,
        account: <AccountMenu />,
      }}
    >
      <div className="workspace-head">
        <div>
          <p className="ws-eyebrow">Performance</p>
          <h2 className="ws-title">Rankings, recognition and sporting history</h2>
          <p className="ws-sub">
            Keep active rankings, historical records and spendable rewards clearly separated.
            Nothing here activates a new ranking policy.
          </p>
        </div>
      </div>

      <div className="mb-[14px] grid grid-cols-2 gap-[10px] lg:grid-cols-4">
        <div className="metric">
          <span className="metric-label"><Users className="h-[13px] w-[13px]" aria-hidden="true" /> Athletes</span>
          <span className="metric-value">
            {snapshot.loading ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" /> : (snapshot.students ?? "—")}
          </span>
          <span className="metric-note">Discoverable records</span>
        </div>
        <div className="metric">
          <span className="metric-label"><Trophy className="h-[13px] w-[13px]" aria-hidden="true" /> Tournaments</span>
          <span className="metric-value">{snapshot.loading ? "—" : (snapshot.tournaments ?? "—")}</span>
          <span className="metric-note">{YEAR}</span>
        </div>
        <div className="metric">
          <span className="metric-label"><GraduationCap className="h-[13px] w-[13px]" aria-hidden="true" /> Examinations</span>
          <span className="metric-value">{snapshot.loading ? "—" : (snapshot.examinations ?? "—")}</span>
          <span className="metric-note">{YEAR}</span>
        </div>
        <div className="metric">
          <span className="metric-label"><BarChart3 className="h-[13px] w-[13px]" aria-hidden="true" /> Published</span>
          <span className="metric-value">{snapshot.loading ? "—" : (snapshot.published ?? "—")}</span>
          <span className="metric-note">Results made public</span>
        </div>
      </div>

      <section className="surface-card mb-[12px] p-[16px]" aria-label="Ranking status">
        <div className="flex flex-wrap items-start justify-between gap-[12px]">
          <div className="min-w-[0px] max-w-[70ch]">
            <p className="surface-title flex items-center gap-[7px]">
              <ShieldCheck className="h-[15px] w-[15px] text-[color:var(--status-paid-text)]" aria-hidden="true" />
              Ranking integrity
            </p>
            <p className="surface-meta mt-[5px]">
              The legacy ranking table is the active authority. The V3 shadow model is visible to
              admins as a read-only preview and is <strong className="text-[color:var(--color-text)]">not active</strong>.
              Sporting credits are a separate spendable reward balance and never count as ranking points.
            </p>
          </div>
          <Link href="/rankings" className="btn-ghost tap-target inline-flex items-center gap-[6px]">
            Open rankings <ArrowRight className="h-[13px] w-[13px]" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="grid gap-[10px] sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              href={card.href}
              className="surface-card group flex flex-col p-[16px] transition-colors hover:border-[color:var(--color-accent-border)]"
            >
              <span className="mb-[12px] grid h-[38px] w-[38px] place-items-center rounded-[10px] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)]">
                <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
              </span>
              <span className="text-[13.5px] font-semibold text-[color:var(--color-text)]">{card.title}</span>
              <span className="mt-[3px] text-[11.5px] leading-[1.5] text-[color:var(--color-text-muted)]">{card.description}</span>
              <span className="mt-[12px] flex items-center justify-between gap-[8px]">
                <span className="text-[10px] uppercase tracking-[0.1em] text-[color:var(--color-text-faint)]">{card.meta}</span>
                <ArrowRight className="h-[14px] w-[14px] text-[color:var(--color-text-faint)] transition-transform group-hover:translate-x-[2px]" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </div>

      {isAdmin ? (
        <p className="mt-[14px] text-[11px] text-[color:var(--color-text-faint)]">
          Admin diagnostics remain inside the ranking workspace. Nothing on this page can publish or
          activate a ranking policy.
        </p>
      ) : null}
    </PageShell>
  );
}
