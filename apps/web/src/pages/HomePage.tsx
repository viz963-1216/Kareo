import { FamilyArt, LineIcon } from "../components/FamilyArt";
import { Link } from "react-router-dom";
import { KAREOCAR_URL, OFFICIAL_CARE_MAP_URL } from "../externalServices";
import { demoEntryUrl } from "../demo";

export function HomePage() {
  return (
    <main id="main-content" className="hero home-page welcome-page">
      <section className="home-intro" aria-labelledby="home-title">
        <div className="intro-copy">
          <h1 id="home-title">照顧家人，<br /><span>誰能幫忙？</span></h1>
          <p className="lead">洗澡需要人扶？去醫院沒人接送？<br />回答幾個問題，幫自己或家人找服務。</p>
          {demoEntryUrl ? <a className="button primary" href={demoEntryUrl}>開始免費長照評估</a> : <Link className="button primary" to="/consent">開始免費長照評估</Link>}
          <p className="supporting-text">不用登入，不用填姓名。服務單位查詢涵蓋臺北市、新北市。</p>
        <details className="result-example">
          <summary>先看一個例子</summary>
          <p className="eyebrow">結果示意・不是您的評估</p>
          <h3 id="example-heading">例如，爸爸洗澡怕跌倒</h3>
          <p>可以問問看，能不能請人到家裡幫忙洗澡，或在浴室裝扶手。</p>
        </details>
        </div>
        <FamilyArt />
      </section>

      <section className="quick-paths" aria-label="直接查詢">
        <Link to="/resources" aria-label="查詢長照資源"><LineIcon name="pin" /><span>找人來幫忙<small>查台北、新北的服務</small></span></Link>
        <Link to="/info"><LineIcon name="book" /><span>查補助<small>看誰能申請、怎麼辦</small></span></Link>
        <a href={KAREOCAR_URL} target="_blank" rel="noopener noreferrer"><LineIcon name="care" /><span>預約接送 ↗<small>Kareocar・開啟新分頁</small></span></a>
      </section>
      <section className="notice home-note" aria-labelledby="boundary-heading">
        <p id="boundary-heading">想直接問人？<a href="tel:1966" aria-label="撥打長照專線 1966">打長照專線 1966</a></p>
        <p>其他縣市可查<a href={OFFICIAL_CARE_MAP_URL} target="_blank" rel="noopener noreferrer">衛福部長照服務地圖（另開新分頁）</a>。</p>
        <Link to="/privacy">查看資料使用與隱私說明</Link>
      </section>
    </main>
  );
}
