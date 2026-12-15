import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const origin = "https://fees.example.test";
const worker = readFileSync(resolve("public/feetrack-sw.js"), "utf8");
const showNotification = vi.fn();
const openWindow = vi.fn();
const handlers = new Map<string, (event: unknown) => void>();

beforeEach(() => {
  handlers.clear();
  runInNewContext(worker, {
    URL,
    self: {
      location: { origin },
      registration: { showNotification },
      clients: { matchAll: () => Promise.resolve([]), openWindow },
      addEventListener: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler),
    },
  });
});

describe("FeeTrack push notification destinations", () => {
  it("preserves an approved same-origin link and falls back for external assets", () => {
    handlers.get("push")?.({
      data: { json: () => ({ url: "/finances?month=11", icon: "https://other.example.test/icon.png" }) },
      waitUntil: vi.fn(),
    });
    expect(showNotification).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      icon: "/brand/team-skf-icon-192.png",
      data: expect.objectContaining({ url: `${origin}/finances?month=11` }),
    }));
  });

  it.each(["https://other.example.test/finances", "/api/feetrack/data"])("handles an unapproved existing notification destination %s", async (url) => {
    const waitUntil = vi.fn();
    handlers.get("notificationclick")?.({ notification: { close: vi.fn(), data: { url } }, waitUntil });
    await waitUntil.mock.calls[0]?.[0];
    expect(openWindow).toHaveBeenCalledWith("/dashboard");
  });
});
