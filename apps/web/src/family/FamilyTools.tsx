import { Benefits } from "./Benefits";
import { Equipment, Compare } from "./Comparisons";
import { Advice } from "./Advice";
import { useState } from "react";
import { Link } from "react-router-dom";
import { KAREOCAR_URL } from "../externalServices";
import { FormalAssessmentReminder } from "../components/FormalAssessmentReminder";
import type { CareNeed } from "../types/api";
import { budget, subtotal, type Quote } from "./budget";
import "./family.css";

const services = ["協助沐浴", "備餐", "家務協助", "陪同就醫", "交通接送", "喘息照顧"];
const guides = [
  ["洗澡時站不久", "沐浴椅、浴室扶手", "浴室門寬和地面高低差會影響哪些款式？能否安排到宅評估？"],
  ["夜間如廁不便", "便盆椅、馬桶增高器", "床邊空間能否容納椅子？起身時需要怎樣的支撐？"],
  ["床和輪椅之間移位困難", "移位板、移位機", "能否先評估移位方式、床下空間，並示範操作？"],
  ["出門需要協助", "助行器、輪椅", "能否先試用？如何確認尺寸和上下車方式？"],
  ["家門口有階梯", "斜坡板、爬梯服務", "能否到場量測高差、坡度和迴轉空間？"],
] as const;
const shifts = ["上午", "下午", "晚間", "夜間", "週末"];
const topics: Record<CareNeed, string> = {
  HOME_CARE: "居家照顧", HOME_MEDICAL_NURSING: "居家醫療與護理",
  ASSISTIVE_DEVICE: "輔具與居家環境", TRANSPORTATION: "交通接送",
};
const money = (n: number) => n.toLocaleString("zh-TW") + " 元";

