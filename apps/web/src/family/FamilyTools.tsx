import {coverage as statusFor,type Rows} from "./review.ts";
import {ShiftFields,slotName} from "./ReviewFields";
import { Selections, pickedLines, useSelection } from "./Selection";
import { FamilyFollowUp } from "./FamilyFollowUp";
import { useLayoutEffect, useRef } from "react";
import { Lookup, WeekPlanner, Progress } from "./Journey.tsx";
import { steps, progressCode, schedule, services, type Week } from "./journey.ts";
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

export function FamilyTools({ needs = [], located = false, analysis = false, onNotes }: { onNotes?:(value:string)=>void; analysis?: boolean; needs?: readonly CareNeed[]; located?: boolean }) {
  const {picks,edit}=useSelection();
  const [followUp,setFollowUp] = useState("");
  const [scenario, setScenario] = useState("");
  const [comparison, setComparison] = useState("");
  const [generation, reset] = useState(0);
  const [rows, setRows] = useState<Record<string, Quote>>({});
  const [discount, setDiscount] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [copied, setCopied] = useState("");
  const day = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Taipei"}).format(new Date());
  const [team,setTeam]=useState<Rows>({});
  const [week, setWeek] = useState<Week>({});
  const [month, setMonth] = useState(day.slice(0,7));
  const [paint, select] = useState(services[0]);
  const [done, setDone] = useState(steps.map(()=>false));
  const planner = useRef<HTMLDetailsElement>(null);
  const costs = useRef<HTMLDetailsElement>(null);
  const equipment = useRef<HTMLDetailsElement>(null);
  const coverage = useRef<HTMLDetailsElement>(null);
  const discussion = useRef<HTMLDetailsElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [target, setTarget] = useState<HTMLDetailsElement | null>(null);
  useLayoutEffect(() => {
    if (target) {
      reveal(target);
      setTarget(null);
    }
  }, [target]);
  const plan = schedule(week,month);
  const counts = plan?.counts ?? {};
  const active = {...rows};
  if (!plan) for (const names of Object.values(week)) for (const name of names) delete active[name];
  for (const [name,count] of Object.entries(counts)) active[name] = {unit:rows[name]?.unit ?? "", count:String(count)};
  const entries = Object.entries(active);
  function sync(next:Week, target:string) {
    const upcoming = new Set(Object.values(next).flat());
    const updated = {...rows};
    for (const name of Object.values(week).flat()) if (!upcoming.has(name)) delete updated[name];
    setTeam(old=>Object.fromEntries(Object.entries(old).filter(([k])=>next[+k]?.join()===week[+k]?.join())));
    setRows(updated); setWeek(next); setMonth(target); setDiscount(""); setCopied("");
  }
  function reveal(el: HTMLDetailsElement | null) {
    if (!el) return;
    el.open = true;
    el.querySelector("summary")?.focus();
    el.scrollIntoView({block:"start"});
  }
  const bill = budget(Object.values(active), discount);
  const total = "error" in bill ? bill.error :
    "每月合計 " + money(bill.gross) + (bill.net === null ? "（折抵待確認）" :
      "，折抵 " + money(Number(discount)) + "，預估自付 " + money(bill.net));
  const aids = guides.filter(([name]) => picked.includes(name));
  const teamLines=Object.keys(week).map(k=>{
    const r=team[k]||{};
    return {label:slotName(+k),state:statusFor(r),detail:[r.main,r.first,r.backup,r.second].filter(Boolean).join("、")};
  });
  const covered=teamLines.filter(t=>t.state==="已確認有人").map(t=>t.label);
  const pending=(plan?.gaps??[]).filter(g=>!covered.includes(g));
  const lines=plan?.lines.map(line=>covered.some(label=>line.startsWith(label+" "))?line.replace("缺人照顧","已有替班"):line)??[];
  const gaps = [...shifts.filter(name => picked.includes(name)), ...pending];
  const transport = !!active["交通接送"] || needs.includes("TRANSPORTATION") || picked.includes("家門口有階梯") || picked.includes("出門需要協助");
  const resource = located && needs.includes("ASSISTIVE_DEVICE") ? "/recommendations/ASSISTIVE_DEVICE" : "/resources";
  const actions = new Set(needs);
  if (aids.length) actions.add("ASSISTIVE_DEVICE");
  if (transport) actions.add("TRANSPORTATION");
  if (gaps.length || entries.some(([name]) => name !== "交通接送")) actions.add("HOME_CARE");
  // Only structured planning choices, never clipboard text or personal notes.
  const reportNotes = [
    pickedLines(picks),
    ...teamLines.map(t=>t.label+" 替班："+t.state+" "+t.detail),
    plan?.lines.length ? month+" 每週規劃："+lines.join("；") : "",
    gaps.length ? "待補時段："+gaps.join("、") : "",
    ...aids.map(([task,aid])=>task+"，想詢問："+aid),
    entries.length && !("error" in bill) ? "家庭試算："+total : "",
  ].filter(Boolean).join("\n");
  useLayoutEffect(()=>{ onNotes?.(reportNotes); },[onNotes,reportNotes]);
  const note = [
    "Kareo 家庭討論清單｜初步預估，請向 1966 或照管中心確認服務與補助。",
    plan?.lines.length ? month + " 每週安排：" + lines.join("；") : "",
    done.some(Boolean) && "家庭自記進度 " + progressCode(done) + "，已勾選：" + steps.filter((_,i)=>done[i]).map(([name])=>name).join("、"),
    needs.length && "初評建議討論：" + needs.map(n => topics[n]).join("、"),
    needs.includes("HOME_MEDICAL_NURSING") && "居家醫療與護理能提供哪些到宅服務？首次聯絡要準備哪些紀錄？",
    gaps.length && "缺人照顧：" + gaps.join("、") + "。哪些時段可安排居服或喘息？有臨時替代人力嗎？",
    ...aids.map(([name, aid, question]) => name + "｜想了解" + aid + "。" + question),
    aids.length && "購買或租借前要先申請嗎？評估、運送和安裝如何收費？",
    ...entries.map(([name, row]) => name + "：" + (subtotal(row) === null ? "待確認單價或次數" : row.unit + " 元 × " + row.count + " 次／月")),
    entries.length && total,
    followUp, scenario, comparison && "替代方案（請勿合計）：" + comparison,
    transport && "接送是否包含上下樓、輪椅及陪同者？回程要另外預約嗎？",
    "下一步：確認可開始日期、每月自付金額與應備文件。",
  ].filter(Boolean).join("\n");

  function clearTools(){
    if((Object.keys(picks).length || Object.keys(week).length || picked.length || entries.length || done.some(Boolean) || followUp || comparison || scenario) &&
      !window.confirm("清除本次工具箱與已加入需求？按取消可先複製討論清單。")) return;
    Object.keys(picks).forEach(name=>edit(name));
    setTeam({}); setFollowUp(""); setWeek({}); setDone(steps.map(()=>false)); select(services[0]);
    setMonth(day.slice(0,7)); reset(g=>g+1); setScenario(""); setComparison(""); setRows({});
    setPicked([]); setDiscount(""); setCopied("");
  }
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

  const cards = {
    HOME_CARE: { title: "盤點照顧空檔", hint: gaps.length ? gaps.join("、") : "確認哪些時段需要人手", ref: coverage },
    ASSISTIVE_DEVICE: { title: "挑選輔具與改善環境", hint: aids.length ? aids.map(a => a[1]).join("、") : "從洗澡、如廁或移位困難開始", ref: equipment },
    TRANSPORTATION: { title: transport ? "安排每週照顧與接送" : "安排每週照顧", hint: plan?.lines.length ? lines.join("、") : "把固定需求排進一週行程", ref: planner },
    HOME_MEDICAL_NURSING: { title: needs.includes("HOME_MEDICAL_NURSING") ? "居家醫護與家庭討論清單" : "家庭討論清單", hint: needs.includes("HOME_MEDICAL_NURSING") ? "查看到宅服務與應備紀錄的提問" : "整理需求，帶著問題詢問 1966", ref: discussion },
    cost: { title: "每月費用試算", hint: entries.length ? total : "填入服務單價和次數，估算自付額", ref: costs },
  };
  const order = new Set<keyof typeof cards>(needs);
  if (gaps.length) order.add("HOME_CARE");
  if (aids.length) order.add("ASSISTIVE_DEVICE");
  order.add("TRANSPORTATION");
  order.add("cost");
  order.add("HOME_MEDICAL_NURSING");

  return (
    <section className="panel family-tools" aria-labelledby="family-title">
      <h2 id="family-title">{analysis ? "依初評整理的照顧工具" : "家庭照顧工具箱"}</h2>
      {analysis && <>
        <div className="ft-quick">
          {[...order].map(key => {
            const card = cards[key];
            return <button type="button" key={key} onClick={() => {
              if (key === "TRANSPORTATION" && transport) select("交通接送");
              setExpanded(true);
              setTarget(card.ref.current);
            }}>
              <strong>{card.title} →</strong>
              <span>{card.hint}</span>
            </button>;
          })}
        </div>
        <button type="button" className="button secondary" aria-expanded={expanded} aria-controls="ft-content"
          onClick={() => setExpanded(!expanded)}>{expanded ? "收合完整工具箱" : "開啟完整工具箱"}</button>
      </>}
      <p className="field-hint">工具箱內容只保留在本次評估，重新整理或離開評估流程前，請先複製討論清單。</p>
      <div id="ft-content" hidden={analysis && !expanded}>
      <Lookup key={"lookup"+generation} day={day} onPlan={name => {select(name);reveal(planner.current);}} />
      <Selections week={Object.values(week)} />
      <h3 className="care-group">申請資格與進度</h3>
      <Progress key={"progress"+generation} done={done} change={setDone} />
      <h3 className="care-group">週排程與家庭分工</h3>
      <details ref={planner}>
        <summary>安排每週照顧與接送</summary>
        <WeekPlanner week={week} paint={paint} select={select} month={month}
          setMonth={m=>sync(week,m)} change={w=>sync(w,month)} />
        {!plan && <p role="alert">請選擇有效月份（1900 至 2099 年），才可換算次數。</p>}
        {plan && !!plan.lines.length && <div className="ft-note" role="status">
          <strong>{month} 月安排</strong>
          {Object.entries(counts).map(([name,n])=><div key={name}>{name} · {n}{name==="交通接送"?" 趟":" 次"}</div>)}
          {!!pending.length && <p>缺人時段 · {pending.join("、")}。可先詢問家人或洽詢居服及喘息。</p>}
          {!!Object.keys(counts).length && <button type="button" className="button secondary" onClick={()=>reveal(costs.current)}>填單價估月費</button>}
        </div>}
      </details>

      <details ref={coverage}>
        <summary>哪些時段還沒有人照顧？</summary>
        <div className="ft-grid">{shifts.map(name =>
          <label key={name}><input type="checkbox" checked={picked.includes(name)} onChange={() => toggle(name)} />{name}</label>
        )}</div>
        {!!gaps.length && <p>洽詢時請先說明{gaps.join("、")}的空檔，確認居服、喘息或替代人力能否配合。若已聘外籍看護，也請確認休假期間的安排。</p>}
      </details>
      <details><summary>各時段替班 · {teamLines.filter(t=>t.state!=="已確認有人").length} 個時段待處理</summary>
        <ShiftFields week={week} rows={team} set={setTeam}/>
      </details>
      <FamilyFollowUp key={generation} week={week} month={month} today={day} onNote={setFollowUp} />
      <h3 className="care-group">費用與看護比較</h3>
      <details ref={costs}>
        <summary>每月要花多少錢？</summary>
        {!plan && !!Object.keys(week).length && <p role="alert">週表尚未選好月份，以下合計暫不含週表項目。</p>}
        {!!Object.keys(counts).length && <p>週表項目已帶入 {month} 的次數，取代同名手填次數。移除最後一格會刪除該項報價。其他項目仍可手填。</p>}
        <p>勾選服務，填入業者的折抵前單價及當月實際安排次數。接送按報價的單程或來回計次。</p>
        <div className="ft-grid">{services.map(name =>
          <label key={name}><input type="checkbox" checked={!!active[name]} disabled={!!counts[name] || (!plan && Object.values(week).flat().includes(name))}
            onChange={() => change(name, rows[name] ? undefined : { unit: "", count: "1" })} />{name}</label>
        )}</div>
        {entries.map(([name, row]) => {
          const amount = subtotal(row);
          return <fieldset key={name}>
            <legend>{name} · {amount === null ? "待填" : money(amount)}</legend>
            <label>每次單價（元）<input inputMode="numeric" value={row.unit}
              onChange={e => change(name, { ...row, unit: e.target.value })} /></label>
            <label>每月次數<input inputMode="numeric" value={row.count} readOnly={!!counts[name]}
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
      <h3 className="care-group">輔具及討論資料</h3>
      <details ref={equipment}>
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
      <details ref={discussion}>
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
        onClick={clearTools}>清空工具箱</button>
      </div>
    </section>
  );
}
