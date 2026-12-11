"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { canAccess, isActiveTile, MOBILE_TILES } from "@/lib/navigation";

export default function BottomNav({ role }: { role?: string | null }) {
  const pathname = usePathname();
  const primary = MOBILE_TILES.filter((tile) => canAccess(tile.access, role));
  return (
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
    </nav>
  );
}
