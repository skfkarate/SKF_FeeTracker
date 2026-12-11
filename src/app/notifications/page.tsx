"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageShell from "@/components/ui/PageShell";
import NotificationInbox from "@/components/common/NotificationInbox";
function Inbox() {
  const params = useSearchParams();
  const branch = params.get("branch");
  return (
    <PageShell hud={{ title: "Notifications", backHref: "/dashboard" }}>
      <h1 className="ws-title mb-[16px]">Notifications</h1>
      <NotificationInbox
        proofBranch={
          branch === "Herohalli" || branch === "MPSC" ? branch : "Overall"
        }
      />
    </PageShell>
  );
}
export default function Page() {
  return (
    <Suspense>
      <Inbox />
    </Suspense>
  );
}
