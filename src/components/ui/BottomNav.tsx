"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal } from "lucide-react";

import { cx } from "@/lib/cx";
import {
  canAccess,
  isActiveTile,
  MOBILE_TILES,
  MORE_GROUPS,
} from "@/lib/navigation";
import Sheet from "./Sheet";

export default function BottomNav({ role }: { role?: string | null }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const primary = MOBILE_TILES.filter((tile) => canAccess(tile.access, role));
  const moreTiles = MORE_GROUPS.flatMap((group) => group.tiles).filter((tile) =>
    canAccess(tile.access, role),
  );
  const moreActive =
    moreTiles.some((tile) => isActiveTile(pathname, tile)) ||
    MORE_GROUPS.some((group) =>
      group.tiles.some((tile) => canAccess(tile.access, role) && isActiveTile(pathname, tile)),
    );

  return (
    <>
      <nav aria-label="Primary navigation" className="mobile-nav">
        {primary.map((tab) => {
          const Icon = tab.icon;
          const active = isActiveTile(pathname, tab);
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              data-active={active}
              className="mobile-tab"
            >
              <Icon aria-hidden="true" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="Open more destinations"
          aria-expanded={moreOpen}
          data-active={moreActive || moreOpen}
          className="mobile-tab"
        >
          <MoreHorizontal aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      <Sheet
        open={moreOpen}
        title="More destinations"
        onClose={() => setMoreOpen(false)}
      >
        <div className="space-y-[18px] pb-[8px]">
          {MORE_GROUPS.map((group) => {
            const tiles = group.tiles.filter((tile) => canAccess(tile.access, role));
            if (!tiles.length) return null;
            return (
              <section key={group.title} aria-label={group.title}>
                <p className="mb-[8px] px-[4px] text-[10px] font-bold uppercase tracking-[0.14em] text-[color:var(--color-text-faint)]">
                  {group.title}
                </p>
                <div className="grid gap-[6px]">
                  {tiles.map((item) => {
                    const Icon = item.icon;
                    const active = isActiveTile(pathname, item);
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        className={cx(
                          "flex min-h-[56px] items-center gap-[12px] rounded-[var(--radius-row)] border px-[13px] py-[9px] transition-colors",
                          active
                            ? "border-[color:var(--color-accent-border)] bg-[color:var(--glass-hover)]"
                            : "border-[color:var(--color-hairline)] bg-[color:var(--color-well)] hover:bg-[color:var(--glass-hover)]",
                        )}
                      >
                        <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] border border-[color:var(--color-hairline)] bg-[color:var(--color-panel)]">
                          <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
                        </span>
                        <span className="min-w-[0px] flex-1">
                          <span className="block truncate text-[13px] font-semibold text-[color:var(--text-primary)]">
                            {item.label}
                          </span>
                          <span className="mt-[1px] block truncate text-[11px] text-[color:var(--color-text-muted)]">
                            {item.description}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}
