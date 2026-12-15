"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { cx } from "@/lib/cx";
import { isActiveTile, PRIMARY_TILES, SIDEBAR_GROUPS, visibleTiles, type NavigationTile } from "@/lib/navigation";
import AccountMenu from "@/components/common/AccountMenu";

export default function Sidebar({
  collapsed,
  onToggle,
  role,
}: {
  collapsed: boolean;
  onToggle: () => void;
  role?: string | null;
}) {
  const pathname = usePathname();
  const primary = visibleTiles(PRIMARY_TILES, role);
  const workspace = primary.find((tile) => isActiveTile(pathname, tile));
  const contextual = workspace
    ? visibleTiles(SIDEBAR_GROUPS.find((group) => group.title === workspace.label)?.tiles ?? [], role)
    : [];

  function renderLink(tile: NavigationTile, compact = collapsed) {
    const Icon = tile.icon;
    const active = isActiveTile(pathname, tile);
    return (
      <Link
        key={tile.key}
        href={tile.href}
        title={compact ? tile.label : undefined}
        aria-label={compact ? tile.label : undefined}
        aria-current={pathname === tile.href ? "page" : undefined}
        data-active={active}
        className={cx("nav-link", compact && "nav-link--compact")}
      >
        <Icon aria-hidden="true" />
        {!compact && <span className="min-w-0 flex-1 truncate">{tile.label}</span>}
      </Link>
    );
  }

  return (
    <aside className="app-sidebar" data-collapsed={collapsed} aria-label="Application navigation">
      <div className="brand-block">
        <Link href="/dashboard" aria-label="Team SKF home" className="flex min-w-0 items-center gap-[8px]">
          <Image src="/brand/skf-karate.webp" alt="" width={32} height={32} priority className="h-[32px] w-[32px] shrink-0 rounded-full" />
          {!collapsed && <span className="brand-name">Team SKF</span>}
        </Link>
      </div>

      <nav className="nav-scroll custom-scrollbar" aria-label="Workspaces">
        <div className="grid gap-[4px]">{primary.map((tile) => renderLink(tile))}</div>
        {!collapsed && contextual.length > 0 && (
          <div className="mt-[16px] grid gap-[4px] border-t border-[color:var(--border)] pt-[12px]">
            <p className="nav-group-label">{workspace?.label} tools</p>
            {contextual.map((tile) => renderLink(tile, false))}
          </div>
        )}
      </nav>

      <div className={cx("sidebar-foot flex gap-[8px]", collapsed ? "flex-col items-center" : "items-center justify-between")}>
        <AccountMenu compact={collapsed} placement="above" />
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="shell-icon-button"
        >
          {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
        </button>
      </div>
    </aside>
  );
}
