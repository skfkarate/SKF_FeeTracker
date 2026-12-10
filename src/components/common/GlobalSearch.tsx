"use client";

import { Search } from "lucide-react";

/**
 * Global search trigger. The real palette lives in PageShell so students,
 * events and destinations are searchable from every workspace with ⌘K / Ctrl+K.
 */
export default function GlobalSearch() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("skf-open-search"))}
      aria-label="Open global search"
      className="tap-target flex h-[38px] items-center gap-[7px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[10px] text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)] sm:pr-[12px]"
    >
      <Search className="h-[15px] w-[15px]" aria-hidden="true" />
      <span className="hidden text-[12px] sm:block">Search…</span>
      <span className="ml-[2px] hidden rounded border border-[color:var(--color-hairline)] px-[4px] py-[1px] font-mono text-[9px] text-[color:var(--color-text-faint)] lg:block">
        ⌘K
      </span>
    </button>
  );
}
