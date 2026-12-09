"use client";

import { useMemo } from "react";
import { AlertCircle } from "lucide-react";

import StatTile from "@/components/ui/StatTile";
import StatusPill from "@/components/ui/StatusPill";
import { contributionBreakdown, reviewFlags } from "@/lib/ranking-admin-api";
import { formatPoints } from "@/lib/ranking-admin-helpers";
import type { V3AthletePreview } from "@/lib/ranking-admin-api";

export default function ContributionBreakdown({ preview }: { preview: V3AthletePreview | null }) {
  const breakdown = useMemo(() => (preview ? contributionBreakdown(preview) : []), [preview]);
  const flags = useMemo(() => reviewFlags(preview), [preview]);

  if (!preview) {
    return (
      <div className="rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[14px] text-xs text-[color:var(--color-text-faint)]">
        Enter a student SKF ID to see the contribution breakdown.
      </div>
    );
  }

  return (
    <div className="space-y-[16px]">
      <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-3">
        <StatTile label="Shadow total" value={formatPoints(preview.summary.totalPoints)} />
        <StatTile label="Legacy achievement points" value={formatPoints(preview.legacyAchievementPoints)} />
        <StatTile label="Current belt" value={preview.currentBelt || "—"} />
      </div>

      <section className="space-y-[8px]">
        {breakdown.map((row) => (
          <div key={row.category} className="space-y-[6px]">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-[color:var(--color-text)]">{row.label}</span>
              <span className="text-[color:var(--color-text-faint)]">
                {formatPoints(row.points)} · {row.share}%
              </span>
            </div>
            <div className="h-[6px] overflow-hidden rounded-full bg-[color:var(--color-well)]">
              <div className="h-full rounded-full bg-[color:var(--accent-text)]" style={{ width: `${row.share}%` }} />
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-[8px]">
        <h4 className="text-sm font-semibold text-[color:var(--color-text)]">Qualification milestones</h4>
        {preview.summary.currentBelt ? (
          <p className="text-xs text-[color:var(--color-text)]">
            {formatPoints(preview.summary.qualificationPoints)} incremental credibility up to{" "}
            <strong>{preview.summary.currentBelt}</strong>.
          </p>
        ) : (
          <p className="text-xs text-[color:var(--color-text-faint)]">No verified qualification recorded.</p>
        )}
      </section>

      <section className="space-y-[8px]">
        <h4 className="text-sm font-semibold text-[color:var(--color-text)]">Development by year</h4>
        {Object.keys(preview.summary.developmentPointsByYear).length === 0 ? (
          <p className="text-xs text-[color:var(--color-text-faint)]">No approved camps or seminars recorded.</p>
        ) : (
          <ul className="space-y-[4px] text-xs text-[color:var(--color-text)]">
            {Object.entries(preview.summary.developmentPointsByYear).map(([year, points]) => (
              <li key={year} className="flex justify-between">
                <span>{year}</span>
                <span>{formatPoints(points)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-[8px]">
        <h4 className="text-sm font-semibold text-[color:var(--color-text)]">Review required</h4>
        {flags.length === 0 ? (
          <StatusPill status="paid" label="No unresolved records" />
        ) : (
          <ul className="space-y-[4px]">
            {flags.map((flag) => (
              <li key={flag.code} className="flex items-start gap-[8px] text-xs text-[color:var(--color-text)]">
                <AlertCircle className="mt-[2px] h-[14px] w-[14px] text-[color:var(--accent-text)]" />
                <span>
                  <strong>{flag.code.replace(/_/g, " ")}</strong> — {flag.label}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}