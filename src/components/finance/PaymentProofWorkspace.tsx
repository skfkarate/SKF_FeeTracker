"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import PageShell from "@/components/ui/PageShell";
import Sheet from "@/components/ui/Sheet";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import {
  approvePaymentVerification,
  rejectPaymentVerification,
  getPaymentVerifications,
  type PaymentVerification,
} from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { canWriteFinance } from "@/lib/navigation";
import {
  feeWorkspaceHref,
  safeFeeReturn,
  type FeeWorkspaceContext,
} from "@/lib/fee-workspace-link";
import { formatINR } from "@/lib/money";

/** Sole proof-review mutation owner. Notifications and fee rows are entry points. */
export default function PaymentProofWorkspace({
  branch,
  context,
}: {
  branch: string;
  context: FeeWorkspaceContext;
}) {
  const { role } = useFeeTrackAuth();
  const [rows, setRows] = useState<PaymentVerification[]>([]);
  const [proof, setProof] = useState<PaymentVerification | null>(null);
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const request = useRef(0);
  const submitting = useRef(false);
  async function load(initial = false) {
    const token = ++request.current;
    setLoading(true);
    setError("");
    setFeedback("");
    setRows([]);
    try {
      const current = await getPaymentVerifications(branch);
      if (token !== request.current) return;
      setRows(current);
      if (initial && context.proofId) {
        const selected = current.find(
          (row) =>
            row.id === context.proofId &&
            (!context.studentId ||
              row.studentId.toUpperCase() === context.studentId.toUpperCase()),
        );
        if (!selected)
          throw new Error(
            "This proof is missing, already reviewed, or outside your access.",
          );
        setProof(selected);
      }
      return current;
    } catch (e) {
      if (token === request.current)
        setError(
          e instanceof Error ? e.message : "Payment proofs are unavailable.",
        );
    } finally {
      if (token === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void load(true), 0);
    return () => {
      clearTimeout(timer);
    };
    // The route remounts this workspace when context or staff identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function review() {
    if (!proof || !decision || submitting.current || !canWriteFinance(role))
      return;
    if (decision === "reject" && !reason.trim()) {
      setError("Enter a rejection reason.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      if (decision === "approve") await approvePaymentVerification(proof.id);
      else await rejectPaymentVerification(proof.id, reason.trim());
      const id = proof.id;
      setDecision(null);
      setProof(null);
      const refreshed = await load();
      if (!refreshed) return;
      if (refreshed.some((row) => row.id === id))
        setError(
          "The proof is still awaiting review. Refresh its current status before proceeding.",
        );
      else
        setFeedback(
          "Payment review saved. The authoritative queue has been refreshed.",
        );
    } catch (e) {
      setDecision(null);
      setProof(null);
      setRows([]);
      setError(
        `${e instanceof Error ? e.message : "Payment review failed."} Refresh the queue to verify its current status before trying again.`,
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  const visible = context.studentId
    ? rows.filter(
        (row) =>
          row.studentId.toUpperCase() === context.studentId?.toUpperCase(),
      )
    : rows;
  return (
    <PageShell
      hud={{
        title: "Payment proofs",
        backHref: safeFeeReturn(context.returnTo) || "/finances",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-[12px] mb-[16px]">
        <h1 className="ws-title">Review payment evidence</h1>
        <Link
          className="btn-ghost"
          href={feeWorkspaceHref({
            ...context,
            proofId: undefined,
            action: undefined,
          })}
        >
          Fee collection
        </Link>
      </div>
      <p className="surface-meta mb-[16px]">
        {branch === "Overall" ? "All branches" : branch} · All pending periods.
        Match the payment reference and amount before approval.
      </p>
      {error && (
        <p role="alert" className="inline-notice inline-notice--error">
          {error}
        </p>
      )}
      {feedback && (
        <p role="status" className="inline-notice">
          {feedback}
        </p>
      )}
      <button
        className="btn-ghost my-[12px]"
        disabled={loading || busy}
        onClick={() => void load()}
      >
        Refresh proofs
      </button>
      {loading ? (
        <p role="status">Loading payment proofs…</p>
      ) : !error && !visible.length ? (
        <p>No submitted proofs in this selection.</p>
      ) : (
        <div className="divide-y divide-[color:var(--color-hairline)]">
          {visible.map((row) => (
            <button
              key={row.id}
              className="list-row w-full text-left min-h-[44px]"
              onClick={() => {
                setReason("");
                setProof(row);
              }}
            >
              <span>
                {row.studentName} · {row.studentId}
              </span>
              <span>
                {row.monthName} {row.year} · {row.sourceLabel || row.feeType} ·{" "}
                {formatINR(row.amount)}
              </span>
            </button>
          ))}
        </div>
      )}
      <Sheet
        open={Boolean(proof) && !decision}
        title="Payment proof"
        onClose={() => {
          if (!busy) setProof(null);
        }}
      >
        {proof && (
          <div className="space-y-[16px]">
            <p>
              {proof.studentName} · {proof.studentId} · {proof.branch} ·{" "}
              {formatINR(proof.amount)}
            </p>
            <p>
              {proof.monthName} {proof.year} ·{" "}
              {proof.sourceLabel || proof.feeType}
            </p>
            <p>Reference · {proof.paymentReference || "Unavailable"}</p>
            {/^https?:\/\//i.test(proof.proofUrl) && (
              <a
                className="btn-ghost inline-flex"
                href={proof.proofUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View submitted proof
              </a>
            )}
            {canWriteFinance(role) ? (
              <>
                <label className="block">
                  Rejection reason
                  <input
                    className="input-minimal mt-[8px]"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={500}
                  />
                </label>
                <div className="grid grid-cols-2 gap-[12px]">
                  <button
                    className="btn-ghost"
                    disabled={!reason.trim() || busy}
                    onClick={() => setDecision("reject")}
                  >
                    Reject
                  </button>
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => setDecision("approve")}
                  >
                    Approve
                  </button>
                </div>
              </>
            ) : (
              <p>Payment review is read-only for your account.</p>
            )}
          </div>
        )}
      </Sheet>
      <ConfirmModal
        open={Boolean(decision)}
        title={decision === "approve" ? "Approve payment?" : "Reject payment?"}
        message={`${proof?.studentName || ""} · ${proof ? formatINR(proof.amount) : ""}`}
        confirmLabel={
          decision === "approve" ? "Approve payment" : "Reject proof"
        }
        loading={busy}
        onCancel={() => {
          if (!busy) setDecision(null);
        }}
        onConfirm={() => void review()}
      />
    </PageShell>
  );
}
