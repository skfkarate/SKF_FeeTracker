import { cookies } from "next/headers";

import {
  FEETRACK_SESSION_COOKIE,
  readFeeTrackSession,
} from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROFILE_EDIT_ROLES = new Set(["admin", "instructor", "fee_manager"]);

export async function GET() {
  try {
    const cookieStore = await cookies();
    const staff = readFeeTrackSession(cookieStore.get(FEETRACK_SESSION_COOKIE)?.value);
    if (!staff) {
      return Response.json({ authenticated: false, success: false, error: "Not authenticated" }, { status: 401 });
    }

    const role = String(staff.role || "").toLowerCase();

    return Response.json({
      authenticated: true,
      success: true,
      staffId: staff.id,
      user: staff.name || staff.id,
      role: staff.role,
      branchScope: staff.branchScope ?? "",
      capabilities: {
        // Informational only. SKF-Karate independently enforces the role and
        // branch scope on every write.
        canEditStudentProfile: PROFILE_EDIT_ROLES.has(role),
        canReadStudentFinance: true,
      },
    });
  } catch (error) {
    return Response.json(
      { authenticated: false, success: false, error: error instanceof Error ? error.message : "Session check failed" },
      { status: 500 },
    );
  }
}
