"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FEETRACK_SESSION_TTL_MS } from "@/lib/feetrack-session";

const USER_KEY = "skf_user";
const LOGIN_TIME_KEY = "skf_login_time";

type SessionResponse = {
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
  if (!canUseStorage()) return;
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(LOGIN_TIME_KEY);
}

export function storeFeeTrackSession(user: string) {
  if (!canUseStorage()) return;
  localStorage.setItem(USER_KEY, user.toLowerCase());
  localStorage.setItem(LOGIN_TIME_KEY, Date.now().toString());
}

export function getStoredFeeTrackUser() {
  if (!canUseStorage()) return null;

  const storedUser = localStorage.getItem(USER_KEY);
  const loginTime = Number(localStorage.getItem(LOGIN_TIME_KEY) || 0);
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
  try {
    const response = await fetch("/api/feetrack/auth/session", {
      cache: "no-store",
    });

    if (!response.ok) {
      clearFeeTrackSessionStorage();
      return null;
    }

    const data = (await response.json()) as SessionResponse;
    if (!data.authenticated || !data.user) {
      clearFeeTrackSessionStorage();
      return null;
    }

    storeFeeTrackSession(String(data.user));
    return {
      user: String(data.user).toLowerCase(),
      role: data.role || "",
      branchScope: data.branchScope || "all",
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
  const [branchScope, setBranchScope] = useState<string>("all");
  const [capabilities, setCapabilities] = useState<FeeTrackSession["capabilities"]>({
    canEditStudentProfile: false,
    canReadStudentFinance: true,
  });
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;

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
    };
  }, [router]);

  return { user, role, branchScope, capabilities, checking };
}
