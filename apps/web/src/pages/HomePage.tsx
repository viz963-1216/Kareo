import { FamilyArt, LineIcon } from "../components/FamilyArt";
import { Link } from "react-router-dom";
import { KAREOCAR_URL } from "../externalServices";
import { demoEntryUrl, localAnalysisMode } from "../demo";

export function HomePage() {
  return (
    <main id="main-content" className="hero home-page welcome-page">
      <section className="home-intro" aria-labelledby="home-title">
        <div className="intro-copy">
          <p className="eyebrow">Kareo　長照一點通</p>
          <h1 id="home-title">第一次照顧家人，<br /><span>不用什麼都懂。</span></h1>
          <p className="lead">從自己或家人的生活困難開始，找出能幫忙的服務，整理好打給 1966 時想問的事。</p>
          {demoEntryUrl ? <a className="button primary" href={demoEntryUrl}>開始免費長照評估</a> : <Link className="button primary" to="/consent">開始免費長照評估</Link>}
          <p className="supporting-text">免登入　·　位置選填　·　免費使用</p>
          {localAnalysisMode && <p className="field-hint">回答只留在這個分頁，重新整理即清除。</p>}
        <details className="result-example">
          <summary>先看一份結果範例</summary>
          <p className="eyebrow">結果示意・不是您的評估</p>
          <h3 id="example-heading">把「不知道從哪開始」整理成可討論的重點</h3>
          <ul><li>可能需要的服務：例如居家照顧、輔具。</li><li>下一步：向個管師確認申請方式與適合的服務。</li><li>帶去討論：列印或複製本次需求摘要。</li></ul>
          <p className="field-hint">實際內容會依填答及可引用資料產生；這裡不顯示個人核定金額。</p>
        </details>
        </div>
        <FamilyArt />
      </section>

      <section className="quick-paths" aria-label="直接查詢">
        <Link to="/resources" aria-label="查詢長照資源"><LineIcon name="pin" /><span>查詢長照資源<small>找雙北服務單位</small></span></Link>
        <Link to="/info"><LineIcon name="book" /><span>制度與補助<small>了解申請方式</small></span></Link>
        <a href={KAREOCAR_URL} target="_blank" rel="noopener noreferrer"><LineIcon name="care" /><span>長照交通預約 ↗<small>Kareocar・開啟新分頁</small></span></a>
      </section>
      <section className="notice home-note" aria-labelledby="boundary-heading">
        <p id="boundary-heading">初評僅供參考，不提供診斷。長照資格、等級與補助請向 <a href="tel:1966" aria-label="撥打長照專線 1966">1966</a> 或所在地照管中心確認。</p>
        <Link to="/privacy">查看資料使用與隱私說明</Link>
      </section>
    </main>
  );
}
