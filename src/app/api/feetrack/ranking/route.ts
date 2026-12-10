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
 * Proxy for the authorized ranking diagnostics and shadow preview endpoints.
 *
 * The browser never sees the integration key or the staff token: this route
 * attaches both server-side. Everything is read-only.
 */
export async function GET(request: NextRequest) {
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

  if (staff.role.trim().toLowerCase() !== "admin") {
    return Response.json(
      { success: false, error: "Ranking diagnostics are restricted to administrators." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const apiKey = process.env.FEETRACK_API_KEY;
  if (!apiKey) {
    return Response.json(
      { success: false, error: "FeeTrack integration key is not configured." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const view = request.nextUrl.searchParams.get("view") === "v3" ? "v3" : "legacy";
  const skfId = request.nextUrl.searchParams.get("skfId") || "";
  const path = view === "v3"
    ? `/api/admin/ranking-v3-preview${skfId ? `?skfId=${encodeURIComponent(skfId)}` : ""}`
    : `/api/admin/ranking-diagnostics${skfId ? `?skfId=${encodeURIComponent(skfId)}` : ""}`;

  try {
    const response = await fetch(karateBackendUrl(path), {
      headers: {
        "x-feetrack-api-key": apiKey,
        "x-feetrack-staff-token": staff.sessionToken,
      },
      cache: "no-store",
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
        error: error instanceof Error ? error.message : "Ranking request failed.",
      },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
