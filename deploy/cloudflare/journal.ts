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

// Run only against a trusted, complete source journal with writes paused.
// No public route. Never initialize buckets, delete receipts or overwrite a conflict.
export async function migrateJournal(source,target,{apply=false}={}){
  if(!source.projectRef || source.projectRef!==target.projectRef || source===target)
    throw Error("JOURNAL_PROJECT_MISMATCH");
  function index(rows){
    const entries=new Map();
    for(const raw of rows){
      const row=validateReceipt(raw,source.projectRef);
      const key=receiptKey(row);
      if(entries.has(key)) throw Error("DUPLICATE_RECEIPT");
      entries.set(key,row);
    }
    return entries;
  }
  const original=index(await source.readAll());
  const destination=index(await target.readAll());
  function compare(a,b){
    const missing=[];
    for(const [key,row] of a){
      if(!b.has(key)) missing.push(row);
      else if(b.get(key).requestedAt!==row.requestedAt) throw Error("JOURNAL_CONFLICT");
    }
    return missing;
  }
  const pending=compare(original,destination);
  if(apply){
    for(const r of pending) await target.record(r.sessionId,r.action,r.requestedAt);
    const current=index(await source.readAll());
    if(current.size!==original.size || compare(original,current).length) throw Error("JOURNAL_CHANGED");
    if(compare(current,index(await target.readAll())).length) throw Error("JOURNAL_INCOMPLETE");
  }
  return {total:original.size,pending:pending.length,verified:apply};
}

