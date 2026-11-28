"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { getCurrentFeeYear, shiftFeePeriod } from "@/lib/fee-year";

interface MonthSelectorBaseProps {
  selectedMonth: number;
  year?: number;
  className?: string;
  compact?: boolean;
  /** Hide the year label when a dedicated FeeYearSelector sits alongside. */
  showYear?: boolean;
}

type MonthSelectorProps = MonthSelectorBaseProps &
  (
    | {
        /** Preferred when the selector sits beside a year switcher: moves month and year together. */
        onPeriodChange: (month: number, year: number) => void;
        onMonthChange?: never;
      }
    | {
        onMonthChange: (month: number) => void;
        onPeriodChange?: never;
      }
  );

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function MonthSelector({
  selectedMonth,
  onMonthChange,
  onPeriodChange,
  year = getCurrentFeeYear(),
  className = "",
  compact = false,
  showYear = true,
}: MonthSelectorProps) {
  const now = new Date();
  const maxMonth = year === getCurrentFeeYear()
    ? Math.min(11, now.getMonth() + 1)
    : 11;

  const previous = onPeriodChange ? shiftFeePeriod(selectedMonth, year, -1) : null;
  const next = onPeriodChange ? shiftFeePeriod(selectedMonth, year, 1) : null;
  const selectedIndex = year * 12 + selectedMonth;
  const previousDisabled = previous
    ? previous.year * 12 + previous.month >= selectedIndex
    : selectedMonth <= 0;
  const nextDisabled = next
    ? next.year * 12 + next.month <= selectedIndex
      || (next.year === year && year === getCurrentFeeYear() && next.month > maxMonth)
    : selectedMonth >= maxMonth;

  const move = (period: { month: number; year: number }) => {
    if (onPeriodChange) onPeriodChange(period.month, period.year);
    else onMonthChange(period.month);
  };

  return (
    <div className={`surface-glass flex items-center justify-between rounded-[var(--radius-card)] ${compact ? "p-[4px]" : "p-[8px]"} ${className}`}>
      <button
        type="button"
        onClick={() => move(previous ?? { month: selectedMonth - 1, year })}
        disabled={previousDisabled}
        className="tap-target grid place-items-center rounded-[var(--radius-row)] text-[color:var(--color-text-dim)] transition-colors hover:bg-[color:var(--color-glass-hover)] hover:text-[color:var(--color-text)] disabled:cursor-not-allowed disabled:opacity-30"
        aria-label="Previous month"
      >
        <ChevronLeft className="h-[20px] w-[20px]" aria-hidden="true" />
      </button>

      <div className={`flex h-[44px] flex-1 items-center justify-center overflow-hidden px-[8px] ${compact ? "min-w-[72px]" : "min-w-[112px]"}`}>
        <p key={`${selectedMonth}-${year}`} className={`animate-fade-in text-center font-display font-semibold uppercase leading-snug tracking-[0.02em] text-[color:var(--color-text)] ${compact ? "text-[13px]" : "text-base"}`}>
          {compact ? MONTHS[selectedMonth].slice(0, 3) : MONTHS[selectedMonth]}
          {showYear ? (
            <span className="ml-[6px] font-mono text-xs text-[color:var(--color-text-faint)]">
              {compact ? String(year).slice(-2) : year}
            </span>
          ) : null}
        </p>
      </div>

      <button
        type="button"
        onClick={() => move(next ?? { month: selectedMonth + 1, year })}
        disabled={nextDisabled}
        className="tap-target grid place-items-center rounded-[var(--radius-row)] text-[color:var(--color-text-dim)] transition-colors hover:bg-[color:var(--color-glass-hover)] hover:text-[color:var(--color-text)] disabled:cursor-not-allowed disabled:opacity-30"
        aria-label="Next month"
      >
        <ChevronRight className="h-[20px] w-[20px]" aria-hidden="true" />
      </button>
    </div>
  );
}
