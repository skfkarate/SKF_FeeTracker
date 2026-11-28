"use client";

import { useId } from "react";
import { ChevronDown } from "lucide-react";

import { cx } from "@/lib/cx";
import { getFeeYearOptions } from "@/lib/fee-year";

export default function FeeYearSelector({
  year,
  onChange,
  options,
  className,
  compact = false,
  showLabel = true,
}: {
  year: number;
  onChange: (year: number) => void;
  options?: number[];
  className?: string;
  compact?: boolean;
  showLabel?: boolean;
}) {
  const selectId = useId();
  const baseOptions = options ?? getFeeYearOptions();
  const years = baseOptions.includes(year)
    ? baseOptions
    : [year, ...baseOptions].sort((a, b) => b - a);

  return (
    <div className={cx("relative shrink-0", className)}>
      <label className="sr-only" htmlFor={selectId}>Fee year</label>
      <select
        id={selectId}
        value={year}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label="Fee year"
        className={cx(
          "tap-target w-full appearance-none rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] font-mono text-xs text-[color:var(--color-text)] transition-colors focus:border-[color:var(--color-hairline-strong)] focus:outline focus:outline-2 focus:outline-offset-[3px] focus:outline-[color:var(--color-accent-text)]",
          compact ? "min-h-[44px] pl-[10px] pr-[26px]" : "min-h-[44px] pl-[12px] pr-[32px]",
        )}
      >
        {years.map((option) => (
          <option key={option} value={option}>
            {showLabel ? `FY ${option}` : option}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-[8px] top-[50%] h-[12px] w-[12px] -translate-y-1/2 text-[color:var(--color-text-dim)]"
        aria-hidden="true"
      />
    </div>
  );
}
