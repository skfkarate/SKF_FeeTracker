"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cx } from "@/lib/cx";
import {
  FEE_START_YEAR,
  MAX_FEE_YEAR,
  getCurrentFeeYear,
} from "@/lib/fee-year";

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function centerSelected(scroller: HTMLDivElement | null, selected: HTMLButtonElement | null) {
  if (!scroller || !selected) return;
  const target = selected.offsetLeft - scroller.clientWidth / 2 + selected.clientWidth / 2;
  scroller.scrollLeft = Math.max(0, target);
}

export default function PeriodScroller({
  month,
  year,
  onChange,
  className,
  showFutureMonths = false,
}: {
  month: number;
  year: number;
  onChange: (month: number, year: number) => void;
  className?: string;
  showFutureMonths?: boolean;
}) {
  const yearScrollerRef = useRef<HTMLDivElement>(null);
  const selectedYearRef = useRef<HTMLButtonElement>(null);

  const currentYear = getCurrentFeeYear();
  const currentMonth = new Date().getMonth();
  const maxMonth = year === currentYear ? Math.min(11, currentMonth + 1) : 11;
  const lastYear = Math.min(MAX_FEE_YEAR, Math.max(currentYear + 4, year + 1));
  const years = Array.from(
    { length: lastYear - FEE_START_YEAR + 1 },
    (_, index) => FEE_START_YEAR + index,
  );

  useEffect(() => {
    centerSelected(yearScrollerRef.current, selectedYearRef.current);
  }, [year]);

  const nudgeYears = (direction: -1 | 1) => {
    yearScrollerRef.current?.scrollBy({ left: direction * 140, behavior: "smooth" });
  };

  const chooseYear = (nextYear: number) => {
    const nextMaxMonth = nextYear === currentYear ? Math.min(11, currentMonth + 1) : 11;
    const nextMonth = Math.min(month, nextMaxMonth);
    if (nextYear !== year || nextMonth !== month) onChange(nextMonth, nextYear);
  };

  return (
    <div
      className={cx(
        "rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[8px]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-[8px] px-[4px] pb-[6px]">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[color:var(--color-text-faint)]">
          Fee period
        </span>
        <div className="flex items-center gap-[8px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--color-text-dim)]">
            {MONTHS_SHORT[month]} {year}
          </span>
          <button
            type="button"
            onClick={() => onChange(currentMonth, currentYear)}
            className="rounded border border-[color:var(--color-hairline)] px-[6px] py-[2px] font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--color-text-faint)] transition-colors hover:border-[color:var(--color-hairline-strong)] hover:text-[color:var(--color-text)]"
          >
            Today
          </button>
        </div>
      </div>

      <div className="flex items-center gap-[4px]">
        <button
          type="button"
          onClick={() => nudgeYears(-1)}
          aria-label="Scroll fee years left"
          className="grid h-[28px] w-[20px] shrink-0 place-items-center rounded text-[color:var(--color-text-faint)] transition-colors hover:bg-[color:var(--color-glass-hover)] hover:text-[color:var(--color-text)]"
        >
          <ChevronLeft className="h-[14px] w-[14px]" aria-hidden="true" />
        </button>
        <div
          ref={yearScrollerRef}
          className="no-scrollbar flex snap-x gap-[6px] overflow-x-auto scroll-smooth pb-[2px]"
          role="listbox"
          aria-label="Fee year"
        >
          {years.map((option) => {
            const selected = option === year;
            return (
              <button
                key={option}
                ref={selected ? selectedYearRef : undefined}
                type="button"
                role="option"
                aria-selected={selected}
                aria-label={`Year ${option}`}
                onClick={() => chooseYear(option)}
                className={cx(
                  "shrink-0 snap-center rounded-[var(--radius-row)] border px-[10px] py-[5px] font-mono text-[11px] tabular-nums transition-colors",
                  selected
                    ? "border-[color:var(--color-text)] bg-[color:var(--color-text)] text-[color:var(--color-ink)] shadow-[inset_0_-2px_0_rgba(0,0,0,0.18)]"
                    : "border-transparent text-[color:var(--color-text-faint)] hover:border-[color:var(--color-hairline)] hover:bg-[color:var(--color-panel)] hover:text-[color:var(--color-text)]",
                )}
              >
                {option}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => nudgeYears(1)}
          aria-label="Scroll fee years right"
          className="grid h-[28px] w-[20px] shrink-0 place-items-center rounded text-[color:var(--color-text-faint)] transition-colors hover:bg-[color:var(--color-glass-hover)] hover:text-[color:var(--color-text)]"
        >
          <ChevronRight className="h-[14px] w-[14px]" aria-hidden="true" />
        </button>
      </div>

      <div
        className="mt-[6px] grid grid-cols-6 gap-[4px]"
        role="listbox"
        aria-label="Fee month"
      >
        {MONTHS_SHORT.map((label, index) => {
          const selected = index === month;
          const disabled = !showFutureMonths && index > maxMonth && !selected;
          return (
            <button
              key={label}
              type="button"
              role="option"
              aria-selected={selected}
              aria-label={`${label} ${year}`}
              disabled={disabled}
              onClick={() => {
                if (index !== month) onChange(index, year);
              }}
              className={cx(
                "min-h-[28px] rounded-[6px] border px-[2px] text-[11px] font-medium transition-colors",
                selected
                  ? "border-[color:var(--color-text)] bg-[color:var(--color-text)] text-[color:var(--color-ink)] shadow-[inset_0_-2px_0_rgba(0,0,0,0.18)]"
                  : disabled
                    ? "cursor-not-allowed border-transparent text-[color:var(--color-text-faint)] opacity-30"
                    : "border-transparent text-[color:var(--color-text-dim)] hover:border-[color:var(--color-hairline)] hover:bg-[color:var(--color-panel)] hover:text-[color:var(--color-text)]",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
