"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut } from "lucide-react";

import {
  clearFeeTrackSessionStorage,
  getStoredFeeTrackUser,
} from "@/lib/client-auth";
import { getDisplayName } from "@/lib/display-name";

export default function AccountMenu() {
  const router = useRouter();
  // localStorage is unavailable during SSR, so keep the first client render
  // identical to the server render before revealing the signed-in menu.
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Hydration-safe reveal of localStorage-backed identity.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    setUser(getStoredFeeTrackUser());
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  if (!mounted || !user) return null;

  const displayName = getDisplayName(user);
  const initial = displayName.trim().charAt(0).toUpperCase() || "K";

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await fetch("/api/feetrack/auth/logout", { method: "POST" }).catch(() => null);
    clearFeeTrackSessionStorage();
    setUser(null);
    router.replace("/");
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={`Account: ${displayName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="tap-target flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] bg-[color:var(--color-panel)] px-[6px] text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)] sm:px-[10px]"
      >
        <span className="grid h-[32px] w-[32px] shrink-0 place-items-center rounded-full bg-[color:var(--color-accent)] font-semibold text-[13px] text-[color:var(--color-accent-ink)]">
          {initial}
        </span>
        <span className="hidden max-w-[96px] truncate text-xs font-semibold sm:block">{displayName}</span>
        <ChevronDown className={`hidden h-[14px] w-[14px] transition-transform sm:block ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="menu"
          className="glass-strong menu-strong absolute right-[0px] top-[calc(100%+10px)] z-[80] w-[min(248px,calc(100vw-1.5rem))] p-[12px] animate-slide-up"
        >
          <p className="eyebrow text-[color:var(--color-text-faint)]">Signed in as</p>
          <p className="mt-[4px] truncate text-sm font-semibold text-[color:var(--color-text)]">{displayName}</p>
          <div className="my-[12px] h-px bg-[color:var(--color-hairline)]" aria-hidden="true" />
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            disabled={loggingOut}
            className="tap-target flex w-full items-center gap-[8px] rounded-[var(--radius-row)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[12px] text-xs font-semibold text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)] disabled:opacity-60"
          >
            <LogOut className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
            {loggingOut ? "Signing out…" : "Logout"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
