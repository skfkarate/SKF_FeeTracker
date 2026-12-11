"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import PageShell from "@/components/ui/PageShell";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { signOutFeeTrack } from "@/lib/client-sign-out";

export default function AccountPage() {
  const { user, role, branchScope, checking } = useFeeTrackAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (checking || !user) return null;
  return (
    <PageShell hud={{ title: "Account", backHref: "/academy" }}>
      <h1 className="ws-title mb-[24px]">Your account</h1>
      <section className="surface-card p-[20px] space-y-[16px]">
        <h2 className="surface-title">{user}</h2>
        <dl className="grid gap-[16px]">
          <div>
            <dt className="field-label">Role</dt>
            <dd className="capitalize">{role.replaceAll("_", " ")}</dd>
          </div>
          <div>
            <dt className="field-label">Branch access</dt>
            <dd>{branchScope}</dd>
          </div>
        </dl>
        <Link className="list-row" href="/notification-settings">
          Notification preferences →
        </Link>
        <button
          disabled={busy}
          className="btn-ghost w-full"
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              await signOutFeeTrack(user);
              router.replace("/");
            } catch (e) {
              setError(e instanceof Error ? e.message : "Sign-out failed.");
              setBusy(false);
            }
          }}
        >
          {busy ? "Signing out…" : "Sign out"}
        </button>
        {error && <p role="alert">{error}</p>}
      </section>
    </PageShell>
  );
}
