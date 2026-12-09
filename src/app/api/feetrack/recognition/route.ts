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
 * Proxy for the recognition nomination / approval endpoints.
 *
 * The staff object is a local cache only: the backend-issued signed token is
 * forwarded so SKF-Karate verifies identity, role, branch scope and active
 * status itself.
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
    const response = await fetch(karateBackendUrl("/api/integrations/feetrack/recognition"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-feetrack-api-key": apiKey,
      },
      cache: "no-store",
      body: JSON.stringify({ ...body, staffToken: staff.sessionToken }),
      signal: AbortSignal.timeout(15_000),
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
        error: error instanceof Error ? error.message : "Recognition request failed.",
      },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}