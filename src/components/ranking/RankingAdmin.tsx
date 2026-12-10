"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, RefreshCw, Search } from "lucide-react";

import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import {
  describeComparator,
  reviewFlags,
} from "@/lib/ranking-admin-api";
import {
  divergenceLabel,
  formatPoints,
  formatRankMovement,
} from "@/lib/ranking-admin-helpers";
import {
  fetchLegacyDiagnostics,
  fetchShadowAthletePreview,
  fetchShadowRows,
  type LegacyDiagnostics,
  type ShadowPreview,
  type V3AthletePreview,
} from "@/lib/ranking-admin-api";

type Row = ShadowPreview["comparison"][number];

function flagToStatus(flag: Row["divergenceFlag"]): "rejected" | "verifying" | "paid" {
  if (flag === "major") return "rejected";
  if (flag === "notable") return "verifying";
  return "paid";
}

export default function RankingAdmin() {
  const [preview, setPreview] = useState<ShadowPreview | null>(null);
  const [athlete, setAthlete] = useState<V3AthletePreview | null>(null);
  const [legacy, setLegacy] = useState<LegacyDiagnostics | null>(null);
  const [shadowLoading, setShadowLoading] = useState(true);
  const [athleteLoading, setAthleteLoading] = useState(false);
  const [shadowError, setShadowError] = useState("");
  const [athleteError, setAthleteError] = useState("");
  const [query, setQuery] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);

  useEffect(() => {
    let active = true;

    const loadShadow = async () => {
      try {
        const result = await fetchShadowRows();
        if (!active) return;
        if (!result.ok) {
          setPreview(null);
          setShadowError(
            typeof result.data?.error === "string"
              ? result.data.error
              : "Could not load the shadow ranking.",
          );
          return;
        }
        setPreview((result.data?.data ?? null) as ShadowPreview | null);
        setShadowError("");
      } catch {
        if (!active) return;
        setPreview(null);
        setShadowError("Shadow ranking is unavailable right now.");
      } finally {
        if (active) setShadowLoading(false);
      }
    };

    void loadShadow();
    return () => {
      active = false;
    };
  }, [refreshCount]);

  async function loadAthlete(skfId: string) {
    if (!skfId.trim() || athleteLoading) return;
    setAthleteLoading(true);
    setAthleteError("");
    setAthlete(null);
    setLegacy(null);
    try {
      const [shadowResult, legacyResult] = await Promise.all([
        fetchShadowAthletePreview(skfId),
        fetchLegacyDiagnostics(skfId),
      ]);
      if (shadowResult.ok) {
        setAthlete(((shadowResult.data?.data ?? null) as V3AthletePreview | null));
      } else if (shadowResult.status === 404) {
        setAthleteError("No athlete matches that SKF ID.");
      } else if (typeof shadowResult.data?.error === "string") {
        setAthleteError(shadowResult.data.error);
      }
      if (legacyResult.ok) {
        setLegacy((legacyResult.data?.data ?? null) as LegacyDiagnostics | null);
      } else if (athleteError === "" && typeof legacyResult.data?.error === "string") {
        setAthleteError((prev) => prev || String(legacyResult.data?.error));
      }
    } catch {
      setAthleteError("Ranking diagnostics are unavailable right now.");
    } finally {
      setAthleteLoading(false);
    }
  }

  const rows = useMemo(() => (Array.isArray(preview?.rows) ? preview.rows : []), [preview]);
  const comparison = useMemo(
    () => (Array.isArray(preview?.comparison) ? preview.comparison : []),
    [preview],
  );
  const comparisonByAthlete = useMemo(() => new Map(comparison.map((row) => [row.athleteId, row])), [comparison]);
  const flagged = useMemo(() => comparison.filter((row) => row.legacyRank !== null && row.divergenceFlag !== "none").length, [comparison]);
  const reviewRows = useMemo(() => rows.filter((row) => row.reviewRequired).length, [rows]);
  const athleteFlags = useMemo(() => (athlete ? reviewFlags(athlete) : []), [athlete]);

  return (
    <div className="space-y-[16px]">
      <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-4">
        <StatTile label="Shadow athletes" value={preview ? String(rows.length) : "—"} />
        <StatTile label="Review required" value={preview ? String(reviewRows) : "—"} />
        <StatTile label="Notable differences" value={preview ? String(flagged) : "—"} />
        <StatTile
          label="Policy"
          value={preview?.activation === "not_activated" ? "Not activated" : (preview?.policyVersion ?? "—")}
        />
      </div>

      <section className="surface-card space-y-[8px] p-[16px] sm:p-[24px]">
        <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Policy and comparator</h3>
        <p className="text-xs text-[color:var(--color-text-faint)]">
          {preview?.policyVersion ?? "v3-shadow-candidate"} · activation{" "}
          <strong>{preview?.activation ?? "not_activated"}</strong>. Activation is not authorized in this
          deployment, and this page never changes a live ranking.
        </p>
        <ol className="space-y-[2px] text-xs text-[color:var(--color-text-faint)]">
          {describeComparator().map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </section>

      <section className="space-y-[8px]">
        <div className="flex flex-wrap items-center gap-[8px]">
          <div className="flex min-w-[220px] flex-1 items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px]">
            <Search className="h-[14px] w-[14px] text-[color:var(--color-text-faint)]" />
            <input
              aria-label="Student SKF ID"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void loadAthlete(query.trim());
              }}
              placeholder="Search student SKF ID"
              className="w-full bg-transparent text-xs text-[color:var(--color-text)] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadAthlete(query.trim())}
            disabled={athleteLoading || !query.trim()}
            className="tap-target rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[14px] py-[8px] text-xs font-semibold text-[color:var(--accent-text)]"
          >
            Explain ranking
          </button>
          <button
            type="button"
            onClick={() => {
              setShadowLoading(true);
              setShadowError("");
              setRefreshCount((count) => count + 1);
            }}
            disabled={shadowLoading}
            className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] py-[8px] text-xs font-semibold text-[color:var(--color-text)]"
          >
            <RefreshCw className="h-[14px] w-[14px]" /> Refresh
          </button>
        </div>
        {athleteLoading ? (
          <div className="flex items-center gap-[8px] text-xs text-[color:var(--color-text-faint)]">
            <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading contribution breakdown…
          </div>
        ) : null}
        {athleteError ? (
          <div role="alert" className="flex items-center gap-[8px] text-xs text-[color:var(--color-text)]">
            <AlertTriangle className="h-[14px] w-[14px]" /> {athleteError}
          </div>
        ) : null}
        {athleteFlags.length > 0 ? (
          <ul className="space-y-[4px] text-xs text-[color:var(--color-text)]">
            {athleteFlags.map((flag) => (
              <li key={flag.code}>
                <strong>{flag.code.replace(/_/g, " ")}</strong> — {flag.label}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {legacy ? (
        <section className="space-y-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
          <h3 className="text-sm font-semibold text-[color:var(--color-text)]">Legacy ranking total</h3>
          <p className="text-xs text-[color:var(--color-text)]">
            {formatPoints(legacy.totalAchievementPoints)} stored achievement points · counted{" "}
            {formatPoints(legacy.countedPoints)} · excluded {formatPoints(legacy.excludedPoints)} · reward
            points excluded {formatPoints(legacy.rewardPointsExcluded)}
          </p>
          <p className="text-[11px] text-[color:var(--color-text-faint)]">
            Legacy policy {legacy.policy} · activation {legacy.activation}. The stored achievement value and
            the legacy ranking total are deliberately shown separately.
          </p>
        </section>
      ) : null}

      {shadowError ? (
        <div role="alert" className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[12px] text-xs text-[color:var(--color-text)]">
          <AlertTriangle className="mr-[6px] inline h-[14px] w-[14px]" /> {shadowError}
        </div>
      ) : null}

      {shadowLoading ? (
        <div className="flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[12px] text-xs text-[color:var(--color-text-faint)]">
          <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading the shadow ranking…
        </div>
      ) : null}

      {!shadowLoading && !shadowError && rows.length === 0 ? (
        <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[14px] text-xs text-[color:var(--color-text-faint)]">
          No shadow rows available.
        </div>
      ) : null}

      {rows.length > 0 ? (
        <section className="space-y-[8px]">
          <p className="px-[4px] text-[11px] text-[color:var(--color-text-faint)]">
            Showing {rows.length} shadow rows returned by the backend.
          </p>
          <div role="region" aria-label="Shadow ranking comparison" tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="text-[color:var(--color-text-faint)]">
                  <th className="pb-[6px] font-semibold">Rank</th>
                  <th className="pb-[6px] font-semibold">Athlete</th>
                  <th className="pb-[6px] font-semibold">Belt</th>
                  <th className="pb-[6px] font-semibold">Shadow</th>
                  <th className="pb-[6px] font-semibold">Legacy points</th>
                  <th className="pb-[6px] font-semibold">Movement</th>
                  <th className="pb-[6px] font-semibold">Difference</th>
                  <th className="pb-[6px] font-semibold">Flags</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const movement = comparisonByAthlete.get(row.athleteId);
                  const legacyRanked = movement && movement.legacyRank !== null;
                  return (
                    <tr key={row.athleteId} className="border-t border-[color:var(--color-hairline)]">
                      <td className="py-[8px] font-semibold text-[color:var(--color-text)]">
                        {preview?.ranksFollowPolicyOrder ? row.rank : "—"}
                      </td>
                      <td className="py-[8px] text-[color:var(--color-text)]">
                        {row.athleteName || row.skfId || row.athleteId}
                      </td>
                      <td className="py-[8px] text-[color:var(--color-text-faint)]">{row.currentBelt || "—"}</td>
                      <td className="py-[8px] text-[color:var(--color-text)]">{formatPoints(row.shadowTotalPoints)}</td>
                      <td className="py-[8px] text-[color:var(--color-text-faint)]">
                        {legacyRanked ? formatPoints(movement.legacyTotalPoints) : "—"}
                      </td>
                      <td className="py-[8px] text-[color:var(--color-text-faint)]">
                        {preview?.ranksFollowPolicyOrder && movement?.rankMovement != null ? formatRankMovement(movement.rankMovement) : "—"}
                      </td>
                      <td className="py-[8px]">
                        {legacyRanked ? (
                          <StatusPill status={flagToStatus(movement.divergenceFlag)} label={divergenceLabel(movement.divergenceFlag)} />
                        ) : "—"}
                      </td>
                      <td className="py-[8px] text-[color:var(--color-text-faint)]">
                        {row.unresolvedCodes.length > 0
                          ? row.unresolvedCodes.map((code) => code.replace(/_/g, " ")).join(", ")
                          : row.reviewRequired
                            ? "review required"
                            : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="px-[4px] text-[11px] text-[color:var(--color-text-faint)]">
            {preview?.ranksFollowPolicyOrder
              ? "Rank movement compares positions within your assigned scope."
              : "Positions and rank movement are unavailable until the ranking service reports the verified order."}
          </p>
        </section>
      ) : null}
    </div>
  );
}
