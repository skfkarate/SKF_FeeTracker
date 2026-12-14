import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { FEETRACK_SESSION_TTL_MS } from "@/lib/feetrack-session";

import {
  FEETRACK_SESSION_COOKIE,
  createFeeTrackSession,
  readFeeTrackSession,
} from "@/lib/server/session";

const staff = {
  id: "staff-1",
  name: "Asha",
  role: "fee_manager",
  branchScope: "MPSC",
  sessionToken: `${Buffer.from(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000 })).toString("base64url")}.backend-signature`,
};

describe("FeeTrack session cookie", () => {
  beforeEach(() => {
    vi.stubEnv("FEETRACK_SESSION_SECRET", "test-session-secret");
    vi.stubEnv("FEETRACK_API_KEY", "shared-integration-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("round-trips a session that carries a backend token", () => {
    const cookie = createFeeTrackSession(staff);

    expect(readFeeTrackSession(cookie)).toEqual(staff);
    expect(FEETRACK_SESSION_COOKIE).toBe("skf_feetrack_session");
  });

  it("rejects a tampered signature", () => {
    const cookie = createFeeTrackSession(staff);
    const [payload, signature] = cookie.split(".");

    expect(readFeeTrackSession(`${payload}.${signature}x`)).toBeNull();
    expect(readFeeTrackSession(`${payload}x.${signature}`)).toBeNull();
    expect(readFeeTrackSession(`${cookie}.extra`)).toBeNull();
  });

  it("uses the backend's eight-hour lifetime and expires at its boundary", () => {
    expect(FEETRACK_SESSION_TTL_MS).toBe(8 * 60 * 60 * 1000);
    const expiry = Date.now() + 60_000;
    const sessionToken = `${Buffer.from(JSON.stringify({ exp: expiry })).toString("base64url")}.backend-signature`;
    const cookie = createFeeTrackSession({ ...staff, sessionToken });
    expect(readFeeTrackSession(cookie)).not.toBeNull();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(expiry);
    expect(readFeeTrackSession(cookie)).toBeNull();
  });

  it("rejects an old thirty-day cookie after its backend token expires", () => {
    const expired = `${Buffer.from(JSON.stringify({ exp: Date.now() - 1 })).toString("base64url")}.backend-signature`;
    const payload = Buffer.from(JSON.stringify({ staff: { ...staff, sessionToken: expired }, exp: Date.now() + 30 * 86400_000 })).toString("base64url");
    const signature = crypto.createHmac("sha256", "test-session-secret").update(payload).digest("base64url");
    expect(readFeeTrackSession(`${payload}.${signature}`)).toBeNull();
  });

  it.each([null, "invalid", "e30.signature", "bnVsbA.signature"])("rejects invalid token expiry %s", (sessionToken) => {
    expect(readFeeTrackSession(createFeeTrackSession({ ...staff, sessionToken: sessionToken ?? undefined }))).toBeNull();
  });

  it("rejects a session without a backend session token", () => {
    const withoutToken = {
      id: staff.id,
      name: staff.name,
      role: staff.role,
      branchScope: staff.branchScope,
    }
    const cookie = createFeeTrackSession(withoutToken)

    expect(readFeeTrackSession(cookie)).toBeNull()
  });

  it("does not trust a cookie signed with the integration API key", () => {
    const cookie = createFeeTrackSession(staff);
    vi.stubEnv("FEETRACK_SESSION_SECRET", "shared-integration-key");

    expect(readFeeTrackSession(cookie)).toBeNull();
  });

  it("fails closed when the session signing secret is missing", () => {
    const cookie = createFeeTrackSession(staff);
    vi.stubEnv("FEETRACK_SESSION_SECRET", "");

    expect(() => createFeeTrackSession(staff)).toThrow(/FEETRACK_SESSION_SECRET/);
    expect(readFeeTrackSession(cookie)).toBeNull();
  });
});