export function FamilyTools({ needs = [], located = false }: { needs?: readonly CareNeed[]; located?: boolean }) {
  const [scenario, setScenario] = useState("");
  const [comparison, setComparison] = useState("");
  const [generation, reset] = useState(0);
  const [rows, setRows] = useState<Record<string, Quote>>({});
  const [discount, setDiscount] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [copied, setCopied] = useState("");
  const entries = Object.entries(rows);
  const bill = budget(Object.values(rows), discount);
  const total = "error" in bill ? bill.error :
    "每月合計 " + money(bill.gross) + (bill.net === null ? "（折抵待確認）" :
      "，折抵 " + money(Number(discount)) + "，預估自付 " + money(bill.net));
  const aids = guides.filter(([name]) => picked.includes(name));
  const gaps = shifts.filter(name => picked.includes(name));
  const transport = !!rows["交通接送"] || needs.includes("TRANSPORTATION") || picked.includes("家門口有階梯") || picked.includes("出門需要協助");
  const resource = located && needs.includes("ASSISTIVE_DEVICE") ? "/recommendations/ASSISTIVE_DEVICE" : "/resources";
  const actions = new Set(needs);
  if (aids.length) actions.add("ASSISTIVE_DEVICE");
  if (transport) actions.add("TRANSPORTATION");
  if (gaps.length || entries.some(([name]) => name !== "交通接送")) actions.add("HOME_CARE");
  const note = [
    "Kareo 家庭討論清單｜初步預估，請向 1966 或照管中心確認服務與補助。",
    needs.length && "初評建議討論：" + needs.map(n => topics[n]).join("、"),
    gaps.length && "缺人照顧：" + gaps.join("、") + "。哪些時段可安排居服或喘息？有臨時替代人力嗎？",
    ...aids.map(([name, aid, question]) => name + "｜想了解" + aid + "。" + question),
    aids.length && "購買或租借前要先申請嗎？評估、運送和安裝如何收費？",
    ...entries.map(([name, row]) => name + "：" + (subtotal(row) === null ? "待確認單價或次數" : row.unit + " 元 × " + row.count + " 次／月")),
    entries.length && total,
    scenario, comparison && "替代方案（請勿合計）：" + comparison,
    transport && "接送是否包含上下樓、輪椅及陪同者？回程要另外預約嗎？",
    "下一步：確認可開始日期、每月自付金額與應備文件。",
  ].filter(Boolean).join("\n");

  function toggle(name: string) {
    setPicked(prev => prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name]);
    setCopied("");
  }
  function change(name: string, quote?: Quote) {
    const next = { ...rows };
    if (quote) next[name] = quote;
    else delete next[name];
    setRows(next);
    setDiscount("");
    setCopied("");
  }
  async function copy() {
    try { await navigator.clipboard.writeText(note); setCopied(note); }
    catch { setCopied("manual"); }
  }

  return (
    <section className="panel family-tools" aria-labelledby="family-title">
      <h2 id="family-title">家庭照顧工具箱</h2>
      <p>選一項開始，最後可複製清單。資料只留在本頁，離開前請先複製。</p>
      <details>
        <summary>每月要花多少錢？</summary>
        <p>勾選服務，填入業者的折抵前單價及當月實際安排次數。接送按報價的單程或來回計次。</p>
        <div className="ft-grid">{services.map(name =>
          <label key={name}><input type="checkbox" checked={!!rows[name]}
            onChange={() => change(name, rows[name] ? undefined : { unit: "", count: "1" })} />{name}</label>
        )}</div>
        {entries.map(([name, row]) => {
          const amount = subtotal(row);
          return <fieldset key={name}>
            <legend>{name} · {amount === null ? "待填" : money(amount)}</legend>
            <label>每次單價（元）<input inputMode="numeric" value={row.unit}
              onChange={e => change(name, { ...row, unit: e.target.value })} /></label>
            <label>每月次數<input inputMode="numeric" value={row.count}
              onChange={e => change(name, { ...row, count: e.target.value })} /></label>
          </fieldset>;
        })}
        {entries.length > 0 && <>
          <label>這些服務本月已確認的折抵總額（元）
            <input inputMode="numeric" placeholder="未知請留白，無折抵填 0" value={discount}
              onChange={e => { setDiscount(e.target.value); setCopied(""); }} />
          </label>
          <p>請勿填入補助上限。若已填自付單價，請勿重複折抵。更動服務或數量後需重新確認折抵。</p>
          <p className="ft-total" role="status">{total}</p>
          <FormalAssessmentReminder compact />
        </>}
      </details>
      <Benefits key={"benefits"+generation} onNote={setScenario} />
      <Compare key={"compare"+generation} onNote={setComparison} />
      <details open={needs.includes("ASSISTIVE_DEVICE")}>
        <summary>哪些輔具值得先問？</summary>
        <p>選擇生活中遇到的困難。品項供討論，請在購買前確認評估、補助與租借條件。</p>
        {guides.map(([name, aid, question], index) =>
          <div key={name} className="ft-guide">
            <label><input type="checkbox" checked={picked.includes(name)} onChange={() => toggle(name)} />{name}</label>
            {picked.includes(name) && <><p><strong>{aid}</strong><br />{question}</p><Equipment index={index} /></>}
          </div>
        )}
        <Link to={resource}>{resource === "/resources" ? "查詢輔具店與資源中心" : "查看初評推薦的輔具店"}</Link>
      </details>
      <details>
        <summary>哪些時段還沒有人照顧？</summary>
        <div className="ft-grid">{shifts.map(name =>
          <label key={name}><input type="checkbox" checked={picked.includes(name)} onChange={() => toggle(name)} />{name}</label>
        )}</div>
        {!!gaps.length && <p>洽詢時請先說明{gaps.join("、")}的空檔，確認居服、喘息或替代人力能否配合。若已聘外籍看護，也請確認休假期間的安排。</p>}
      </details>
      <details>
        <summary>家庭照顧建議書與討論清單</summary>
        <div className="ft-note">{note}</div>
        <div className="button-row">
          <button type="button" className="button secondary" onClick={copy}>複製討論清單</button>
          <Link className="button secondary" to="/resources">找服務單位</Link>
        </div>
        <span role="status">{copied === note ? "已複製" : copied === "manual" ? "請選取上方文字手動複製。" : ""}</span>
        <Advice key={note} note={note} gaps={!!gaps.length} needs={[...actions]} />
      </details>
      {transport && <p><a href={KAREOCAR_URL} target="_blank" rel="noopener noreferrer">到 Kareocar 查詢接送（開啟新分頁）</a></p>}
      <button type="button" className="button secondary"
        onClick={() => { reset(g => g + 1); setScenario(""); setComparison(""); setRows({}); setPicked([]); setDiscount(""); setCopied(""); }}>清空工具箱</button>
    </section>
  );
}
