"use client";

import type { CSSProperties } from "react";
import { X, CheckCircle, AlertCircle, Info } from "lucide-react";

import { TOAST_DURATION, useToast } from "@/lib/use-toast";

const ICONS = {
  success: CheckCircle,
  error: AlertCircle,
  info: Info,
};

export function ToastContainer() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-[calc(88px+env(safe-area-inset-bottom,0px))] left-[16px] right-[16px] z-[200] flex flex-col gap-[10px] sm:bottom-[24px] sm:left-auto sm:right-[24px] sm:w-[360px]"
    >
      {toasts.map((toast) => {
        const Icon = ICONS[toast.type];
        const isError = toast.type === "error";
        return (
          <div
            key={toast.id}
            data-type={toast.type}
            role={isError ? "alert" : "status"}
            aria-live={isError ? "assertive" : "polite"}
            aria-atomic="true"
            style={{ "--toast-duration": `${TOAST_DURATION[toast.type]}ms` } as CSSProperties}
            className="toast-card pointer-events-auto"
          >
            <span className="toast-icon">
              <Icon className="h-[16px] w-[16px]" aria-hidden="true" />
            </span>
            <p className="min-w-[0px] flex-1 pt-[3px] text-sm font-medium leading-snug text-[color:var(--color-text)]">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label={`Dismiss ${toast.type} notification`}
              className="tap-target grid shrink-0 place-items-center rounded-full text-[color:var(--color-text-dim)] transition-colors hover:text-[color:var(--color-text)]"
            >
              <X className="h-[16px] w-[16px]" aria-hidden="true" />
            </button>
            <span className="toast-progress" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
}
