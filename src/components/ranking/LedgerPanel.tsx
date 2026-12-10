"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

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
  type DurableLedgerSource,
} from "@/lib/ranking-admin-api";

const CONTRIBUTION_LABELS: Record<string, string> = {
  qualification: "Qualification credibility",
  competition: "Competition",
  examination: "Examination merit",
  recognition: "Outstanding merit",
  development: "Development",
  reversal: "Authorized reversals",
};

type LedgerSnapshot = {
  skfId: string;
  request: number;
  ledger: DurableLedger | null;
  sources?: DurableLedgerSource[];
  error?: string;
};

export default function LedgerPanel({ skfId, role }: { skfId: string; role: string }) {
  const { toast } = useToast();
  const id = skfId.trim();
  const canWrite = role === "admin" || role === "instructor";
  const [snapshot, setSnapshot] = useState<LedgerSnapshot | null>(null);
  const [request, setRequest] = useState(0);
  const [selected, setSelected] = useState<{ skfId: string; source: DurableLedgerSource } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const correction = selected?.skfId === id ? selected.source : null;

  useEffect(() => {
    if (!id) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      const next: LedgerSnapshot = { skfId: id, request, ledger: null };
      try {
        const result = await readDurableLedger(id, canWrite);
        if (result.ok) {
          next.ledger = result.data.data.durable;
          next.sources = result.data.data.sources;
        } else {
          next.error = result.data?.error || "The ranking ledger could not be read.";
        }
      } catch {
        next.error = "The ranking ledger is unavailable right now.";
      }
      if (active) setSnapshot(next);
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id, canWrite, request]);

  function refresh() {
    setRequest((current) => current + 1);
  }

  async function project() {
    if (!id || busy) return;
    setBusy(true);
    try {
      const result = await projectShadowLedger(id);
      if (!result.ok || result.data?.success !== true) {
        toast(result.data?.error || "The projection could not be written.", "error");
        return;
      }
      toast("Shadow projection checked.");
      refresh();
    } catch {
      toast("The projection could not be written.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function submitCorrection(kind: "correct" | "reverse") {
    if (!correction || !reason.trim() || busy) return;
    setBusy(true);
    try {
      const input = {
        skfId: id,
        stableSourceId: correction.stableSourceId,
        categoryKey: correction.categoryKey,
        reason: reason.trim(),
      };
      const result = kind === "correct"
        ? await correctLedgerEntry({ ...input, expectedRevision: correction.revision })
        : await reverseLedgerEntry(input);

      if (!result.ok) {
        toast(result.data?.error || "The change could not be applied.", "error");
        return;
      }
      const outcome = result.data?.data;
      if (outcome?.applied === true) {
        toast(kind === "correct" ? "Correction applied." : "Reversal applied.");
      } else if (outcome?.reason === "stale_revision") {
        toast("The entry changed. Review the refreshed entry before trying again.", "error");
      } else if (outcome?.reason === "already_reversed" || outcome?.reason === "no_change") {
        toast(outcome.reason === "already_reversed" ? "This entry is already reversed." : "The entry already has the current policy value.", "info");
      } else {
        toast("The change could not be applied to this entry.", "error");
      }
      setSelected(null);
      setReason("");
      refresh();
    } catch {
      toast("The change could not be applied.", "error");
    } finally {
      setBusy(false);
    }
  }

  if (!id) return null;
  if (snapshot?.skfId !== id || snapshot.request !== request) {
    return <p role="status" className="flex items-center gap-[8px] surface-meta"><Loader2 size={14} className="animate-spin" aria-hidden="true" />Loading the durable ledger…</p>;
  }
  if (snapshot.error) return <p role="alert" className="surface-meta">{snapshot.error}</p>;
  if (!snapshot.ledger) return null;

  const ledger = snapshot.ledger;
  const totals = Object.entries(ledger.byContributionType).filter(([, points]) => points !== 0);

  return (
    <div className="space-y-[16px]">
      <div className="flex flex-wrap items-center gap-[8px]">
        <StatusPill
          status={ledger.available ? "paid" : "verifying"}
          label={ledger.available ? "Durable ledger available" : "Ledger unavailable"}
        />
        {ledger.available && <p className="surface-meta">Durable shadow total <strong>{formatPoints(ledger.totalPoints)}</strong></p>}
        {canWrite && ledger.available && (
          <button type="button" className="btn-ghost ml-auto" disabled={busy} onClick={() => void project()}>
            Project shadow score
          </button>
        )}
      </div>

      {ledger.available && totals.length > 0 && (
        <dl className="surface-card">
          {totals.map(([contributionType, points]) => (
            <div className="list-row justify-between" key={contributionType}>
              <dt>{CONTRIBUTION_LABELS[contributionType] ?? contributionType}</dt>
              <dd className="numeric">{formatPoints(points)}</dd>
            </div>
          ))}
        </dl>
      )}

      {canWrite && ledger.available && (
        <section className="space-y-[8px]" aria-label="Shadow ledger entries">
          <h3 className="surface-title">Shadow ledger entries</h3>
          {snapshot.sources === undefined ? (
            <p className="surface-meta">Entry corrections require the updated ranking service.</p>
          ) : snapshot.sources.length === 0 ? (
            <p className="surface-meta">No active ledger entries.</p>
          ) : (
            <ul className="surface-card">
              {snapshot.sources.map((source) => (
                <li className="list-row flex-wrap" key={JSON.stringify([source.stableSourceId, source.categoryKey])}>
                  <div className="min-w-0 flex-1">
                    <p className="list-row-title">{CONTRIBUTION_LABELS[source.contributionType] ?? source.contributionType}</p>
                    <p className="list-row-sub break-all">{source.occurredOn} · {source.stableSourceId}</p>
                  </div>
                  <span className="numeric">{formatPoints(source.points)}</span>
                  <button type="button" className="btn-ghost" disabled={busy} onClick={() => {
                    setSelected({ skfId: id, source });
                    setReason("");
                  }}>
                    Correct or reverse
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Sheet
        open={correction !== null}
        title="Review ledger entry"
        onClose={() => { if (!busy) setSelected(null); }}
        footer={correction && (
          <div className="flex flex-wrap gap-[8px]">
            <button type="button" className="btn-primary flex-1" disabled={busy || !reason.trim()} onClick={() => void submitCorrection("correct")}>
              Apply policy correction
            </button>
            <button type="button" className="btn-ghost flex-1 text-[color:var(--color-danger)]" disabled={busy || !reason.trim()} onClick={() => void submitCorrection("reverse")}>
              Reverse entry
            </button>
          </div>
        )}
      >
        {correction && (
          <div className="space-y-[12px]">
            <p className="surface-meta break-all">{correction.stableSourceId}</p>
            <p>Current balance {formatPoints(correction.points)} points</p>
            <p className="surface-meta">A correction uses the current V3 policy value. A reversal removes the balance of this source from the shadow ledger.</p>
            <label className="block space-y-[6px]">
              <span>Reason (required)</span>
              <textarea className="input-minimal w-full" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
          </div>
        )}
      </Sheet>
    </div>
  );
}
