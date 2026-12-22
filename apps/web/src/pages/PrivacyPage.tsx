import { CloudPrivacyDraft, CloudDraftDownload } from "../consent/CloudPrivacyDraft";
import { PublicConsentScope, publicConsentExclusions, publicConsentStatement, publicConsentVersion } from "../consent/PublicConsent";
import knowledge from "../../../../data/public-preview/published-knowledge.json";
import providers from "../../../../data/providers/staging/provider-public-info.json";

import { Link, useSearchParams } from "react-router-dom";
import { consentArchive, consentArchives } from "../api";
import { ConsentDocument } from "../consent/ConsentDocument";
import { localAnalysisMode, publicAnalysisMode } from "../demo";

const latestProviderCheck = providers.reduce((latest, {publicInfo}) => {
  const day = publicInfo.checkedAt;
  return day && day > latest ? day : latest;
}, "");

export function PrivacyPage({embedded=false}:{embedded?:boolean}) {
  const [parameters] = useSearchParams();
  if (localAnalysisMode) return <section id={embedded ? undefined : "main-content"} className="content public-policy">
    <p className="eyebrow">Kareo 公開版 · 初評同意書 {publicConsentVersion}</p>
    <h1>隱私權政策與服務條款</h1>
    <p><strong>回答留在這個分頁，報告由你決定要交給誰。</strong> 不做評估也能免費查詢長照資源。</p>
    <section className="panel">
      <h2>個人資料告知與同意書</h2>
      <PublicConsentScope />

      <details>
        <summary>開始評估時，我同意了什麼？</summary>
        <p>{publicConsentStatement}</p>
        <p>只有在評估頁勾選並按下「同意並開始評估」才會開始。閱讀本頁不代表同意。</p>
      </details>
      <details>
        <summary>地址怎麼用？會自動定位嗎？</summary>
        <p>公開版不使用 GPS。你選填地址時，瀏覽器會下載所選行政區的公開門牌檔，在裝置上比對地址和估算直線距離。門牌座標可能有誤差。</p>
        <p>居家照顧與護理只列出確認能到府的同區單位。輔具名單依店面所在地整理，到府與租借請另洽商家。特約縣市不代表服務範圍。</p>
      </details>
      <details>
        <summary>使用工具箱或分享報告時要注意什麼？</summary>
        <p>工具箱和個管師報告的補充資料也只在本分頁處理。請勿輸入姓名、身分證字號、完整病歷或電話。</p>
        <p>報告不會自動送件。使用共用裝置時，請自行清除剪貼簿及下載檔案。</p>
      </details>
      <details>
        <summary>查資料時，哪些服務會收到資訊？</summary>
        {publicAnalysisMode && <p>公開資源與制度查詢讀取 Kareo 資料庫中的已核對機構與已發布知識。</p>}
        <p>開啟 Google Maps、Kareocar 或官方網站後，適用該網站的政策。連結不附帶你的評估回答、住址或電話。開啟接送網站不代表已完成預約。</p>
      </details>
      <details>
        <summary>以後開放定位或媒合，會再問我嗎？</summary>
        <p>會。{publicConsentExclusions}這些功能目前未開放。</p>
        <p>若日後啟用，會先說明資料用途與保存期限。定位可拒絕；電話聯絡須另行勾選。轉交前會列出機構、資料和用途，再請你決定是否同意。</p>
        <p><strong>未來雲端服務的保存規劃（尚未生效）</strong></p>
        <ul>
          <li>評估資料自最後使用起最長 90 天。</li>
          <li>媒合聯絡資料自結案或取消起最長 180 天，案件紀錄最長 1 年。</li>
          <li>同意紀錄自取得起最長 3 年。</li>
        </ul>
        <p>備份及日誌的保存方式會在啟用前另行公告。以上期限不適用於本次分頁內的評估。</p>
        <p><CloudDraftDownload /></p>
      </details>
      <details>
        <summary>服務條款與資料來源</summary>
        <p>初評、補助試算與照顧計畫免費提供參考，不代辦申請、不作醫療診斷，也不保證補助或服務名額。實際資格與金額請洽 1966 或所在地照管中心。</p>
        <p>初評與同區名單以建置時的公開資料及固定規則計算。不同機構的核對日期可能不同。</p>
    <ul>
      <li>雙北機構名單中最新一筆核對日期：{latestProviderCheck || "未提供"}</li>
      <li>初評知識快照匯出日期：{knowledge.exportedAt}</li>
      <li>初評使用的已發布知識版本：{knowledge.version}</li>
      <li>法規來源最後檢查時間：未提供。檢查成功不代表已更新，審核發布後才會更新初評。</li>
    </ul>
    <p>門牌定位資料：<a href="https://data.taipei/dataset/detail?id=b7c8e724-1e98-45ee-a0bd-f3840623ed97" target="_blank" rel="noopener noreferrer">臺北市政府民政局 2026 臺北市門牌位置數值資料（2026-10-02）</a>、<a href="https://data.ntpc.gov.tw/datasets/d7b568ab-3819-40c8-a6e7-a6b199443101" target="_blank" rel="noopener noreferrer">新北市政府民政局 2026 新北市門牌位置數值資料（11509）</a>。此開放資料依<a href="https://data.gov.tw/license" target="_blank" rel="noopener noreferrer">政府資料開放授權條款</a>進行公眾釋出，於遵守條款的前提下利用。</p>
      </details>

    </section>
    {!embedded && <p><Link to="/">返回首頁</Link></p>}
  </section>;
  const requestedVersion = parameters.get("version");
  const archive = requestedVersion ? consentArchives.find(entry => entry.version === requestedVersion) : consentArchive;
  if (archive) return <ConsentDocument key={archive.version} archive={archive} />;
  if (requestedVersion) return <main id="main-content" className="content"><h1>找不到指定的服務說明版本</h1><p role="alert">此版本不在可查閱的正式文件清單內。</p><p><Link to="/privacy">返回隱私告知</Link></p></main>;
  return <main id="main-content" className="content">
    <p className="eyebrow">隱私與資料使用</p>
    <h1>Kareo 隱私告知</h1>
    <p className="notice">草案版本：2026-10-03-r2-draft。正式評估與媒合尚未開放；以下是預定資料處理方式，保存、撤回與刪除流程須完成驗證後才能啟用。</p>
    <CloudPrivacyDraft />
    <p><Link to="/">返回首頁</Link></p>
  </main>;
}
