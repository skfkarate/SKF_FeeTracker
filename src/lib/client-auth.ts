"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FEETRACK_SESSION_TTL_MS } from "@/lib/feetrack-session";

const USER_KEY = "skf_user";
const LOGIN_TIME_KEY = "skf_login_time";
export const FEETRACK_SESSION_EXPIRED_EVENT = "skf-session-expired";
let sessionGeneration = 0;
let currentIdentity = "";

type SessionResponse = {
  staffId?: string;
  authenticated?: boolean;
  user?: string;
  role?: string;
  branchScope?: string;
  capabilities?: {
    canEditStudentProfile?: boolean;
    canReadStudentFinance?: boolean;
  };
};

export type FeeTrackSession = {
  user: string;
  role: string;
  branchScope: string;
  capabilities: {
    canEditStudentProfile: boolean;
    canReadStudentFinance: boolean;
  };
};

function canUseStorage() {
  return typeof window !== "undefined";
}

export function clearFeeTrackSessionStorage() {
  sessionGeneration += 1;
  currentIdentity = "";
  if (!canUseStorage()) return;
  try {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LOGIN_TIME_KEY);
  } catch { /* The HTTP-only cookie remains authoritative in restricted storage. */ }
  window.dispatchEvent(new Event("skf-session-changed"));
}

export function storeFeeTrackSession(user: string) {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(USER_KEY, user.toLowerCase());
    localStorage.setItem(LOGIN_TIME_KEY, Date.now().toString());
  } catch { /* Signing in must also work when browser storage is unavailable. */ }
}

export function getStoredFeeTrackUser() {
  if (!canUseStorage()) return null;

  let storedUser: string | null;
  let loginTime: number;
  try {
    storedUser = localStorage.getItem(USER_KEY);
    loginTime = Number(localStorage.getItem(LOGIN_TIME_KEY) || 0);
  } catch { return null; }
  if (!storedUser || !Number.isFinite(loginTime)) return null;

  if (Date.now() - loginTime > FEETRACK_SESSION_TTL_MS) {
    clearFeeTrackSessionStorage();
    return null;
  }

  return storedUser;
}

let sessionRequest: Promise<FeeTrackSession | null> | null = null;

export function fetchFeeTrackSession(): Promise<FeeTrackSession | null> {
  sessionRequest ??= readSession().finally(() => { sessionRequest = null; });
  return sessionRequest;
}

async function readSession(): Promise<FeeTrackSession | null> {
  const generation = sessionGeneration;
  try {
    const response = await fetch("/api/feetrack/auth/session", {
      cache: "no-store",
    });

    if (!response.ok) {
      clearFeeTrackSessionStorage();
      return null;
    }

    const data = (await response.json()) as SessionResponse;
    if (generation !== sessionGeneration) return null;
    if (!data.authenticated || !data.user) {
      clearFeeTrackSessionStorage();
      return null;
    }

    storeFeeTrackSession(String(data.user));
    const identity = JSON.stringify([data.staffId, data.user, data.role, data.branchScope]);
    if (identity !== currentIdentity) {
      currentIdentity = identity;
      window.dispatchEvent(new Event("skf-session-changed"));
    }
    return {
      user: String(data.user).toLowerCase(),
      role: data.role || "",
      branchScope: data.branchScope ?? "",
      capabilities: {
        canEditStudentProfile: data.capabilities?.canEditStudentProfile === true,
        canReadStudentFinance: data.capabilities?.canReadStudentFinance !== false,
      },
    };
  } catch {
    clearFeeTrackSessionStorage();
    return null;
  }
}

export function useFeeTrackAuth() {
  const router = useRouter();
  const [user, setUser] = useState<string | null>(() => getStoredFeeTrackUser());
  const [role, setRole] = useState<string>("");
  const [branchScope, setBranchScope] = useState<string>("");
  const [capabilities, setCapabilities] = useState<FeeTrackSession["capabilities"]>({
    canEditStudentProfile: false,
    canReadStudentFinance: true,
  });
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    function sessionExpired() {
      active = false;
      clearFeeTrackSessionStorage();
      setUser(null);
      setChecking(false);
      router.replace("/?reason=session-expired");
    }
    window.addEventListener(FEETRACK_SESSION_EXPIRED_EVENT, sessionExpired);

    async function checkSession() {
      const session = await fetchFeeTrackSession();
      if (!active) return;

      if (!session) {
        setUser(null);
        setChecking(false);
        router.replace("/");
        return;
      }

      setUser(session.user);
      setRole(session.role);
      setBranchScope(session.branchScope);
      setCapabilities(session.capabilities);
      setChecking(false);
    }

    void checkSession();

    return () => {
      active = false;
      window.removeEventListener(FEETRACK_SESSION_EXPIRED_EVENT, sessionExpired);
    };
  }, [router]);

  return { user, role, branchScope, capabilities, checking };
}
