"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import GlobalSearch from "./GlobalSearch";
import NotificationBell from "./NotificationBell";

interface NavbarProps {
  title?: string;
  showBack?: boolean;
  rightContent?: ReactNode;
  className?: string;
}

export default function Navbar({
  title,
  showBack = false,
  rightContent,
  className = "",
}: NavbarProps) {
  return (
    <nav className={`surface-glass fixed inset-x-[0px] top-[0px] z-50 border-b border-[color:var(--color-hairline)] backdrop-blur-xl ${className}`}>
      <div className="content-shell flex h-[68px] items-center justify-between gap-[12px]">
        <div className="flex min-w-[0px] items-center gap-[12px]">
          {showBack ? (
            <Link
              href="/dashboard"
              aria-label="Back to dashboard"
              className="tap-target grid shrink-0 place-items-center rounded-full border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--text-secondary)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--text-primary)]"
            >
              <ArrowLeft className="h-[16px] w-[16px]" aria-hidden="true" />
            </Link>
          ) : (
            <Link href="/dashboard" className="flex min-h-[44px] min-w-0 items-center gap-[12px]" aria-label="Team SKF dashboard">
              <Image
                src="/brand/skf-karate.webp"
                alt="SKF"
                width={28}
                height={28}
                priority
                className="rounded-full border border-[color:var(--color-hairline)] opacity-90"
              />
              <span className="min-w-0">
                <span className="font-display block text-[13px] font-semibold tracking-[0.14em] text-[color:var(--text-primary)]">
                  Team <span className="text-[color:var(--text-muted)]">SKF</span>
                </span>
                <span className="hidden text-[11px] text-[color:var(--text-muted)] sm:block">Operations workspace</span>
              </span>
            </Link>
          )}

          {title ? (
            <>
              <div className="hidden h-[20px] w-px bg-[color:var(--color-hairline-strong)] sm:block" aria-hidden="true" />
              <div className="min-w-0 hidden sm:block">
                <p className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--text-muted)]">Current page</p>
                <h1 className="truncate text-sm font-medium text-[color:var(--color-text)]">{title}</h1>
              </div>
            </>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-[8px]">
          <GlobalSearch />
          <NotificationBell />
          {rightContent}
        </div>
      </div>
    </nav>
  );
}
