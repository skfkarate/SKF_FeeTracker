import { allowedCertificatePath } from '@/lib/certificate-routes';
import { cookies } from 'next/headers';
import { karateBackendUrl } from '@/lib/server/backend';
import { FEETRACK_SESSION_COOKIE, readFeeTrackSession } from '@/lib/server/session';
export const runtime = 'nodejs';
const privateHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' };
async function forward(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const route = path.join('/');
  if (!allowedCertificatePath(route, request.method)) return Response.json({ error: 'Certificate route not found.' }, { status: 404, headers: privateHeaders });
  const staff = readFeeTrackSession((await cookies()).get(FEETRACK_SESSION_COOKIE)?.value);
  if (!staff?.sessionToken) return Response.json({ error: 'Staff sign-in required.' }, { status: 401, headers: privateHeaders });
  // The backend reloads staff role/scope; browser role fields are never forwarded.
  const target = karateBackendUrl(`/api/certificates/${route}`);
  const source = new URL(request.url);
  for (const key of ['format', 'size']) { const value = source.searchParams.get(key); if (value) target.searchParams.set(key, value); }
  try {
    const headers: Record<string, string> = { Authorization: `Bearer ${staff.sessionToken}` };
    let body: BodyInit | undefined;
    const contentType = request.headers.get('content-type') || '';
    if (request.method === 'POST') {
      if (contentType.toLowerCase().startsWith('multipart/form-data')) {
        // Small-file fallback only. Large certificate masters use the signed
        // direct-to-Supabase routes and never enter this 4.5 MB request body.
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.byteLength > 4 * 1024 * 1024) return Response.json({ error: 'This upload path is limited to 4MB; use the direct certificate upload flow.' }, { status: 413, headers: privateHeaders });
        body = bytes as unknown as BodyInit; headers['Content-Type'] = contentType;
      } else {
        const text = await request.text();
        if (Buffer.byteLength(text) > 1024 * 1024) return Response.json({ error: 'Request too large.' }, { status: 413, headers: privateHeaders });
        body = text; headers['Content-Type'] = 'application/json';
      }
    }
    const response = await fetch(target, { method: request.method, headers, body, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(180000) });
    const output = new Headers(privateHeaders);
    for (const key of ['Content-Type', 'Content-Disposition']) { const value = response.headers.get(key); if (value) output.set(key, value); }
    output.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, { status: response.status, headers: output });
  } catch {
    return Response.json({ error: 'Certificate service unavailable.' }, { status: 503, headers: privateHeaders });
  }
}
export const GET = forward;
export const POST = forward;
