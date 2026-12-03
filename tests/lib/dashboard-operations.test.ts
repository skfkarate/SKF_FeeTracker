import { describe, expect, it } from "vitest";

import type { EventCollectionItem, ShopOrder } from "@/lib/api";
import {
  buildActionQueue,
  countBlackBeltAttention,
  countEventsWithUnpublishedResults,
  countOrdersNeedingAction,
  isExaminationEvent,
  isTournamentEvent,
  upcomingEvents,
} from "@/components/dashboard/operations";

function eventItem(overrides: {
  id?: string;
  name?: string;
  type?: string;
  date?: string;
  status?: string;
  results?: unknown[];
  isResultsPublished?: boolean;
} = {}) {
  return {
    event: {
      id: overrides.id || "evt_1",
      name: overrides.name || "SKF Cup",
      type: overrides.type || "tournament",
      date: overrides.date || "2026-12-20",
      status: overrides.status || "upcoming",
      hostingBranch: "mpsc",
      isPublished: true,
      isResultsPublished: overrides.isResultsPublished ?? false,
      results: overrides.results || [],
    },
  } as unknown as EventCollectionItem;
}

function order(status: ShopOrder["status"]) {
  return { status } as ShopOrder;
}

describe("dashboard operations", () => {
  it("classifies tournament and examination event types", () => {
    expect(isTournamentEvent("tournament")).toBe(true);
    expect(isTournamentEvent("grading")).toBe(false);
    expect(isExaminationEvent("grading")).toBe(true);
    expect(isExaminationEvent("belt-examination")).toBe(true);
    expect(isExaminationEvent("belt exam")).toBe(true);
    expect(isExaminationEvent(undefined)).toBe(false);
  });

  it("lists upcoming open events sorted by date", () => {
    const events = [
      eventItem({ id: "later", date: "2026-12-28" }),
      eventItem({ id: "sooner", date: "2026-12-20" }),
      eventItem({ id: "past", date: "2020-01-01" }),
      eventItem({ id: "closed", date: "2026-12-21", status: "completed" }),
      eventItem({ id: "exam", type: "grading", date: "2026-12-22" }),
    ];

    expect(upcomingEvents(events, "tournament").map((event) => event.id)).toEqual([
      "sooner",
      "later",
    ]);
    expect(upcomingEvents(events, "examination").map((event) => event.id)).toEqual([
      "exam",
    ]);
  });

  it("counts events with saved results that are not published", () => {
    const events = [
      eventItem({ id: "hidden", results: [{ skfId: "a" }], isResultsPublished: false }),
      eventItem({ id: "empty", results: [], isResultsPublished: false }),
      eventItem({ id: "public", results: [{ skfId: "a" }], isResultsPublished: true }),
    ];

    expect(countEventsWithUnpublishedResults(events)).toBe(1);
  });

  it("counts shop orders that still need action", () => {
    const orders = [
      order("payment-pending"),
      order("pending-approval"),
      order("processing"),
      order("delivered"),
      order("cancelled"),
    ];

    expect(countOrdersNeedingAction(orders)).toBe(3);
  });

  it("counts black belt candidates needing attention", () => {
    expect(
      countBlackBeltAttention([
        { readiness: "attention_needed" },
        { readiness: "ready" },
        { readiness: "attention_needed" },
      ]),
    ).toBe(2);
  });

  it("builds an action queue in priority order and skips empty buckets", () => {
    const queue = buildActionQueue({
      eventItems: [
        eventItem({ id: "hidden", results: [{ skfId: "a" }], isResultsPublished: false }),
      ],
      eventPendingAmount: 2500,
      paymentProofs: 2,
      admissions: 0,
      orders: 1,
      blackBeltAttention: 3,
    });

    expect(queue.map((item) => item.key)).toEqual([
      "payments",
      "event-fees",
      "results",
      "orders",
      "black-belt",
    ]);
    expect(queue.find((item) => item.key === "event-fees")?.value).toContain("2,500");
  });

  it("returns an empty queue when nothing needs action", () => {
    expect(
      buildActionQueue({
        eventItems: [],
        eventPendingAmount: 0,
        paymentProofs: 0,
        admissions: null,
        orders: 0,
        blackBeltAttention: 0,
      }),
    ).toEqual([]);
  });
});
