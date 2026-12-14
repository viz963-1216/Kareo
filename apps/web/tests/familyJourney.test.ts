import assert from "node:assert/strict";
import test from "node:test";
import { search, schedule, toggleSlot, restore, progressCode, glossary, services } from "../src/family/journey.ts";
const day = "2026-12-14";
test("Chinese scenarios, codes and synonyms", () => {
  assert.equal(search("爸爸需要洗澡",day).matches[0].entry[0],"BA07");
  assert.equal(search("ｂａ１４",day).matches[0].entry[0],"BA14");
  assert.equal(search("BA140",day).matches.length,0);
  assert.equal(search("媽媽每週洗腎三次，需要接送",day).matches[0].entry[0],"DA01");
  assert.ok(search("血液透析",day).records.some(r => r.record.category==="TRANSPORTATION" || r.record.summary.includes("透析")));
  assert.ok(search("台北 輔具",day).records[0].record.title.includes("臺北"));
  assert.equal(search("   ",day).records.length,0);
});
test("all codes map one-to-one to planning labels",()=>{
  assert.deepEqual(glossary.map(row => services[row[4]]).sort(), [...services].sort());
});
test("2026 December has five Tuesdays, four Mondays and two trips on Tuesday",()=>{
  const p=schedule({0:["備餐"],1:["交通接送","陪同就醫"],15:["交通接送"]},"2026-12");
  assert.deepEqual(p?.counts,{"備餐":4,"交通接送":10,"陪同就醫":5});
});
test("leap years and invalid dates",()=>{
  assert.equal(schedule({3:["備餐"]},"2024-02")?.counts["備餐"],5);
  assert.equal(schedule({3:["備餐"]},"2025-02")?.counts["備餐"],4);
  assert.equal(schedule({},"2025-13"),null);
  assert.equal(schedule({},""),null);
});
test("gaps replace assigned slots and never count as paid services",()=>{
  const a=toggleSlot({0:["家人照顧","備餐"]},0,"缺人照顧");
  assert.deepEqual(schedule(a,"2026-12")?.gaps,["週一上午"]);
  assert.deepEqual(schedule(a,"2026-12")?.counts,{});
  const b=toggleSlot(a,0,"交通接送");
  assert.deepEqual(b[0],["交通接送"]);
  assert.deepEqual(toggleSlot(b,0,"交通接送"),{});
});
test("all seven-step combinations restore without including personal data",()=>{
  for(let n=0;n<128;n++){
    const states=Array.from({length:7},(_,i)=>Boolean(n&(1<<i)));
    assert.deepEqual(restore(progressCode(states)),states);
  }
  for(const code of ["K1-101111","K1-1111112","K1-0000000x","K2-0000000"]) assert.equal(restore(code),null);
});

test("city-qualified queries keep only the requested city and national sources",()=>{
  for (const [q,excluded] of [["台北 輔具","NEW_TAIPEI"],["新北市 接送","TAIPEI"]]) {
    const {records}=search(q,day);
    assert.ok(records.length);
    assert.ok(records.every(r=>r.record.jurisdiction!==excluded));
  }
});
