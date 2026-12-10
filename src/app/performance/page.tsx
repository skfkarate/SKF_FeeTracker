"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Award, Medal, Trophy, Users } from "lucide-react";

import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import StatusPill from "@/components/ui/StatusPill";
import { getEventCollections, searchStudents } from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { getCurrentFeeYear } from "@/lib/fee-year";
import { canAccess } from "@/lib/navigation";

type Snapshot = {
  students: number | null;
  tournaments: number | null;
  examinations: number | null;
  published: number | null;
};

const year = getCurrentFeeYear();

export default function PerformancePage() {
  const { user, role, checking } = useFeeTrackAuth();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    if (checking || !user) return;
    let active = true;
    void Promise.allSettled([searchStudents({ pageSize: 1 }), getEventCollections("Overall", year)])
      .then(([students, collections]) => {
        if (!active) return;
        const events = collections.status === "fulfilled" ? collections.value.events : null;
        const count = (matches: (event: NonNullable<typeof events>[number]["event"]) => boolean) =>
          Array.isArray(events) ? events.filter(({ event }) => matches(event)).length : null;
        setSnapshot({
          students: students.status === "fulfilled" ? students.value.total : null,
          tournaments: count((event) => event.type.toLowerCase() === "tournament"),
          examinations: count((event) => /grading|belt|exam/i.test(event.type)),
          published: count((event) => Boolean(event.isResultsPublished)),
        });
      });
    return () => { active = false; };
  }, [checking, user]);

  if (checking || !user) return null;

  return (
    <PageShell hud={{ title: "Performance", bell: <NotificationBell /> }}>
      <header className="workspace-head">
        <div><h1 className="ws-title">Performance</h1><p className="ws-sub">Rankings, achievements and belt progression</p></div>
      </header>
      <div className="grid gap-[16px] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="surface-card">
          <div className="surface-head flex-wrap">
            <div>
              <h2 className="surface-title">Academy rankings</h2>
              <p className="surface-meta">Legacy achievement points are the active ranking authority.</p>
            </div>
            <StatusPill status="paid" label="Legacy active" />
          </div>
          <a href="https://www.skfkarate.org/rankings" className="list-row">
            <Trophy size={18} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="list-row-title block">View current rankings</span>
              <span className="list-row-sub block">Published rankings and competition results</span>
            </span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <Link href="/students" className="list-row">
            <Users size={18} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="list-row-title block">Athlete journeys</span>
              <span className="list-row-sub block">Verified achievements, exams and sporting credit history</span>
            </span>
            <ArrowDownRight size={16} aria-hidden="true" />
          </Link>
          {canAccess("operator", role) && (
            <Link href="/recognition" className="list-row">
              <Award size={18} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="list-row-title block">Recognition</span>
                <span className="list-row-sub block">Outstanding performer nominations and reviews</span>
              </span>
              <ArrowDownRight size={16} aria-hidden="true" />
            </Link>
          )}
          {canAccess("manager", role) && (
            <Link href="/rankings" className="list-row">
              <Medal size={18} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="list-row-title block">Ranking diagnostics</span>
                <span className="list-row-sub block">Compare the inactive V3 preview with legacy results</span>
              </span>
              <StatusPill status="neutral" label="V3 inactive" />
            </Link>
          )}
        </section>
        <section className="surface-card self-start">
          <div className="surface-head"><h2 className="surface-title">{year} sporting activity</h2></div>
          <dl>
            {[
              ["Student records", snapshot?.students],
              ["Tournaments", snapshot?.tournaments],
              ["Examinations", snapshot?.examinations],
              ["Events with published results", snapshot?.published],
            ].map(([label, count]) => (
              <div className="list-row justify-between" key={label}>
                <dt className="text-sm">{label}</dt>
                <dd className="numeric text-lg" aria-label={count == null ? "Unavailable" : undefined}>{count?.toLocaleString("en-IN") ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <section className="surface-card mt-[16px]" aria-label="Points and balances">
        <div className="surface-head"><h2 className="surface-title">Sporting points and reward balances</h2></div>
        <dl className="grid gap-[16px] p-[16px] sm:grid-cols-2 sm:p-[24px]">
          <div><dt className="font-semibold">Ranking points &amp; sporting credits</dt><dd className="surface-meta">Competitive results and training qualifications. The athlete journey shows the active and historical records.</dd></div>
          <div><dt className="font-semibold">Spendable rewards</dt><dd className="surface-meta">A separate reward balance shown on the student record where available.</dd></div>
        </dl>
      </section>
    </PageShell>
  );
}
