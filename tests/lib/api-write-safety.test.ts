import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStudents, invalidateCache, markPaid } from "@/lib/api";

beforeEach(() => invalidateCache());

describe("financial request safety", () => {
  it("does not replay a payment when the server returns an ambiguous failure", async () => {
    const request = vi.fn().mockResolvedValue(Response.json({ success: false, error: "Payment outcome unknown" }, { status: 503 }));
    vi.stubGlobal("fetch", request);
    await expect(markPaid("test", "MPSC", 11, 2026)).rejects.toThrow("Payment outcome unknown");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("does not replay a payment after a connection failure", async () => {
    const request = vi.fn().mockRejectedValue(new TypeError("Connection lost"));
    vi.stubGlobal("fetch", request);
    await expect(markPaid("test", "MPSC", 11, 2026)).rejects.toThrow("Connection lost");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("discards a previous account's cached and in-flight roster", async () => {
    let finish!: (response: Response) => void;
    const request = vi.fn().mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(Response.json({ success: true, students: [{ id: "new", name: "New account" }] }));
    vi.stubGlobal("fetch", request);
    const old = getStudents("MPSC", 11, false, 2026);
    window.dispatchEvent(new Event("skf-session-changed"));
    await getStudents("MPSC", 11, false, 2026);
    finish(Response.json({ success: true, students: [{ id: "old", name: "Previous account" }] }));
    await old;
    expect((await getStudents("MPSC", 11, false, 2026))[0].id).toBe("new");
  });
});
