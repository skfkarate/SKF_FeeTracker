"use client";
import { useEffect, useState } from "react";
import PageShell from "@/components/ui/PageShell";
import { getStaffActivity } from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";

export default function ActivityPage() {
  const { user, checking } = useFeeTrackAuth();
  const [items, setItems] = useState<
    Awaited<ReturnType<typeof getStaffActivity>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (checking || !user) return;
    let active = true;
    void getStaffActivity()
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "Activity unavailable.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [checking, user]);
  if (checking || !user) return null;
  return (
    <PageShell hud={{ title: "Financial activity", backHref: "/academy" }}>
      <h1 className="ws-title mb-[24px]">Financial activity</h1>
      {error && (
        <p role="alert" className="inline-notice">
          {error}
        </p>
      )}
      <section className="surface-card">
        {loading ? (
          <p className="p-[20px]" role="status">
            Loading activity…
          </p>
        ) : items.length ? (
          items.map((item) => (
            <article className="list-row" key={item.id}>
              <div className="min-w-0 flex-1">
                <h2 className="list-row-title capitalize">
                  {item.action.replaceAll("_", " ")}
                </h2>
                <p className="list-row-sub">
                  {item.actor_name || "System"}
                  {item.skf_id ? " · " + item.skf_id : ""}
                </p>
                <time
                  className="text-xs text-[color:var(--text-secondary)]"
                  dateTime={item.created_at}
                >
                  {new Date(item.created_at).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}{" "}
                  IST
                </time>
              </div>
            </article>
          ))
        ) : (
          !error && <p className="p-[20px]">No financial activity recorded.</p>
        )}
      </section>
    </PageShell>
  );
}
