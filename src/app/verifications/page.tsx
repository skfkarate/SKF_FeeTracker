import { redirect } from 'next/navigation';
import { feeWorkspaceHref, readFeeWorkspaceContext } from '@/lib/fee-workspace-link';
export default async function VerificationsRedirectPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const values=await searchParams; const query=new URLSearchParams();
 for(const [key,value] of Object.entries(values)) if(typeof value==='string')query.set(key,value);
 redirect(feeWorkspaceHref({...readFeeWorkspaceContext(query),action:'review'}));
}
