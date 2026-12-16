import {useState} from "react";
import {callText,coverage,serviceLine,type Rows,type Row} from "./review.ts";
import {days,periods,type Week} from "./journey.ts";
import {people} from "./followUp";

function field(row:Row,save:(r:Row)=>void){
  return (key:string,label:string,values:string[])=><label>{label}
    <select value={row[key]||""} onChange={e=>save({...row,[key]:e.target.value})}>
      <option value="">待確認</option>{values.map(x=><option key={x}>{x}</option>)}
    </select></label>;
}

export function ServiceDetails({names,rows,set}:{names:string[];rows:Rows;set:(v:Rows)=>void}){
  const period=["每週","每月","不固定"];
  return <section><h3>各項服務使用情形（選填）</h3>
    <p>填家庭實際使用量，不代表核定量。未填與零次分開記錄。</p>
    {names.map(name=>{
      const r=rows[name];
      if(!r) return <button type="button" className="button secondary" key={name} onClick={()=>set({...rows,[name]:{}})}>補充{name}</button>;
      function save(v:Row){set({...rows,[name]:v});}
      const pick=field(r,v=>{
        if(v.status!=="使用中"){delete v.actual;delete v.period;}
        save(v);
      });
      const count=(key:string,label:string)=><label>{label}<input type="text" inputMode="numeric" maxLength={3} value={r[key]||""}
        onChange={e=>{if(/^\d{0,3}$/.test(e.target.value))save({...r,[key]:e.target.value});}}/></label>;
      return <fieldset key={name}><legend>{name}</legend><div className="care-fields">
        {pick("status","使用狀態",["使用中","未使用","尚在等候","未知"])}
        {!name.includes("輔具") && <>
          {pick("unit","期望期間",period)}{count("want","期望次數")}
          {r.status==="使用中" && <>{pick("period","實際期間",period)}{count("actual","實際次數")}</>}
        </>}
        {pick("reason","落差原因",["已足夠","時段不合","人力不足","費用負擔","尚無單位"])}
        {pick("request","希望協助",["調整時段","增加次數","媒合服務","確認費用","暫不調整"])}
      </div><p>{serviceLine(name,r)}</p>
      <button type="button" className="button secondary" onClick={()=>{const next={...rows};delete next[name];set(next);}}>移除{name}明細</button></fieldset>;
    })}
  </section>;
}

export const slotName=(n:number)=>days[n%7]+periods[Math.floor(n/7)];
export function ShiftFields({week,rows,set}:{week:Week;rows:Rows;set:(r:Rows)=>void}){
  const state=["確認到場","偶爾能幫","無法到場"];
  const team=people.slice(1,-1);
  return <section><h3>週表替班確認</h3>
    {!Object.keys(week).length && <p>先在週表選取需要照顧的時段。未填的時段不判定缺人。</p>}
    {Object.keys(week).map(k=>{
      const r=rows[k]||{};
      const pick=field(r,v=>{
        if(v.main!==r.main) delete v.first;
        if(v.backup!==r.backup) delete v.second;
        set({...rows,[k]:v});
      });
      return <fieldset key={k}><legend>{slotName(+k)} · {coverage(r)}</legend>
        <div className="care-fields">{pick("main","主要協助者",team)}{pick("first","主要協助者可否到場",state)}
        {pick("backup","替手",team)}{pick("second","替手可否到場",state)}</div>
      </fieldset>;
    })}
  </section>;
}

export function PhoneOutline({items}:{items:string[]}){
  const [row,set]=useState<Row>({});
  const [message,notify]=useState("");
  const pick=field(row,v=>{set(v);notify("");});
  const text=callText(items,row);
  return <section><h3>準備電訪（選填）</h3><div className="care-fields">
    {pick("change","近期改變",["照顧人力減少","近期出院","需要更多協助","服務時間改變"])}
    {pick("service","受影響服務",["居家照顧","接送","喘息","日間照顧","輔具"])}
    {pick("adjust","希望調整",["需要增加服務","新增交通需求","更換時段","調整服務人力"])}
    <label>希望回覆日期<input type="date" value={row.date||""} onChange={e=>{set({...row,date:e.target.value});notify("");}}/></label>
  </div>
  {text && <><p className="ft-note" style={{whiteSpace:"pre-line"}}>{text}</p>
    <button type="button" className="button secondary" onClick={async()=>{
      try {await navigator.clipboard.writeText(text);notify(text);}
      catch {notify("manual");}
    }}>單獨複製電訪提綱</button>
    <span role="status">{message===text?"已複製":message==="manual"?"請手動選取上方文字複製":""}</span></>}
  </section>;
}
