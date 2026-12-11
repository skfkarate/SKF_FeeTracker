"use client";
import Link from "next/link";
import { signOutFeeTrack } from "@/lib/client-sign-out";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, CircleUserRound, LogOut } from "lucide-react";

import {
  getStoredFeeTrackUser,
} from "@/lib/client-auth";
import { getDisplayName } from "@/lib/display-name";

export default function AccountMenu({ compact = false, placement = "below" }: {
  compact?: boolean;
  placement?: "above" | "below";
} = {}) {
  const router = useRouter();
  // localStorage is unavailable during SSR, so keep the first client render
  // identical to the server render before revealing the signed-in menu.
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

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
      if (event.key === "Escape" && containerRef.current?.contains(document.activeElement)) {
        setOpen(false);
        triggerRef.current?.focus();
      }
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

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try { await signOutFeeTrack(user); }
    catch (error) {
      window.alert(error instanceof Error ? error.message : "Sign-out failed.");
      setLoggingOut(false); return;
    }
    setUser(null);
    router.replace("/");
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={`Account: ${displayName}`}
        aria-expanded={open}
        className="shell-icon-button flex items-center gap-[8px] px-[4px]"
      >
        <CircleUserRound size={21} className="shrink-0" aria-hidden="true" />
        {!compact && <span className="max-w-[88px] truncate text-sm font-medium">{displayName}</span>}
        {!compact && <ChevronDown className={`h-[14px] w-[14px] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />}
      </button>

      {open ? (
        <div
          className={`glass-strong menu-strong absolute z-[80] w-[min(248px,calc(100vw-1.5rem))] p-[12px] ${placement === "above" ? "bottom-full left-0 mb-[8px]" : "right-0 top-full mt-[8px]"}`}
        >
          <p className="eyebrow text-[color:var(--color-text-faint)]">Signed in as</p>
          <p className="mt-[4px] truncate text-sm font-semibold text-[color:var(--color-text)]">{displayName}</p>
          <div className="my-[12px] h-px bg-[color:var(--color-hairline)]" aria-hidden="true" />
          <Link href="/account" className="list-row">Account settings</Link>
          <button
            type="button"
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
