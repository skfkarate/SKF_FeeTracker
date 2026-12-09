import type { FeeTrackStaff } from "./session";

type BackendPayload = Record<string, unknown> & {
  action: string;
  staff?: FeeTrackStaff;
};

const BACKEND_TIMEOUT_MS = 10_000;
const HEAVY_BACKEND_TIMEOUT_MS = 30_000;
const PRODUCTION_SKF_KARATE_URL = "https://www.skfkarate.org";
const LOCAL_SKF_KARATE_URL = "http://localhost:3001";

type BackendCallOptions = {
  timeoutMs?: number;
};

export class KarateBackendError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "KarateBackendError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function firstDetail(details: unknown): string {
  if (!details || typeof details !== "object") return "";

  for (const value of Object.values(details as Record<string, unknown>)) {
    if (Array.isArray(value)) {
      const first = value.find(Boolean);
      if (first) return String(first);
    }

    if (value) return String(value);
  }

  return "";
}

function isLocalBackendUrl(url: URL) {
  return ["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(url.hostname);
}

function isProductionBackendUrl(url: URL) {
  return url.hostname === "www.skfkarate.org" || url.hostname === "skfkarate.org";
}

function backendBaseUrl() {
  const isProductionDeploy = process.env.VERCEL_ENV === "production";
  const base =
    process.env.FEETRACK_BACKEND_URL ||
    process.env.SKF_KARATE_BACKEND_URL ||
    process.env.NEXT_PUBLIC_SKF_KARATE_URL ||
    (isProductionDeploy ? PRODUCTION_SKF_KARATE_URL : "");

  if (!base) {
    throw new Error("FEETRACK_BACKEND_URL is required.");
  }

  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new Error(`FEETRACK_BACKEND_URL is invalid: ${base}`);
  }

  if (isProductionDeploy && isLocalBackendUrl(url)) {
    return new URL(PRODUCTION_SKF_KARATE_URL);
  }

  if (!isProductionDeploy && isProductionBackendUrl(url)) {
    return new URL(process.env.FEETRACK_LOCAL_BACKEND_URL || LOCAL_SKF_KARATE_URL);
  }

  return url;
}

export function karateBackendUrl(path: string) {
  return new URL(path, backendBaseUrl());
}

export async function callKarateBackend<T>(
  payload: BackendPayload,
  options: BackendCallOptions = {},
): Promise<T> {
  const apiKey = process.env.FEETRACK_API_KEY;
  if (!apiKey) {
    throw new Error("FEETRACK_API_KEY is required.");
  }

  const url = karateBackendUrl("/api/integrations/feetrack");
  const heavyActions = new Set([
    "get_students",
    "get_branch_counts",
    "get_dev_fund",
    "get_finance_command_center",
    "get_financial_summary",
    "get_event_collections",
    "get_event_certificates",
    "prepare_event_certificates",
    "publish_event_certificates",
    "get_shop_orders",
    "get_website_analytics",
    "get_home_practice_analytics",
  ]);
  const timeoutMs =
    options.timeoutMs ||
    (heavyActions.has(payload.action) ? HEAVY_BACKEND_TIMEOUT_MS : BACKEND_TIMEOUT_MS);
  let response: Response;

  // Never forward the caller's staff object: it is only a local cache. Send the
  // backend-issued signed token so SKF-Karate can verify identity itself.
  const { staff, ...rest } = payload;
  const outgoing = staff?.sessionToken
    ? { ...rest, staffToken: staff.sessionToken }
    : rest;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-feetrack-api-key": apiKey,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify(outgoing),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "AbortError" || name === "TimeoutError") {
      throw new Error(
        `FeeTrack backend timed out at ${url.origin}. Check that SKF-Karate is running and FEETRACK_BACKEND_URL is correct.`,
      );
    }

    throw new Error(
      `FeeTrack backend is unreachable at ${url.origin}. Start the SKF-Karate backend or update FEETRACK_BACKEND_URL.`,
    );
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    // A 404 with a structured rejection body is a domain answer ("student not
    // found"), not a misconfigured backend URL. Only an unstructured 404 means
    // the integration endpoint itself is missing.
    if (response.status === 404 && data?.success !== false) {
      throw new Error(
        `FeeTrack backend endpoint was not found at ${url.origin}. Set FEETRACK_BACKEND_URL to the SKF-Karate app, not the FeeTrack app.`,
      );
    }

    const detail = firstDetail(data?.details);
    const message = detail || data?.error || `Backend request failed (${response.status}).`;
    throw new KarateBackendError(message, response.status, data?.code, data?.details);
  }

  return data as T;
}
