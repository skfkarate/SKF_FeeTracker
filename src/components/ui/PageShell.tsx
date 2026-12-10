"use client";

import {
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, ChevronDown } from "lucide-react";

import { cx } from "@/lib/cx";
import { fetchFeeTrackSession } from "@/lib/client-auth";
import CommandPalette from "@/components/shell/CommandPalette";
import Sidebar from "@/components/shell/Sidebar";
import BottomNav from "./BottomNav";
import type HudBar from "./HudBar";

const SIDEBAR_KEY = "skf_sidebar_collapsed";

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
  const {
    title,
    monthLabel,
    branchLabel,
    backHref,
    onBranchClick,
    actions,
    bell,
    account,
  } = hud;

  const [collapsed, setCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [role, setRole] = useState<string>("");
  const [branchScope, setBranchScope] = useState<string>("all");

  // Restore the desktop sidebar preference and pick a sensible default per width.
  useEffect(() => {
    const stored = window.localStorage.getItem(SIDEBAR_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored === "true") setCollapsed(true);
    else if (stored === "false") setCollapsed(false);
    else setCollapsed(window.innerWidth < 1180);
  }, []);

  useEffect(() => {
    let active = true;
    fetchFeeTrackSession().then((session) => {
      if (!active || !session) return;
      setRole(session.role);
      setBranchScope(session.branchScope);
    });
    return () => {
      active = false;
    };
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
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(SIDEBAR_KEY, String(next));
      return next;
    });
  }

  return (
    <div className={cx("app-frame", className)}>
      <Sidebar
        collapsed={collapsed}
        onToggle={toggleSidebar}
        role={role}
        branchScope={branchScope}
        onSearch={() => setCommandOpen(true)}
      />

      <div
        className="app-main"
        data-sidebar={collapsed ? "collapsed" : "expanded"}
      >
        <header className="app-topbar">
          <div className="content-shell flex min-h-[var(--topbar-h)] w-full items-center gap-[10px] py-[10px]">
            {backHref ? (
              <Link
                href={backHref}
                aria-label="Go back"
                className="tap-target grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)]"
              >
                <ArrowLeft className="h-[16px] w-[16px]" aria-hidden="true" />
              </Link>
            ) : null}

            <div className="min-w-[0px] flex-1">
              <div className="flex min-w-[0px] items-center gap-[8px]">
                <h1
                  title={title}
                  className="truncate font-display text-[clamp(16px,3.6vw,22px)] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--color-text)]"
                >
                  {title}
                </h1>
                {monthLabel ? (
                  <span className="hidden shrink-0 items-center gap-[5px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[9px] py-[3px] font-mono text-[10px] uppercase leading-[15px] tracking-[0.1em] text-[color:var(--color-text-dim)] sm:inline-flex">
                    <CalendarDays className="h-[11px] w-[11px]" aria-hidden="true" />
                    {monthLabel}
                  </span>
                ) : null}
              </div>
              <div className="mt-[3px] flex min-w-[0px] items-center gap-[8px]">
                {branchLabel ? (
                  onBranchClick ? (
                    <button
                      type="button"
                      onClick={onBranchClick}
                      className="inline-flex items-center gap-[4px] text-[11.5px] text-[color:var(--color-text-muted)] transition-colors hover:text-[color:var(--color-text)]"
                      aria-label={`Change branch. Current: ${branchLabel}`}
                    >
                      <span className="max-w-[180px] truncate">{branchLabel}</span>
                      <ChevronDown className="h-[11px] w-[11px]" aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="max-w-[180px] truncate text-[11.5px] text-[color:var(--color-text-muted)]">
                      {branchLabel}
                    </span>
                  )
                ) : (
                  <span className="hidden text-[11.5px] text-[color:var(--color-text-tertiary)] sm:block">
                    SKF Karate · Academy operations
                  </span>
                )}
              </div>
            </div>

            <div className="flex min-w-[0px] shrink-0 items-center justify-end gap-[6px] sm:gap-[8px]">
              {actions}
              {bell}
              {account}
            </div>
          </div>
        </header>

        <main className={cx("content-shell app-content", mainClassName)}>
          {children}
        </main>
      </div>

      {showBottomNav ? <BottomNav role={role} /> : null}

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        role={role}
      />
    </div>
  );
}
