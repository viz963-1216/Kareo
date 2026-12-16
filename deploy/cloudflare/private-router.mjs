// Separate test target. Never imported by the public Worker.
export const endpoints = [["/api/v1/session","session","POST"],
["/api/v1/consent","consent","POST"],
["/api/v1/consent/withdraw","consentWithdraw","POST"],
["/api/v1/assessments","assessment","POST"],
["/api/v1/recommendations","recommendations","POST"],
["/api/v1/leads","leads","POST"],
["/api/v1/admin/session","adminSession","POST"],
["/api/v1/admin/knowledge/status","adminKnowledgeStatus","GET"],
["/api/v1/admin/knowledge/changes","adminKnowledgeChanges","GET"],
["/api/v1/admin/knowledge/changes/:changeId/dismiss","adminKnowledgeChangeDismiss","POST"],
["/api/v1/admin/knowledge/records","adminKnowledgeRecords","GET"],
["/api/v1/admin/knowledge/records/:recordId/decision","adminKnowledgeRecordDecision","POST"],
["/api/v1/admin/knowledge/publish-preview","adminKnowledgePublishPreview","GET"],
["/api/v1/admin/knowledge/publish","adminKnowledgePublish","POST"],
["/api/v1/admin/knowledge/restorable-versions","adminKnowledgeRestorableVersions","GET"],
["/api/v1/admin/knowledge/withdraw","adminKnowledgeWithdraw","POST"]];
const matchers = endpoints.map(([path,name,verb])=>({
  pattern:new RegExp("^"+path.replace(/:\w+/g,"[A-Za-z0-9_-]+")+"$"),name,verb
}));
const fail=(status,code)=>Response.json({success:false,error:{code,message:"無法處理請求。"}},{status,headers:{"Cache-Control":"no-store"}});
export function privateRouter(handlers) {
  return async function handle(request,env){
    const url=new URL(request.url);
    const item=matchers.find(m=>m.pattern.test(url.pathname));
    if(!item) return fail(404,"NOT_FOUND");
    if(request.method!==item.verb && !(item.name==="session" && request.method==="DELETE")) return fail(405,"INVALID_REQUEST");
    const headers={"x-nf-client-connection-ip":request.headers.get("cf-connecting-ip")??undefined};
    const token=item.name.startsWith("admin")?"x-kareo-admin-token":"x-kareo-session-token";
    if(request.headers.has(token)) headers[token]=request.headers.get(token);
    if(item.name==="leads" && request.headers.has("idempotency-key"))
      headers["idempotency-key"]=request.headers.get("idempotency-key");
    const chunks=[];
    let size=0;
    try{
      if(request.body) for await(const part of request.body){
        size+=part.length;
        if(size>16384) return fail(413,"PAYLOAD_TOO_LARGE");
        chunks.push(part);
      }
      const body=size?await new Blob(chunks).text():null;
      const result=await handlers[item.name]({httpMethod:request.method,headers,body,path:url.pathname,
        rawUrl:url.href,queryStringParameters:Object.fromEntries(url.searchParams)},env);
      const responseHeaders=new Headers(result.headers);
      responseHeaders.set("Cache-Control","no-store");
      responseHeaders.set("X-Content-Type-Options","nosniff");
      return new Response(result.body,{status:result.statusCode,headers:responseHeaders});
    }catch{return fail(500,"INTERNAL_ERROR");}
  };
}
