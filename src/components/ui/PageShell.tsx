"use client";

import { useEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ChevronDown } from "lucide-react";

import { cx } from "@/lib/cx";
import { fetchFeeTrackSession } from "@/lib/client-auth";
import CommandPalette from "@/components/shell/CommandPalette";
import Sidebar from "@/components/shell/Sidebar";
import AccountMenu from "@/components/common/AccountMenu";
import GlobalSearch from "@/components/common/GlobalSearch";
import BottomNav from "./BottomNav";
import type HudBar from "./HudBar";

const SIDEBAR_KEY = "skf_sidebar_collapsed";
const COMPACT_SIDEBAR = "(max-width: 1179px)";

function subscribeToScreenWidth(callback: () => void) {
  const screen = window.matchMedia(COMPACT_SIDEBAR);
  screen.addEventListener("change", callback);
  return () => screen.removeEventListener("change", callback);
}

function preferCompactSidebar() {
  return window.matchMedia(COMPACT_SIDEBAR).matches;
}

export default function PageShell({
  hud,
  children,
  showBottomNav = true,
  mainClassName,
  className,
}: {
  hud: ComponentProps<typeof HudBar>;
  children: ReactNode;
  showBottomNav?: boolean;
  mainClassName?: string;
  className?: string;
}) {
  const { title, monthLabel, branchLabel, backHref, onBranchClick, actions, bell } = hud;
  const [sidebarPreference, setSidebarPreference] = useState<boolean | null>(null);
  const compactScreen = useSyncExternalStore(subscribeToScreenWidth, preferCompactSidebar, () => false);
  const collapsed = sidebarPreference ?? compactScreen;
  const [commandOpen, setCommandOpen] = useState(false);
  const [role, setRole] = useState("");
  const [branchScope, setBranchScope] = useState("");

  useEffect(() => {
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(SIDEBAR_KEY); } catch { /* Use responsive defaults when storage is blocked. */ }
    if (stored !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSidebarPreference(stored === "true");
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchFeeTrackSession().then((session) => {
      if (!active || !session) return;
      setRole(session.role);
      setBranchScope(session.branchScope);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
    }
    function handleOpen() {
      setCommandOpen(true);
    }
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("skf-open-search", handleOpen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("skf-open-search", handleOpen);
    };
  }, []);

  function toggleSidebar() {
    const next = !collapsed;
    try { window.localStorage.setItem(SIDEBAR_KEY, String(next)); } catch { /* The visible preference still applies to this page. */ }
    setSidebarPreference(next);
  }

  return (
    <div className={cx("app-frame", className)} data-sidebar={sidebarPreference === null ? "auto" : collapsed ? "collapsed" : "expanded"}>
      <Sidebar collapsed={collapsed} onToggle={toggleSidebar} role={role} />
      <div className="app-main">
        <header className="app-topbar">
          <div className="content-shell flex min-h-[var(--topbar-h)] items-center gap-[8px] py-[4px]">
            {backHref && (
              <Link href={backHref} aria-label="Go back" className="shell-icon-button">
                <ArrowLeft size={17} aria-hidden="true" />
              </Link>
            )}
            {!backHref && <Image src="/brand/skf-karate.webp" alt="" width={28} height={28} className="shrink-0 object-contain md:hidden" />}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-[8px] gap-y-[2px]">
              <span title={title} className="truncate text-sm font-semibold">{backHref ? title : "Team SKF"}</span>
              {monthLabel && <span className="hidden text-xs text-[color:var(--text-secondary)] sm:inline">{monthLabel}</span>}
              {branchLabel && (onBranchClick ? (
                <button type="button" onClick={onBranchClick} className="inline-flex items-center gap-[4px] text-xs text-[color:var(--text-secondary)]" aria-label={`Change branch. Current: ${branchLabel}`}>
                  <span className="truncate">{branchLabel}</span>
                  <ChevronDown size={12} aria-hidden="true" />
                </button>
              ) : (
                <span className="hidden truncate text-xs text-[color:var(--text-secondary)] sm:inline">{branchLabel}</span>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-[4px] sm:gap-[8px]">
              <GlobalSearch />
              {actions}
              {bell}
              <div className="md:hidden"><AccountMenu compact /></div>
            </div>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className={cx("content-shell app-content", mainClassName)}>
          {children}
        </main>
      </div>
      {showBottomNav && <BottomNav role={role} />}
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} role={role} branchScope={branchScope} />
    </div>
  );
}
