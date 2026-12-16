import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {endpoints,privateRouter} from "./private-router.mjs";
import {publicRouter} from "./router.mjs";
const config=readFileSync(new URL("../../netlify.toml",import.meta.url),"utf8");
const base="https://kareo.test";
for(const [path,name,method] of [...endpoints,["/api/v1/session","session","DELETE"]]){
  test(method+" "+path+" remains isolated",async()=>{
    assert.ok(config.includes('from = "'+path+'"\n  to = "/.netlify/functions/'+name+'"'));
    const route=path.replace(/:\w+/g,"TEST_1");
    const req=new Request(base+route+"?status=NEEDS_REVIEW",{method,
      headers:{"x-kareo-session-token":"session","x-kareo-admin-token":"admin","cookie":"private","idempotency-key":"test-123","x-forwarded-for":"ignored"},
      body:method==="POST"?"{}":null});
    assert.equal((await publicRouter({})(req)).status,404);
    let captured;
    const res=await privateRouter({[name]:async e=>{captured=e;return {statusCode:200,body:"{}"};}})(req);
    assert.equal(res.status,200);
    assert.equal(res.headers.get("cache-control"),"no-store");
    assert.equal(captured.headers["idempotency-key"],name==="leads"?"test-123":undefined);
    assert.equal(captured.path,route);
    assert.equal(captured.queryStringParameters.status,"NEEDS_REVIEW");
    assert.equal(captured.body,method==="POST"?"{}":null);
    assert.equal(captured.headers["x-kareo-admin-token"],name.startsWith("admin")?"admin":undefined);
    assert.equal(captured.headers["x-kareo-session-token"],name.startsWith("admin")?undefined:"session");
    assert.equal(captured.headers.cookie,undefined);
  });
}
test("oversize and invalid admin requests fail closed",async()=>{
  const serve=privateRouter({});
  assert.equal((await serve(new Request(base+"/api/v1/consent",{method:"POST",body:"字".repeat(5500)}))).status,413);
  assert.equal((await serve(new Request(base+"/api/v1/admin/knowledge/records/a%2Fb/decision",{method:"POST"}))).status,404);
  assert.equal((await serve(new Request(base+"/api/v1/admin/knowledge/publish"))).status,405);
});

test("public deployment keeps existing bindings and excludes private writes",()=>{
  const cfg=JSON.parse(readFileSync(new URL("../../wrangler.jsonc",import.meta.url),"utf8"));
  assert.equal(cfg.main,"deploy/cloudflare/worker.ts");
  assert.deepEqual(cfg.kv_namespaces.map(k=>k.binding),["LAW_WATCH"]);
  assert.equal(cfg.r2_buckets?.length??0,0);
  const entry=readFileSync(new URL("./worker.ts",import.meta.url),"utf8");
  assert.doesNotMatch(entry,/private-worker|netlifyDeletionJournal|NETLIFY_AUTH_TOKEN|DELETION_JOURNAL/);
});
