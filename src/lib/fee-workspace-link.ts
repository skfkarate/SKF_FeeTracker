import { feeRosterBranch } from "./fee-branches";
import { normalizeFeeMonth, normalizeFeeYear } from "./fee-year";

export const FEE_WORKSPACE = "/finances/fees";
export const FEE_ACTIONS = [
  "collect",
  "edit",
  "receipt",
  "resume",
  "review",
] as const;
export type FeeAction = (typeof FEE_ACTIONS)[number];
export type FeeWorkspaceContext = {
  branch?: string;
  studentId?: string;
  feeRecordId?: string;
  feeType?: string;
  month?: number;
  year?: number;
  action?: FeeAction;
  proofId?: string;
  returnTo?: string;
};

/** Context only. Identity, amounts, statuses and permissions come from server reads. */
export function feeWorkspaceHref(context: FeeWorkspaceContext = {}) {
  const params = new URLSearchParams();
  if (context.branch) {
    const branch = feeRosterBranch(context.branch);
    if (branch) params.set("branch", branch);
  }
  if (context.month !== undefined)
    params.set("month", String(normalizeFeeMonth(context.month)));
  if (context.year !== undefined)
    params.set("year", String(normalizeFeeYear(context.year)));
  if (context.studentId) params.set("student", context.studentId);
  if (context.feeRecordId) params.set("feeRecord", context.feeRecordId);
  if (context.feeType) params.set("feeType", context.feeType);
  if (context.action) params.set("action", context.action);
  if (context.proofId) params.set("proof", context.proofId);
  const back = safeFeeReturn(context.returnTo);
  if (back) params.set("returnTo", back);
  return `${FEE_WORKSPACE}${params.size ? `?${params}` : ""}`;
}

export function safeFeeReturn(value?: string | null): string | null {
  if (
    !value ||
    !/^\/(?!\/)/.test(value) ||
    /[\\\u0000-\u0020]|%5c|%0[ad]/i.test(value)
  )
    return null;
  const url = new URL(value, "https://team-skf.invalid");
  if (
    url.origin !== "https://team-skf.invalid" ||
    !/^\/(dashboard|students|student-workspace|pending-fees|finances|events|examinations|notifications)(\/|$)/.test(
      url.pathname,
    )
  )
    return null;
  return `${url.pathname}${url.search}`;
}

export function readFeeWorkspaceContext(
  params: Pick<URLSearchParams, "get">,
): FeeWorkspaceContext {
  const action = params.get("action");
  return {
    branch: params.get("branch") || undefined,
    studentId: params.get("student") || undefined,
    feeRecordId: params.get("feeRecord") || undefined,
    feeType: params.get("feeType") || undefined,
    month: normalizeFeeMonth(params.get("month")),
    year: normalizeFeeYear(params.get("year")),
    action: FEE_ACTIONS.includes(action as FeeAction)
      ? (action as FeeAction)
      : undefined,
    proofId: params.get("proof") || undefined,
    returnTo: safeFeeReturn(params.get("returnTo")) || undefined,
  };
}

/** Compatibility helper retained for existing summary consumers. */
export function feeRosterHref(
  branch: string,
  month: number,
  year: number,
  studentId?: string,
) {
  if (!feeRosterBranch(branch)) return null;
  return feeWorkspaceHref({ branch, month, year, studentId });
}
