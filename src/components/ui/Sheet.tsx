"use client";

import { useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import { useModalFocus } from "@/lib/use-modal-focus";

export default function Sheet({
  open,
  title,
  onClose,
  children,
  footer,
  fullScreenOnMobile = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  fullScreenOnMobile?: boolean;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useModalFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: closeRef,
    onEscape: onClose,
    lockScroll: true,
  });

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-[0px] z-[100] flex items-end justify-center sm:items-center sm:p-[16px]">
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-[0px] bg-black/75"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`workspace-sheet relative flex max-h-[min(90dvh,780px)] w-full max-w-2xl flex-col border border-[color:var(--border)] bg-[color:var(--surface-elevated)] ${fullScreenOnMobile ? "workspace-sheet--screen" : ""}`}
      >
        <div className="mx-auto mt-[8px] h-[4px] w-[40px] rounded-full bg-[color:var(--color-hairline-strong)] sm:hidden" aria-hidden="true" />
        <header className="flex min-h-[64px] items-center justify-between gap-[12px] px-[16px] sm:px-[24px] pb-[8px] pt-[12px]">
          <h2 className="font-display text-[clamp(1.1rem,1rem+0.3vw,1.35rem)] text-[color:var(--color-text)]">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close sheet"
            className="tap-target grid place-items-center rounded-full border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)]"
          >
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-[0px] flex-1 overflow-y-auto px-[16px] sm:px-[24px] pb-[24px]">{children}</div>
        {footer ? (
          <div className="workspace-sheet-footer border-t border-[color:var(--color-hairline)] bg-[color:var(--color-well)]">{footer}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
