"use client";

import { useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";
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
  const { user, checking } = useFeeTrackAuth();
  const [role, setRole] = useState("");

  useEffect(() => {
    if (!user) return;
    fetch("/api/feetrack/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { role?: string }) => setRole(String(data.role || "")))
      .catch(() => setRole(""));
  }, [user]);

  if (checking) {
    return (
      <PageShell hud={{ title: "Examination" }}>
        <p className="text-xs text-[color:var(--color-text-faint)]">Checking your session…</p>
      </PageShell>
    );
  }

  if (!user) return null;

  return (
    <PageShell hud={{ title: "Examination" }}>
      <div className="mb-[12px] flex items-center gap-[10px]">
        <GraduationCap className="h-[18px] w-[18px] text-[color:var(--accent-text)]" />
        <h1 className="text-lg font-semibold text-[color:var(--color-text)]">Examination</h1>
      </div>
      <ExaminationWorkspace eventId={eventId} role={role} />
    </PageShell>
  );
}