// The public assessment is in-memory only. Never register this as an API consent.
export const publicConsentVersion = "2026-12-22-r1";
export const publicConsentStatement = "我已閱讀隱私權政策與服務條款，同意在這個分頁使用我有權提供的健康與照顧資料，整理初評建議和報告。";

export function PublicConsentScope() {
  return <>
    <p><strong>會用到哪些資料？</strong><br />年齡區間、行動與生活能力、照顧需求、居住情形和家庭人力。替別人填寫前，請先取得本人同意或確認有代理權。</p>
    <p><strong>哪些可以不填？</strong><br />身障證明狀況、家庭經濟身分、地區和地址都可以略過。仍可評估，但補助試算或同區機構名單可能較少。</p>
    <p><strong>誰會收到？</strong><br />回答、完整住址與報告不會傳給 Kareo 伺服器、外部 AI 或機構。選填地址時，下載門牌資料的請求會顯示行政區。</p>
    <p><strong>怎麼停止？</strong><br />重新整理、重新開始或關閉分頁即可清除本次回答。已複製、列印或下載的報告要自行清除。</p>
  </>;
}
