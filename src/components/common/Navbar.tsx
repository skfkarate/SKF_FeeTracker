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
              className="tap-target grid shrink-0 place-items-center rounded-full text-[color:var(--text-secondary)] transition-colors hover:bg-[color:var(--glass-hover)] hover:text-[color:var(--text-primary)]"
            >
              <ArrowLeft className="h-[16px] w-[16px]" aria-hidden="true" />
            </Link>
          ) : (
            <Link href="/dashboard" className="flex min-h-[44px] items-center gap-[12px]" aria-label="SKF dashboard">
              <Image
                src="/logo.png"
                alt="SKF"
                width={24}
                height={24}
                priority
                className="rounded-full grayscale opacity-80 transition-all hover:grayscale-0 hover:opacity-100"
              />
              <span className="font-display text-sm font-semibold tracking-[0.12em] text-[color:var(--text-secondary)]">
                SKF<span className="text-[color:var(--text-tertiary)]">.</span>
              </span>
            </Link>
          )}

          {title ? (
            <>
              <div className="hidden h-[16px] w-px bg-[color:var(--color-hairline-strong)] sm:block" aria-hidden="true" />
              <h1 className="hidden truncate text-sm font-medium text-[color:var(--color-text-dim)] sm:block">{title}</h1>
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
