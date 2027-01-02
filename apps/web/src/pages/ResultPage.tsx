import { Handoff } from "../summary/HandoffReport";
import type { Base } from "../summary/handoff";
import { FamilySlot } from "../family/FamilyFlow";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, isSessionProblem } from "../api";
import { localAnalysisMode } from "../demo";
import { DraftBadge } from "../components/DraftBadge";
import { MANDATORY_WARNINGS } from "../../../api/src/assessment/rules";
import { SessionProblem } from "../components/SessionProblem";
import { KAREOCAR_URL, OFFICIAL_CARE_MAP_URL } from "../externalServices";
import { useSession } from "../session/SessionContext";
import { useMockState } from "../session/useMockState";
import type { AssessmentLocation, AssessmentResponse, CareNeed } from "../types/api";
import { assessmentOverview } from "../summary/assessmentOverview";
import {
  buildCaseManagerSummary,
  caseManagerSummaryText,
  CASE_MANAGER_QUESTIONS,
  FORMAL_ASSESSMENT_REMINDER,
  type CaseManagerSummaryModel,
} from "../summary/caseManagerSummary";

const labels: Record<CareNeed, string> = { HOME_CARE: "居家照顧", HOME_MEDICAL_NURSING: "居家醫療與護理", ASSISTIVE_DEVICE: "輔具", TRANSPORTATION: "長照交通" };
interface Props {
  form?: Base;
  result: AssessmentResponse | null;
  location: AssessmentLocation | null;
  onSessionClosed: (closure: SessionClosure) => void;
  hidden?: boolean;
}

/**
 * API_CONTRACT v0.2.2 §8: `summary` is one string whose sentences are separated by "\n". Each line is shown
 * verbatim as a list item — the frontend never parses, computes or adds policy text.
 */
export function summaryLines(summary: string) {
  return summary.split("\n").map((line) => line.trim()).filter(Boolean);
}

function locationText(location: AssessmentLocation | null) {
  if (!location || location.precision === "NONE") return "未提供位置";
  if (location.precision === "CITY") return `${location.city}（未選行政區）`;
  return `${location.city}${location.district}${location.precision === "GPS" ? "，並提供目前位置" : ""}`;
}

