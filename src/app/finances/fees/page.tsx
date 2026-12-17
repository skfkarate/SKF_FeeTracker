"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PageShell from "@/components/ui/PageShell";
import FeeWorkspace from "@/components/finance/FeeWorkspace";
import PaymentProofWorkspace from "@/components/finance/PaymentProofWorkspace";
import { getStudentFinance, type StudentFinanceEntry } from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { feeRosterBranch, isGlobalBranchScope } from "@/lib/fee-branches";
import {
  feeWorkspaceHref,
  readFeeWorkspaceContext,
} from "@/lib/fee-workspace-link";

export default function FeesPage() {
  return (
    <Suspense
      fallback={
        <PageShell hud={{ title: "Fees" }}>
          <p role="status">Opening fees…</p>
        </PageShell>
      }
    >
      <FeesRoute />
    </Suspense>
  );
}
function FeesRoute() {
  const params = useSearchParams();
  const { user, role, branchScope, capabilities, checking } = useFeeTrackAuth();
  const context = readFeeWorkspaceContext(params);
  const scoped = !isGlobalBranchScope(branchScope);
  const requested = feeRosterBranch(context.branch || "");
  const branch = scoped ? feeRosterBranch(branchScope) : requested;
  if (checking || !user)
    return (
      <PageShell hud={{ title: "Fees" }}>
        <p role="status">Checking your session…</p>
      </PageShell>
    );
  if (
    capabilities?.canReadStudentFinance === false ||
    !["admin", "instructor", "fee_manager", "fee_viewer"].includes(role) ||
    (scoped && (!branch || (requested && requested !== branch)))
  ) {
    return (
      <PageShell hud={{ title: "Fees", backHref: "/finances" }}>
        <p role="alert">
          This fee workspace is outside your access. Choose an authorized
          branch.
        </p>
      </PageShell>
    );
  }
  if (context.action === "review" || context.proofId)
    return (
      <PaymentProofWorkspace
        key={`${user}:${branchScope}:${params}`}
        branch={branch || "Overall"}
        context={context}
      />
    );
  if (!branch)
    return (
      <PageShell hud={{ title: "Fees", backHref: "/finances" }}>
        <h1>Choose a fee branch</h1>
        <div className="flex flex-wrap gap-[12px] mt-[16px]">
          {["MPSC", "Herohalli"].map((b) => (
            <Link
              key={b}
              className="btn-primary"
              href={feeWorkspaceHref({ ...context, branch: b })}
            >
              {b === "MPSC" ? "MP Sports Club" : b}
            </Link>
          ))}
        </div>
        <Link
          className="btn-ghost mt-[16px]"
          href={feeWorkspaceHref({ action: "review" })}
        >
          Review payment proofs
        </Link>
      </PageShell>
    );
  return (
    <ResolvedFees key={`${user}:${branchScope}:${params}`} branch={branch} />
  );
}
function ResolvedFees({ branch }: { branch: string }) {
  const params = useSearchParams();
  const context = readFeeWorkspaceContext(params);
  const [record, setRecord] = useState<StudentFinanceEntry | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(context.feeRecordId));
  useEffect(() => {
    let active = true;
    if (!context.feeRecordId) return;
    if (!context.studentId) return;
    getStudentFinance(context.studentId, context.year)
      .then((finance) => {
        if (!active) return;
        if (!finance.available)
          throw new Error("The financial ledger is unavailable.");
        const entries = [
          ...finance.monthly,
          ...finance.events,
          ...finance.payments,
        ];
        const target = entries.find((e) => e.id === context.feeRecordId);
        if (!target || feeRosterBranch(target.branch) !== branch)
          throw new Error(
            "This fee record is missing or inaccessible for the selected student and branch.",
          );
        if (
          target.year !== context.year ||
          target.monthIndex !== context.month ||
          (context.feeType && target.feeType !== context.feeType)
        )
          throw new Error(
            "The fee record does not match this billing period or category. Open its current ledger entry.",
          );
        if (
          target.feeType === "monthly" &&
          finance.monthly.filter(
            (e) => e.monthIndex === target.monthIndex && e.year === target.year,
          ).length !== 1
        )
          throw new Error(
            "This period has multiple monthly records. Review the exact ledger allocations before recording a payment.",
          );
        setRecord(target);
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof Error
              ? e.message
              : "The fee record could not be loaded.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // Route is keyed by the complete navigation context, including staff identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (context.feeRecordId && !context.studentId)
    return (
      <PageShell hud={{ title: "Fees", backHref: "/finances" }}>
        <p role="alert">
          A student identity is required to locate this fee record.
        </p>
      </PageShell>
    );
  if (loading || error)
    return (
      <PageShell hud={{ title: "Fees", backHref: "/finances" }}>
        <p role={error ? "alert" : "status"}>
          {error || "Resolving the authoritative fee record…"}
        </p>
      </PageShell>
    );
  return <FeeWorkspace branch={branch} requestedRecord={record || undefined} />;
}
