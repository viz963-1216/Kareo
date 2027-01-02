import { BrandMark, LineIcon } from "./components/FamilyArt";
import { FamilyFlow } from "./family/FamilyFlow";
import { useLocation } from "react-router-dom";
import { useEffect,useRef,useCallback, useMemo, useState } from "react";
import { BrowserRouter, HashRouter, Link, NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { api } from "./api";
import { demoMode, localAnalysisMode, publicAnalysisMode } from "./demo";
import { startConsentedSession } from "./consent/startSession";
import { defaultAssessmentForm } from "./assessment/assessmentRequest";
import { FormalAssessmentReminder } from "./components/FormalAssessmentReminder";
import { ScrollToTop } from "./components/ScrollToTop";
import { KAREOCAR_URL } from "./externalServices";
import type { AssessmentLocation, AssessmentResponse } from "./types/api";
import { AssessmentPage, type AssessmentForm, type AssessmentSubmission } from "./pages/AssessmentPage";
import { AdminKnowledgePage } from "./pages/AdminKnowledgePage";
import { ConsentPage } from "./pages/ConsentPage";
import { HomePage } from "./pages/HomePage";
import { KnowledgeInfoPage } from "./pages/KnowledgeInfoPage";
import { LeadPage } from "./pages/LeadPage";
import { ResultPage, type SessionClosure } from "./pages/ResultPage";
import { RecommendationPage } from "./pages/RecommendationPage";
import { ResourceLookupPage } from "./pages/ResourceLookupPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { ProviderDetailPage } from "./pages/ProviderDetailPage";
import { SessionEndedPage } from "./pages/SessionEndedPage";
import { SessionContext } from "./session/SessionContext";

const assessmentPaths = ["/assessment", "/consent", "/result"];
const isAssessmentFollowup = (path: string) => /^\/(recommendations|providers)\/[^/]+\/?$/i.test(path);

// All answers, results and contact details live only in this component's memory (never URL or
// localStorage). The session token is kept in sessionStorage by the real API adapter (API_CONTRACT §6).
export function AppRoutes() {
  const navigate = useNavigate();
  const [sessionId, setSessionId] = useState("");
  const [hasConsent, setHasConsent] = useState(false);
  const [result, setResult] = useState<AssessmentResponse | null>(null);
  const [location, setLocation] = useState<AssessmentLocation | null>(null);
  const [form, setForm] = useState<AssessmentForm>(defaultAssessmentForm);

  const path = useLocation().pathname.replace(/\/+$/, "").toLowerCase() || "/";
  const simpleHome = publicAnalysisMode && path === "/";
  const active = localAnalysisMode && assessmentPaths.includes(path);
  const assessmentFollowup = localAnalysisMode && result !== null && isAssessmentFollowup(path);
  const privacy=useRef<HTMLDialogElement>(null);
  const dirty=useRef(false);
  const [large,enlarge]=useState(false);
  useEffect(()=>{
    document.documentElement.classList.toggle("care-large",large);
    return ()=>document.documentElement.classList.remove("care-large");
  },[large]);
  useEffect(()=>{
    if(!active && !assessmentFollowup) {dirty.current=false;return;}
    function mark(){dirty.current=true;}
    function leave(e:BeforeUnloadEvent){
      if(dirty.current){e.preventDefault();e.returnValue=true;}
    }
    function link(e:MouseEvent){
      if(!(e.target instanceof Element)) return;
      const a=e.target.closest("a");
      if(!a){
        if(e.target.closest(".jr-week button,.jr-card .primary")) mark();
        return;
      }
      if(a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button!==0) return;
      const to=demoMode?a.hash.slice(1):a.pathname;
      if(a.origin!==window.location.origin || a.getAttribute("href")?.startsWith("#main")) return;
      if(to==="/privacy" && privacy.current){
        e.preventDefault();e.stopPropagation();privacy.current?.showModal();return;
      }
      if (to === "/result" || (result && isAssessmentFollowup(to))) return;
      if(to === path && a.getAttribute("aria-current") === "page") return;
      if(dirty.current && !confirm("離開可能清除未保留的內容。按取消可先複製摘要或討論清單。確定離開？")){
        e.preventDefault();e.stopPropagation();
      }
    }
    document.addEventListener("input",mark,true);
    document.addEventListener("click",link,true);
    window.addEventListener("beforeunload",leave);
    return ()=>{
      document.removeEventListener("input",mark,true);
      document.removeEventListener("click",link,true);
      window.removeEventListener("beforeunload",leave);
    };
  },[active,assessmentFollowup,path,result]);
  const clearState = useCallback(() => {
    api.forgetLocalSession();
    setSessionId("");
    setHasConsent(false);
    setResult(null);
    setLocation(null);
    setForm(defaultAssessmentForm);
  }, []);

  const session = useMemo(() => ({
    restart() {
      if(localAnalysisMode && dirty.current && !confirm("重新開始會清除本次回答與工具箱。按取消可先複製摘要。確定清除？")) return;
      dirty.current=false;
      clearState();
      navigate("/session-ended", { state: { kind: "restarted" } });
    },
  }), [clearState, navigate]);

  async function acceptConsent() {
    const created = await startConsentedSession(api);
    setSessionId(created.sessionId);
    setHasConsent(true);
  }

  async function submitAssessment({ request, form: submittedForm, mockState }: AssessmentSubmission) {
    // A failed submission keeps the previous result hidden: no stale or placeholder result is shown.
    setResult(null);
    setForm(submittedForm);
    const response = await api.submitAssessment(request, mockState);
    setLocation(request.location);
    setResult(response);
  }

  // Only called after the backend confirmed the deletion or withdrawal.
  function sessionClosed(closure: SessionClosure) {
    clearState();
    navigate("/session-ended", { state: closure });
  }

  return (
    <SessionContext.Provider value={session}>
      <ScrollToTop />
      <a className="skip-link" href="#main-content" onClick={localAnalysisMode ? event => { event.preventDefault(); const main = document.getElementById("main-content"); if (main) { main.tabIndex = -1; main.focus(); } } : undefined}>跳到主要內容</a>
      <header className={simpleHome || active ? "site-header quiet-header" : "site-header"}>
        <Link to="/" className="brand" aria-label="Kareo 長照一點通首頁">
          <BrandMark />Kareo
        </Link>
        {!simpleHome && !active && <><nav className="site-nav" aria-label="主要導覽">
          <NavLink end to="/"><LineIcon name="home" />首頁</NavLink>
          <Link to={path === "/assessment" || path === "/result" ? path : hasConsent ? "/assessment" : "/consent"}
            aria-current={["/assessment", "/consent", "/result"].includes(path) ? "page" : undefined}
            onClick={event => { if (path === "/assessment" || path === "/result") event.preventDefault(); }}>
            <LineIcon name="care" />長照評估
          </Link>
          <NavLink to="/resources" aria-label="查詢長照資源"><LineIcon name="pin" />找資源</NavLink>
          <NavLink to="/info" aria-label="制度與補助"><LineIcon name="book" />查補助</NavLink>
        </nav>
        <a className="ride-link" href={KAREOCAR_URL} target="_blank" rel="noopener noreferrer" aria-label="長照交通預約（Kareocar，開啟新分頁）">
          接送 ↗
        </a>
        </>}
        {active && <button type="button" className="type-toggle" aria-pressed={large} onClick={()=>enlarge(!large)}>{large?"標準字級":"大字模式"}</button>}
        {!active && <button type="button" className="type-toggle" aria-pressed={large} onClick={() => enlarge(!large)}>{large ? "標準字級" : "Aa 大字"}</button>}
      </header>
      {demoMode && <aside className="demo-notice" aria-label="Demo 版說明"><strong>Demo・公開資料版</strong>｜依輸入條件分析需求、查詢真實機構。請以虛構情境試用；回答只在本分頁使用，不建立媒合案件。機構資料核對：2026/09/29–10/11；知識快照：2026/12/22。</aside>}
      {active && <div className="content care-controls">
        {path!=="/consent" && <button className="button secondary" type="button" onClick={()=>privacy.current?.showModal()}>資料使用說明</button>}
        <dialog ref={privacy} className="care-drawer" aria-label="資料使用說明">
          <div className="care-head"><button type="button" className="button secondary" onClick={()=>privacy.current?.close()}>返回評估</button></div>
          <PrivacyPage embedded/>
        </dialog>
      </div>}
      <FamilyFlow profile={result?.careNeedProfile} located={!!location && location.precision !== "NONE"} keepAnalysis={assessmentFollowup}>
      {(path === "/result" || assessmentFollowup) && (
        <ResultPage form={form} result={result} location={location} onSessionClosed={sessionClosed} hidden={assessmentFollowup} />
      )}
      <Routes>
        <Route path="/admin/knowledge" element={localAnalysisMode ? <Navigate to="/" replace /> : <AdminKnowledgePage />} />
        <Route path="/" element={<HomePage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/info" element={<KnowledgeInfoPage />} />
        <Route path="/consent" element={<ConsentPage onAccept={acceptConsent} />} />
        <Route
          path="/assessment"
          element={hasConsent ? <AssessmentPage sessionId={sessionId} initialForm={form} onSubmit={submitAssessment} /> : <Navigate to="/consent" replace />}
        />
        <Route path="/result" element={<></>} />
        <Route path="/resources" element={<ResourceLookupPage />} />
        <Route path="/providers/:providerId" element={<ProviderDetailPage />} />
        <Route
          path="/recommendations/:serviceType"
          element={<RecommendationPage assessmentId={result?.assessmentId ?? null} locationPrecision={location?.precision ?? null} location={location} />}
        />
        <Route path="/match" element={localAnalysisMode ? <main id="main-content" className="content"><h1>聯絡服務單位</h1><p>請使用單位公開電話、官方網站或 1966 洽詢服務。</p><Link to="/resources">查詢真實服務單位</Link></main> : <LeadPage sessionId={sessionId} assessmentId={result?.assessmentId ?? null} />} />
        <Route path="/session-ended" element={<SessionEndedPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </FamilyFlow>
      {!simpleHome && <footer className={active ? "assessment-footer" : undefined}>
        {!active && <>
          <p><Link to="/privacy">隱私告知</Link></p>
          <p>本平台不提供醫療診斷。長照交通服務 Kareocar 為外部平台，只以新分頁開啟。</p>
        </>}
        <FormalAssessmentReminder />
      </footer>}
    </SessionContext.Provider>
  );
}

export default function App() {
  // Preserve old /demo/#/... bookmarks after the server redirects them to the root.
  if (publicAnalysisMode && /^#\/(?![\/\\])/.test(window.location.hash)) {
    const destination = window.location.hash.slice(1);
    window.history.replaceState(null, "", destination);
  }
  const Router = demoMode ? HashRouter : BrowserRouter;
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
}
