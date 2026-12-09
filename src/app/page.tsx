"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { fetchFeeTrackSession, storeFeeTrackSession } from "@/lib/client-auth";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    fetchFeeTrackSession().then((session) => {
      if (active && session) router.replace("/dashboard");
      if (active && !session) setCheckingSession(false);
    }).catch(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, [router]);

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!username.trim() || !password) return;

    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/feetrack/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Invalid credentials");
      storeFeeTrackSession(String(data.user || "staff"));
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid credentials");
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center px-[16px] text-[color:var(--color-text)]">
        <div className="flex flex-col items-center gap-[16px]">
          <div className="select-none text-center">
            <div className="font-display bg-gradient-to-r from-[var(--accent-text)] to-[var(--accent-2)] bg-clip-text text-[32px] leading-[34px] font-bold tracking-[-0.04em] text-transparent">
              SKF
            </div>
            <div className="mt-[2px] text-[14px] font-semibold uppercase tracking-[0.32em] text-[color:var(--text-2)]">
              Karate
            </div>
          </div>
          <Loader2 className="h-[20px] w-[20px] animate-spin text-[color:var(--color-text-dim)]" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-[16px] relative">
      <div className="w-full max-w-[340px] z-10">

        {/* Header */}
        <div className="mb-[32px] flex flex-col items-center text-center animate-fade-in">
          <div className="select-none">
            <div className="font-display bg-gradient-to-r from-[var(--accent-text)] to-[var(--accent-2)] bg-clip-text text-[64px] leading-[62px] font-bold tracking-[-0.05em] text-transparent">
              SKF
            </div>
            <div className="mt-[8px] text-[16px] font-semibold uppercase tracking-[0.34em] text-[color:var(--text-2)]">
              Karate
            </div>
            <div className="mx-auto mt-[20px] h-px w-[88px] bg-gradient-to-r from-transparent via-[var(--accent-text)] to-transparent" />
          </div>
          <p className="page-kicker mt-[24px]">Operations workspace</p>
          <h1 className="font-display mt-[10px] text-[24px] leading-[30px] font-semibold text-[color:var(--color-text)]">
            FeeTrack sign in
          </h1>
          <p className="mt-[8px] max-w-[30ch] text-sm leading-6 text-[color:var(--color-text-dim)]">
            Sign in to manage students, fees, events, examinations and approvals.
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="section-card space-y-[16px] p-[20px] animate-slide-up delay-100 sm:p-[24px]">
          <div>
            <label htmlFor="feetrack-username" className="field-label">
              Username
            </label>
            <input
              id="feetrack-username"
              type="text"
              value={username}
              onChange={(e) => { setUsername(e.target.value); setError(""); }}
              placeholder="Enter your username"
              className="input-minimal font-sans"
              style={{ fontSize: 16 }}
              autoCapitalize="none"
              autoComplete="username"
              spellCheck={false}
              autoFocus
            />
          </div>
          <div>
            <label htmlFor="feetrack-password" className="field-label">
              Password
            </label>
            <input
              id="feetrack-password"
              type="password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              placeholder="Enter your password"
              className="input-minimal font-sans"
              style={{ fontSize: 16 }}
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div className="inline-notice inline-notice--error" role="alert" aria-live="polite">
              <p>{error}</p>
            </div>
          )}

          <div className="pt-[8px]">
            <button
              type="submit"
              disabled={loading || !username.trim() || !password}
              className="btn-primary w-full flex items-center justify-center gap-[8px]"
            >
              {loading ? <Loader2 className="w-[16px] h-[16px] animate-spin" /> : "Sign in"}
            </button>
            <p className="field-hint text-center">Use your assigned SKF FeeTrack account.</p>
          </div>
        </form>

        <div className="mt-[24px] text-center animate-fade-in delay-300">
          <p className="text-[12px] leading-6 text-[color:var(--color-text-faint)]">
            Authorized staff access only. Activity is handled through the secure SKF operations system.
          </p>
        </div>

      </div>
    </div>
  );
}
