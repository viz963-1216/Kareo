import test from "node:test";
import assert from "node:assert/strict";
import { support, calendarDays, exportCalendar, nextMonth, adjustedMonth, validDate } from "../src/family/followUp.ts";
import { limits } from "../src/family/planning.ts";
test("assignment concentration, missing cover and conflicting shifts",()=>{
  assert.deepEqual(support([0,0,0,0,0]),[]);
  const text = support([1,1,1,6,1]).join("");
  for(const term of ["三項以上","費用與申請","撞期"]) assert.ok(text.includes(term));
});
test("monthly check-in uses last day if the date does not exist",()=>{
  assert.equal(nextMonth("2028-01-31"),"2028-02-29");
  assert.equal(nextMonth("2026-12-31"),"2027-01-31");
  assert.equal(nextMonth("2026-01-31"),"2026-02-28");
  assert.equal(validDate("2026-02-29"),false);
});
test("calendar carries only selected days and one-off reminders",()=>{
  const events=calendarDays({1:["交通接送"],15:["交通接送"]},"2026-12",[{day:"2027-01-01",title:"回診"}]);
  assert.equal(events.length,11);
  assert.equal(events[0].day,"2026-12-01");
  const ics=exportCalendar(events,false);
  assert.equal(new Set(ics.match(/^UID:.+/gm)).size,11);
  assert.ok(!ics.includes("回診")&&!ics.includes("交通"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(exportCalendar(events,true).includes("下午｜交通接送"));
});
test("no forged ICS entries and UTF-8 line folding",()=>{
  const ics=exportCalendar([{day:"2026-12-01",title:"測試".repeat(50)+"\nBEGIN:VEVENT"}],true);
  assert.equal(ics.match(/^BEGIN:VEVENT/gm)?.length,1);
  assert.ok(ics.split("\r\n").every(line=>Buffer.byteLength(line)<=75));
});
test("partial first month, six-month window and leap year",()=>{
  const run=(month:string,carry:string)=>adjustedMonth(1000,"2028-02-29",month,carry);
  assert.deepEqual(run("2028-02","0"),{current:35,total:35,index:1});
  assert.equal(run("2028-03","36"),null);
  assert.equal(run("2028-07","4035")?.total,5035);
  assert.equal(run("2028-08","1"),null);
  assert.equal(run("2028-08","0")?.index,1);
  assert.equal(run("2028-01","0"),null);
  assert.equal(run("2028-02",""),null);
});
test("confirmed restricted amounts are opt-in and cannot raise the ceiling",()=>{
  const s={level:"2",category:"3",area:"0",worker:"yes"};
  assert.equal(limits(s,"2026-12-14","3006")[0].cap,3006);
  assert.equal(limits(s,"2026-12-14","3006")[0].rate,16);
  assert.equal(limits(s,"2026-12-14","10021")[0].cap,null);
  assert.equal(limits(s,"2026-12-14","")[0].cap,null);
});
