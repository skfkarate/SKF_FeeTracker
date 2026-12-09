"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal } from "lucide-react";

import { cx } from "@/lib/cx";
import { DESTINATION_GROUPS, MORE_TILES, PRIMARY_TILES } from "@/lib/navigation";
import type { NavigationTile } from "@/lib/navigation";
import Sheet from "./Sheet";

function isActivePath(pathname: string | null, paths: string[]) {
  if (!pathname) return false;
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isActiveTile(pathname: string | null, tile: NavigationTile) {
  // An empty match list opts a shared route out of active highlighting.
  return isActivePath(pathname, tile.match ?? [tile.href]);
}

export default function BottomNav() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE_TILES.some((item) => isActiveTile(pathname, item));

  const renderPrimary = (tab: NavigationTile, compact: boolean) => {
    const Icon = tab.icon;
    const active = isActiveTile(pathname, tab);
    return (
      <Link
        key={tab.key}
        href={tab.href}
        aria-current={active ? "page" : undefined}
        className={cx(
          "group relative flex flex-col items-center justify-center gap-[6px] transition-colors",
          compact ? "min-h-[64px] w-[56px] px-[2px]" : "min-h-[72px] flex-1 px-[2px]",
          active
            ? "text-[color:var(--text-primary)]"
            : "text-[color:var(--color-text-faint)] hover:text-[color:var(--color-text-dim)]",
        )}
      >
        {active ? (
          <span aria-hidden="true" className="absolute top-[8px] h-[3px] w-[28px] rounded-full bg-[color:var(--text-primary)]" />
        ) : null}
        <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
        <span className="text-[11px] font-semibold leading-none tracking-[0.01em]">{tab.label}</span>
      </Link>
    );
  };

  const renderMore = (compact: boolean) => (
    <button
      key="more"
      type="button"
      onClick={() => setMoreOpen(true)}
      aria-label="Open more destinations"
      aria-expanded={moreOpen}
      className={cx(
        "group relative flex flex-col items-center justify-center gap-[6px] transition-colors",
        compact ? "min-h-[64px] w-[56px] px-[2px]" : "min-h-[72px] flex-1 px-[2px]",
        moreActive || moreOpen
          ? "text-[color:var(--text-primary)]"
          : "text-[color:var(--color-text-faint)] hover:text-[color:var(--color-text-dim)]",
      )}
    >
      {moreActive || moreOpen ? (
        <span aria-hidden="true" className="absolute top-[8px] h-[3px] w-[28px] rounded-full bg-[color:var(--text-primary)]" />
      ) : null}
      <MoreHorizontal className="h-[19px] w-[19px]" aria-hidden="true" />
      <span className="text-[11px] font-semibold leading-none tracking-[0.01em]">More</span>
    </button>
  );

  return (
    <>
      <nav
        aria-label="Primary navigation"
        className="safe-bottom fixed inset-x-[0px] bottom-[0px] z-40 border-t border-[color:var(--color-hairline)] bg-[color:var(--header-bg)] backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-5 px-[8px]">
          {PRIMARY_TILES.map((tab) => renderPrimary(tab, false))}
          {renderMore(false)}
        </div>
      </nav>

      <nav
        aria-label="Primary navigation"
        className="fixed bottom-[0px] left-[0px] top-[68px] z-40 hidden w-[72px] flex-col items-center gap-[8px] border-r border-[color:var(--color-hairline)] bg-[color:var(--header-bg)] py-[16px] backdrop-blur-xl md:flex"
      >
        {PRIMARY_TILES.map((tab) => renderPrimary(tab, true))}
        {renderMore(true)}
      </nav>

      <Sheet open={moreOpen} title="More destinations" onClose={() => setMoreOpen(false)}>
        <div className="space-y-[16px]">
          {DESTINATION_GROUPS.map((group) => {
            const tiles = group.tiles.filter((tile) => tile.more);
            if (!tiles.length) return null;

            return (
              <section key={group.title} aria-label={group.title}>
                <p className="eyebrow mb-[8px] px-[4px] text-[color:var(--color-text-faint)]">{group.title}</p>
                <div className="grid gap-[8px]">
                  {tiles.map((item) => {
                    const Icon = item.icon;
                    const active = isActiveTile(pathname, item);
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        className={cx(
                          "hud-row flex min-h-[64px] items-center gap-[12px] px-[16px] text-left transition-colors hover:bg-[color:var(--glass-hover)]",
                          active && "border-[color:var(--border-strong)] bg-[color:var(--glass-hover)]",
                        )}
                      >
                        <Icon
                          className={cx(
                            "h-[20px] w-[20px] shrink-0",
                            active ? "text-[color:var(--text-primary)]" : "text-[color:var(--text-secondary)]",
                          )}
                          aria-hidden="true"
                        />
                        <span className="min-w-[0px] flex-1">
                          <span className="block truncate text-sm font-semibold text-[color:var(--text-primary)]">{item.label}</span>
                          <span className="mt-[2px] block truncate text-xs text-[color:var(--text-muted)]">{item.description}</span>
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
