import {test} from "node:test";
import assert from "node:assert/strict";
import {registry} from "./sources.mjs";
import {check,slot,articleMap,summarize} from "./watch.mjs";

const sources=registry();
const law=sources.find(s=>s.law?.code==="L0070059");
const start=Date.UTC(2026,11,15,16);
function memory(){
  const data=new Map();
  return {get:async k=>data.get(k)??null,put:async(k,v)=>data.set(k,JSON.parse(v)),
    rows:prefix=>[...data].filter(([k])=>k.startsWith(prefix+"/")).map(([,v])=>v)};
}
const html=(parts,date="115年1月1日")=>async()=>new Response("<html><body><p>法規名稱："+law.law.title+"</p><p>施行日期："+date+"</p>"+
  Object.entries(parts).map(([n,body])=>"<div><a>第 "+n+" 條</a></div><div>"+body+"。本項為測試資料，與正式規定無關。".repeat(4)+"</div>").join("")+"</body></html>");
test("Taipei midnight coverage and official host allowlist",()=>{
  assert.equal(slot(start),0);
  assert.equal(slot(start+239*60000),239);
  assert.equal(sources.length,new Set(sources.map(x=>x.url)).size);
  assert.equal(sources.filter(x=>x.law).length,34);
  assert.equal(sources.filter(x=>x.ids.some(i=>i.startsWith("SRC-NTPC"))).length,2);
  for(const s of sources)assert.match(s.url,/^https:\/\/[\w.-]+\.gov\.(tw|taipei)\//);
  assert.equal(law.numbers.includes("第10條"),true);
});
test("article-level delta, effective date, deduplication and rollback",async()=>{
  const store=memory(),first=html({1:"a",2:"b"}),second=html({1:"y","1-1":"c"},"116年分段施行");
  assert.equal(await check(law,store,start,first),"BASELINE");
  assert.equal(await check(law,store,start+1,second),"NEEDS_REVIEW");
  assert.deepEqual(store.rows("review")[0].diff,{added:["1-1"],removed:["2"],revised:["1"]});
  assert.equal(store.rows("review")[0].metadataChanged,true);
  assert.equal(await check(law,store,start+2,second),"UNCHANGED");
  assert.equal(store.rows("review").length,1);
  assert.equal(await check(law,store,start+3,first),"NEEDS_REVIEW");
  assert.equal(store.rows("version").length,3);
  assert.equal(await check(law,store,start,first),"STALE");
  assert.throws(()=>articleMap("找不到法規"));
});
test("failed downloads do not replace previous results",async()=>{
  const store=memory();
  await check(law,store,start,html({1:"a"}));
  const saved=store.rows("latest");
  for(const get of [async()=>new Response("",{status:502}),async()=>new Response(""),async()=>{throw Error("timeout");},async()=>new Response("not html".repeat(100))]){
    assert.equal(await check(law,store,start+5000,get),"FAILED");
    assert.deepEqual(store.rows("latest"),saved);
    assert.equal(store.rows("report")[0].status,"FAILED");
    assert.equal(store.rows("review").length,0);
  }
});
test("annex bytes and document number suffixes survive",async()=>{
  const store=memory(),pdf={url:"https://law.moj.gov.tw/test.pdf",ids:["x"],numbers:["123","123A"]};
  for(const c of ["a","b","b"]) await check(pdf,store,start,async()=>new Response("%PDF-1.7"+c.repeat(180)+"%%EOF"));
  assert.equal(store.rows("review").length,1);
  assert.deepEqual(store.rows("review")[0].numbers,pdf.numbers);
  assert.equal(store.rows("latest")[0].raw.length,64);
});

test("registry excludes concatenated search result URLs",()=>{
  for(const {url} of sources) assert.doesNotMatch(url,/rewritten(?:%20| )summary/i);
});
test("official redirects stay on the same HTTPS origin and stop after three hops",async()=>{
  const src={url:"https://www.ntshb.gov.tw/a.pdf",ids:["fixture"]};
  for(const [location,count,reason] of [["/b.pdf",2,null],["https://other.gov.tw/x",1,"REDIRECT_BLOCKED"],
    ["http://www.ntshb.gov.tw/y",1,"REDIRECT_BLOCKED"],["/a.pdf",4,"REDIRECT_LIMIT"]]){
    let calls=0;
    const kv=memory();
    const result=await check(src,kv,start,async(url,options)=>{
      assert.equal(options.redirect,"manual");
      calls++;
      if(url.endsWith("/b.pdf")) return new Response("%PDF-"+ "a".repeat(200));
      return new Response(null,{status:301,headers:{location}});
    });
    assert.equal(calls,count);
    assert.equal(result,reason?"FAILED":"BASELINE");
    assert.equal(kv.rows("report")[0].reason??null,reason);
  }
});

test("retry transient failure once, reject HTML posing as archive",async()=>{
  let calls=0;
  const kv=memory();
  const src={url:"https://ltc.tainan.gov.tw/sample.7z",ids:["fixture"]};
  const data=new Uint8Array(256);
  data.set([55,122,188,175,39,28]);
  const get=async()=>++calls===1?new Response(null,{status:522}):new Response(data);
  assert.equal(await check(src,kv,start,get),"BASELINE");
  assert.equal(kv.rows("report")[0].retryReason,"HTTP_522");
  assert.equal(calls,2);
  assert.equal(await check(src,kv,start+1,html({1:"a"})),"FAILED");
  assert.equal(kv.rows("report")[0].reason,"INVALID_ARCHIVE");
  assert.equal(await check(src,kv,start+2,async()=>{calls++;return new Response(null,{status:403})}),"FAILED");
  assert.equal(calls,3);
  assert.equal(kv.rows("latest").length,1);
});

test("daily reconciliation distinguishes failed, missing, recovered and previous registry entries",async()=>{
  const keys=new Map(),values=new Map();
  const kv={get:async()=>null,put:async(name,v,opts)=>{
    values.set(name,JSON.parse(v));
    if(opts?.metadata) keys.set(name,{name,metadata:opts.metadata});
  },list:async({prefix})=>({list_complete:true,keys:[...keys.values()].filter(k=>k.name.startsWith(prefix))})};
  let calls=0;
  const [first,second,third,retired]=[1,2,3,4].map(n=>({ids:["n"+n],url:"https://example.gov.tw/"+n}));
  await check(first,kv,start,async()=>++calls===1?new Response(null,{status:503}):html({1:"a"})());
  await check(second,kv,start,async()=>new Response(null,{status:404}));
  await check(retired,kv,start,html({1:"b"}));
  const report=await summarize([first,second,third],kv,start+295*60000);
  assert.deepEqual(report.counts,{BASELINE:1,UNCHANGED:0,NEEDS_REVIEW:0,FAILED:1,MISSING:1});
  assert.equal(report.recovered,1);
  assert.deepEqual(report.problems.map(x=>x.id),["n2","n3"]);
  assert.deepEqual(values.get("summary/2026-12-16"),report);
  assert.ok(sources.length<=290);
});

test("521 retries once without treating denial or missing files as transient",async()=>{
  const kv=memory();
  let calls=0;
  assert.equal(await check(law,kv,start,async()=>++calls===1?new Response(null,{status:521}):html({1:"a"})()),"BASELINE");
  assert.equal(calls,2);
  assert.equal(kv.rows("report")[0].retryReason,"HTTP_521");
  const latest=kv.rows("latest");
  for(const [code,expected] of [[521,2],[403,1],[404,1],[526,1]]){
    calls=0;
    assert.equal(await check(law,kv,start+1,async()=>{calls++;return new Response(null,{status:code});}),"FAILED");
    assert.equal(calls,expected);
    assert.equal(kv.rows("report")[0].reason,"HTTP_"+code);
    assert.deepEqual(kv.rows("latest"),latest);
  }
});

test("phased dates survive same-day rechecks and the next Taipei day starts fresh",async()=>{
  const kv=memory();
  const first=html({1:"測試"},"115年1月1日施行，第二階段自115年7月1日施行");
  const second=html({1:"測試"},"115年1月1日施行，第二階段自115年8月1日施行");
  await check(law,kv,start,first);
  assert.equal(await check(law,kv,start+1000,second),"NEEDS_REVIEW");
  assert.equal(await check(law,kv,start+3000,second),"UNCHANGED");
  assert.equal(await check(law,kv,start+2000,first),"STALE");
  assert.equal(kv.rows("review").length,1);
  const [review]=kv.rows("review");
  assert.match(review.previousMetadata,/7月1日/);
  assert.match(review.metadata,/8月1日/);
  assert.deepEqual(review.diff,{added:[],removed:[],revised:[]});
  assert.equal(kv.rows("report")[0].status,"NEEDS_REVIEW");
  assert.equal(kv.rows("report")[0].firstDetectedAt,new Date(start+1000).toISOString());
  await check(law,kv,start+86400000,second);
  assert.equal(kv.rows("report")[1].status,"UNCHANGED");
  assert.equal(kv.rows("version").length,2);
});
