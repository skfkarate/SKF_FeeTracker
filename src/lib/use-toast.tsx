"use client";

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useCallback,
  type ReactNode,
} from "react";

type ToastType = "success" | "error" | "info";

interface Toast {
  id: number;
  message: string;
  type: ToastType;
  createdAt: number;
}

interface ToastState {
  toasts: Toast[];
}

type ToastAction =
  | { type: "ADD"; toast: Toast }
  | { type: "REMOVE"; id: number };

const MAX_TOASTS = 3;
const DEDUPE_WINDOW = 1200;

/** Errors stay readable longer than confirmations; all toasts are dismissible. */
export const TOAST_DURATION: Record<ToastType, number> = {
  success: 5000,
  error: 8000,
  info: 6000,
};

const toastReducer = (state: ToastState, action: ToastAction): ToastState => {
  switch (action.type) {
    case "ADD": {
      const duplicate = state.toasts.some(
        (item) =>
          item.message === action.toast.message &&
          item.type === action.toast.type &&
          action.toast.createdAt - item.createdAt < DEDUPE_WINDOW,
      );
      if (duplicate) return state;
      return { toasts: [...state.toasts, action.toast].slice(-MAX_TOASTS) };
    }
    case "REMOVE":
      return { toasts: state.toasts.filter((t) => t.id !== action.id) };
    default:
      return state;
  }
};

interface ToastContextValue {
  toasts: Toast[];
  toast: (message: string, type?: ToastType) => void;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(toastReducer, { toasts: [] });
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const toast = useCallback((message: string, type: ToastType = "info") => {
    const id = nextId++;
    dispatch({
      type: "ADD",
      toast: { id, message, type, createdAt: Date.now() },
    });
    const timer = setTimeout(() => {
      dispatch({ type: "REMOVE", id });
      timers.current.delete(id);
    }, TOAST_DURATION[type]);
    timers.current.set(id, timer);
  }, []);

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    dispatch({ type: "REMOVE", id });
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toasts: state.toasts, toast, dismiss }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
