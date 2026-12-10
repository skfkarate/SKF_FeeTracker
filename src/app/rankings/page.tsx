"use client";

import { useState } from "react";
import { Trophy } from "lucide-react";

import PageShell from "@/components/ui/PageShell";
import ContributionBreakdown from "@/components/ranking/ContributionBreakdown";
import LedgerPanel from "@/components/ranking/LedgerPanel";
import RankingAdmin from "@/components/ranking/RankingAdmin";
import { canAccess } from "@/lib/navigation";
import { useFeeTrackAuth } from "@/lib/client-auth";
import {
  fetchShadowAthletePreview,
  fetchLegacyDiagnostics,
  type V3AthletePreview,
} from "@/lib/ranking-admin-api";

type Segment = "shadow" | "contribution" | "ledger" | "policy";

/**
 * Ranking administration.
 *
 * Read-only. Shows the live legacy ranking totals, the shadow v3 preview, the
 * per-student contribution breakdown and every review-required flag. Activation
 * of any new policy is not authorized here and there is deliberately no
 * activation control on this page.
 */
export default function RankingsAdminPage() {
  const { user, role, checking } = useFeeTrackAuth();
  const [segment, setSegment] = useState<Segment>("shadow");
  const [preview, setPreview] = useState<V3AthletePreview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [query, setQuery] = useState("");

  async function load() {
    const skfId = query.trim();
    if (!skfId) return;
    setPreviewLoading(true);
    setPreviewError("");
    try {
      const [shadowResult, legacyResult] = await Promise.all([
        fetchShadowAthletePreview(skfId),
        fetchLegacyDiagnostics(skfId),
      ]);
      if (shadowResult.ok) {
        setPreview((shadowResult.data?.data ?? null) as V3AthletePreview | null);
      } else {
        setPreview(null);
        if (shadowResult.status === 404) setPreviewError("No athlete matches that SKF ID.");
        else if (typeof shadowResult.data?.error === "string") setPreviewError(shadowResult.data.error);
      }
      // The legacy diagnostics response is used only to surface access errors;
      // the totals live in the ranking table itself.
      if (!legacyResult.ok && !previewError) {
        if (typeof legacyResult.data?.error === "string") {
          setPreviewError((prev) => prev || String(legacyResult.data?.error));
        }
      }
    } catch {
      setPreviewError("Ranking diagnostics are unavailable right now.");
    } finally {
      setPreviewLoading(false);
    }
  }

  if (checking) {
    return (
      <PageShell hud={{ title: "Rankings" }}>
        <p className="text-xs text-[color:var(--color-text-faint)]">Checking your session…</p>
      </PageShell>
    );
  }

  if (!user) return null;

  if (!canAccess("manager", role)) {
    return (
      <PageShell hud={{ title: "Rankings", backHref: "/performance" }}>
        <h1 className="ws-title">Academy rankings</h1>
        <p className="ws-sub mb-[16px]">Legacy achievement points are the active ranking authority.</p>
        <a href="https://www.skfkarate.org/rankings" className="btn-primary">View published rankings</a>
      </PageShell>
    );
  }

  const segments: Array<{ value: Segment; label: string }> = [
    { value: "shadow", label: "Shadow ranking" },
    { value: "contribution", label: "Contribution" },
    { value: "ledger", label: "Durable ledger" },
    { value: "policy", label: "Policy" },
  ];

  return (
    <PageShell hud={{ title: "Rankings", backHref: "/performance" }}>
      <div className="space-y-[16px]">
        <div className="flex items-center gap-[10px]">
          <Trophy className="h-[18px] w-[18px] text-[color:var(--accent-text)]" />
          <h1 className="ws-title">Ranking diagnostics</h1>
        </div>

        <div className="flex flex-wrap gap-[6px]">
          {segments.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSegment(option.value)}
              className={`tap-target rounded-[var(--radius-pill)] border px-[14px] text-xs font-semibold transition-colors ${
                segment === option.value
                  ? "border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] text-[color:var(--accent-text)]"
                  : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text-faint)]"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {segment === "shadow" ? <RankingAdmin /> : null}

        {segment === "contribution" ? (
          <div className="space-y-[12px]">
            <div className="flex flex-wrap items-center gap-[8px]">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void load();
                }}
                placeholder="Student SKF ID"
                className="min-w-[220px] flex-1 rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
              />
              <button
                type="button"
                onClick={() => void load()}
                className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
              >
                {previewLoading ? "Loading…" : "Explain ranking"}
              </button>
            </div>
            {previewError ? (
              <p className="text-xs text-[color:var(--color-text)]">{previewError}</p>
            ) : null}
            <ContributionBreakdown preview={preview} />
            <LedgerPanel skfId={query} role={role} />
          </div>
        ) : null}

        {segment === "policy" ? (
          <section className="space-y-[10px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
            <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Policy configuration</h3>
            <ul className="space-y-[6px] text-xs text-[color:var(--color-text)]">
              <li>
                Active policy: <strong>legacy achievement points</strong>. Statistics, rankings and public
                pages still use it.
              </li>
              <li>
                Shadow policy: <strong>v3-shadow-candidate</strong> with activation{" "}
                <strong>not_activated</strong>. It is a calibration candidate, not business policy.
              </li>
              <li>Qualification: White 0 → Black/Shodan 1250, credited as the incremental difference only.</li>
              <li>Competition: placement × official level (0.90–1.10) × approved difficulty (0.40–1.55).</li>
              <li>Examination: Kyu 20/40/60, Black Belt 40/80/120 for ordinary/merit/distinction.</li>
              <li>Outstanding merit: min(150, 25% × event gold reference); Kyu exceptional 60, Black 120.</li>
              <li>Development: 10 per approved camp or seminar, 30 per calendar year in Asia/Kolkata.</li>
            </ul>
            <p className="text-[11px] text-[color:var(--color-text-faint)]">
              Activation requires a separate approved decision. This page intentionally contains no
              activation control, no points editor and no manual override.
            </p>
          </section>
        ) : null}
        {segment === "ledger" ? (
          <section className="space-y-[12px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
            <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Durable shadow ledger</h3>
            <p className="text-xs text-[color:var(--color-text-faint)]">
              Shadow-only. Entries are written by projection and changed only through an authorized
              correction or reversal. Activation of this policy is not authorized.
            </p>
            <label className="block space-y-[6px]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
                Student SKF ID
              </span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="SKF24001"
                className="w-full rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]"
              />
            </label>
            <LedgerPanel skfId={query} role={role} />
          </section>
        ) : null}

      </div>
    </PageShell>
  );
}
