import test from "node:test";
import assert from "node:assert/strict";
import { estimate, limits, monthly, orderFromModel, partnerUrl, remote } from "../src/family/planning.ts";

const choice = { level: "2", category: "3", area: "0", worker: "none" };
const day = "2026-12-14";
test("published limits and rates for Taipei", () => {
  const list = limits(choice, day);
  assert.deepEqual(list.map(r => r.cap), [10020,1680,32340,40000,60000]);
  assert.deepEqual(list.map(r => r.rate), [16,30,16,30,30]);
});
test("New Taipei zones and effective date", () => {
  assert.equal(remote.length,6);
  assert.equal(limits({...choice,area:"1"}, day)[1].cap,1840);
  remote.forEach((_,i) => assert.equal(limits({...choice,area:String(i+2)}, day)[1].rate,21));
  assert.equal(limits(choice,"2026-06-30")[4].cap,null);
  assert.equal(limits({...choice,level:"8"},day)[2].cap,48510);
});
test("uncertain eligibility does not create a promise", () => {
  assert.deepEqual(limits({...choice,level:"1"},day),[]);
  assert.equal(limits({...choice,worker:"yes"},day)[0].cap,null);
  assert.equal(limits({...choice,category:""},day)[0].rate,null);
  assert.equal(limits({...choice,area:""},day)[1].cap,null);
});
test("floor each unit and split at the remaining cap", () => {
  assert.deepEqual(estimate(1000,5,{unit:"325",count:"4"},"200"),
    {gross:1300,copay:39,over:500,pay:539,subsidy:761,remaining:0});
  assert.equal(estimate(100,0,{unit:"120",count:"1"},"0")?.pay,20);
  assert.equal(estimate(100,0,{unit:"120",count:"1"},"101"),null);
});
test("no comparison without full quotes", () => {
  assert.equal(monthly(["","0"]),null);
  assert.equal(monthly(["500","200"]),700);
});
test("reject invented or duplicate model actions", () => {
  assert.deepEqual(orderFromModel("2, 0, 1",3),[2,0,1]);
  for (const v of ["0,0","0,2","0","0,1 extra","1,"]) assert.equal(orderFromModel(v,2),null);
});
test("no destination until an official channel is configured", () => {
  for (const v of [undefined,"https://line.me.example.org/test","http://lin.ee/test","https://line.me/?x=1"])
    assert.equal(partnerUrl(v),"");
  assert.equal(partnerUrl("https://lin.ee/example"),"https://lin.ee/example");
});
