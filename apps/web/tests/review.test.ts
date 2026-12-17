import test from "node:test";
import assert from "node:assert/strict";
import {serviceLine,coverage,callText} from "../src/family/review.ts";

test("compare only matching, known periods and independent services",()=>{
  const bath={status:"使用中",want:"3",actual:"1",unit:"每週",period:"每週",reason:"時段不合"};
  assert.match(serviceLine("沐浴",bath),/每週差 2 次，時段不合/);
  assert.doesNotMatch(serviceLine("交通接送",{...bath,actual:"3",reason:"已足夠"}),/差|時段不合/);
  for(const delta of [{actual:"4"},{actual:""},{period:"每月"},{period:"不固定"},{status:"尚在等候"},{status:"未知"},{status:"未使用"}])
    assert.doesNotMatch(serviceLine("沐浴",{...bath,...delta}),/差/);
  assert.match(serviceLine("沐浴",{...bath,actual:"0"}),/差 3 次/);
  assert.doesNotMatch(serviceLine("輔具租借",bath),/次/);
});
test("only a confirmed, distinct substitute clears a gap",()=>{
  const slot={main:"家人 A",first:"無法到場",backup:"家人 B",second:"偶爾能幫"};
  assert.equal(coverage(slot),"待確認");
  assert.equal(coverage({...slot,second:"確認到場"}),"已確認有人");
  assert.equal(coverage({...slot,second:"無法到場"}),"確定缺人");
  assert.match(coverage({...slot,backup:slot.main}),/相同/);
  assert.equal(coverage({}),"待確認");
});
test("phone preview is optional, unique and reflects removals",()=>{
  assert.equal(callText([],{}),"");
  const text=callText(["需要增加服務","新增交通需求"],{adjust:"新增交通需求"});
  assert.equal(text.split("新增交通需求").length,2);
  assert.match(text,/尚未聯繫[\s\S]*需要增加服務[\s\S]*何時方便回覆/);
  assert.doesNotMatch(callText(["需要增加服務"],{}),/交通/);
});
