"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Cake,
  CalendarDays,
  PhoneCall,
  RefreshCw,
  ShoppingBag,
  UserRound,
  Wallet,
} from "lucide-react";
import {
  getAdmissionApplications,
  getEventCollections,
  getPaymentVerifications,
  getShopOrders,
  getWebsiteNotifications,
  markWebsiteNotificationContacted,
  type WebsiteNotification,
  getStudents,
  readNoticeState,
  type Student,
} from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { feeRosterBranch, isGlobalBranchScope } from "@/lib/fee-roster-link";
import { buildBirthdayItems, dateKey, startOfToday } from "@/lib/timeline";
import { remindableMonthlyAmount } from "@/lib/fee-status";
import {
  tournamentResultQueue,
  examinationApprovalQueue,
} from "@/components/dashboard/operations";
import { ConfirmModal } from "./ConfirmModal";
import {
  approvePaymentVerification,
  rejectPaymentVerification,
  type PaymentVerification,
} from "@/lib/api";
import Sheet from "@/components/ui/Sheet";
import { formatINR } from "@/lib/money";

type Notice = {
  id: string;
  title: string;
  detail: string;
  href: string;
  action: boolean;
  proof?: PaymentVerification;
  lead?: WebsiteNotification;
};
type View = "all" | "unread" | "action";

