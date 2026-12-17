import {it,expect} from "vitest";
import {feeWorkspaceHref,readFeeWorkspaceContext,safeFeeReturn} from "@/lib/fee-workspace-link";
it("keeps a January fee and its profile return path without financial authority",()=>{
 const context={branch:"Herohalli",studentId:"SKF1",feeRecordId:"fee-1",month:0,year:2026,returnTo:"/student-workspace/SKF1?section=finance"};
 const href=feeWorkspaceHref(context);
 expect(readFeeWorkspaceContext(new URL(href+"&amount=123&status=paid","https://example.org").searchParams)).toEqual(context);
});
it("rejects unsafe destinations",()=>{
 for(const path of ["//evil","///evil","/students/../../login","/students\\evil","/students%2f%2fevil","https://other","//["]) expect(safeFeeReturn(path)).toBeNull();
});
