"use client";

import { normalizeFeeYear } from "@/lib/fee-year";
import { safeFeeReturn } from "@/lib/fee-workspace-link";
import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";

import PageShell from "@/components/ui/PageShell";
import StudentWorkspace from "@/components/student/StudentWorkspace";
import { useFeeTrackAuth } from "@/lib/client-auth";

/**
 * Administrative student workspace.
 *
 * The workspace resolves the student by SKF ID through the authoritative
 * backend and reads existing services for finance, journey and documents. It
 * never duplicates a student record or recomputes a financial total.
 */
export default function StudentWorkspacePage() {
  return (
    <Suspense
      fallback={(
        <PageShell hud={{ title: "Student" }}>
          <p className="text-sm text-[color:var(--color-text-dim)]">Opening the student record…</p>
        </PageShell>
      )}
    >
      <StudentWorkspaceContent />
    </Suspense>
  );
}

function StudentWorkspaceContent() {
  const params = useParams<{ skfId: string }>();
  const skfId = String(params?.skfId ?? "");
  const searchParams = useSearchParams();
  const { user, role, capabilities, checking } = useFeeTrackAuth();

  // The directory passes its exact search/filter/page state in `from`, so the
  // Back control returns to the same list instead of a reset one. Only the
  // student-workspace path is accepted, so this cannot become an open redirect.
  const from = searchParams.get("from") || "";
  const backHref = safeFeeReturn(from) || "/students";

  if (checking) {
    return (
      <PageShell hud={{ title: "Student" }}>
        <p className="text-sm text-[color:var(--color-text-dim)]">Checking your session…</p>
      </PageShell>
    );
  }

  if (!user) return null;

  return (
    <PageShell hud={{ title: "Student", backHref }}>
      <StudentWorkspace initialYear={normalizeFeeYear(searchParams.get("year"))} skfId={skfId} initialSection={searchParams.get("section") === "finance" ? "finance" : "overview"} role={role} canEditProfile={capabilities.canEditStudentProfile} />
    </PageShell>
  );
}