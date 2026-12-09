"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";

import Sheet from "@/components/ui/Sheet";
import StatusPill from "@/components/ui/StatusPill";
import { useToast } from "@/lib/use-toast";
import {
  correctLedgerEntry,
  formatPoints,
  projectShadowLedger,
  readDurableLedger,
  reverseLedgerEntry,
  type DurableLedger,
} from "@/lib/ranking-admin-api";

const CONTRIBUTION_LABELS: Record<string, string> = {
  qualification: "Qualification credibility",
  competition: "Competition",
  examination: "Examination merit",
  recognition: "Outstanding merit",
  development: "Development",
  reversal: "Authorized reversals",
};

/**
 * Durable shadow-ledger panel for one student.
 *
 * Only administrators and instructors can write; the backend re-checks the role
 * on every request, so this panel shapes the workflow rather than granting it.
 */
export default function LedgerPanel({ skfId, role }: { skfId: string; role: string }) {
  const { toast } = useToast();
  const canWrite = role === "admin" || role === "instructor";
  const [ledger, setLedger] = useState<DurableLedger | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [correction, setCorrection] = useState<{ categoryKey: string; stableSourceId: string } | null>(null);
  const [newPoints, setNewPoints] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const id = skfId.trim();
    if (!id) return;
    try {
      const result = await readDurableLedger(id);
      if (!result.ok) {
        setLedger(null);
        setError(
          typeof result.data?.error === "string"
            ? result.data.error
            : "The ranking ledger could not be read.",
        );
        return;
      }
      const payload = (result.data?.data ?? {}) as { durable?: DurableLedger };
      setLedger(payload.durable ?? null);
      setError("");
    } catch {
      setLedger(null);
      setError("The ranking ledger is unavailable right now.");
    }
  }, [skfId]);

  useEffect(() => {
    let active = true;
    const id = skfId.trim();
    if (!id) return;
    const run = async () => {
      if (active) setLoading(true);
      await load();
      if (active) setLoading(false);
    };
    void run();
    return () => {
      active = false;
    };
  }, [load, skfId]);

  async function project() {
    setBusy("project");
    try {
      const result = await projectShadowLedger(skfId.trim());
      if (!result.ok) {
        toast(
          typeof result.data?.error === "string" ? result.data.error : "The projection could not be written.",
          "error",
        );
        return;
      }
      toast("Shadow projection written. Re-running creates nothing twice.");
      await load();
    } catch {
      toast("The projection could not be written.", "error");
    } finally {
      setBusy("");
    }
  }

  async function submitCorrection(kind: "correct" | "reverse") {
    if (!correction) return;
    if (!reason.trim()) {
      toast("A reason is required for an authorized change.", "error");
      return;
    }
    const categoryKey = correction.categoryKey;
    const stableSourceId = correction.stableSourceId;
    setBusy(`${kind}:${categoryKey}`);
    try {
      const result = kind === "correct"
        ? await correctLedgerEntry({
            skfId: skfId.trim(),
            stableSourceId,
            categoryKey,
            newPoints: Number(newPoints),
            reason: reason.trim(),
          })
        : await reverseLedgerEntry({
            skfId: skfId.trim(),
            stableSourceId,
            categoryKey,
            reason: reason.trim(),
          });
      if (!result.ok) {
        toast(
          typeof result.data?.error === "string" ? result.data.error : "The change could not be applied.",
          "error",
        );
        return;
      }
      const payload = (result.data?.data ?? {}) as { applied?: boolean; reason?: string; amount?: number };
      if (payload.applied === false) {
        toast(payload.reason === "already_reversed" ? "This source has already been reversed." : "No change was needed.", "info");
      } else {
        toast(kind === "correct" ? `Correction applied (${formatPoints(payload.amount ?? 0)} delta).` : "Reversal applied.");
      }
      setCorrection(null);
      setReason("");
      setNewPoints("");
      await load();
    } catch {
      toast("The change could not be applied.", "error");
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-[8px] text-xs text-[color:var(--color-text-faint)]">
        <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading the durable ledger…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-xs text-[color:var(--color-text)]">
        <AlertTriangle className="h-[14px] w-[14px]" /> {error}
      </div>
    );
  }

  if (!ledger) return null;

  const rows = Object.entries(ledger.byContributionType).filter(([, points]) => points !== 0);

  return (
    <div className="space-y-[12px]">
      <div className="flex flex-wrap items-center gap-[8px]">
        <StatusPill
          status={ledger.available ? "paid" : "verifying"}
          label={ledger.available ? "Durable ledger available" : "Ledger table not applied"}
        />
        <span className="text-xs text-[color:var(--color-text-faint)]">
          Durable shadow total: <strong>{formatPoints(ledger.totalPoints)}</strong>
        </span>
        {canWrite ? (
          <button
            type="button"
            onClick={() => void project()}
            disabled={busy !== "" || !ledger.available}
            className="tap-target ml-auto inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[12px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
          >
            {busy === "project" ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : <CheckCircle2 className="h-[14px] w-[14px]" />}
            Project shadow score
          </button>
        ) : null}
      </div>

      {!canWrite ? (
        <p className="inline-flex items-center gap-[6px] text-[11px] text-[color:var(--color-text-faint)]">
          <ShieldCheck className="h-[13px] w-[13px]" />
          Read-only for this role. Only an administrator or instructor may correct or reverse a ledger entry.
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-xs text-[color:var(--color-text-faint)]">
          No ledger entries yet. Projecting the shadow score writes one idempotent entry per contribution family.
        </p>
      ) : (
        <ul className="space-y-[6px]">
          {rows.map(([categoryKey, points]) => (
            <li
              key={categoryKey}
              className="flex flex-wrap items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px]"
            >
              <span className="flex-1 text-xs text-[color:var(--color-text)]">
                {CONTRIBUTION_LABELS[categoryKey] ?? categoryKey}
              </span>
              <span className="text-xs font-semibold text-[color:var(--color-text)]">{formatPoints(points)}</span>
              {canWrite && ledger.available && categoryKey !== "reversal" ? (
                <button
                  type="button"
                  onClick={() => {
                    setCorrection({
                      categoryKey,
                      stableSourceId: `${skfId.trim().toUpperCase()}:${categoryKey}`,
                    });
                    setNewPoints(String(points));
                    setReason("");
                  }}
                  className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[10px] py-[6px] text-[11px] font-semibold text-[color:var(--color-text)]"
                >
                  Correct / reverse
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Sheet
        open={correction !== null}
        title={correction ? `${correction.categoryKey} correction` : ""}
        onClose={() => setCorrection(null)}
        footer={
          correction ? (
            <div className="flex flex-wrap gap-[8px]">
              <button
                type="button"
                onClick={() => void submitCorrection("correct")}
                disabled={busy !== ""}
                className="tap-target flex-1 rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[14px] py-[10px] text-sm font-semibold text-[color:var(--accent-text)]"
              >
                {busy.startsWith("correct") ? "Applying…" : "Apply correction"}
              </button>
              <button
                type="button"
                onClick={() => void submitCorrection("reverse")}
                disabled={busy !== ""}
                className="tap-target flex-1 rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-sm font-semibold text-[color:var(--color-text)]"
              >
                {busy.startsWith("reverse") ? "Applying…" : "Reverse"}
              </button>
            </div>
          ) : null
        }
      >
        {correction ? (
          <div className="space-y-[10px] text-xs text-[color:var(--color-text)]">
            <p>
              A correction appends exactly one <strong>delta</strong> entry; the original entry stays in the
              accounting sum, so the total moves once and never double-counts. A reversal appends one
              negative entry and the original stays too.
            </p>
            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Corrected value
              </span>
              <input
                type="number"
                value={newPoints}
                onChange={(event) => setNewPoints(event.target.value)}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
              />
            </label>
            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Reason (required)
              </span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
              />
            </label>
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Source identity: <code>{correction.stableSourceId}</code> — stable across policy versions, so a
              policy change can never credit this achievement twice.
            </p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}