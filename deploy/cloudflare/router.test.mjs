import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {publicRouter} from "./router.mjs";

const origin="https://preview.example";
const get=(path,init)=>new Request(origin+path,init);
const routes={
  providers:"/api/v1/providers", detail:"/api/v1/providers/abc",
  records:"/api/v1/knowledge/records", status:"/api/v1/knowledge/status",
  transport:"/api/v1/external-services/transportation",
};
for (const [key,path] of Object.entries(routes)) test(key,async()=>{
  let event;
  const handler=publicRouter({[key]:async e=>{
    event=e;
    return {statusCode:429,headers:{"Retry-After":"60"},body:'{"success":false}'};
  }});
  const res=await handler(get(path+"?q=台北",{headers:{
    "x-nf-client-connection-ip":"spoof","cf-connecting-ip":"192.0.2.1",
    "x-forwarded-for":"spoof","cookie":"ignored","authorization":"ignored",
  }}));
  assert.equal(res.status,429);
  assert.equal(res.headers.get("retry-after"),"60");
  assert.equal(res.headers.get("cache-control"),"no-store");
  assert.equal(event.path,path);
  assert.deepEqual(event.headers,{"x-nf-client-connection-ip":"192.0.2.1"});
  assert.equal(event.queryStringParameters.q,"台北");
  assert.equal((await handler(get(path,{method:"POST"}))).status,405);
});
test("private, unknown and demo APIs never return SPA HTML",async()=>{
  const cfg=JSON.parse(readFileSync(new URL("../../wrangler.jsonc",import.meta.url)));
  assert.ok(cfg.assets.run_worker_first.includes("/api/*"));
  for(const path of ["/api/v1/session","/api/v1/admin/session","/api/v1/leads","/api/v1/assessments","/api/v1/providers/id/more","/demo/api/v1/providers","/.netlify/functions/session","/api"]) {
    const res=await publicRouter({})(get(path));
    assert.equal(res.status,404);
    assert.equal((await res.json()).error.code,"NOT_FOUND");
  }
});
test("exceptions do not escape and demo redirects stay on site",async()=>{
  const handle=publicRouter({providers(){throw Error("private");}});
  const res=await handle(get(routes.providers));
  assert.equal(res.status,500);
  assert.doesNotMatch(await res.text(),/private/);
  assert.equal((await handle(get("/demo/test"))).headers.get("location"),origin+"/");
});
