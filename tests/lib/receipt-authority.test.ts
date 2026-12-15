import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ roster: vi.fn(), staff: { id: "test", name: "Test", role: "admin", sessionToken: "signed-backend-token" } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "local-cookie" }) }) }));
vi.mock("@/lib/server/session", () => ({ FEETRACK_SESSION_COOKIE: "skf_feetrack_session", readFeeTrackSession: () => mocks.staff }));
vi.mock("@/lib/server/backend", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/server/backend")>(), callKarateBackend: mocks.roster }));
import { GET } from "@/app/api/feetrack/receipts/monthly/route";
const url = "https://fees.example.test/api/feetrack/receipts/monthly?studentId=test&branch=MPSC&month=11&year=2026&paidDate=2001-01-01&paidTime=01:00";
beforeEach(() => {
  mocks.roster.mockReset();
  vi.stubEnv("FEETRACK_API_KEY", "test-integration-key");
  vi.stubEnv("FEETRACK_BACKEND_URL", "http://127.0.0.1:4401");
});
describe("issued receipt authority", () => {
  it("does not invent a document or official number for a paid row without an issued receipt", async () => {
    mocks.roster.mockResolvedValue({ students: [{ id: "test", paid: true, receiptId: " " }] });
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    expect((await GET(new Request(url))).status).toBe(409);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("streams the immutable backend document and ignores caller-selected receipt dates", async () => {
    mocks.roster.mockResolvedValue({ students: [{ id: "test", paid: true, receiptId: " RCP-test " }] });
    const fetch = vi.fn().mockResolvedValue(new Response("%PDF-stored-record", { headers: { "Content-Type": "application/pdf" } }));
    vi.stubGlobal("fetch", fetch);
    const response = await GET(new Request(url));
    expect(await response.text()).toBe("%PDF-stored-record");
    const [target, options] = fetch.mock.calls[0];
    expect(String(target)).toBe("http://127.0.0.1:4401/api/integrations/feetrack/receipts/RCP-test");
    expect(options.headers["x-feetrack-staff-token"]).toBe("signed-backend-token");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("rejects a missing fee month instead of silently selecting January", async () => {
    const response = await GET(new Request(url.replace("&month=11", "")));
    expect(response.status).toBe(400);
    expect(mocks.roster).not.toHaveBeenCalled();
  });
  it("does not serve an unexpected HTML response as an authenticated receipt", async () => {
    mocks.roster.mockResolvedValue({ students: [{ id: "test", paid: true, receiptId: "RCP-test" }] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Unexpected</html>", { headers: { "Content-Type": "text/html" } })));
    expect((await GET(new Request(url))).status).toBe(502);
  });
});
