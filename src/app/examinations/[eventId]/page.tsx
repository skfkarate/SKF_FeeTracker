"use client";

import { useParams } from "next/navigation";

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
      <ExaminationWorkspace eventId={eventId} role={role} />
    </PageShell>
  );
}