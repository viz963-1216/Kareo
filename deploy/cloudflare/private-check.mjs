// Bundle and exercise rejection paths without network or service credentials.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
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
  const {default:worker,journal}=await import(pathToFileURL(outfile).href);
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
  for(const [path,name,method] of [...endpoints,["/api/v1/session","session","DELETE"]]){
    const req=new Request("https://offline.test"+path.replace(/:\w+/g,"TEST"),{method,body:method==="POST"?"{":null});
    const res=await worker.fetch(req,env);
    assert.ok(res.status>=400 && res.status<=599 && res.status!==404 && res.status!==405,name);
    assert.equal((await res.json()).success,false,name);
    assert.equal(res.headers.get("cache-control"),"no-store");
  }
  assert.equal(network,0);
  console.log("Kareo private bundle offline checks passed (17 denied requests + deletion journal)");
} finally {await rm(dir,{recursive:true,force:true});}
