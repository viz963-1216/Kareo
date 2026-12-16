import assert from "node:assert/strict";
import test from "node:test";
import { indexEntries, lookup } from "../src/regulations/indexing.ts";
import catalog from "../src/regulations/catalog.json" with {type:"json"};
import bodies from "../src/regulations/bodies.json" with {type:"json"};

const index=indexEntries(catalog,bodies);
test("legal inventory: pinned 2026-12 snapshot and independent source links",()=>{
  const ids=new Set(catalog.map(r=>r.id));
  assert.equal(ids.size,catalog.length);
  for(const id of Object.keys(bodies)) assert.ok(ids.has(id));
  for(const [kind,size] of Object.entries({"條文":813,"碼別":166,"函釋與附件":158,"附表":34}))
    assert.equal(catalog.filter(r=>r.kind===kind).length,size);
  assert.equal(new Set(catalog.filter(r=>r.kind==="條文").map(r=>r.group)).size,34);
  for(const {row,body} of index){
    for(const href of [row.url,row.direct].filter(Boolean)) {
      const u=new URL(href!);assert.equal(u.protocol,"https:");assert.ok(u.hostname.endsWith(".gov.tw"));
    }
    if(row.kind==="條文"||row.kind==="碼別") assert.ok(body.trim(),row.id);
    if(row.kind==="函釋與附件") assert.doesNotMatch(body,/[@＠]|09\d{8}|[A-Z][12]\d{8}/);
  }
});
test("law title, Chinese and Arabic article numbers point to same text",()=>{
  for(const q of ["給付辦法 第 10 條","長期照顧服務申請及給付辦法第十條"]){
    const hit=lookup(index,q,"條文","長期照顧服務申請及給付辦法")[0];
    assert.equal(hit.row.no,"第10條");assert.match(hit.body,/外國人/);
  }
  assert.equal(lookup(index,"第12條之1","條文","老人福利法")[0].row.no,"第12-1條");
});
test("suffixes are significant, including distinct official letter numbers",()=>{
  for(const code of ["BA09","BA09a","BA17d1","EI05","DA01"])
    assert.equal(lookup(index,code.toLowerCase(),"碼別")[0].row.id,code);
  for(const n of ["1151960325","1151960325A"]) {
    const result=lookup(index,n,"函釋與附件");
    assert.equal(result.length,1);assert.ok(result[0].row.no.includes(n+"號"));
  }
  assert.equal(lookup(index,"ＢＡ１４","碼別")[0].row.id,"BA14");
});
test("multi-term matches precede partial hits, missing bodies stay empty",()=>{
  const results=lookup(index,"洗腎 接送","碼別");
  assert.ok(results.some(x=>x.row.id==="DA01" && x.matched===2));
  assert.equal(results[0].matched,2);
  assert.equal(lookup(index,"","函釋與附件","",true).length,47);
  assert.equal(lookup(indexEntries(catalog,{}),"","全部","",true).length,0);
});

import topics from "../src/regulations/topics.json" with {type:"json"};
test("public search links to relevant official articles without displaying draft transcriptions",()=>{
  const publicRows=indexEntries(catalog,{},topics);
  const hits=lookup(publicRows,"洗腎 接送","碼別");
  assert.ok(hits.some(h=>h.row.id==="DA01" && !h.body && h.matched===2));
  assert.equal(lookup(publicRows,"外籍看護","條文","長期照顧服務申請及給付辦法")[0].row.no,"第10條");
});

import local from "../src/regulations/local.json" with {type:"json"};
import letters from "../src/regulations/letters.json" with {type:"json"};
import { addLetters } from "../src/regulations/indexing.ts";
const combined=[...local,...addLetters(catalog,letters)];
const publicIndex=indexEntries(combined,{},topics);
test("regional directory covers 22 jurisdictions and uses official sources",()=>{
  assert.equal(new Set(local.map(r=>r.group)).size,22);
  assert.equal(new Set(local.map(r=>r.url)).size,32);
  assert.equal(new Set(combined.map(r=>r.id)).size,1243);
  for(const r of publicIndex) for(const url of [r.row.url,r.row.direct]) if(url)
    assert.match(url,/^https:\/\/[\w.-]+\.gov\.(tw|taipei)\//);
  assert.ok(lookup(publicIndex,"台北 輔具","地方規定與服務","臺北市").some(h=>h.matched===2));
  assert.equal(lookup(publicIndex,"DA01","地方規定與服務","新北市").length,1);
});
test("supplemental references match original document numbers without publishing text",()=>{
  assert.equal(lookup(publicIndex,"","函釋與附件").length,198);
  assert.equal(lookup(publicIndex,"","函釋與附件").filter(h=>h.row.direct).length,125);
  assert.equal(new Set(letters.refs.map(r=>r.id)).size,67);
  assert.ok(lookup(publicIndex,"BA13","函釋與附件").some(h=>h.row.title.includes("洗腎") && h.row.direct));
  for(const ref of letters.refs) {
    const h=publicIndex.find(x=>x.row.id===ref.id)!;
    assert.equal(h.row.no,ref.no);
    assert.equal(h.row.direct,ref.direct);
    assert.equal(h.body,"");
    assert.equal(addLetters([{...h.row,no:"其他文號",direct:undefined}],letters).at(-1)?.direct,undefined);
  }
  assert.ok(lookup(publicIndex,"FA23","函釋與附件","115 年").some(h=>h.row.no.includes("1151962636") && h.row.direct));
});

test("every public letter has a document or matched official directory location",()=>{
  const rows=combined.filter(r=>r.kind==="函釋與附件");
  assert.equal(rows.filter(r=>r.locator).length,108);
  for(const r of rows) assert.ok(r.direct || (r.locator && r.url.includes("#:~:text=")),r.id);
  assert.match(rows.find(r=>r.id==="notice-67")!.locator!,/110 年彙整檔/);
  assert.match(rows.find(r=>r.id==="notice-116")!.url,/1966\.gov\.tw/);
  for(const loc of letters.locations){
    const row=rows.find(r=>r.id===loc.id)!;
    assert.equal(addLetters([{...row,title:"其他",locator:undefined}],letters).at(-1)?.locator,undefined);
  }
});

test("original documents, annual archives and directory-only entries remain distinct",()=>{
  const rows=combined.filter(r=>r.kind==="函釋與附件");
  assert.equal(rows.filter(r=>r.document?.endsWith(".zip")).length,100);
  assert.deepEqual(rows.filter(r=>!r.direct&&!r.document).map(r=>r.id),["notice-156"]);
  for(const r of rows.filter(r=>r.direct||r.document)) assert.match(r.direct||r.document||"",/^https:\/\/[\w.-]+\.gov\.tw\//);
  assert.ok(rows.find(r=>r.id==="notice-2")!.document!.includes("1151962402"));
  assert.match(decodeURIComponent(rows.find(r=>r.id==="notice-67")!.document!),/110年衛福部/);
});

test("alternative archives preserve the original reference and official document number",()=>{
  const alternatives=combined.filter(r=>r.direct && r.locator);
  assert.equal(alternatives.length,35);
  for(const entry of alternatives){
    assert.ok(entry.no.includes(decodeURIComponent(entry.url.split("#:~:text=")[1])));
    assert.ok(entry.direct?.startsWith("https://"));
  }
});
