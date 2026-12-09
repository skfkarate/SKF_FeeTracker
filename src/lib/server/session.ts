import crypto from "node:crypto";
import { FEETRACK_SESSION_TTL_MS } from "@/lib/feetrack-session";

export type FeeTrackStaff = {
  id: string;
  name: string;
  role: string;
  branchScope?: string;
  /**
   * Backend-issued, signed identity token. The FeeTrack cookie is only a local
   * cache of this token; SKF-Karate re-verifies it and reloads the staff
   * account on every backend request.
   */
  sessionToken?: string;
};

export const FEETRACK_SESSION_COOKIE = "skf_feetrack_session";

type SessionPayload = {
  staff: FeeTrackStaff;
  exp: number;
};

function base64url(input: Buffer | string) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64url(input: string) {
  const padded = `${input}${"=".repeat((4 - (input.length % 4)) % 4)}`;
  return Buffer.from(padded.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function sessionSecret() {
  // The local session cookie is signed with its own secret. Reusing the
  // integration API key would couple unrelated rotations and let a leaked API
  // key forge local sessions, so a missing secret fails closed.
  const secret = process.env.FEETRACK_SESSION_SECRET;
  if (!secret) {
    throw new Error("FEETRACK_SESSION_SECRET is required to sign FeeTrack sessions.");
  }
  return secret;
}

function sign(payload: string) {
  return base64url(
    crypto.createHmac("sha256", sessionSecret()).update(payload).digest()
  );
}

export function createFeeTrackSession(staff: FeeTrackStaff) {
  const payload = base64url(
    JSON.stringify({
      staff,
      exp: Date.now() + FEETRACK_SESSION_TTL_MS,
    } satisfies SessionPayload)
  );

  return `${payload}.${sign(payload)}`;
}

export function readFeeTrackSession(value?: string | null): FeeTrackStaff | null {
  if (!value) return null;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return null;

  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    // Missing signing configuration fails closed instead of throwing on every
    // request; no session is trusted until the deployment is configured.
    return null;
  }
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64url(payload).toString("utf8")) as SessionPayload;
    if (!parsed.staff?.id || !parsed.staff.role || !parsed.staff.sessionToken || parsed.exp < Date.now()) {
      return null;
    }
    return parsed.staff;
  } catch {
    return null;
  }
}
