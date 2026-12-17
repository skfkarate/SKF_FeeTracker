"use client";

import { normalizeFeeYear } from "@/lib/fee-year";
import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";

import ExaminationWorkspace from "@/components/tournament/ExaminationWorkspace";
import { useFeeTrackAuth } from "@/lib/client-auth";
import PageShell from "@/components/ui/PageShell";

/**
 * Belt examination management workspace.
 *
 * The detail experience lives in `ExaminationWorkspace` so the same component
 * can be reused wherever an examination is opened from.
 */
export default function ExaminationDetailPage() {
  return <Suspense fallback={<p role="status">Loading examination…</p>}><ExaminationDetailContent /></Suspense>;
}

function ExaminationDetailContent() {
  const searchParams = useSearchParams();
  const params = useParams<{ eventId: string }>();
  const eventId = String(params?.eventId ?? "");
  const { user, role, checking } = useFeeTrackAuth();

  if (checking) {
    return (
      <PageShell hud={{ title: "Examination" }}>
        <p className="text-xs text-[color:var(--color-text-faint)]">Checking your session…</p>
      </PageShell>
    );
  }

  if (!user) return null;

  return (
    <PageShell hud={{ title: "Examination", backHref: "/events" }}>
      <ExaminationWorkspace key={`${user}:${eventId}:${searchParams}`} year={normalizeFeeYear(searchParams.get("year"))} eventId={eventId} role={role} initialSection={searchParams.get("section") === "approval" ? "approval" : "overview"} />
    </PageShell>
  );
}