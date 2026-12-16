// Bundle and exercise synthetic session and rejection paths without network or service credentials.
import {createHash,randomUUID} from "node:crypto";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {endpoints} from "./private-router.mjs";
const {build}=createRequire(new URL("../../apps/web/package.json",import.meta.url))("esbuild");
const dir=await mkdtemp(join(tmpdir(),"kareo-offline-"));
try {
  const outfile=join(dir,"offline.mjs");
  await build({entryPoints:["deploy/cloudflare/private-worker.ts"],bundle:true,platform:"node",
    format:"esm",target:"node22",outfile,banner:{js:'import {createRequire as makeRequire} from "node:module";const require=makeRequire(import.meta.url);'}});
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  let network=0;
  globalThis.fetch=async()=>{network++; throw Error("Offline");};
  const {default:worker,journal,migrateJournal}=await import(pathToFileURL(outfile).href);
  const projectRef="a".repeat(20);
  const saved=new Map();
  const env={SUPABASE_URL:"https://"+projectRef+".supabase.co",DELETION_JOURNAL:{
    get:async k=>saved.has(k)?{json:async()=>saved.get(k)}:null,
    put:async(k,v,o)=>{assert.equal(o.onlyIf.get("If-None-Match"),"*");if(!saved.has(k))saved.set(k,JSON.parse(v));},
    list:async()=>({objects:[...saved.keys()].filter(k=>k.startsWith("intents/")).map(key=>({key})),truncated:false})
  }};
  const j=journal(env),at="2026-01-01T00:00:00Z";
  await assert.rejects(j.record("TEST","USER_DELETED",at),/UNINITIALIZED/);
  saved.set("manifest",{schemaVersion:1,projectRef});
  await j.record("TEST","USER_DELETED",at);
  assert.equal((await j.record("TEST","USER_DELETED","2026-01-02T00:00:00Z")).requestedAt,at);
  assert.equal((await j.readAll()).length,1);
  const legacy={projectRef,readAll:async()=>[{schemaVersion:1,projectRef,sessionId:"LEGACY",action:"CONSENT_WITHDRAWN",requestedAt:at}]};
  assert.equal((await migrateJournal(legacy,j)).pending,1);
  assert.equal((await j.readAll()).length,1);
  await assert.rejects(migrateJournal({...legacy,projectRef:"b".repeat(20)},j),/MISMATCH/);
  assert.equal((await migrateJournal(legacy,j,{apply:true})).verified,true);
  assert.equal((await migrateJournal(legacy,j)).pending,0);
  await assert.rejects(migrateJournal({...legacy,readAll:async()=>[{...(await legacy.readAll())[0],requestedAt:"2026-01-02T00:00:00Z"}]},j,{apply:true}),/CONFLICT/);
  if(process.env.KAREO_LOCAL_R2==="1"){
    const {Miniflare}=createRequire(import.meta.url)("miniflare");
    // Run the conditional write in workerd so R2 receives native Headers.
    // Miniflare's host proxy cannot serialize Node's Headers objects.
    const bundled=await build({
      stdin:{resolveDir:process.cwd(),contents:`
        import {journal,migrateJournal} from "./deploy/cloudflare/journal.ts";
        export default {async fetch(_req,env){
          const projectRef="a".repeat(20), at="2026-01-01T00:00:00Z";
          const target=journal({...env,SUPABASE_URL:"https://"+projectRef+".supabase.co"});
          const source={projectRef,readAll:async()=>["USER_DELETED","CONSENT_WITHDRAWN"].map(action=>({
            schemaVersion:1,projectRef,sessionId:"TEST",action,requestedAt:at
          }))};
          let blocked=false;
          try{await target.readAll()}catch(e){blocked=e.message==="DELETION_JOURNAL_UNINITIALIZED"}
          await env.DELETION_JOURNAL.put("manifest",JSON.stringify({schemaVersion:1,projectRef}));
          const dry=await migrateJournal(source,target);
          const before=(await target.readAll()).length;
          const applied=await migrateJournal(source,target,{apply:true});
          const existing=await target.record("TEST","USER_DELETED","2026-01-02T00:00:00Z");
          const after=await migrateJournal(source,target);
          return Response.json({blocked,pending:dry.pending,before,verified:applied.verified,
            kept:existing.requestedAt===at,remaining:after.pending});
        }};
      `},
      platform:"node",format:"esm",target:"es2022",bundle:true,write:false,treeShaking:true
    });
    const mf=new Miniflare({modules:true,script:bundled.outputFiles[0].text,
      compatibilityDate:"2025-09-01",compatibilityFlags:["nodejs_compat"],
      r2Buckets:["DELETION_JOURNAL"],r2Persist:false,host:"127.0.0.1"});
    try{
      const res=await mf.dispatchFetch("http://localhost/");
      assert.equal(res.status,200);
      assert.deepEqual(await res.json(),{blocked:true,pending:2,before:0,verified:true,kept:true,remaining:0});
      console.log("Miniflare R2 verified: manifest, dry run, migration, conditional write and reconciliation");
    }finally{await mf.dispose();}
  }
  for(const [path,name,method] of [...endpoints,["/api/v1/session","session","DELETE"]]){
    const req=new Request("https://offline.test"+path.replace(/:\w+/g,"TEST"),{method,body:method==="POST"?"{":null});
    const res=await worker.fetch(req,env);
    assert.ok(res.status>=400 && res.status<=599 && res.status!==404 && res.status!==405,name);
    assert.equal((await res.json()).success,false,name);
    assert.equal(res.headers.get("cache-control"),"no-store");
  }
  assert.equal(network,0);
  // Exercise actual auth and session services against synthetic PostgREST responses only.
  const hash=value=>createHash("sha256").update(value).digest("hex");
  const operatorKey=randomUUID(),operatorId="SYNTHETIC";
  let row,admin,unexpected=0;
  process.env.SUPABASE_URL=env.SUPABASE_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY=randomUUID();
  globalThis.fetch=async(input,init)=>{
    const req=new Request(input,init),url=new URL(req.url);
    assert.equal(url.origin,env.SUPABASE_URL);
    const route=req.method+" "+url.pathname.replace(/^\/rest\/v1\//,"");
    const one=data=>Response.json(req.headers.get("accept")?.includes("vnd.pgrst.object")?data:[data]);
    switch(route){
      case "POST rpc/check_rate_limit": return Response.json({allowed:true});
      case "GET internal_operators":
        assert.equal(url.searchParams.get("id"),"eq."+operatorId);
        return one({id:operatorId,roles:["KNOWLEDGE_PUBLISHER"],active:true,revoked_at:null,key_hash:hash(operatorKey)});
      case "POST admin_sessions": admin=await req.json();break;
      case "POST sessions": row=await req.json();break;
      case "GET sessions":
        assert.equal(url.searchParams.get("token_hash"),"eq."+row.token_hash);
        return one(row);
      case "PATCH sessions": Object.assign(row,await req.json());break;
      case "POST rpc/withdraw_consent":
        assert.equal((await req.json()).payload.sessionId,row.id);
        assert.ok((await j.readAll()).some(r=>r.sessionId===row.id&&r.action==="CONSENT_WITHDRAWN"));
        row.status="DELETION_REQUESTED";
        return Response.json({updated:true,leadsCancelled:0});
      case "POST rpc/request_session_deletion":
        assert.equal((await req.json()).payload.sessionId,row.id);
        assert.ok((await j.readAll()).some(r=>r.sessionId===row.id&&r.action==="USER_DELETED"));
        row.status="DELETION_REQUESTED";
        return Response.json({updated:true,leadsCancelled:0});
      default: unexpected++; throw Error("Unexpected offline operation");
    }
    return new Response(null,{status:201});
  };
  async function call(path,body,token){
    const headers={"cf-connecting-ip":"192.0.2.1","content-type":"application/json"};
    if(token) headers["x-kareo-session-token"]=token;
    const res=await worker.fetch(new Request("https://offline.test/api/v1/"+path,{
      method:token&&body===null?"DELETE":"POST",headers,body:body===null?undefined:JSON.stringify(body)}),env);
    assert.equal(res.headers.get("cache-control"),"no-store");
    return res.json();
  }
  const login=await call("admin/session",{operatorId,operatorKey});
  assert.equal(login.success,true,"synthetic admin login");
  assert.equal(hash(login.data.adminToken),admin.token_hash);
  const created=await call("session",{});
  assert.equal(created.success,true,"synthetic session");
  const token=created.data.sessionToken;
  assert.equal(hash(token),row.token_hash);
  const registry=JSON.parse(await readFile("contracts/legal/consent-versions.json","utf8"));
  for(const v of registry.versions.filter(x=>x.status==="DRAFT")){
    const {disclaimerVersion,privacyVersion,termsVersion}=v;
    const rejected=await call("consent",{sessionId:row.id,disclaimerVersion,privacyVersion,termsVersion,accepted:true},token);
    assert.equal(rejected.error?.code,"VALIDATION_ERROR");
  }
  const removed=await call("session",null,token);
  assert.equal(removed.data?.status,"DELETION_REQUESTED");
  assert.equal((await call("session",null,token)).error?.code,"SESSION_INVALID");
  const prior=await call("session",{});
  const withdrawn=await call("consent/withdraw",{},prior.data.sessionToken);
  assert.equal(withdrawn.data?.sessionStatus,"DELETION_REQUESTED");
  assert.equal((await call("consent/withdraw",{},prior.data.sessionToken)).error?.code,"SESSION_INVALID");
  assert.equal(unexpected,0);
  console.log("Kareo offline checks passed: 17 denials, admin login, session creation, journal before deletion, token invalidation");
} finally {await rm(dir,{recursive:true,force:true});}
