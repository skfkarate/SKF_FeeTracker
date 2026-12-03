import { cookies } from "next/headers";
import { NextRequest } from "next/server";

import { karateBackendUrl } from "@/lib/server/backend";
import {
  FEETRACK_SESSION_COOKIE,
  readFeeTrackSession,
} from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Proxy for the authorized ranking-ledger administration endpoint.
 *
 * Projection, correction and reversal are writes: the staff session token and
 * the integration key are attached server-side and never reach the browser.
 */
export async function POST(request: NextRequest) {
  const cookieStore = await cookies();
  const staff = readFeeTrackSession(cookieStore.get(FEETRACK_SESSION_COOKIE)?.value);

  if (!staff) {
    return Response.json(
      { success: false, error: "FeeTrack session expired. Please sign in again." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (!staff.sessionToken) {
    return Response.json(
      { success: false, error: "FeeTrack session is missing its staff token. Please sign in again." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const apiKey = process.env.FEETRACK_API_KEY;
  if (!apiKey) {
    return Response.json(
      { success: false, error: "FeeTrack integration key is not configured." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  try {
    const body = await request.json();
    const response = await fetch(karateBackendUrl("/api/admin/ranking-ledger"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-feetrack-api-key": apiKey,
        "x-feetrack-staff-token": staff.sessionToken,
      },
      cache: "no-store",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });

    const data = await response.json().catch(() => null);
    return Response.json(data, {
      status: response.status,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Ranking ledger request failed.",
      },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}