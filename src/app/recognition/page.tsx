"use client";

import { useEffect, useState } from "react";
import { Award } from "lucide-react";

import PageShell from "@/components/ui/PageShell";
import RecognitionReview from "@/components/ranking/RecognitionReview";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { canReviewNomination } from "@/lib/ranking-admin-helpers";

type Session = { user: string; role: string };

/**
 * Outstanding Performer approval queue.
 *
 * Approval is a separate permission from event write access: the backend
 * re-checks role, branch scope, evidence and self-approval on every request, so
 * this page only shapes the experience.
 */
export default function RecognitionPage() {
  const { user, checking } = useFeeTrackAuth();
  const [session, setSession] = useState<Session | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;

    fetch("/api/feetrack/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { authenticated?: boolean; user?: string; role?: string }) => {
        if (!active) return;
        if (data.authenticated) {
          setSession({ user: String(data.user || ""), role: String(data.role || "") });
        } else {
          setLoadError("Your session expired. Please sign in again.");
        }
      })
      .catch(() => {
        if (active) setLoadError("Could not verify your staff role.");
      });

    return () => {
      active = false;
    };
  }, [user]);

  if (checking) {
    return (
      <PageShell hud={{ title: "Recognition" }}>
        <p className="text-xs text-[color:var(--color-text-faint)]">Checking your session…</p>
      </PageShell>
    );
  }

  if (!user) return null;

  const canApprove = Boolean(session && canReviewNomination({
    role: session.role,
    staffId: session.user,
    nomination: { status: "pending", nominatedByStaffId: "", branchName: "" },
  }).allowed);

  return (
    <PageShell hud={{ title: "Recognition" }}>
      <div className="space-y-[16px]">
        <div className="flex items-center gap-[10px]">
          <Award className="h-[18px] w-[18px] text-[color:var(--accent-text)]" />
          <h1 className="text-lg font-semibold text-[color:var(--color-text)]">Outstanding performers</h1>
        </div>

        {loadError ? <p className="text-xs text-[color:var(--color-text)]">{loadError}</p> : null}

        {session ? (
          <div
            className={`rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[14px] py-[10px] text-xs ${
              canApprove
                ? "bg-[color:var(--color-well)] text-[color:var(--color-text)]"
                : "bg-[color:var(--color-well)] text-[color:var(--color-text-faint)]"
            }`}
          >
            {canApprove
              ? `Signed in as ${session.user || "staff"} (${session.role}). You may approve nominations within your branch scope.`
              : `Signed in as ${session.user || "staff"} (${session.role || "unknown"}). You can read the queue but only an administrator or instructor may approve.`}
          </div>
        ) : null}

        <RecognitionReview role={session?.role ?? ""} staffId={session?.user ?? ""} />
      </div>
    </PageShell>
  );
}