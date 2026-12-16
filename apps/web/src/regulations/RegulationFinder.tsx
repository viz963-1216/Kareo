import { useMemo, useState } from "react";
import type { Entry } from "./indexing";
import { addLetters,indexEntries,lookup,types } from "./indexing";
import "./regulations.css";

type Index = ReturnType<typeof indexEntries>;
export const revision = "TW-LTC-20261216-r6";
// No unpublished material may be used by assessment or benefit calculation.
// Official bibliographic records link out. Unreviewed transcriptions stay in local development.
async function readIndex() {
  const [{default:catalog},{default:kb},{default:topics},{default:local},{default:letters}] = await Promise.all([
    import("./catalog.json"),import("../../../../data/public-preview/published-knowledge.json"),import("./topics.json"),import("./local.json"),import("./letters.json"),
  ]);
  const texts:Record<string,string> = {};
  if(import.meta.env.DEV) Object.assign(texts,(await import("./bodies.json")).default);
  const now=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Taipei"}).format(new Date());
  const published:Entry[]=[];
  for(const r of kb.records) {
    if(r.effectiveFrom>now || r.effectiveTo && String(r.effectiveTo)<now) continue;
    const group = r.jurisdiction==="TAIPEI"?"臺北市":r.jurisdiction==="NEW_TAIPEI"?"新北市":"全國";
    texts[r.id]=r.summary;
    published.push({id:r.id,title:r.title,group,no:"",date:r.effectiveFrom,kind:"已發布資訊",url:r.source.url,chapter:r.source.title});
  }
  return indexEntries([...published,...local,...addLetters(catalog,letters)],texts,topics);
}

function Results({ index, initial }: { index:Index; initial:string }) {
  const [query,setQuery]=useState(initial);
  const [kind,category]=useState("全部");
  const [group,limit]=useState("");
  const [only,withText]=useState(false);
  const [linked,setLinked]=useState(false);
  const [page,go]=useState(0);
  const hits=useMemo(()=>lookup(index,query,kind,group,only).filter(x=>!linked || x.row.direct),[index,query,kind,group,only,linked]);
  const groups=useMemo(()=>Array.from(new Set(index.filter(x=>x.row.kind===kind).map(x=>x.row.group))),[index,kind]);
  const pages=Math.ceil(hits.length/10);
  function changeKind(value:string) { category(value);setLinked(false);withText(false);limit("");go(0); }
  function find(q:string) { setQuery(q);go(0); }
  return <>
    <label>查法規名稱、條號、碼別或公文文號
      <input type="search" autoComplete="off" maxLength={120} placeholder="例如 給付辦法 第10條" value={query} onChange={e=>find(e.target.value)}/>
    </label>
    <div className="lr-shortcuts">{["給付辦法 第10條","洗腎 接送","BA13","GA09","新北 輔具"].map(word=>
      <button key={word} type="button" onClick={()=>{changeKind("全部");withText(false);find(word);}}>{word}</button>)}</div>
    <div className="lr-fields">
      <label>資料類型<select value={kind} onChange={e=>changeKind(e.target.value)}>
        {types.map(t=><option key={t} value={t}>{t}（{t==="全部"?index.length:index.filter(x=>x.row.kind===t).length}）</option>)}
      </select></label>
      {groups.length>0 && <label>{kind==="函釋與附件"?"民國年度":kind==="已發布資訊"||kind==="地方規定與服務"?"縣市或地區":"法規或分類"}
        <select value={group} onChange={e=>{limit(e.target.value);go(0);}}>
          <option value="">不限</option>{groups.map(g=><option key={g}>{g}</option>)}
        </select>
      </label>}
    </div>
    <div className="lr-shortcuts">
      <button type="button" onClick={()=>{changeKind("地方規定與服務");withText(false);find("");}}>依縣市查地方規定與服務</button>
      <button type="button" onClick={()=>{changeKind("函釋與附件");withText(false);find("");}}>依年度查函釋</button>
    </div>
    {kind==="地方規定與服務" && <p>各縣市收錄項目不同，包含申請說明、收費表及行政規定。請在官方來源確認有效期間與適用對象。</p>}
    {kind==="函釋與附件" && <label className="lr-check"><input type="checkbox" checked={linked} onChange={e=>{setLinked(e.target.checked);go(0);}}/>只列另附相關公文連結的資料</label>}
    {kind!=="地方規定與服務" && <label className="lr-check"><input type="checkbox" checked={only} onChange={e=>{withText(e.target.checked);go(0);}}/>只列可在本頁閱讀的內容</label>}
    <p role="status">{hits.length ? "找到 "+hits.length+" 筆，顯示第 "+(page*10+1)+"–"+Math.min(hits.length,page*10+10)+" 筆" : "查無符合項目，請改用單一關鍵字或清除篩選。"}</p>
    <div className="lr-actions">
      <button type="button" onClick={()=>{changeKind("全部");withText(false);find("");}}>清除篩選</button>
      {pages>1 && <><button type="button" disabled={!page} onClick={()=>go(page-1)}>上一頁</button>
      <span>{page+1} / {pages}</span><button type="button" disabled={page+1>=pages} onClick={()=>go(page+1)}>下一頁</button></>}
    </div>
    {hits.slice(page*10,page*10+10).map(({row:r,body,matched,total})=>
      <article key={r.id} className="lr-item">
        <small>{r.kind} · {r.kind==="條文"?r.chapter:r.group}{total>1 && " · 符合 "+matched+"/"+total+" 詞"}</small>
        <h3>{r.no && r.kind!=="條文" ? r.no+" · ":""}{r.title}{r.kind==="條文" && " "+r.no}</h3>
        {r.topic && <p>查詢主題 · {r.topic}</p>}
        {r.date && <small>{r.kind==="函釋與附件"?"索引日期":r.kind==="已發布資訊"?"生效日":"法規異動日"} {r.date}</small>}
        {r.notice && <details><summary>分階段施行或日期說明</summary><p>{r.notice}</p></details>}
        {body && <details><summary>{r.kind==="條文"?"閱讀條文":r.kind==="碼別"?"查閱附表摘錄":r.kind==="已發布資訊"?"閱讀制度說明":"檢視函文節錄"}</summary><p className="lr-body">{body}</p></details>}
        {!body && <p>書目索引 · 需開啟來源查閱內文</p>}
        {r.locator && <p>{r.direct && "備用查閱位置 · "}{r.locator}。若未自動定位，請在官方頁面搜尋「{r.no || (r.id==="notice-142"?"20-附件":r.id==="notice-116"?"標註修訂版":r.title)}」。</p>}
        <div className="lr-actions">
          <a target="_blank" rel="noreferrer" href={r.url}>{r.locator?"開啟官方目錄 ↗":r.url.includes("ltc.tainan.gov.tw/mode04")?"臺南市函釋專區 ↗":r.url.includes("/agecare/")?"新北市年度彙整 ↗":r.kind==="附表"||r.kind==="碼別"?"官方附件 ↗":"官方來源 ↗"}</a>
          {r.document && <a target="_blank" rel="noreferrer" href={r.document}>{r.document.endsWith(".zip")?"下載年度原檔（ZIP）↗":"開啟官方原文（PDF）↗"}</a>}
          {r.direct && <a target="_blank" rel="noreferrer" href={r.direct}>{/\.(zip|7z)$/i.test(r.direct) ? "官方壓縮檔（"+r.direct.split(".").pop()?.toUpperCase()+"）↗" : r.direct.toLowerCase().includes(".pdf") ? "相關公文 PDF ↗" : "相關公文 ↗"}</a>}
          {r.kind==="條文" && <a target="_blank" rel="noreferrer" href={r.url.split("&flno=")[0].replace("LawSingle","LawAll")}>完整法規 ↗</a>}
        </div>
      </article>)}
  </>;
}

