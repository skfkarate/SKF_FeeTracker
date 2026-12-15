"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { fetchFeeTrackSession, storeFeeTrackSession } from "@/lib/client-auth";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    fetchFeeTrackSession().then((session) => {
      if (active && session) router.replace("/dashboard");
      if (active && !session) {
        if (new URLSearchParams(window.location.search).get("reason") === "session-expired") {
          setError("Your session expired. Sign in again to continue.");
        }
        setCheckingSession(false);
      }
    }).catch(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, [router]);

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (loading || !username.trim() || !password) return;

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

  return (
    <main id="main-content" tabIndex={-1} className="login-layout">
      <section className="login-brand" aria-label="Team SKF">
        <Image src="/brand/skf-karate.webp" alt="" width={64} height={64} priority className="rounded-full" />
        <div>
          <p className="text-lg font-semibold tracking-tight">Team SKF</p>
          <p className="text-sm text-[color:var(--text-secondary)]">Your academy workspace.</p>
        </div>
      </section>
      <section className="login-form" aria-labelledby="login-title" aria-busy={checkingSession || loading}>
        <header className="mb-[24px]">
          <h1 id="login-title" className="ws-title">Welcome back.</h1>
          <p className="ws-sub">Sign in to continue.</p>
        </header>
        {checkingSession ? (
          <p className="flex min-h-[212px] items-start gap-[8px] text-sm text-[color:var(--text-secondary)]" role="status">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Checking your session…
          </p>
        ) : (
          <form onSubmit={handleLogin} className="grid gap-[16px]">
            <div>
              <label htmlFor="feetrack-username" className="field-label">Username</label>
              <input
                id="feetrack-username"
                name="username"
                value={username}
                onChange={(event) => { setUsername(event.target.value); setError(""); }}
                className="input-minimal"
                autoCapitalize="none"
                autoComplete="username"
                enterKeyHint="next"
                spellCheck={false}
                required
              />
            </div>
            <div>
              <label htmlFor="feetrack-password" className="field-label">Password</label>
              <div className="relative">
                <input
                  id="feetrack-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setError(""); }}
                  className="input-minimal pr-[52px]"
                  autoComplete="current-password"
                  enterKeyHint="go"
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="shell-icon-button absolute inset-y-0 right-0"
                >
                  {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>
            {error && <p className="inline-notice inline-notice--error" role="alert">{error}</p>}
            <button type="submit" disabled={loading} className="btn-primary mt-[4px] w-full">
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
