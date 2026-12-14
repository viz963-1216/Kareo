import { adjustedMonth } from "./followUp";
import { useState } from "react";
import { FormalAssessmentReminder } from "../components/FormalAssessmentReminder";
import { areas, homeCap, blank, estimate, kinds, limits, references, version } from "./planning";

const dollars = (n: number) => n.toLocaleString("zh-TW") + " 元";
const options = (names: string[], start = 0) => names.map((name, i) =>
  <option key={name} value={String(start+i)}>{name}</option>);

export function Benefits({ onNote }: { onNote: (value: string) => void }) {
  const [onFile, saved] = useState(false);
  const [settings, set] = useState(blank);
  const [kind, choose] = useState("0");
  const [unit, price] = useState("");
  const [count, times] = useState("1");
  const [used, spend] = useState("");
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(new Date());
  const [confirmed, confirmCap] = useState("");
  const [period, enablePeriod] = useState(false);
  const [start, setStart] = useState("");
  const [month, setMonth] = useState(today.slice(0,7));
  const [carry, setCarry] = useState("");
  const list = limits(settings, today, confirmed);
  const row = list[Number(kind)];
  const optional = kind === "1" || (kind === "0" && settings.worker === "none");
  const adjusted = optional && period && row && row.cap !== null ? adjustedMonth(row.cap,start,month,carry) : null;
  const cap = optional && period ? adjusted?.total ?? null : row?.cap;
  const result = row && estimate(cap, row.rate, { unit, count }, used);
  const note = result && "CMS " + settings.level + "｜" + row.name + (adjusted ? "（" + month + "，含已確認結餘 " + carry + " 元）" : "") + (kind === "0" && settings.worker === "yes" ? "（依自行填入的限制後額度）" : "") + "單項情境，" + unit + " 元 × " + count +
    " 次，預估補助 " + dollars(result.subsidy) + "、自付 " + dollars(result.pay) + "。請核對實際額度與排班（" + version + "）。";
  function reset() {
    enablePeriod(false); setStart(""); setMonth(today.slice(0,7)); setCarry("");
    price(""); times("1"); spend(""); saved(false); onNote("");
  }
  function field(key: keyof typeof blank) {
    return { value: settings[key], onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
      confirmCap(""); set({ ...settings, [key]: e.target.value }); reset();
    } };
  }
  return <details>
    <summary>已知道 CMS 等級，想估算補助與自付</summary>
    <p>依照管中心通知選擇。尚未評估可先用假設等級比較，這裡不判定失能等級。</p>
    <fieldset><legend>試算條件</legend>
      <label>長照等級<select {...field("level")}><option value="">尚未選擇</option>{options(Array.from({ length: 7 }, (_, i) => "CMS " + (i + 2)), 2)}</select></label>
      <label>長照身分<select {...field("category")}><option value="">不確定，僅看額度</option>{options(["第一類","第二類","第三類"], 1)}</select></label>
      <label>服務地區<select {...field("area")}><option value="">請選擇交通分區</option>{options(areas)}</select></label>
      <label>外籍看護或幫傭<select {...field("worker")}><option value="">待確認</option><option value="none">未聘且無重複補助限制</option><option value="yes">已聘或有限制</option></select></label>
    </fieldset>
    {settings.level && !list.length && <p role="alert">資料未生效或不完整，請洽 1966。</p>}
    {!!list.length && <>
      <p>下表列完整期間額度或自行填入的限制後額度，首月和結餘請在下方另行試算。輔具兩組擇一，個別品項另有限額。{list[4].cap && homeCap ? "第二組內居家無障礙改善上限 " + dollars(homeCap) + "。" : ""}</p>
      <dl className="ft-limits">{list.map(item => <div key={item.name}><dt>{item.name}</dt>
        <dd>{item.cap === null ? "待確認" : dollars(item.cap)}{item.rate !== null && " · 自付 " + item.rate + "%"}</dd></div>)}</dl>
      {settings.worker === "yes" && <>
        <p>聘有外看等情形的照顧額度另有限制，請依個管師確認的當月額度填寫，僅試算可使用的非居家照顧項目。此項不另加結餘。若當月有轉換或不足月，請先取得調整後金額。</p>
        <label>限制後當月照顧及專業服務額度（元，不含結餘，已按起算日調整）
          <input inputMode="numeric" value={confirmed} onChange={e=>{confirmCap(e.target.value);reset();}} /></label>
        {confirmed && list[0].cap === null && <p role="alert">請核對金額，不得高於該等級完整月額度。</p>}
      </>}
      <label>試算一項已確認可給付的服務<select value={kind} onChange={e => { choose(e.target.value); reset(); }}>{options(kinds.slice(0,3))}</select></label>
      {row.rate === null ? <p>請先確認本項的身分及適用條件。</p> : <>
        {optional && <>
          <label className="jr-step"><input type="checkbox" checked={period} onChange={e=>{reset();enablePeriod(e.target.checked);}}/>試算首月比例或同一期結餘</label>
          {period && <fieldset onChange={()=>{saved(false);onNote("");spend("");}}>
            <legend>月額度調整 · {row.name}</legend>
            <label>首期確認起算日<input type="date" value={start} onChange={e=>{setStart(e.target.value);setCarry("");}} /></label>
            <label>試算月份<input type="month" value={month} onChange={e=>{setMonth(e.target.value);setCarry("");}} /></label>
            <label>同一期同類別可用結餘（元，沒有填 0）<input inputMode="numeric" value={carry} onChange={e=>setCarry(e.target.value)} /></label>
            <p className="full-row">適用於等級、分區及資格未改變的情境。起算日算入首月，以當月日數按比例估算並向上取整。每六個月重新起算，首月結餘請填 0。複評、轉換或中斷請洽照管中心。</p>
            <p role="status" className="full-row">{adjusted ? "本期第 " + adjusted.index + " 個月 · 當月 " + dollars(adjusted.current) + "，加上結餘共 " + dollars(adjusted.total) :
              "請確認日期、月份及結餘。試算月份不得早於起算月，結餘不得超過同一期先前額度。"}</p>
          </fieldset>}
        </>}
        <fieldset><legend>同一服務、同一給付期間</legend>
          <label>給付單價（元）<input inputMode="numeric" value={unit} onChange={e => { price(e.target.value); saved(false); onNote(""); }} /></label>
          <label>本期預計次數<input inputMode="numeric" value={count} onChange={e => { times(e.target.value); saved(false); onNote(""); }} /></label>
          <label>{optional && period ? "本月已用金額（勿重複扣前月）" : "同類額度已用金額（未用填 0）"}<input inputMode="numeric" value={used} onChange={e => { spend(e.target.value); saved(false); onNote(""); }} /></label>
        </fieldset>
        <div role="status">{result ? <p className="ft-total">{note}<br />部分負擔 {dollars(result.copay)} ＋ 超額自費 {dollars(result.over)}<br />推估本期未用額度 {dollars(result.remaining)}</p> :
          "請填非負整數，次數為 1 至 999，已用金額不可超過本期上限。"}</div>
        {note && <button className="button secondary" type="button" onClick={() => { onNote(note); saved(true); }}>加入家庭建議書</button>}
        <p>逐次估算，未含另收費用。此情境獨立於上方報價，請勿重複折抵。未連線查詢政府餘額。</p>
      </>}
    </>}
    {onFile && <p role="status">已加入下方家庭建議書。更改本次條件後請重新加入。</p>}
    <small><a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode=L0070059" target="_blank" rel="noreferrer">給付辦法第 10、12、13 條 ↗</a> · 知識版次 {version} · {references.map(r => r && <a key={r.id} href={r.source.url} target="_blank" rel="noreferrer">{r.title} ↗ </a>)}</small>
    <FormalAssessmentReminder compact />
  </details>;
}
