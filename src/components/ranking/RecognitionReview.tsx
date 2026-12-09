"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, ShieldAlert, Trophy } from "lucide-react";

import Sheet from "@/components/ui/Sheet";
import StatusPill, { type LedgerStatus } from "@/components/ui/StatusPill";
import { useToast } from "@/lib/use-toast";
import {
  canReviewNomination,
  groupNominationsByEvent,
} from "@/lib/ranking-admin-helpers";
import {
  fetchRecognitionNominations,
  reviewRecognition,
  type RecognitionNomination,
  type RecognitionStatus,
} from "@/lib/ranking-admin-api";

const STATUS_TABS: Array<{ value: RecognitionStatus; label: string }> = [
  { value: "pending", label: "Awaiting decision" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

const STATUS_MAP: Record<RecognitionNomination["status"], LedgerStatus> = {
  pending: "verifying",
  approved: "paid",
  rejected: "rejected",
  withdrawn: "break",
};

function statusLabel(status: RecognitionNomination["status"]) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function RecognitionReview({ role, staffId }: { role: string; staffId: string }) {
  const { toast } = useToast();
  const [tab, setTab] = useState<RecognitionStatus>("pending");
  const [nominations, setNominations] = useState<RecognitionNomination[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [durable, setDurable] = useState(true);
  const [detail, setDetail] = useState<RecognitionNomination | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await fetchRecognitionNominations(tab);
      if (!result.ok) {
        setNominations([]);
        setError(
          typeof result.data?.error === "string"
            ? result.data.error
            : "Could not load recognition nominations.",
        );
        return;
      }
      const payload = (result.data?.data ?? {}) as { nominations?: RecognitionNomination[]; durable?: boolean };
      setNominations(payload.nominations ?? []);
      setDurable(payload.durable !== false);
      setError("");
    } catch {
      setNominations([]);
      setError("Recognition service is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      try {
        const result = await fetchRecognitionNominations(tab);
        if (!active) return;
        if (!result.ok) {
          setNominations([]);
          setError(
            typeof result.data?.error === "string"
              ? result.data.error
              : "Could not load recognition nominations.",
          );
          return;
        }
        const payload = (result.data?.data ?? {}) as {
          nominations?: RecognitionNomination[];
          durable?: boolean;
        };
        setNominations(payload.nominations ?? []);
        setDurable(payload.durable !== false);
        setError("");
      } catch {
        if (!active) return;
        setNominations([]);
        setError("Recognition service is unavailable right now.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadInitial();
    return () => {
      active = false;
    };
  }, [tab]);

  const groups = useMemo(() => groupNominationsByEvent(nominations), [nominations]);

  const decision = (nomination: RecognitionNomination) =>
    canReviewNomination({
      role,
      staffId,
      nomination,
      branchScope: "",
    });

  async function act(nomination: RecognitionNomination, action: "approve" | "reject" | "withdraw") {
    const gate = decision(nomination);
    if (action !== "withdraw" && !gate.allowed) {
      toast(gate.reason, "error");
      return;
    }

    if (action === "reject" && !rejectReason.trim()) {
      toast("A rejection reason is required.", "error");
      return;
    }

    setBusy(`${nomination.id}:${action}`);
    try {
      const result = await reviewRecognition({
        nominationId: nomination.id,
        decision: action,
        reason: action === "reject" ? rejectReason.trim() : undefined,
      });
      if (!result.ok) {
        toast(
          typeof result.data?.error === "string" ? result.data.error : "The review could not be saved.",
          "error",
        );
        return;
      }
      toast(`Recognition ${action === "approve" ? "approved" : action === "reject" ? "rejected" : "withdrawn"}.`, "info");
      setDetail(null);
      setRejectReason("");
      await load();
    } catch {
      toast("The review could not be saved.", "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-[16px]">
      <div className="flex flex-wrap items-center gap-[8px]">
        {STATUS_TABS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setTab(option.value)}
            className={`tap-target rounded-[var(--radius-pill)] border px-[14px] text-xs font-semibold transition-colors ${
              tab === option.value
                ? "border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] text-[color:var(--accent-text)]"
                : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text-faint)]"
            }`}
          >
            {option.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void load()}
          className="tap-target ml-auto inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs font-semibold text-[color:var(--color-text)]"
        >
          <RefreshCw className="h-[14px] w-[14px]" /> Refresh
        </button>
      </div>

      {!durable && !loading && !error ? (
        <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-xs text-[color:var(--color-text)]">
          Recognition nominations require migration 058 on the backend. Records created before this are
          shown for review only.
        </div>
      ) : null}

      {error ? (
        <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-xs text-[color:var(--color-text)]">
          <AlertTriangle className="mr-[6px] inline h-[14px] w-[14px]" /> {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[12px] text-xs text-[color:var(--color-text-faint)]">
          <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading nominations…
        </div>
      ) : null}

      {!loading && !error && groups.length === 0 ? (
        <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[14px] text-xs text-[color:var(--color-text-faint)]">
          No nominations match this filter. Recall that a gold medal alone is not sufficient for an
          Outstanding Performer nomination.
        </div>
      ) : null}

      {groups.map((group) => (
        <section key={group.eventId} className="space-y-[8px]">
          <header className="flex items-baseline justify-between px-[4px]">
            <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Event {group.eventId}</h3>
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              {group.pendingCount} awaiting · {group.approvedCount} approved · {group.rejectedCount} rejected
            </p>
          </header>

          {group.nominations.map((nomination) => {
            const gate = decision(nomination);
            return (
              <article
                key={nomination.id}
                className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[12px]"
              >
                <div className="flex flex-wrap items-center gap-[8px]">
                  <Trophy className="h-[16px] w-[16px] text-[color:var(--accent-text)]" />
                  <h4 className="text-sm font-semibold text-[color:var(--color-text)]">
                    {nomination.athleteName || nomination.skfId || nomination.id}
                  </h4>
                  <StatusPill status={STATUS_MAP[nomination.status]} label={statusLabel(nomination.status)} />
                  <span className="text-[11px] text-[color:var(--color-text-faint)]">
                    {nomination.context} · {nomination.category} · {nomination.branchName || "All branches"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetail(nomination)}
                    className="tap-target ml-auto rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[12px] py-[6px] text-xs font-semibold text-[color:var(--accent-text)]"
                  >
                    Review
                  </button>
                </div>
                <p className="mt-[8px] line-clamp-2 text-xs text-[color:var(--color-text-faint)]">
                  {nomination.reason}
                </p>
                <p className="mt-[4px] text-[11px] text-[color:var(--color-text-faint)]">
                  Nominated by {nomination.nominatedByName || nomination.nominatedByStaffId}
                  {" · "}
                  {nomination.evidence.length} evidence item
                  {nomination.evidence.length === 1 ? "" : "s"}
                </p>
                {!gate.allowed ? (
                  <p className="mt-[6px] inline-flex items-center gap-[6px] text-[11px] text-[color:var(--color-text-faint)]">
                    <ShieldAlert className="h-[13px] w-[13px]" /> {gate.reason}
                  </p>
                ) : null}
              </article>
            );
          })}
        </section>
      ))}

      <Sheet
        open={detail !== null}
        title={detail ? `Recognise ${detail.athleteName || detail.skfId || "athlete"}` : ""}
        onClose={() => {
          setDetail(null);
          setRejectReason("");
        }}
        footer={
          detail ? (
            <div className="flex flex-wrap gap-[8px]">
              <button
                type="button"
                disabled={busy !== "" || !decision(detail).allowed}
                onClick={() => void act(detail, "approve")}
                className="tap-target inline-flex flex-1 items-center justify-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[14px] py-[10px] text-sm font-semibold text-[color:var(--accent-text)]"
              >
                <CheckCircle2 className="h-[16px] w-[16px]" />
                {busy === `${detail.id}:approve` ? "Approving…" : "Approve"}
              </button>
              <button
                type="button"
                disabled={busy !== "" || !decision(detail).allowed}
                onClick={() => void act(detail, "reject")}
                className="tap-target inline-flex flex-1 items-center justify-center rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-sm font-semibold text-[color:var(--color-text)]"
              >
                {busy === `${detail.id}:reject` ? "Rejecting…" : "Reject"}
              </button>
            </div>
          ) : null
        }
      >
        {detail ? (
          <div className="space-y-[12px] text-xs text-[color:var(--color-text)]">
            <Field label="Observed technical excellence" value={detail.observedTechnicalExcellence} />
            <Field label="Relevant challenge or prior expectation" value={detail.challengeOrExpectation} />
            <Field label="Reason for exceptional recognition" value={detail.reason} />
            <Field
              label="Supporting evidence"
              value={detail.evidence.length ? detail.evidence.join("\n") : "No evidence recorded"}
            />
            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Rejection reason (required to reject)
              </span>
              <textarea
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                rows={3}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
              />
            </label>
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Technical and sportsmanship awards stay visible achievements. Only an approved
              outstanding-performance nomination contributes sporting merit, and never more than once
              per performance.
            </p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-[4px]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
        {label}
      </p>
      <p className="whitespace-pre-wrap text-xs text-[color:var(--color-text)]">{value}</p>
    </div>
  );
}