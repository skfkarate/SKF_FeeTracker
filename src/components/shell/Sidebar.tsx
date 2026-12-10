"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { ChevronsLeft, ChevronsRight, LogOut, MapPin } from "lucide-react";

import { cx } from "@/lib/cx";
import {
  canAccess,
  isActiveTile,
  PRIMARY_TILES,
  SIDEBAR_GROUPS,
  type NavigationTile,
} from "@/lib/navigation";
import { clearFeeTrackSessionStorage, getStoredFeeTrackUser } from "@/lib/client-auth";
import { getDisplayName } from "@/lib/display-name";

export default function Sidebar({
  collapsed,
  onToggle,
  role,
  branchScope,
  onSearch,
}: {
  collapsed: boolean;
  onToggle: () => void;
  role?: string | null;
  branchScope?: string;
  onSearch: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUser(getStoredFeeTrackUser());
  }, []);

  const displayName = user ? getDisplayName(user) : "Staff";
  const initial = displayName.trim().charAt(0).toUpperCase() || "K";

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    await fetch("/api/feetrack/auth/auth/logout", { method: "POST" }).catch(() => null);
    await fetch("/api/feetrack/auth/logout", { method: "POST" }).catch(() => null);
    clearFeeTrackSessionStorage();
    router.replace("/");
  }

  const primary = PRIMARY_TILES.filter((tile) => canAccess(tile.access, role));
  const groups = SIDEBAR_GROUPS.map((group) => ({
    ...group,
    tiles: group.tiles.filter((tile) => canAccess(tile.access, role)),
  })).filter((group) => group.tiles.length > 0);

  function renderLink(tile: NavigationTile, compact: boolean) {
    const Icon = tile.icon;
    const active = isActiveTile(pathname, tile);
    return (
      <Link
        key={tile.key}
        href={tile.href}
        title={compact ? tile.label : undefined}
        aria-current={active ? "page" : undefined}
        data-active={active}
        className={cx("nav-link", compact && "justify-center px-0")}
      >
        <Icon aria-hidden="true" />
        {!compact ? <span className="min-w-0 flex-1 truncate">{tile.label}</span> : null}
      </Link>
    );
  }

  return (
    <aside
      className="app-sidebar"
      data-collapsed={collapsed ? "true" : "false"}
      aria-label="Application navigation"
    >
      <div className={cx("brand-block", collapsed && "justify-center px-3")}>
        <Link
          href="/dashboard"
          aria-label="SKF FeeTrack — Today"
          className="flex min-w-0 items-center gap-2.5"
        >
          <Image
            src="/logo.png"
            alt="SKF Karate"
            width={30}
            height={30}
            priority
            className="h-[30px] w-[30px] shrink-0 rounded-full border border-white/10 opacity-95"
          />
          {!collapsed ? (
            <span className="min-w-0">
              <span className="brand-name block">SKF FeeTrack</span>
              <span className="brand-sub block">Academy operations</span>
            </span>
          ) : null}
        </Link>
        {!collapsed ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label="Collapse sidebar"
            className="ml-auto grid h-7 w-7 place-items-center rounded-md text-[color:var(--color-text-faint)] transition-colors hover:bg-white/5 hover:text-[color:var(--color-text)]"
          >
            <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav className="nav-scroll custom-scrollbar" aria-label="Workspaces">
        <div className={cx("grid gap-1", collapsed && "justify-items-center")}>
          {primary.map((tile) => renderLink(tile, collapsed))}
        </div>

        {collapsed ? (
          <div className="my-3 h-px bg-[color:var(--color-hairline)]" aria-hidden="true" />
        ) : (
          <div className="mt-3 h-px bg-[color:var(--color-hairline)]" aria-hidden="true" />
        )}

        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            {!collapsed ? <p className="nav-group-label">{group.title}</p> : <div className="h-2" />}
            <div className={cx("grid gap-0.5", collapsed && "justify-items-center")}>
              {group.tiles.map((tile) => renderLink(tile, collapsed))}
            </div>
          </section>
        ))}
      </nav>

      <div className="sidebar-foot">
        {!collapsed ? (
          <div className="mb-2 flex items-center justify-between gap-2 px-1.5">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[10.5px] text-[color:var(--color-text-muted)]">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {branchScope && branchScope !== "all" ? branchScope : "All branches"}
              </span>
            </span>
            <button
              type="button"
              onClick={onSearch}
              className="rounded border border-[color:var(--color-hairline)] px-1.5 py-0.5 font-mono text-[9px] text-[color:var(--color-text-faint)] hover:text-[color:var(--color-text)]"
              aria-label="Open global search"
            >
              ⌘K
            </button>
          </div>
        ) : null}

        <div className={cx("flex items-center gap-1", collapsed && "flex-col")}>
          <div
            className={cx(
              "flex min-w-0 flex-1 items-center gap-2 rounded-[10px] p-1.5",
              !collapsed && "hover:bg-white/[0.045]",
            )}
            title={collapsed ? displayName : undefined}
          >
            <span className="avatar-chip">{initial}</span>
            {!collapsed ? (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-semibold text-[color:var(--color-text)]">
                  {displayName}
                </span>
                <span className="block truncate text-[10px] capitalize text-[color:var(--color-text-muted)]">
                  {role || "staff"}
                </span>
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            aria-label="Sign out"
            title="Sign out"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-[color:var(--color-text-faint)] transition-colors hover:bg-white/5 hover:text-[color:var(--color-text)] disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
          {collapsed ? (
            <button
              type="button"
              onClick={onToggle}
              aria-label="Expand sidebar"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-[color:var(--color-text-faint)] hover:bg-white/5 hover:text-[color:var(--color-text)]"
            >
              <ChevronsRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
