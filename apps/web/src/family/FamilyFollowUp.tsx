import {PhoneOutline} from "./ReviewFields";
import { useState } from "react";
import { Link } from "react-router-dom";
import { calendarDays, checks, duties, exportCalendar, nextMonth, people, strains, support, validDate, type Reminder } from "./followUp";
import type { Week } from "./journey";

export function FamilyFollowUp({ week,month,today,onNote }:{
  week:Week; month:string; today:string; onNote:(value:string)=>void;
}) {
  const [assign, setAssign] = useState(duties.map(()=>0));
  const [stress, setStress] = useState<number[]>([]);
  const [review, setReview] = useState<number[]>([]);
  const [date, setDate] = useState(today);
  const [follow, setFollow] = useState(false);
  const [extra, setExtra] = useState<Reminder[]>([]);
  const [when, setWhen] = useState(today);
  const [title, setTitle] = useState("回診");
  const [details, setDetails] = useState(false);
  const [share, setShare] = useState(false);
  const [include, setInclude] = useState(true);
  const [message, setMessage] = useState("");
  const next = nextMonth(date);
  const reminders = follow && validDate(next) ? [...extra,{day:next,title:"照顧服務回顧"}] : extra;
  const events = calendarDays(include ? week : {},month,reminders);
  const team = support(assign);
  const action = (list:string[][],selected:number[]) => selected.map(i=>list[i][0]+" · "+list[i][1]);
  const summary = [
    team.length ? "家庭分工："+team.join("；") : "",
    ...action(strains,stress),
    review.length && validDate(date) ? date+" 服務回顧："+action(checks,review).join("；") : "",
    follow && validDate(next) ? "預計再次回顧："+next : "",
  ].filter(Boolean).join("\n");
  function invalidate() { setShare(false); onNote(""); }
  function checklist(list:string[][], selected:number[], update:(v:number[])=>void) {
    return list.map(([name,hint],i)=><label className="jr-step" key={name}>
      <input type="checkbox" checked={selected.includes(i)} onChange={()=>{
        invalidate(); update(selected.includes(i) ? selected.filter(x=>x!==i) : [...selected,i]);
      }} /><span>{name}{selected.includes(i) && <small>{hint}</small>}</span>
    </label>);
  }
  function download() {
    const link=document.createElement("a");
    const url=URL.createObjectURL(new Blob([exportCalendar(events,details)],{type:"text/calendar;charset=utf-8"}));
    link.href=url; link.download="Kareo-family.ics"; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <>
    <details>
      <summary>家人怎麼分工？誰能替班？</summary>
      <p>每項選一位主要負責人。用代號讓家人討論，不需要輸入姓名。</p>
      <fieldset><legend>目前分工</legend>{duties.map((task,i)=><label key={task}>{task}
        <select value={assign[i]} onChange={e=>{ invalidate(); setAssign(assign.map((v,k)=>k===i ? Number(e.target.value) : v)); }}>
          {people.map((name,k)=><option key={name} value={k}>{name}</option>)}
        </select></label>)}</fieldset>
      {!!team.length && <ul className="ft-note">{team.map(line=><li key={line}>{line}</li>)}</ul>}
    </details>
    <details>
      <summary>照顧者近況 · {stress.length} 項需要討論</summary>
      <p>這段時間有哪些事情讓你感到吃力？以下只供自我檢視，不計算臨床風險分數。</p>
      {checklist(strains,stress,setStress)}
      {!!stress.length && <p>可向 <a href="tel:1966">1966</a> 詢問家庭照顧者支持資源或喘息服務。<Link to="/resources">查詢服務單位</Link></p>}
    </details>
    <details>
      <summary>每月服務回顧與下次提醒</summary>
      <label>回顧日期<input type="date" value={date} onChange={e=>{invalidate();setDate(e.target.value);}} /></label>
      {checklist(checks,review,setReview)}
      <PhoneOutline items={review.map(i=>checks[i][0])}/>
      {review.includes(1) && review.includes(2) && <p>同時有增加與減少需求，請分別向個管師說明項目及時段。</p>}
      {validDate(next) ? <label className="jr-step"><input type="checkbox" checked={follow} onChange={e=>{invalidate();setFollow(e.target.checked);}}/>
        將 {next} 的回顧提醒加入下方行事曆</label> : <p role="alert">請選擇有效的回顧日期。</p>}
    </details>
    {summary && <label className="jr-step"><input type="checkbox" checked={share} onChange={e=>{
      setShare(e.target.checked);onNote(e.target.checked ? summary : "");
    }}/><span>把分工、負荷和回顧結果放入家庭討論清單與建議書<small>預設不加入，調整上述答案後要重新勾選。</small></span></label>}
    <details>
      <summary>家庭行事曆 · {events.length} 筆安排</summary>
      <label className="jr-step"><input type="checkbox" checked={include} onChange={e=>setInclude(e.target.checked)} />帶入週表（{month || "月份待選"}）</label>
      <fieldset><legend>加入單次事項</legend>
        <label>日期<input type="date" value={when} onChange={e=>{setWhen(e.target.value); setMessage("");}}/></label>
        <label>事項<select value={title} onChange={e=>{setTitle(e.target.value);setMessage("");}}>
          {["回診","預約接送","居服到訪","復健","輔具到期","申請補件","看護休假","家人替班"].map(v=><option key={v}>{v}</option>)}
        </select></label>
        <button type="button" className="button secondary" disabled={!validDate(when)} onClick={()=>{
          if(extra.some(e=>e.title===title && e.day===when)) return setMessage("同日已有這項提醒。");
          setExtra([...extra,{day:when,title}]);setMessage("已加入，下載後請匯入自己的行事曆。");
        }}>加入行事曆</button>
      </fieldset>
      <span role="status">{message}</span>
      {extra.map((item,i)=><p key={item.day+item.title}>{item.day} {item.title} <button type="button" className="button secondary"
        aria-label={"移除"+item.day+item.title} onClick={()=>{setExtra(extra.filter((_,k)=>k!==i));setMessage("");}}>移除</button></p>)}
      {!!events.length && <ol className="ft-events">{events.map((item,i)=><li key={i}>{item.day} · {item.title}</li>)}</ol>}
      <label className="jr-step"><input type="checkbox" checked={details} onChange={e=>setDetails(e.target.checked)}/>
        在匯出檔顯示時段及事項名稱（可能含照顧資訊）</label>
      <p>預設只顯示「家庭安排」。下載全天事件後可匯入 Apple 或 Google 行事曆，再設定時間與通知。共用行事曆可能讓其他人看見，請先確認。此處不會代為預約或自動同步。</p>
      <button type="button" className="button secondary" disabled={!events.length} onClick={download}>下載行事曆（.ics）</button>
    </details>
  </>;
}
