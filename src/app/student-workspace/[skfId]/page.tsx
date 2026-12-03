"use client";

import { useEffect, useState } from "react";
import { User } from "lucide-react";
import { useParams } from "next/navigation";

import PageShell from "@/components/ui/PageShell";
import StudentWorkspace from "@/components/student/StudentWorkspace";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { getStudents } from "@/lib/api";

/**
 * Administrative student workspace.
 *
 * Opens by SKF ID (or the internal student id). The screen reads the same
 * authoritative services the rest of FeeTrack uses and never duplicates a
 * student record or recomputes a financial total.
 */
export default function StudentWorkspacePage() {
  const params = useParams<{ skfId: string }>();
  const skfId = String(params?.skfId ?? "");
  const { user, checking } = useFeeTrackAuth();
  const [branch, setBranch] = useState<"MPSC" | "Herohalli" | undefined>(undefined);

  useEffect(() => {
    if (!user || !skfId) return;
    let active = true;

    async function detectBranch() {
      const id = skfId.trim();
      try {
        for (const candidate of ["MPSC", "Herohalli"] as const) {
          const students = await getStudents(candidate, new Date().getMonth(), false);
          const match = (students || []).find((entry) =>
            entry.id.toUpperCase() === id.toUpperCase()
          );
          if (match && active) {
            setBranch(candidate);
            return;
          }
        }
      } catch {
        // Leave the branch undetected; the workspace still resolves by SKF ID.
      }
    }

    void detectBranch();
    return () => {
      active = false;
    };
  }, [user, skfId]);

  if (checking) {
    return (
      <PageShell hud={{ title: "Student" }}>
        <p className="text-xs text-[color:var(--color-text-faint)]">Checking your session…</p>
      </PageShell>
    );
  }

  if (!user) return null;

  return (
    <PageShell hud={{ title: "Student" }}>
      <div className="mb-[12px] flex items-center gap-[10px]">
        <User className="h-[18px] w-[18px] text-[color:var(--accent-text)]" />
        <h1 className="text-lg font-semibold text-[color:var(--color-text)]">Student workspace</h1>
      </div>
      <StudentWorkspace skfId={skfId} branch={branch} />
    </PageShell>
  );
}