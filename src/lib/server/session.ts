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

function backendTokenExpiry(token: unknown): number | null {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const payload = JSON.parse(fromBase64url(parts[0]).toString("utf8"));
    // This is only an expiry check on the token inside our authenticated
    // cookie. SKF-Karate still verifies its signature and current staff role.
    return typeof payload.exp === "number" && Number.isFinite(payload.exp)
      ? payload.exp
      : null;
  } catch {
    return null;
  }
}

export function createFeeTrackSession(staff: FeeTrackStaff) {
  const tokenExpiry = backendTokenExpiry(staff.sessionToken);
  const payload = base64url(
    JSON.stringify({
      staff,
      exp: Math.min(Date.now() + FEETRACK_SESSION_TTL_MS, tokenExpiry ?? 0),
    } satisfies SessionPayload)
  );

  return `${payload}.${sign(payload)}`;
}

export function readFeeTrackSession(value?: string | null): FeeTrackStaff | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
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
    const tokenExpiry = backendTokenExpiry(parsed.staff?.sessionToken);
    if (!parsed.staff?.id || !parsed.staff.role || !tokenExpiry ||
        !Number.isFinite(parsed.exp) || parsed.exp <= Date.now() || tokenExpiry <= Date.now()) {
      return null;
    }
    return parsed.staff;
  } catch {
    return null;
  }
}