export function ResultPage({ form, result, location, onSessionClosed, hidden = false }: Props) {
  const [report,setReport] = useState<CaseManagerSummaryModel | null>(null);
  const [summary, setSummary] = useState<CaseManagerSummaryModel | null>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  if (!result) {
    return (
      <main id="main-content" className="content">
        <p className="eyebrow">尚無資料</p>
        <h1>尚未有初步結果</h1>
        <p>請先完成同意與評估，我們才能依目前資料整理可能需要的服務。</p>
        <Link className="button primary" to="/consent">開始評估</Link>
      </main>
    );
  }
  const profile = result.careNeedProfile;
  const caseWarnings = [...new Set(profile.warnings)].filter(warning => !MANDATORY_WARNINGS.includes(warning));
  const noLocation = !location || location.precision === "NONE";
  const recommendable = profile.careNeeds.filter((need) => need !== "TRANSPORTATION");

  function openSummary() {
    if (!result) return;
    setSummary(buildCaseManagerSummary(result, new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "long" }).format(new Date())));
    setCopyStatus("idle");
  }

  async function copySummary() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(caseManagerSummaryText(summary));
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <main id={hidden ? undefined : "main-content"} hidden={hidden} className="content result-guide">
      {localAnalysisMode ? <>
        <h1 id="summary-heading">接下來可以怎麼做？</h1>
        <section className="panel plain-plan" aria-labelledby="needs-heading">
          <h2 id="needs-heading">{profile.careNeeds.length ? "可以先問這些服務" : "還不確定需要哪一種幫忙？"}</h2>
          {profile.careNeeds.length > 0 && <ul className="plain-services">
            {[...new Set([...profile.priority, ...profile.careNeeds])].filter(need=>profile.careNeeds.includes(need)).map(need=>
              <li key={need}>
                <strong>{labels[need]}</strong>
                <span>{({
                  HOME_CARE:"請人到家裡幫忙洗澡、穿衣或準備飯菜。",
                  HOME_MEDICAL_NURSING:"問醫師或護理師能不能到家裡照護。",
                  ASSISTIVE_DEVICE:"詢問輪椅、助行器或浴室扶手怎麼租或買。",
                  TRANSPORTATION:"找能接送你去看病或復健的車。"
                })[need]}</span>
                {need==="TRANSPORTATION" ? <a href={KAREOCAR_URL} target="_blank" rel="noopener noreferrer">到 Kareocar 預約接送（另開新分頁）↗</a>
                  : !noLocation && <Link to={`/recommendations/${need}`}>找{labels[need]}單位 →</Link>}
              </li>)}
          </ul>}
          {noLocation && recommendable.length > 0 && <p className="no-location">
            <Link to="/assessment" state={{focus:"location"}}>選雙北地區，找服務單位</Link>。其他縣市可查
            <a href={OFFICIAL_CARE_MAP_URL} target="_blank" rel="noopener noreferrer">衛福部長照服務地圖（另開新分頁）</a>。
          </p>}
          <div className="call-care">
            <a className="button primary" href="tel:1966">打長照專線 1966</a>
            <p>可以這樣問：「您好，我想找{profile.priority.length && profile.careNeeds.includes(profile.priority[0]) ? labels[profile.priority[0]] : "長照服務"}，請問怎麼申請？要準備什麼？」</p>
          </div>
        </section>
        {caseWarnings.length > 0 && <ul className="warnings">{caseWarnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
        <details className="panel result-tools"><summary>查補助和自己要付的費用</summary>
          <ul className="summary-points">{summaryLines(profile.summary).map((line,index)=><li key={index}>{line}</li>)}</ul>
          <p className="knowledge-version">資料版本：{result.knowledgeVersion}</p>
        </details>
        <Link to="/assessment" state={{step:1}}>修改之前的回答</Link>
      </> : <>
      <p className="eyebrow result-stage">填答完成 · 查看建議</p>
      <h1>依目前資料的初步預估</h1>
      <p className="field-hint">填答有變化？<Link to="/assessment" state={{ step: 1 }}>返回修改回答</Link>；本次填寫的回答會帶回表單。</p>

      {profile.careNeeds.length > 0 && (
          <section className="panel" aria-labelledby="needs-heading">
            <h2 id="needs-heading">可能需要的服務</h2>
            <p className="field-hint">位置：{locationText(location)}</p>
            <ul className="service-list">
              {profile.careNeeds.map((need) => (
                <li key={need}>
                  <span>{labels[need]}</span>
                  {need === "TRANSPORTATION"
                    ? <span className="field-hint">下方可查詢接送</span>
                    : !noLocation && <Link to={`/recommendations/${need}`}>查看服務單位</Link>}
                </li>
              ))}
            </ul>
          </section>
      )}
      <section className="panel" aria-labelledby="summary-heading">
        <h2 id="summary-heading">初步評估重點</h2>
        <p className="assessment-overview">{assessmentOverview(result)}</p>
        <details className="assessment-details">
          <summary>查看完整制度、補助與來源說明</summary>
          <ul className="summary-points">
            {summaryLines(profile.summary).map((line, index) => <li key={index}>{line}</li>)}
          </ul>
          <p className="field-hint">
            以上內容由平台依已發布的官方資料版本整理，金額與比率是官方規則與上限，不是您的核定結果。若沒有列出補助或地方資訊，代表平台目前沒有可引用的已發布資料，不代表您不符合，請洽 1966 確認。
          </p>
        </details>
        <p className="knowledge-version">資料版本：{result.knowledgeVersion}</p>
        {caseWarnings.length > 0 && <ul className="warnings">{caseWarnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      </section>

      {profile.careNeeds.length ? (
        <>
          <section className="panel" aria-labelledby="priority-heading">
            <h2 id="priority-heading">建議優先處理順序</h2>
            <ol>{profile.priority.map((need) => <li key={need}>{labels[need]}</li>)}</ol>
          </section>
          {noLocation && recommendable.length > 0 && <NoLocationPanel />}
        </>
      ) : (
        <section className="panel empty-state" role="status">
          <h2>目前沒有明確服務建議</h2>
          <p>這不代表沒有長照需求。可返回補充照護狀況，或直接聯絡 1966 與所在地長照管理中心確認。</p>
          <Link className="button secondary" to="/assessment">返回修改評估</Link>
        </section>
      )}

      <section className="panel care-controls-list">
        <h2>接下來可以做的事</h2>
        <p>勾選已完成的事項，清單只留在這個頁面。</p>
        <label className="jr-step"><input type="checkbox"/>準備摘要，打 1966 詢問申請文件、補助和自付額</label>
        {(profile.careNeeds.includes("HOME_CARE") || form?.homeCare==="YES") &&
          <label className="jr-step"><input type="checkbox"/>向居家照顧單位確認沐浴、備餐等服務的時段與費用</label>}
        {["NO_CAREGIVER","FAMILY_LIMITED"].includes(form?.caregiverSituation??"") && <>
          <label className="jr-step"><input type="checkbox"/>白天缺人時，比較日間照顧的接送和居家喘息的可用時段</label>
          <label className="jr-step"><input type="checkbox"/>需全天照顧時，向照管中心比較外籍看護、自費輪班及住宿機構的費用和替班安排</label>
        </>}
        {(form?.transportation==="YES" || profile.careNeeds.includes("TRANSPORTATION")) && <>
          <label className="jr-step"><input type="checkbox"/>核對就醫或洗腎的往返時間、輪椅與陪同需求</label>
          <a href={KAREOCAR_URL} target="_blank" rel="noopener noreferrer">自選 Kareocar 接送（第三方平台，另開分頁）</a>
          <p>僅提供連結，不代表合作或轉介，不會傳送評估資料。</p>
        </>}
        <p><Link to="/resources">{noLocation?"選擇地區查詢服務":"查詢同區服務單位"}</Link>。若無合適名單，可請 1966 協助查詢。</p>
      </section>
      {profile.careNeeds.includes("TRANSPORTATION") && (
        <section className="panel">
          <h2>Kareocar 長照交通</h2>
          <p>如需長照交通資訊，可前往外部 Kareocar 平台。Kareocar 是外部服務，不在本平台內嵌或處理預約。</p>
          <a className="button secondary" href={KAREOCAR_URL} target="_blank" rel="noopener noreferrer">前往 Kareocar（開啟新分頁）</a>
        </section>
      )}


      </>}

      {localAnalysisMode && !report && <section className="panel take-away" aria-labelledby="take-away-title">
        <h2 id="take-away-title">想把建議帶走嗎？</h2>
        <p>打電話前可整理重點。要交給個管師討論，可補填照顧目標，產生分階段的服務建議。</p>
        <div className="button-row">
          {!summary && <button type="button" className="button secondary" onClick={openSummary}>整理電話重點</button>}
          {form && <button type="button" className="button secondary" onClick={()=>{
            setSummary(null);
            setReport(buildCaseManagerSummary(result,new Intl.DateTimeFormat("zh-TW",{timeZone:"Asia/Taipei",dateStyle:"long"}).format(new Date())));
          }}>準備個管師報告</button>}
        </div>
      </section>}
      {form && (report ?
        <Handoff base={form} summary={report} needs={profile.careNeeds} close={()=>setReport(null)} />
        : !localAnalysisMode && <section className="panel handoff-start">
          <h2>需要更完整的個管師報告嗎？</h2>
          <p>補填家庭狀況與照顧目標，就能預覽各階段的服務建議和追蹤方式。</p>
          <button type="button" className="button primary" onClick={()=>{
            setSummary(null);
            setReport(buildCaseManagerSummary(result,new Intl.DateTimeFormat("zh-TW",{timeZone:"Asia/Taipei",dateStyle:"long"}).format(new Date())));
          }}>準備個管師報告</button>
        </section>)}

      {!localAnalysisMode && !report && <section className="panel" aria-labelledby="case-summary-entry-heading">
        <h2 id="case-summary-entry-heading">和個管師或 1966 討論前</h2>
        <p>可將本次初評結果整理成不含姓名、電話、自由文字、地址或座標的需求摘要。</p>
        <button className="button secondary" type="button" onClick={openSummary}>產生給個管師／1966 的需求摘要</button>
      </section>}

      {summary && (
        <section className="panel case-manager-summary" aria-labelledby="case-manager-summary-heading">
          <h2 id="case-manager-summary-heading">給個管師／1966 的需求摘要</h2>
          <div className="summary-reminder">
            {FORMAL_ASSESSMENT_REMINDER.map((line) => <p key={line}>{line}</p>)}
            <p><strong>本摘要為初步預估，不代表正式資格或補助核定。</strong></p>
          </div>
          <h3>可能需要的服務</h3>
          {summary.careNeeds.length
            ? <ul>{summary.careNeeds.map((need) => <li key={need}>{need}</li>)}</ul>
            : <p>本次初評沒有辨識出明確服務需求。</p>}
          <h3>建議優先處理順序</h3>
          {summary.priority.length
            ? <ol>{summary.priority.map((need) => <li key={need}>{need}</li>)}</ol>
            : <p>無</p>}
          <h3>初步照護建議與補助說明</h3>
          <ul className="summary-points">{summary.summaryLines.map((line, index) => <li key={index}>{line}</li>)}</ul>
          <p className="knowledge-version">知識版本：{summary.knowledgeVersion}</p>
          <p>產生日期：{summary.generatedDate}</p>
          <h3>建議詢問 1966／照管專員的問題</h3>
          <ol>{CASE_MANAGER_QUESTIONS.map((question) => <li key={question}>{question}</li>)}</ol>
          <div className="summary-reminder">
            {FORMAL_ASSESSMENT_REMINDER.map((line) => <p key={line}>{line}</p>)}
            <p><strong>本摘要為初步預估，不代表正式資格或補助核定。</strong></p>
          </div>
          <div className="button-row summary-actions">
            <button className="button primary" type="button" onClick={() => window.print()}>列印摘要</button>
            <button className="button secondary" type="button" onClick={copySummary}>複製文字</button>
            <button className="button secondary" type="button" onClick={() => { setSummary(null); setCopyStatus("idle"); }}>關閉摘要</button>
          </div>
          {copyStatus === "copied" && <p className="success" role="status">摘要文字已複製。</p>}
          {copyStatus === "error" && <p className="error" role="alert">無法自動複製，請手動選取摘要文字後複製。</p>}
        </section>
      )}

      {localAnalysisMode && <details className="panel result-tools"><summary>更多照顧工具與費用試算</summary><FamilySlot analysis /></details>}
      {!localAnalysisMode && <FamilySlot analysis />}
      <DataControls onClosed={onSessionClosed} />
    </main>
  );
}

// PRODUCT_SPEC §24 / D-13b: without a location no provider is recommended and no "nearby" wording is used.
export function NoLocationPanel() {
  return (
    <section className="panel no-location" aria-labelledby="no-location-heading">
      <h2 id="no-location-heading">提供縣市或行政區，才能推薦服務單位</h2>
      <p>您尚未提供位置，因此目前只顯示需求與服務建議，不推薦特定服務單位。補充縣市或行政區後，可以取得服務範圍相符的推薦。</p>
      <Link className="button secondary" to="/assessment" state={{ focus: "location" }}>補充位置並重新評估</Link>
    </section>
  );
}

export type SessionClosure =
  | { kind: "deleted"; deletionScheduledBefore: string }
  | { kind: "withdrawn"; withdrawnAt: string };

const closeActions = {
  delete: {
    label: "刪除我的評估資料",
    busy: "正在送出刪除要求…",
    confirm: "確定要刪除？送出後這次的評估、推薦與媒合需求都無法再查看，已送出的媒合需求也會取消。",
    notDone: "資料尚未刪除。",
  },
  withdraw: {
    label: "撤回同意",
    busy: "正在送出撤回…",
    confirm: "確定要撤回同意？撤回後這個使用階段無法再評估或送出媒合，資料會進入刪除流程，已送出的媒合需求也會取消。",
    notDone: "同意尚未撤回。",
  },
} as const;

function DataControls({ onClosed }: { onClosed: (closure: SessionClosure) => void }) {
  const { restart } = useSession();
  const mockState = useMockState();
  const [action, setAction] = useState<keyof typeof closeActions | null>(null);
  const [status, setStatus] = useState<"idle" | "confirm" | "loading" | "error">("idle");
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);

  async function run() {
    if (busy.current || !action) return;
    busy.current = true;
    setStatus("loading");
    try {
      if (action === "delete") {
        const deletion = await api.deleteSession(mockState);
        onClosed({ kind: "deleted", deletionScheduledBefore: deletion.deletionScheduledBefore });
      } else {
        const withdrawal = await api.withdrawConsent(mockState);
        onClosed({ kind: "withdrawn", withdrawnAt: withdrawal.withdrawnAt });
      }
    } catch (reason) {
      setError(reason);
      setStatus("error");
    } finally {
      busy.current = false;
    }
  }

  const copy = action ? closeActions[action] : null;
  const message = error instanceof Error ? error.message : "要求暫時無法送出，請稍後再試。";
  if (localAnalysisMode) return <div className="button-row start-over">
    <button type="button" className="button secondary" onClick={() => restart()}>清除回答，重新開始</button>
  </div>;

  return (
    <section className="panel" aria-labelledby="data-heading">
      <h2 id="data-heading">您的資料 <DraftBadge>依隱私告知草案</DraftBadge></h2>
      {localAnalysisMode ? <p>回答與結果只保留在此分頁，重新開始或重新整理即可清除。</p> : <p>「重新開始」只清除這個瀏覽器分頁上的畫面資料，<strong>不會刪除</strong>已送到平台的評估資料。如需刪除，請使用「刪除我的評估資料」或「撤回同意」。</p>}
      <div className="button-row">
        <button type="button" className="button secondary" onClick={() => restart()}>重新開始</button>
        {!localAnalysisMode && (Object.keys(closeActions) as (keyof typeof closeActions)[]).map((key) => (
          <button
            key={key}
            type="button"
            className="button secondary"
            disabled={status === "loading"}
            aria-expanded={status === "confirm" && action === key}
            onClick={() => { setAction(key); setStatus("confirm"); }}
          >
            {status === "loading" && action === key ? closeActions[key].busy : closeActions[key].label}
          </button>
        ))}
      </div>
      {status === "confirm" && copy && (
        <div className="confirm-box" role="group" aria-labelledby="confirm-close-text">
          <p id="confirm-close-text">{copy.confirm}</p>
          <div className="button-row">
            <button type="button" className="button primary" onClick={run}>確定{copy.label}</button>
            <button type="button" className="button secondary" onClick={() => setStatus("idle")}>取消</button>
          </div>
        </div>
      )}
      {status === "loading" && <p className="loading" role="status">正在送出要求，請稍候。</p>}
      {status === "error" && copy && (isSessionProblem(error)
        ? <SessionProblem message={message} />
        : <p className="error" role="alert">{message} {copy.notDone}</p>)}
    </section>
  );
}
