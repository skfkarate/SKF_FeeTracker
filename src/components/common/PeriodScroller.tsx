"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cx } from "@/lib/cx";
import { FEE_START_YEAR,
  MAX_FEE_YEAR,
  getCurrentFeeYear, getCurrentFeeMonth } from "@/lib/fee-year";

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
  const currentMonth = getCurrentFeeMonth();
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
    yearScrollerRef.current?.scrollBy({ left: direction * 176, behavior: "smooth" });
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
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[color:var(--color-text-dim)]">
          Fee period
        </span>
        <div className="flex items-center gap-[8px]">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[color:var(--color-text-dim)]">
            {MONTHS_SHORT[month]} {year}
          </span>
          <button
            type="button"
            onClick={() => onChange(currentMonth, currentYear)}
            className="tap-target inline-flex items-center justify-center rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[12px] font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-hairline-strong)] hover:text-[color:var(--color-text)]"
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
          className="tap-target grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[var(--radius-row)] text-[color:var(--color-text-dim)] transition-colors hover:bg-[color:var(--color-glass-hover)] hover:text-[color:var(--color-text)]"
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
                  "money tap-target shrink-0 snap-center rounded-[var(--radius-row)] border px-[12px] text-[12px] transition-colors",
                  selected
                    ? "border-[color:var(--color-text)] bg-[color:var(--color-text)] text-[color:var(--color-accent-ink)] shadow-[inset_0_-2px_0_rgba(0,0,0,0.18)]"
                    : "border-transparent text-[color:var(--color-text-dim)] hover:border-[color:var(--color-hairline)] hover:bg-[color:var(--color-panel)] hover:text-[color:var(--color-text)]",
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
          className="tap-target grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[var(--radius-row)] text-[color:var(--color-text-dim)] transition-colors hover:bg-[color:var(--color-glass-hover)] hover:text-[color:var(--color-text)]"
        >
          <ChevronRight className="h-[14px] w-[14px]" aria-hidden="true" />
        </button>
      </div>

      <div
        className="mt-[6px] grid grid-cols-4 gap-[4px] sm:grid-cols-6"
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
                "tap-target rounded-[var(--radius-row)] border px-[2px] text-[12px] font-medium transition-colors",
                selected
                  ? "border-[color:var(--color-text)] bg-[color:var(--color-text)] text-[color:var(--color-accent-ink)] shadow-[inset_0_-2px_0_rgba(0,0,0,0.18)]"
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
