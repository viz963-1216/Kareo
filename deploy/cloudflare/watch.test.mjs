import {test} from "node:test";
import assert from "node:assert/strict";
import {registry} from "./sources.mjs";
import {check,slot,articleMap} from "./watch.mjs";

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
