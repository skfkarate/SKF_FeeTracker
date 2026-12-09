import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  sessionToken: "backend-issued-session-token",
};

describe("FeeTrack session cookie", () => {
  beforeEach(() => {
    vi.stubEnv("FEETRACK_SESSION_SECRET", "test-session-secret");
    vi.stubEnv("FEETRACK_API_KEY", "shared-integration-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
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
