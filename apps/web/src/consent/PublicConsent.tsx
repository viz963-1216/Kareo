// Only static notice text may enter the download. No answers or consent state.
export const publicConsentVersion = "2026-12-22-r2";
export const publicConsentStatement = "我已閱讀隱私權政策與服務條款，同意在這個分頁使用我有權提供的健康與照顧資料，整理初評建議和報告。";
const email = "viz963@gmail.com";
const sections = [
  ["誰負責？用來做什麼？", "Kareo 營運者為蘇子傑。你的瀏覽器會依固定規則整理照顧需求、補助試算、服務建議與報告。我們不販售評估資料，也不用來投放廣告。"],
  ["會用到哪些資料？", "年齡區間、行動與生活能力、照顧需求、居住情形和家庭人力。替別人填寫前，請先取得本人同意或確認有代理權。"],
  ["哪些可以不填？", "身障證明狀況、家庭經濟身分、地區和地址都可以略過。仍可評估，但補助試算或同區機構名單可能較少。不同意初評也能免費查詢長照資源。"],
  ["誰會收到？", "回答、完整住址與報告只在你使用的裝置上處理，不會傳給 Kareo 伺服器、外部 AI 或機構。選填地址時，下載門牌資料的請求會顯示行政區。"],
  ["連線時會留下什麼？", "Cloudflare、Netlify 提供網站服務，Supabase 提供公開資料庫。公開查詢條件會送到伺服器，可能留在網址及瀏覽紀錄。主機可能為安全維運處理 IP 位址、瀏覽器資訊、請求路徑及時間，可能涉及境外處理，日誌保存依各服務設定而異。請勿用個人資料搜尋。"],
  ["怎麼停止或撤回同意？", "重新整理、重新開始或關閉分頁即可清除本次回答。已複製、列印或下載的報告要自行清除。分頁關閉不會清除客服信件或連線紀錄。"],
  ["如何申請資料權利？", "如需查詢、閱覽、複製、補充、更正、停止蒐集、處理或利用，或刪除 Kareo 持有的資料，請來信說明需求。請勿附上身分證、密碼或病歷。客服信件由電子郵件服務商處理。"],
];
const scope = "本次同意不包含雲端儲存個案、GPS 定位、電話媒合或向業者轉交資料。";
const title = "Kareo 公開版個人資料告知與同意書";
const notice = [title, publicConsentVersion, scope, ...sections.map(pair => pair.join("\n")), email,
  publicConsentStatement, "本文件僅供留存，不代表已勾選同意。"].join("\n\n");

export function PublicConsentScope() {
  return <>
    {sections.map(([question, answer]) => <p key={question}><strong>{question}</strong><br />{answer}</p>)}
    <p><a href={`mailto:${email}`}>{email}</a></p>
    <p><a download={`Kareo-consent-${publicConsentVersion}.txt`}
      href={`data:text/plain;charset=utf-8,${encodeURIComponent(notice)}`}>下載本版個資告知與同意書</a></p>
  </>;
}
export const publicConsentExclusions = scope;
