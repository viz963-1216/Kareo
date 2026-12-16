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
  // Keep the real Netlify handlers and deletion journal. Replace only the SDK boundary.
  await build({stdin:{resolveDir:process.cwd(),contents:`
    export {default} from "./deploy/cloudflare/private-worker.ts";
    export {createDeletionJournal} from "./apps/api/src/privacy/netlifyDeletionJournal.ts";
    export {configure} from "@netlify/blobs";
  `},bundle:true,platform:"node",
    plugins:[{name:"offline-blobs",setup(builder){
      builder.onResolve({filter:/^@netlify\/blobs$/},()=>({path:"blobs",namespace:"offline"}));
      builder.onLoad({filter:/.*/,namespace:"offline"},()=>({contents:`
        let open;
        export function configure(factory){open=factory}
        export function getStore(options){return open(options)}
        export function connectLambda(){throw Error("No platform context in offline tests")}
      `}));
    }}],
    format:"esm",target:"node22",outfile,banner:{js:'import {createRequire as makeRequire} from "node:module";const require=makeRequire(import.meta.url);'}});
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  let network=0;
  globalThis.fetch=async()=>{network++; throw Error("Offline");};
  delete process.env.NETLIFY_AUTH_TOKEN;
  delete process.env.NETLIFY_SITE_ID;
  const {default:worker,createDeletionJournal,configure}=await import(pathToFileURL(outfile).href);
  const projectRef="a".repeat(20);
  const env={SUPABASE_URL:"https://"+projectRef+".supabase.co"};
  const saved=new Map();
  let blocked=false,storeOpens=0;
  configure(options=>{
    storeOpens++;
    assert.deepEqual(options,{name:"kareo-deletion-journal-"+projectRef,region:"us-east-1",consistency:"strong"});
    return {
      async get(key,opts){
        assert.deepEqual(opts,{type:"json",consistency:"strong"});
        return saved.get(key)??null;
      },
      async setJSON(key,value,opts){
        assert.deepEqual(opts,{onlyIfNew:true});
        if(blocked && key.startsWith("intents/")) throw Error("Synthetic unavailable journal");
        if(!saved.has(key)) saved.set(key,structuredClone(value));
      },
      async *list(opts){
        assert.deepEqual(opts,{prefix:"intents/",paginate:true});
        for(const key of saved.keys()) if(key.startsWith(opts.prefix)) yield {blobs:[{key}]};
      }
    };
  });
  for(const [path,name,method] of [...endpoints,["/api/v1/session","session","DELETE"]]){
    const req=new Request("https://offline.test"+path.replace(/:\w+/g,"TEST"),{method,body:method==="POST"?"{":null});
    const res=await worker.fetch(req,env);
    assert.ok(res.status>=400 && res.status<=599 && res.status!==404 && res.status!==405,name);
    assert.equal((await res.json()).success,false,name);
    assert.equal(res.headers.get("cache-control"),"no-store");
  }
  assert.equal(network,0);
  assert.equal(storeOpens,0);
  // Exercise actual auth and session services against synthetic PostgREST responses only.
  const hash=value=>createHash("sha256").update(value).digest("hex");
  const operatorKey=randomUUID(),operatorId="SYNTHETIC";
  let row,admin,unexpected=0;
  process.env.SUPABASE_URL=env.SUPABASE_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY=randomUUID();
  const j=createDeletionJournal();
  await assert.rejects(j.readAll(),/UNINITIALIZED/);
  const at="2026-01-01T00:00:00Z";
  await j.record("TEST","USER_DELETED",at);
  assert.equal((await j.record("TEST","USER_DELETED","2026-01-02T00:00:00Z")).requestedAt,at);
  const manifest=saved.get("manifest");
  saved.set("manifest",{schemaVersion:1,projectRef:"b".repeat(20)});
  await assert.rejects(j.record("OTHER","USER_DELETED",at),/UNINITIALIZED/);
  saved.set("manifest",manifest);
  assert.equal((await j.readAll()).length,1);
  let writes=0;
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
        writes++;
        assert.equal((await req.json()).payload.sessionId,row.id);
        assert.ok((await j.readAll()).some(r=>r.sessionId===row.id&&r.action==="CONSENT_WITHDRAWN"));
        row.status="DELETION_REQUESTED";
        return Response.json({updated:true,leadsCancelled:0});
      case "POST rpc/request_session_deletion":
        writes++;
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
  blocked=true;
  assert.equal((await call("session",null,token)).error?.code,"INTERNAL_ERROR");
  assert.equal(writes,0);
  assert.equal(row.status,"ACTIVE");
  blocked=false;
  const removed=await call("session",null,token);
  assert.equal(removed.data?.status,"DELETION_REQUESTED");
  assert.equal((await call("session",null,token)).error?.code,"SESSION_INVALID");
  const prior=await call("session",{});
  blocked=true;
  assert.equal((await call("consent/withdraw",{},prior.data.sessionToken)).error?.code,"INTERNAL_ERROR");
  assert.equal(writes,1);
  assert.equal(row.status,"ACTIVE");
  blocked=false;
  const withdrawn=await call("consent/withdraw",{},prior.data.sessionToken);
  assert.equal(withdrawn.data?.sessionStatus,"DELETION_REQUESTED");
  assert.equal((await call("consent/withdraw",{},prior.data.sessionToken)).error?.code,"SESSION_INVALID");
  assert.equal(writes,2);
  assert.equal((await j.readAll()).length,3);
  assert.equal(unexpected,0);
  console.log("Kareo offline checks passed: 17 denials, admin login, session creation, Netlify journal failure and retry, withdrawal, token invalidation");
} finally {await rm(dir,{recursive:true,force:true});}
