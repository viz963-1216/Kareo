import { periods, type Week } from "./journey.ts";

export const duties = ["日常起居","備餐與家務","就醫與接送","費用與申請","臨時替班"];
export const people = ["未確認","家人 A","家人 B","家人 C","親友","服務單位","沒有人"];
export const strains = [
  ["睡眠或休息受到影響","和家人確認能固定輪替的休息時段。"],
  ["工作和照顧難以兼顧","把上班時段對照週表，先安排重疊時段的人力。"],
  ["長期沒有自己的時間","詢問喘息服務及可安排的時段。"],
  ["臨時有事找不到替手","先確認一位替班人選和備用聯絡窗口。"],
  ["費用讓家人感到吃力","核對帳單、部分負擔與可申請的補助。"],
];
export const checks = [
  ["日常狀況有變化","和原照護團隊討論是否需要重新評估。"],
  ["需要增加服務","列出新增的時段與項目，詢問可用人力。"],
  ["想減少或暫停服務","確認異動起算日與取消費用。"],
  ["想更換服務人員或單位","向個管師說明原因，確認交接日期。"],
  ["新增輔具需求","聯絡輔具中心，先確認評估與租借。"],
  ["新增交通需求","核對往返日期、輪椅及陪同需求。"],
];

export function support(assign: number[]) {
  const lines = assign.flatMap((person,i) => person ? [duties[i] + "：" + people[person]] : []);
  if (!lines.length) return [];
  const active = assign.slice(0,4);
  for (const person of [1,2,3]) {
    if (active.filter(v=>v===person).length >= 3)
      lines.push(people[person] + "負責三項以上，建議討論分工。");
  }
  const gaps = duties.filter((_,i)=>assign[i] === 6 || !assign[i]);
  if (gaps.length) lines.push("待確認人力：" + gaps.join("、"));
  if ([1,2,3].includes(assign[4]) && active.includes(assign[4])) lines.push("替班者也有固定任務，請確認是否撞期。");
  return lines;
}

export function validDate(day:string) {
  return /^(19|20)\d\d-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0,10) === day;
}
export function nextMonth(day:string) {
  if (!validDate(day)) return "";
  const d = new Date(day);
  const last = new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+2,0));
  last.setUTCDate(Math.min(d.getUTCDate(),last.getUTCDate()));
  return last.toISOString().slice(0,10);
}

export type Reminder = { day:string; title:string };
export function calendarDays(week: Week, month:string, extra: Reminder[]) {
  const events: Reminder[] = [];
  for (let i=1; i<=31; i++) {
    const day = month + "-" + String(i).padStart(2,"0");
    if (!validDate(day)) continue;
    const weekday = (new Date(day).getUTCDay()+6)%7;
    periods.forEach((period,p) => {
      const names = week[p*7+weekday];
      if (names?.length) events.push({day,title:period + "｜" + names.join("、")});
    });
  }
  return [...events,...extra.filter(e=>validDate(e.day))].sort((a,b)=>a.day.localeCompare(b.day));
}

// RFC 5545 physical lines are limited by UTF-8 bytes, including continuation spaces.
function fold(text:string) {
  let line = "", bytes = 0;
  const encoder = new TextEncoder();
  for (const c of text) {
    const width = encoder.encode(c).length;
    if (bytes+width>75) { line+="\r\n "; bytes=1; }
    line+=c; bytes+=width;
  }
  return line;
}
export function exportCalendar(events:Reminder[], detailed:boolean, stamp=new Date()) {
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Kareo//Care Planner//ZH","CALSCALE:GREGORIAN"];
  const ids = new Map<string,number>();
  for (const {day,title} of events) {
    if (!validDate(day)) continue;
    const date=day.replaceAll("-","");
    const n=(ids.get(date) ?? 0)+1;
    ids.set(date,n);
    const safe=(detailed ? title : "家庭安排").replaceAll("\\","\\\\").replace(/[\r\n]+/g," ").replace(/[,;]/g,c=>"\\"+c);
    lines.push("BEGIN:VEVENT","UID:kareo-"+date+"-"+n+"@family.invalid",
      "DTSTAMP:"+stamp.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z",
      "DTSTART;VALUE=DATE:"+date,"CLASS:PRIVATE","SUMMARY:"+safe,"END:VEVENT");
  }
  return [...lines,"END:VCALENDAR",""].map(fold).join("\r\n");
}

export function adjustedMonth(cap:number, start:string, month:string, carry:string) {
  if (!validDate(start) || !validDate(month+"-01") || !/^\d{1,7}$/.test(carry)) return null;
  const date=new Date(start);
  const [year,m]=month.split("-").map(Number);
  const distance=(year-date.getUTCFullYear())*12 + m-1-date.getUTCMonth();
  if (distance<0) return null;
  const days=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  const first=Math.ceil(cap*(days-date.getUTCDate()+1)/days);
  const index=distance%6;
  const ceiling=distance<6 ? (index ? first+(index-1)*cap : 0) : index*cap;
  if (Number(carry)>ceiling) return null;
  const current=distance===0 ? first : cap;
  return {current,total:current+Number(carry),index:index+1};
}
