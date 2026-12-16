import { useSelection } from "./Selection";
import { RegulationFinder } from "../regulations/RegulationFinder";
import { useState } from "react";
import { Link } from "react-router-dom";
import { KAREOCAR_URL } from "../externalServices";
import { choices, days, glossary, periods, progressCode, restore, search, services, source, steps, toggleSlot, type Week } from "./journey.ts";
import { version } from "./planning";

export function Lookup({ day, onPlan }: { day: string; onPlan: (name:string) => void }) {
  const {picks,edit}=useSelection();
  const [input,set] = useState("");
  const [expanded, show] = useState(false);
  const q = input.trim();
  const {matches,records} = search(q,day);
  const results = q ? matches.map(m => m.entry) : expanded ? glossary : [];
  return <div className="jr-lookup">
    <label>今天想為家人解決什麼問題？
      <input type="search" autoComplete="off" maxLength={160} value={input} placeholder="輸入生活情境、服務或代碼" onChange={e => {set(e.target.value); show(false);}} />
    </label>
    <small>碼別是服務項目的代號，CMS 是長照需要等級。本頁關鍵字比對，請勿輸入姓名、電話或地址。</small>
    <div className="jr-pills">{["洗腎接送","爸爸需要洗澡","看護請假","BA14"].map(s =>
      <button type="button" key={s} onClick={() => {set(s); show(false);}}>{s}</button>)}
      <button type="button" onClick={() => {set(""); show(q ? true : !expanded);}}>{expanded && !q ? "收起碼別" : "常用服務碼別"}</button>
    </div>
    <RegulationFinder key={q} initial={q} />
    {q && <p role="status">常用服務快查找到 {matches.length} 項服務、{records.length} 筆制度資料。{!matches.length && !records.length && "可展開上方法規查詢，搜尋其他碼別與函文。"}</p>}
    {(q || expanded) && <>
      <p>以下是相關詞命中結果，非資格認定。服務範圍及可用組合請和個管師確認。</p>
      {/洗腎|透析|定期.*復健/.test(q) && <p className="ft-note">定期復健或透析不適用 BA14。請分別詢問接送和陪同人力。</p>}
      {results.map(([code,title,,description,index]) => <article className="jr-card" key={code}>
        <h3>{code} · {title}</h3><p>{description}</p>
        {!(code === "BA14" && /洗腎|透析|定期.*復健/.test(q)) &&
          <><button type="button" className="button primary" disabled={!!picks[services[index]]}
            onClick={()=>edit(services[index],{})}>{picks[services[index]]?"已加入本次評估":"加入本次評估"}</button>
          <button className="button secondary" type="button" onClick={() => onPlan(services[index])}>安排{services[index]}</button></>}
        {code === "DA01" && <a href={KAREOCAR_URL} target="_blank" rel="noreferrer"> 查詢 Kareocar 接送 ↗</a>}
      </article>)}
      {!!results.length && <p><a href={source} target="_blank" rel="noreferrer">行政院公報 · 2025/06/19 附表四 ↗</a>　<Link to="/resources">找服務單位</Link></p>}
      {!!records.length && <h3>相關制度 · {version}</h3>}
      {records.slice(0,expanded ? records.length : 3).map(({record:r}) => <article key={r.id} className="jr-card">
        <strong>{r.title}</strong><p>{r.summary}</p>
        <a href={r.source.url} target="_blank" rel="noreferrer">{r.source.title} ↗</a> · 生效 {r.effectiveFrom}
      </article>)}
      {records.length > 3 && <button className="button secondary" type="button" onClick={() => show(!expanded)}>{expanded ? "收合制度資料" : "顯示全部制度資料"}</button>}
      <p><Link to="/info">瀏覽制度與補助</Link> · <button type="button" className="button secondary" onClick={() => {set(""); show(false);}}>清除查詢</button></p>
    </>}
  </div>;
}

export function WeekPlanner({ week, paint, select, month, setMonth, change }: {
  week: Week; paint:string; select:(s:string)=>void; month:string; setMonth:(s:string)=>void; change:(w:Week)=>void;
}) {
  return <>
    <label>試算月份<input type="month" min="1900-01" max="2099-12" value={month} onChange={e => setMonth(e.target.value)} /></label>
    <label>要安排的項目<select value={paint} onChange={e => select(e.target.value)}>{choices.map(c => <option key={c}>{c}</option>)}</select></label>
    <p>點選時段加入「{paint}」，再點一次移除。可安排多項服務。「缺人照顧」會取代該格安排，空白代表未填。</p>
    <div className="jr-week">{days.map((day,d) => <div key={day}><strong>{day}</strong>
      {periods.map((part,p) => {
        const slot = p*7+d;
        const names = week[slot] ?? [];
        return <button type="button" key={part} aria-label={day + part + "，" + (names.join("、") || "未填") + "，切換" + paint}
          aria-pressed={names.includes(paint)} data-gap={names.includes("缺人照顧")}
          onClick={() => change(toggleSlot(week,slot,paint))}>{part}<small>{names.join("、") || "＋"}</small></button>;
      })}
    </div>)}</div>
    <p>每週重複，按當月實際星期數計算。每格每項算一次報價，接送每格算一趟，去回程需分開排。未扣除請假或假日，未送出預約。</p>
    <button className="button secondary" type="button" onClick={() => change({})}>清空週表</button>
  </>;
}

export function Progress({ done, change }: { done:boolean[]; change:(v:boolean[])=>void }) {
  const [entry, set] = useState("");
  const [status, say] = useState("");
  const next = done.indexOf(false);
  const code = progressCode(done);
  return <details>
    <summary>我的長照申請進度 · {done.filter(Boolean).length} / {steps.length}</summary>
    <p>由家屬自行勾選，並未同步政府案件。可跳過已辦項目，依實際流程調整。</p>
    <p className="ft-note" role="status">{next === -1 ? "清單已完成，後續可與服務單位核對安排。" : "下一步建議 · " + steps[next][0]}</p>
    {steps.map(([name,hint],i) => <label className="jr-step" key={name}>
      <input type="checkbox" checked={done[i]} onChange={() => {change(done.map((v,k)=>k===i?!v:v));say("");}} />
      <span>{name}<small>{hint}</small></span></label>)}
    <p><a href="tel:1966">撥打 1966</a> · <a href="https://1966.gov.tw/LTC/cp-6533-70777-207.html" target="_blank" rel="noreferrer">衛福部申請說明 ↗</a> · <Link to="/resources">查服務單位</Link></p>
    <p>離頁前請保留進度碼 <strong>{code}</strong>，只含七個勾選狀態，不含其他資料。</p>
    <button type="button" className="button secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(code); say("已複製進度碼"); }
      catch { say("請選取上方進度碼手動複製。"); }
    }}>複製進度碼</button>
    <label>貼上上次的進度碼<input value={entry} autoComplete="off" maxLength={20} onChange={e => {set(e.target.value);say("");}} /></label>
    <button type="button" className="button secondary" onClick={() => {
      const value = restore(entry);
      if (!value) return say("格式不符，請使用 K1- 開頭加七位 0 或 1。");
      change(value); set(""); say("已還原勾選狀態。");
    }}>用進度碼取代目前勾選</button>
    <p role="status">{status}</p>
  </details>;
}
