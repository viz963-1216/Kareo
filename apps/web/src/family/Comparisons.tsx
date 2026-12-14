import { useState } from "react";
import { monthly, partnerUrl } from "./planning";

const examples = [
  ["富康｜鋁合金洗澡椅", 1200, "https://fuekan-world.com.tw/pro556.html"],
  ["富康｜可調扶手便盆椅", 4200, "https://fuekan-world.com.tw/product2.php?no=1691"],
  ["海夫｜Tuffcare 折疊電動移位機", 95000, "https://hef.com.tw/product/60487/"],
  ["旺鴻｜二手一般輪椅（一般身分月租，另收同額押金及運費）", 500, "https://www.whce.com.tw/list/cate-140542.htm"],
  ["海夫｜S-55 斜坡板", 4980, "https://hef.com.tw/product/38714/"],
] as const;

// Local silhouettes keep third-party product requests off the assessment page.
const diagrams = [
  <><path d="M24 46h47M30 46l-6 31M65 46l6 31M31 46V18h32v28"/><rect x="27" y="14" width="40" height="16" rx="5" fill="#badfcf"/><path d="M21 78h7m40 0h7"/></>,
  <><path d="M20 76V32h55v44M20 48h55M29 31V16h37v15M32 48l4 17h23l5-17"/><rect x="26" y="12" width="42" height="12" rx="4" fill="#badfcf"/><path d="M16 77h8m47 0h8"/></>,
  <><path d="M14 76h66M24 76V30l46-15v14m-13 6 13-6 12 6M24 55l19-30"/><path d="M57 37l-3 16q14 14 27 0l-1-16" fill="#badfcf"/><circle cx="20" cy="81" r="4"/><circle cx="75" cy="81" r="4"/></>,
  <><circle cx="35" cy="58" r="22" fill="#badfcf"/><circle cx="35" cy="58" r="4"/><circle cx="72" cy="74" r="6"/><path d="M12 14h12l8 34h31l9 19h14M28 32h29v15M35 58l35 10"/></>,
  <><path d="M9 74h24V57h22V39h29V22"/><path d="M8 64l54-47h22L29 65Z" fill="#badfcf"/><path d="M24 54h11m1-10h11m1-10h11m1-10h10"/></>,
];

export function Equipment({ index }: { index: number }) {
  const [name, amount, url] = examples[index];
  const [buy, setBuy] = useState("");
  const [rent, setRent] = useState("");
  const [months, setMonths] = useState("1");
  const cost = monthly([rent, buy]) !== null && /^[1-9]\d{0,2}$/.test(months) ? Number(rent) * Number(months) : null;
  return <div className="ft-inset">
    <svg aria-hidden="true" width="88" height="88" viewBox="0 0 96 96" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{display:"block",color:"var(--kareo-color-primary)"}}>{diagrams[index]}</svg>
    <strong>{name}</strong>
    <p>參考{index === 3 ? "月租" : "售價"} {amount.toLocaleString("zh-TW")} 元 · 2026/12 查閱，依業者最新報價為準。</p>
    <a href={url} target="_blank" rel="noreferrer">{index === 3 ? "租金來源" : "實物圖片與售價"} ↗</a>
    {index !== 2 && index !== 4 && <> · <a target="_blank" rel="noreferrer" href="https://tpap.taipei/app37/rentView/additem">臺北市輔具圖鑑與借用 ↗</a></>}
    <fieldset><legend>比較同款報價（不含運費、押金及補助）</legend>
      <label>購買金額<input inputMode="numeric" value={buy} onChange={e => setBuy(e.target.value)} /></label>
      <label>月租金額<input inputMode="numeric" value={rent} onChange={e => setRent(e.target.value)} /></label>
      <label>使用月數<input inputMode="numeric" value={months} onChange={e => setMonths(e.target.value)} /></label>
    </fieldset>
    <p role="status">{cost === null ? "請填整數報價與 1 至 999 個月的使用期。" :
      "租用共 " + cost.toLocaleString("zh-TW") + " 元，" + (cost === Number(buy) ? "租購同價" :
      (cost > Number(buy) ? "購買" : "租用") + "少付 " + Math.abs(cost - Number(buy)).toLocaleString("zh-TW") + " 元")}</p>
  </div>;
}

const plans = [
  ["居家服務", "當月部分負擔與自費", "未涵蓋時段的替代費", "確認週間、假日與到宅時段。"],
  ["外籍家庭看護", "每月薪資、保險與相關費用", "休假替代費與一次性費用月攤", "先確認申請條件、等待時間與休假替代人力。"],
  ["自費看護", "當月排班總報價", "夜間、假日與其他加價", "核對班長、交接、取消和臨時調班費。"],
];
const inquiry = "您好，我從 Kareo 了解家庭看護服務。想詢問申請條件、文件、預計到任時間、逐項費用及休假替代安排。請提供正式公司名稱與服務說明，謝謝。";
export function Compare({ onNote }: { onNote: (s: string) => void }) {
  const [quotes, set] = useState(() => plans.map(() => ["", ""]));
  const [consent, allow] = useState(false);
  const [status, notify] = useState("");
  const url = partnerUrl(import.meta.env.VITE_KAREO_PARTNER_LINE);
  return <details>
    <summary>居服、外籍看護、自費看護怎麼選？</summary>
    <p>請用相同月份、相同照顧時段的家庭實付報價，無額外費用填 0。未填完整不計價。</p>
    {plans.map(([title, base, extra, tip], i) => {
      const total = monthly(quotes[i]);
      return <fieldset key={title}><legend>{title}</legend>
        <p className="full-row">{tip}</p>
        {[base, extra].map((label, j) => <label key={label}>{label}（元）
          <input inputMode="numeric" value={quotes[i][j]} onChange={e => {
            const next = quotes.map((q, k) => k === i ? q.map((v, l) => l === j ? e.target.value : v) : q);
            set(next);
            onNote(next.map((q, k) => {
              const n = monthly(q);
              return n === null ? "" : plans[k][0] + "每月約 " + n.toLocaleString("zh-TW") + " 元";
            }).filter(Boolean).join("、"));
          }} /></label>)}
        <strong className="full-row" role="status">{total === null ? "待補整數報價" : "每月約 " + total.toLocaleString("zh-TW") + " 元"}</strong>
      </fieldset>;
    })}
    <h3>外籍看護諮詢</h3>
    <p>可複製下方內容，自行交給仲介。Kareo 不會傳送評估、報價或聯絡資料。</p>
    <p className="ft-note">{inquiry}</p>
    <button className="button secondary" type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(inquiry); notify("已複製，尚未送出。"); }
      catch { notify("請手動選取上方文字。"); }
    }}>複製詢問內容</button>
    <span role="status">{status}</span>
    {url && <>
      <label className="check-row"><input type="checkbox" checked={consent} onChange={e => allow(e.target.checked)} />我要自行聯繫合作仲介阿亮，了解將開啟外部 LINE。</label>
      {consent && <a href={url} target="_blank" rel="noreferrer">開啟阿亮的 LINE ↗</a>}
    </>}
  </details>;
}
