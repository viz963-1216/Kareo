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
  const list = limits(settings, today);
  const row = list[Number(kind)];
  const result = row && estimate(row.cap, row.rate, { unit, count }, used);
  const note = result && "CMS " + settings.level + "｜" + row.name + "單項情境，" + unit + " 元 × " + count +
    " 次，預估補助 " + dollars(result.subsidy) + "、自付 " + dollars(result.pay) + "。請核對實際額度與排班（" + version + "）。";
  function reset() {
    price(""); times("1"); spend(""); saved(false); onNote("");
  }
  function field(key: keyof typeof blank) {
    return { value: settings[key], onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
      set({ ...settings, [key]: e.target.value }); reset();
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
      <p>完整期間的制度上限，未計首月比例、跨月結餘或地方加碼。輔具兩組擇一，個別品項另有限額。{list[4].cap && homeCap ? "第二組內居家無障礙改善上限 " + dollars(homeCap) + "。" : ""}</p>
      <dl className="ft-limits">{list.map(item => <div key={item.name}><dt>{item.name}</dt>
        <dd>{item.cap === null ? "待確認" : dollars(item.cap)}{item.rate !== null && " · 自付 " + item.rate + "%"}</dd></div>)}</dl>
      {settings.worker !== "none" && <p>外籍看護或重複補助限制會影響照顧額度及可用項目，此欄暫停推估。請向個管師核對照顧計畫。</p>}
      <label>試算一項已確認可給付的服務<select value={kind} onChange={e => { choose(e.target.value); reset(); }}>{options(kinds.slice(0,3))}</select></label>
      {row.rate === null ? <p>請先確認本項的身分及適用條件。</p> : <>
        <fieldset><legend>同一服務、同一給付期間</legend>
          <label>給付單價（元）<input inputMode="numeric" value={unit} onChange={e => { price(e.target.value); saved(false); onNote(""); }} /></label>
          <label>本期預計次數<input inputMode="numeric" value={count} onChange={e => { times(e.target.value); saved(false); onNote(""); }} /></label>
          <label>同類額度已用金額（未用填 0）<input inputMode="numeric" value={used} onChange={e => { spend(e.target.value); saved(false); onNote(""); }} /></label>
        </fieldset>
        <div role="status">{result ? <p className="ft-total">{note}<br />部分負擔 {dollars(result.copay)} ＋ 超額自費 {dollars(result.over)}<br />推估本期未用額度 {dollars(result.remaining)}</p> :
          "請填非負整數，次數為 1 至 999，已用金額不可超過本期上限。"}</div>
        {note && <button className="button secondary" type="button" onClick={() => { onNote(note); saved(true); }}>加入家庭建議書</button>}
        <p>逐次估算，未含另收費用。此情境獨立於上方報價，請勿重複折抵。未連線查詢政府餘額。</p>
      </>}
    </>}
    {onFile && <p role="status">已加入下方家庭建議書。更改本次條件後請重新加入。</p>}
    <small>知識版次 {version} · {references.map(r => r && <a key={r.id} href={r.source.url} target="_blank" rel="noreferrer">{r.title} ↗ </a>)}</small>
    <FormalAssessmentReminder compact />
  </details>;
}
