import { NextResponse, type NextRequest } from "next/server";

function buildContentSecurityPolicy() {
  // Next.js 16/Turbopack doesn't propagate nonces to inline RSC scripts yet,
  // so we use 'unsafe-inline' as a pragmatic fallback for this internal tool.
  const isDev = process.env.NODE_ENV !== "production";
  const scriptSrc = ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])];
  const styleSrcElem = ["'self'", "'unsafe-inline'"];

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "font-src 'self' data:",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    // Certificate previews and direct signed uploads use private Supabase storage.
    "img-src 'self' data: blob: https://i.ytimg.com https://img.youtube.com https://sxdnnxquskjouzihlsgo.supabase.co",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `script-src ${scriptSrc.join(" ")}`,
    `style-src-elem ${styleSrcElem.join(" ")}`,
    "style-src-attr 'unsafe-inline'",
    "connect-src 'self' https://sxdnnxquskjouzihlsgo.supabase.co https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://sentry.io",
    "manifest-src 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function middleware(request: NextRequest) {
  const csp = buildContentSecurityPolicy();
  const origin = request.headers.get("origin");
  // Standalone Next can build nextUrl with its internal listener hostname.
  const host = request.headers.get("host") || request.nextUrl.host;
  const requestOrigin = `${request.nextUrl.protocol}//${host.toLowerCase()}`;
  if (
    request.nextUrl.pathname.startsWith("/api/feetrack/") &&
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    origin !== null &&
    origin !== requestOrigin
  ) {
    return NextResponse.json({ success: false, error: "Request origin is not allowed." }, {
      status: 403,
      headers: { "Cache-Control": "no-store", "Content-Security-Policy": csp },
    });
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Content-Security-Policy", csp);
  if (request.nextUrl.pathname.startsWith("/api/feetrack/")) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Vary", "Cookie, Authorization");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|manifest.json|.*\\..*).*)"],
};
