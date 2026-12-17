import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({session:vi.fn(),fetch:vi.fn()}));
vi.mock('next/headers',()=>({cookies:async()=>({get:()=>({value:'synthetic-session'})})}));
vi.mock('@/lib/server/session',()=>({FEETRACK_SESSION_COOKIE:'session',readFeeTrackSession:m.session}));
vi.mock('@/lib/server/backend',()=>({karateBackendUrl:(path:string)=>new URL(path,'https://backend.test')}));
import {GET} from '../../src/app/api/feetrack/certificates/[...path]/route';
beforeEach(()=>{vi.clearAllMocks();m.session.mockReturnValue({sessionToken:'synthetic-staff-token'});vi.stubGlobal('fetch',m.fetch)});
afterEach(()=>vi.unstubAllGlobals());
describe('authorized certificate proxy response streaming',()=>{
 it.each(['SKF-C-010016','SKF-D-010017'])('authorizes and streams QR response for %s',async(number)=>{
  const upstream=new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array([1,2,3]));controller.close()}}),{headers:{'Content-Type':'image/png'}});
  vi.spyOn(upstream,'arrayBuffer').mockRejectedValue(new Error('must never buffer upstream'));
  m.fetch.mockResolvedValue(upstream);
  const response=await GET(new Request('https://fees.skfkarate.org/api/feetrack/certificates/qr/'+number),{params:Promise.resolve({path:['qr',number]})});
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  expect(response.headers.get('Vary')).toContain('Authorization');
  expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1,2,3]);
  expect(upstream.arrayBuffer).not.toHaveBeenCalled();
  expect(m.fetch.mock.calls[0][1].headers).toEqual({Authorization:'Bearer synthetic-staff-token'});
 });
 it('denies anonymous access before contacting the document backend',async()=>{
  m.session.mockReturnValue(null);
  const response=await GET(new Request('https://fees.skfkarate.org/api/feetrack/certificates/qr/SKF-D-010017'),{params:Promise.resolve({path:['qr','SKF-D-010017']})});
  expect(response.status).toBe(401);expect(m.fetch).not.toHaveBeenCalled();
 });
});