export default function NotificationInbox({
  proofBranch,
}: {
  proofBranch: string;
}) {
  const { user, role, branchScope, checking } = useFeeTrackAuth();
  const [items, setItems] = useState<Notice[]>([]);
  const [reads, setReads] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [readAvailable, setReadAvailable] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("all");
  const [lead, setLead] = useState<WebsiteNotification | null>(null);
  const [proof, setProof] = useState<PaymentVerification | null>(null);
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const requestVersion = useRef(0);

  const load = useCallback(async () => {
    if (checking || !user) return;
    const request = ++requestVersion.current;
    setLoading(true);
    setError("");
    const today = startOfToday();
    const year = today.getFullYear();
    const month = today.getMonth();
    const global = isGlobalBranchScope(branchScope);
    const branch = global ? proofBranch : feeRosterBranch(branchScope);
    const operator = ["admin", "instructor", "fee_manager"].includes(role);
    const allowed: Array<"MPSC" | "Herohalli"> =
      branch === "Overall"
        ? ["MPSC", "Herohalli"]
        : branch === "MPSC" || branch === "Herohalli"
          ? [branch]
          : [];
    try {
      const results = await Promise.allSettled([
        getEventCollections(branch || branchScope, year),
        operator ? getPaymentVerifications(branch || branchScope) : [],
        operator ? getAdmissionApplications("pending", 100) : [],
        role === "admin" && branch === "Overall" ? getShopOrders() : [],
        Promise.all(
          allowed.map(async (b) => ({
            branch: b,
            students: await getStudents(b, month, false, year),
          })),
        ),
        readNoticeState(),
        role === "admin" && branch === "Overall"
          ? getWebsiteNotifications()
          : [],
      ] as const);
      if (request !== requestVersion.current) return;
      const [events, proofs, admissions, orders, rosters, read, leads] =
        results;
      const next: Notice[] = [];
      if (proofs.status === "fulfilled")
        for (const p of proofs.value)
          next.push({
            id: "proof:" + p.id,
            title: "Verify payment",
            detail: p.studentName + " · " + formatINR(p.amount),
            href: "/notifications",
            action: true,
            proof: p,
          });
      if (admissions.status === "fulfilled")
        for (const a of admissions.value) {
          if (
            !global &&
            feeRosterBranch(a.branchName || a.branchSlug) !== branch
          )
            continue;
          next.push({
            id: "admission:" + a.id,
            title: "Review admission",
            detail: a.studentName + " · " + a.branchName,
            href: "/admissions",
            action: true,
          });
        }
      if (orders.status === "fulfilled")
        for (const order of orders.value) {
          if (
            !["payment-pending", "pending-approval", "processing"].includes(
              order.status.toLowerCase(),
            )
          )
            continue;
          next.push({
            id: "order:" + order.orderId,
            title: "Review shop order",
            detail: order.customerName || "Order awaiting action",
            href: "/shop",
            action: true,
          });
        }
      if (rosters.status === "fulfilled")
        for (const { branch: b, students } of rosters.value) {
          const count = students.filter(
            (s) => remindableMonthlyAmount(s, month, year) > 0,
          ).length;
          if (count)
            next.push({
              id: `dues:${b}:${year}:${month}:${count}`,
              title: "Review & remind parents",
              detail: `${count} students with monthly dues · ${b}`,
              href: `/pending-fees?branch=${b}&month=${month}&year=${year}`,
              action: true,
            });
          for (const birthday of buildBirthdayItems(
            year,
            b,
            students as Student[],
          ).filter((i) => i.dateKey === dateKey(today))) {
            next.push({
              id: ("birthday:" + birthday.id + ":" + dateKey(today)).replace(
                /[^a-zA-Z0-9:_-]/g,
                "_",
              ),
              title: "Prepare birthday wishes",
              detail: birthday.title,
              href: `/birthdays?branch=${b}&wish=${encodeURIComponent(birthday.studentId || "")}`,
              action: false,
            });
          }
        }
      if (leads.status === "fulfilled")
        for (const lead of leads.value) {
          next.push({
            id: "lead:" + lead.kind + ":" + lead.rowNumber,
            title:
              lead.kind === "callback" ? "Callback request" : "Trial request",
            detail: lead.title,
            href: "/notifications",
            action: true,
            lead,
          });
        }
      let examFailed = false;
      if (events.status === "fulfilled") {
        const approval = operator
          ? await examinationApprovalQueue(
              events.value.events,
              branch || branchScope,
            ).catch(() => {
              examFailed = true;
              return [];
            })
          : [];
        if (request !== requestVersion.current) return;
        for (const item of [
          ...tournamentResultQueue(events.value.events),
          ...approval,
        ])
          next.push({
            id: item.key,
            title: item.label,
            detail: item.detail,
            href: item.href,
            action: true,
          });
        for (const { event, collection } of events.value.events) {
          if (collection.pending > 0)
            next.push({
              id: "eventdues:" + event.id,
              title: "Review event fees",
              detail: event.name,
              href: `/finances?section=events&branch=${encodeURIComponent(branch || branchScope)}&year=${year}`,
              action: true,
            });
          const date = event.date?.slice(0, 10);
          if (
            date &&
            date >= dateKey(today) &&
            !/cancel|archiv/i.test(event.status)
          )
            next.push({
              id: "event:" + event.id,
              title: event.name,
              detail: date,
              href: "/events?event=" + encodeURIComponent(event.id),
              action: false,
            });
        }
      }
      setItems(next);
      setReadAvailable(read.status === "fulfilled");
      setReads(read.status === "fulfilled" ? new Set(read.value.map((r) => r.notice_key)) : new Set());
      if (examFailed || results.some((r) => r.status === "rejected"))
        setError(
          read.status === "rejected" ? "Unread status is temporarily unavailable. You can still review and act on the updates below." : "Some queues are unavailable. Refresh to try again.",
        );
    } catch (e) {
      if (request === requestVersion.current)
        setError(e instanceof Error ? e.message : "Notifications unavailable.");
    } finally {
      if (request === requestVersion.current) setLoading(false);
    }
  }, [checking, user, role, branchScope, proofBranch]);

  useEffect(() => {
    requestVersion.current++;
    const timer = window.setTimeout(() => void load(), 0);
    const resume = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [load]);

  async function markRead(item: Notice) {
    if (!readAvailable) return;
    try {
      await readNoticeState(
        item.id.replace(/[^a-zA-Z0-9:_-]/g, "_").slice(0, 160),
      );
      setReads((r) => new Set([...r, item.id]));
    } catch {
      setError("Read status could not be saved.");
    }
  }
  async function reviewProof() {
    if (!proof || !decision || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (decision === "approve") await approvePaymentVerification(proof.id);
      else {
        if (!reason.trim())
          throw new Error("Enter a reason before rejecting the proof.");
        await rejectPaymentVerification(proof.id, reason.trim());
      }
      setDecision(null);
      setProof(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment review failed.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  if (checking || !user) return null;
  const visible = items.filter(
    (i) => view === "all" || (view === "action" ? i.action : !reads.has(i.id)),
  );
  return (
    <>
      <div className="flex items-center justify-between gap-[8px] mb-[16px]">
        <Link className="text-link min-h-[44px]" href="/notification-settings">
          Notification settings
        </Link>
        <button
          className="shell-icon-button"
          disabled={loading}
          onClick={() => void load()}
          aria-label="Refresh notifications"
        >
          <RefreshCw size={18} />
        </button>
      </div>
      <div
        className="workspace-tabs mb-[16px]"
        role="group"
        aria-label="Notification filter"
      >
        {(["all", "unread", "action"] as const).map((v) => (
          <button
            key={v}
            className="tap-target"
            disabled={v === "unread" && !readAvailable}
            aria-pressed={v === view}
            data-active={v === view}
            onClick={() => setView(v)}
          >
            {v === "action"
              ? "Action needed"
              : v === "unread"
                ? "Unread"
                : "All"}
          </button>
        ))}
      </div>
      {error && (
        <p className="inline-notice mb-[16px]" role="alert">
          {error}
        </p>
      )}
      <section className="surface-card">
        {loading ? (
          <p className="p-[20px]" role="status">
            Loading your queues…
          </p>
        ) : visible.length ? (
          visible.map((item) => (
            <div key={item.id} className="list-row">
              {item.id.startsWith("proof:") ? (
                <Wallet size={18} aria-hidden="true" />
              ) : item.id.startsWith("admission:") ? (
                <UserRound size={18} aria-hidden="true" />
              ) : item.id.startsWith("birthday:") ? (
                <Cake size={18} aria-hidden="true" />
              ) : item.id.startsWith("order:") ? (
                <ShoppingBag size={18} aria-hidden="true" />
              ) : item.id.startsWith("lead:") ? (
                <PhoneCall size={18} aria-hidden="true" />
              ) : (
                <CalendarDays size={18} aria-hidden="true" />
              )}
              {item.lead ? (
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    void markRead(item);
                    setLead(item.lead!);
                  }}
                >
                  <span className="list-row-title block">{item.title}</span>
                  <span className="list-row-sub block">{item.detail}</span>
                </button>
              ) : item.proof ? (
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    void markRead(item);
                    setReason("");
                    setProof(item.proof!);
                  }}
                >
                  <span className="list-row-title block">{item.title}</span>
                  <span className="list-row-sub block">{item.detail}</span>
                </button>
              ) : (
                <Link
                  className="min-w-0 flex-1"
                  href={item.href}
                  onClick={() => void markRead(item)}
                >
                  <span className="list-row-title block">{item.title}</span>
                  <span className="list-row-sub block">{item.detail}</span>
                </Link>
              )}
              {readAvailable && !reads.has(item.id) && <span className="text-xs">Unread</span>}
              <ArrowRight size={16} aria-hidden="true" />
            </div>
          ))
        ) : (
          <p className="p-[20px]">
            {error
              ? "Available queues have no matching items."
              : view === "all"
                ? "You're all caught up."
                : "No matching notifications."}
          </p>
        )}
      </section>
      <Sheet
        open={Boolean(lead)}
        title="Contact request"
        onClose={() => setLead(null)}
      >
        {lead && (
          <div className="space-y-[16px]">
            <h2 className="surface-title">{lead.title}</h2>
            <p>{lead.detail}</p>
            <p>{lead.meta}</p>
            <p>{lead.phone}</p>
            <button
              className="btn-primary w-full"
              disabled={busy}
              onClick={async () => {
                if (busy) return;
                setBusy(true);
                try {
                  await markWebsiteNotificationContacted(
                    lead.kind,
                    lead.rowNumber,
                  );
                  setLead(null);
                  await load();
                } catch {
                  setError("Contact status could not be saved.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Mark contacted
            </button>
          </div>
        )}
      </Sheet>
      <Sheet
        open={Boolean(proof) && !decision}
        title="Payment proof"
        onClose={() => setProof(null)}
      >
        {proof && (
          <div className="space-y-[16px]">
            <p>
              {proof.studentName} · {formatINR(proof.amount)}
            </p>
            <p>
              {proof.monthName} {proof.year}
            </p>
            {proof.proofUrl && (
              <a
                className="btn-ghost inline-flex"
                href={proof.proofUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View submitted proof
              </a>
            )}
            <label className="block">
              Rejection reason
              <input
                className="input-minimal mt-[8px]"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
              />
            </label>
            <div className="grid grid-cols-2 gap-[12px]">
              <button
                className="btn-ghost"
                disabled={!reason.trim()}
                onClick={() => setDecision("reject")}
              >
                Reject
              </button>
              <button
                className="btn-primary"
                onClick={() => setDecision("approve")}
              >
                Approve
              </button>
            </div>
          </div>
        )}
      </Sheet>
      <ConfirmModal
        open={Boolean(decision)}
        title={decision === "approve" ? "Approve payment?" : "Reject payment?"}
        message={`${proof?.studentName || ""} · ${proof ? formatINR(proof.amount) : ""}`}
        confirmLabel={
          decision === "approve" ? "Approve payment" : "Reject proof"
        }
        loading={busy}
        onCancel={() => {
          if (!busy) setDecision(null);
        }}
        onConfirm={() => void reviewProof()}
      />
    </>
  );
}
