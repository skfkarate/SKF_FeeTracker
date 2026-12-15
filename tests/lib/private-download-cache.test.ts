import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getPracticePhoto } from "@/app/api/feetrack/practice-photos/preview/route";
import { GET as getReceipt } from "@/app/api/feetrack/receipts/[receiptId]/route";
import { createFeeTrackSession } from "@/lib/server/session";

const readCookie = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: readCookie }) }));

const getImage = () => getPracticePhoto(new Request("https://fees.example.test/api/feetrack/practice-photos/preview?path=test/photo.png"));
const getPdf = () => getReceipt(new Request("https://fees.example.test/api/feetrack/receipts/test"), {
  params: Promise.resolve({ receiptId: "test" }),
});

beforeEach(() => {
  vi.stubEnv("FEETRACK_SESSION_SECRET", "test-session-secret");
  vi.stubEnv("FEETRACK_API_KEY", "test-integration-key");
  vi.stubEnv("FEETRACK_BACKEND_URL", "http://127.0.0.1:4401");
  readCookie.mockReset();
});

describe("authenticated FeeTrack downloads", () => {
  it.each([getImage, getPdf])("rejects an unauthenticated request with a private response", async (download) => {
    const backend = vi.fn();
    vi.stubGlobal("fetch", backend);

    const response = await download();
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(backend).not.toHaveBeenCalled();
  });

  it.each([getImage, getPdf])("keeps downloads private even when an upstream response is cacheable", async (download) => {
    const sessionToken = `${Buffer.from(JSON.stringify({ exp: Date.now() + 3600_000 })).toString("base64url")}.backend-signature`;
    readCookie.mockReturnValue({ value: createFeeTrackSession({ id: "test", name: "Test", role: "admin", sessionToken }) });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("synthetic file", {
      headers: { "Cache-Control": "public, max-age=3600", "Content-Type": download === getPdf ? "application/pdf" : "image/png" },
    })));

    const response = await download();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
