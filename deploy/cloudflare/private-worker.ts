// Offline acceptance entry only. Not referenced by the public Wrangler configuration.
import { privateRouter } from "./private-router.mjs";
import {handler as consent} from "../../apps/api/src/functions/consent.ts";
import {handler as assessment} from "../../apps/api/src/functions/assessment.ts";
import {handler as recommendations} from "../../apps/api/src/functions/recommendations.ts";
import {handler as leads} from "../../apps/api/src/functions/leads.ts";
import {handler as adminSession} from "../../apps/api/src/functions/adminSession.ts";
import {handler as adminKnowledgeStatus} from "../../apps/api/src/functions/adminKnowledgeStatus.ts";
import {handler as adminKnowledgeChanges} from "../../apps/api/src/functions/adminKnowledgeChanges.ts";
import {handler as adminKnowledgeChangeDismiss} from "../../apps/api/src/functions/adminKnowledgeChangeDismiss.ts";
import {handler as adminKnowledgeRecords} from "../../apps/api/src/functions/adminKnowledgeRecords.ts";
import {handler as adminKnowledgeRecordDecision} from "../../apps/api/src/functions/adminKnowledgeRecordDecision.ts";
import {handler as adminKnowledgePublishPreview} from "../../apps/api/src/functions/adminKnowledgePublishPreview.ts";
import {handler as adminKnowledgePublish} from "../../apps/api/src/functions/adminKnowledgePublish.ts";
import {handler as adminKnowledgeRestorableVersions} from "../../apps/api/src/functions/adminKnowledgeRestorableVersions.ts";
import {handler as adminKnowledgeWithdraw} from "../../apps/api/src/functions/adminKnowledgeWithdraw.ts";
import {createSession,deleteSession} from "../../apps/api/src/services/sessionService.ts";
import {withdrawConsent} from "../../apps/api/src/services/consentService.ts";
import {SupabaseSessionRepository} from "../../apps/api/src/repositories/supabaseSessionRepository.ts";
import {SupabaseConsentRepository} from "../../apps/api/src/repositories/supabaseConsentRepository.ts";
import {SupabaseRateLimitRepository} from "../../apps/api/src/repositories/supabaseRateLimitRepository.ts";
import {enforceRateLimit,hashForRateLimitKey,RATE_LIMIT_RULES} from "../../apps/api/src/services/rateLimitService.ts";
import {getClientIp,getSessionTokenHeader} from "../../apps/api/src/lib/headers.ts";
import {successResponse,errorResponse,internalErrorResponse,nowTaipeiISOString} from "../../apps/api/src/lib/response.ts";
import {AppError} from "../../apps/api/src/errors/AppError.ts";
import {receiptKey,validateReceipt} from "../../apps/api/src/privacy/deletionJournal.ts";

export function journal(env){
  const url=new URL(env.SUPABASE_URL);
  const projectRef=url.hostname.split(".")[0];
  if(!/^[a-z0-9]{20}$/.test(projectRef)||url.href!=="https://"+projectRef+".supabase.co/"||!env.DELETION_JOURNAL)
    throw Error("DELETION_JOURNAL_CONFIG");
  const bucket=env.DELETION_JOURNAL;
  async function verify(){
    const manifest=await (await bucket.get("manifest"))?.json();
    if(manifest?.schemaVersion!==1||manifest.projectRef!==projectRef||Object.keys(manifest).length!==2)
      throw Error("DELETION_JOURNAL_UNINITIALIZED");
  }
  async function read(key){
    const row=validateReceipt(await (await bucket.get(key))?.json(),projectRef);
    if(receiptKey(row)!==key) throw Error("DELETION_JOURNAL_INVALID");
    return row;
  }
  return {
    projectRef,
    async record(sessionId,action,requestedAt){
      const row=validateReceipt({schemaVersion:1,projectRef,sessionId,action,requestedAt},projectRef);
      const key=receiptKey(row);
      await verify();
      await bucket.put(key,JSON.stringify(row),{onlyIf:new Headers({"If-None-Match":"*"})});
      const saved=await read(key);
      if(Date.parse(saved.requestedAt)>Date.parse(requestedAt)) throw Error("DELETION_JOURNAL_INVALID");
      return saved;
    },
    async readAll(){
      await verify();
      const rows=[];
      let cursor;
      do{
        const page=await bucket.list({prefix:"intents/",cursor});
        for(const {key} of page.objects) rows.push(await read(key));
        if(page.truncated && (!page.cursor||cursor===page.cursor)) throw Error("DELETION_JOURNAL_INVALID");
        cursor=page.truncated?page.cursor:undefined;
      }while(cursor);
      return rows;
    }
  };
}

async function session(event,env){
  try{
    const log=journal(env);
    const repo=new SupabaseSessionRepository();
    if(event.httpMethod==="DELETE") return successResponse(await deleteSession(repo,getSessionTokenHeader(event),log));
    await enforceRateLimit(new SupabaseRateLimitRepository(),RATE_LIMIT_RULES.CREATE_SESSION,
      hashForRateLimitKey(getClientIp(event)??"unknown"),nowTaipeiISOString());
    const {id,sessionToken,createdAt,expiresAt}=await createSession(repo);
    return successResponse({sessionId:id,sessionToken,createdAt,expiresAt});
  }catch(e){return e instanceof AppError?errorResponse(e):internalErrorResponse();}
}
async function consentWithdraw(event,env){
  try{
    return successResponse(await withdrawConsent(new SupabaseSessionRepository(),new SupabaseConsentRepository(),
      getSessionTokenHeader(event),journal(env)));
  }catch(e){return e instanceof AppError?errorResponse(e):internalErrorResponse();}
}
export default {fetch:privateRouter({
  session,
  consent,
  consentWithdraw,
  assessment,
  recommendations,
  leads,
  adminSession,
  adminKnowledgeStatus,
  adminKnowledgeChanges,
  adminKnowledgeChangeDismiss,
  adminKnowledgeRecords,
  adminKnowledgeRecordDecision,
  adminKnowledgePublishPreview,
  adminKnowledgePublish,
  adminKnowledgeRestorableVersions,
  adminKnowledgeWithdraw
})};