export function RegulationFinder({ initial="" }: { initial?:string }) {
  const [index,setIndex]=useState<Index>();
  const [loading,busy]=useState(false);
  const [error,fail]=useState(false);
  const [seed,setSeed]=useState("");
  async function open(){
    if(index||loading) return;
    busy(true);fail(false);
    try {setIndex(await readIndex());} catch {fail(true);} finally {busy(false);}
  }
  return <details className="lr" onToggle={e=>{if(e.currentTarget.open){setSeed(initial);void open();}}}>
    <summary>長照法規、服務碼別與函釋查詢</summary>
    <p>中央法規與附表、民國 107–115 年函釋及附件索引，另含 22 縣市精選官方資料與雙北已發布制度資訊。多個關鍵字以空格分開，優先列出同時符合的資料。</p>
    <p>可用名稱、主題、條號或文號查詢。僅有索引的項目請點官方連結閱讀。函釋可能只適用特定案件，法規異動日不一定是施行日，請對照原文及適用日期。</p>
    {import.meta.env.DEV && <p className="notice">內部校閱版 · 條文轉錄、附表和函文節錄待審，可能有缺漏，不可作為核定依據。</p>}
    {loading && <p role="status">載入法規索引中…</p>}
    {error && <p role="alert">載入失敗。<button type="button" onClick={open}>重新載入</button></p>}
    {index && <Results key={seed} index={index} initial={seed}/>}
    <small>版本 {revision} · 法務部開放資料 2026/12/11 快照，碼別與函釋參考 <a href="https://yinyi114work-ai.github.io/ltc-case-manager/law/" target="_blank" rel="noreferrer">長照研究室</a> 及 <a href="https://www.missing.ntpc.gov.tw/w/agecare/ann-central" target="_blank" rel="noreferrer">新北市高齡長期照顧處</a>。</small>
  </details>;
}
