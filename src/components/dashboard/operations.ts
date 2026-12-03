import type { EventCollectionItem, ShopOrder } from "@/lib/api";
import { formatINR } from "@/lib/money";
import { branchLabel, eventTypeLabel, parseEventDate, startOfToday } from "@/lib/timeline";

export type UpcomingEventKind = "tournament" | "examination";

export type UpcomingEvent = {
  id: string;
  name: string;
  date: Date;
  dateLabel: string;
  typeLabel: string;
  branch: string;
  status: string;
};

export type ActionQueueItem = {
  key: string;
  label: string;
  detail: string;
  value: string;
  valueLabel: string;
  href: string;
};

export type ActionQueueInput = {
  eventItems: EventCollectionItem[] | null;
  eventPendingAmount: number | null;
  paymentProofs: number | null;
  admissions: number | null;
  orders: number | null;
  blackBeltAttention: number | null;
};

const CLOSED_EVENT_STATUSES = new Set(["completed", "archived", "cancelled", "canceled"]);
const SHOP_ORDER_ACTION_STATUSES = new Set(["payment-pending", "pending-approval", "processing"]);

export function isTournamentEvent(type?: string | null) {
  return String(type || "").toLowerCase() === "tournament";
}

export function isExaminationEvent(type?: string | null) {
  const value = String(type || "").toLowerCase();
  return value.includes("grading") || value.includes("belt") || value.includes("exam");
}

function eventDateLabel(date: Date) {
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function upcomingEvents(
  events: EventCollectionItem[],
  kind: UpcomingEventKind,
  limit = 3,
): UpcomingEvent[] {
  const today = startOfToday();

  return events
    .flatMap((item): UpcomingEvent[] => {
      const matches = kind === "tournament"
        ? isTournamentEvent(item.event.type)
        : isExaminationEvent(item.event.type);
      if (!matches) return [];

      const date = parseEventDate(item.event.date);
      if (!date || date < today) return [];

      const status = String(item.event.status || "upcoming");
      if (CLOSED_EVENT_STATUSES.has(status.toLowerCase())) return [];

      return [{
        id: item.event.id,
        name: item.event.name,
        date,
        dateLabel: eventDateLabel(date),
        typeLabel: eventTypeLabel(item.event.type),
        branch: branchLabel(item.event.hostingBranch),
        status,
      }];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function countEventsWithUnpublishedResults(events: EventCollectionItem[]) {
  return events.filter((item) => {
    const results = Array.isArray(item.event.results) ? item.event.results : [];
    // The events page treats `resultsAppliedAt` as published alongside the
    // explicit flag, so only results with neither marker are still pending.
    return results.length > 0 && !item.event.isResultsPublished && !item.event.resultsAppliedAt;
  }).length;
}

export function countOrdersNeedingAction(orders: ShopOrder[]) {
  return orders.filter((order) => SHOP_ORDER_ACTION_STATUSES.has(order.status)).length;
}

export function countBlackBeltAttention(
  candidates: Array<{ readiness: string }>,
) {
  return candidates.filter((candidate) => candidate.readiness === "attention_needed").length;
}

export function buildActionQueue(input: ActionQueueInput): ActionQueueItem[] {
  const items: ActionQueueItem[] = [];

  if (input.paymentProofs !== null && input.paymentProofs > 0) {
    items.push({
      key: "payments",
      label: "Payment proofs",
      detail: "Parent payments waiting for verification",
      value: String(input.paymentProofs),
      valueLabel: "to verify",
      href: "/pending-fees",
    });
  }

  if (input.admissions !== null && input.admissions > 0) {
    items.push({
      key: "admissions",
      label: "Admission approvals",
      detail: "New student applications waiting for review",
      value: String(input.admissions),
      valueLabel: "to review",
      href: "/admissions",
    });
  }

  if (input.eventPendingAmount !== null && input.eventPendingAmount > 0) {
    items.push({
      key: "event-fees",
      label: "Outstanding event fees",
      detail: "Still due across all event collections",
      value: formatINR(input.eventPendingAmount),
      valueLabel: "outstanding",
      href: "/events",
    });
  }

  const unpublishedResults = input.eventItems
    ? countEventsWithUnpublishedResults(input.eventItems)
    : 0;
  if (unpublishedResults > 0) {
    items.push({
      key: "results",
      label: "Results to publish",
      detail: "Events with saved results that are not public yet",
      value: String(unpublishedResults),
      valueLabel: "events",
      href: "/events",
    });
  }

  if (input.orders !== null && input.orders > 0) {
    items.push({
      key: "orders",
      label: "Shop orders",
      detail: "Orders awaiting payment, approval or processing",
      value: String(input.orders),
      valueLabel: "to action",
      href: "/shop",
    });
  }

  if (input.blackBeltAttention !== null && input.blackBeltAttention > 0) {
    items.push({
      key: "black-belt",
      label: "Black belt readiness",
      detail: "Candidates flagged as attention needed",
      value: String(input.blackBeltAttention),
      valueLabel: "candidates",
      href: "/blackbelt",
    });
  }

  return items;
}
