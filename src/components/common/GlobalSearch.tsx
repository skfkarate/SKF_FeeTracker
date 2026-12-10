"use client";

import { Search } from "lucide-react";

export default function GlobalSearch() {
  return (
    <div className="flex items-center gap-[4px]">
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("skf-open-search"))}
        aria-label="Open global search"
        aria-keyshortcuts="Control+K Meta+K"
        className="shell-icon-button flex items-center gap-[8px] sm:px-[12px]"
      >
        <Search size={16} aria-hidden="true" />
        <span className="hidden text-[12px] sm:block">Search</span>
      </button>
      <kbd aria-hidden="true" className="hidden rounded border border-[color:var(--border)] px-[6px] py-[2px] font-mono text-[10px] text-[color:var(--text-secondary)] lg:block">
        Ctrl / ⌘ K
      </kbd>
    </div>
  );
}
