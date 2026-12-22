// Only known page furniture. Keep article dates, benefit amounts and actual contacts.
const taipei = new Set(["SRC-TPE-HEALTH-LTC-APPLY", "SRC-TPE-DOSW-HOME-CARE",
  "SRC-TPE-DOSW-LTC-TRANSPORT", "SRC-TPE-HEALTH-RESPITE-NEWS"]);

export function reviewText(sourceId: string, text: string): string {
  if (taipei.has(sourceId)) {
    return text.replace(/點閱數：\s*[\d,]+(?= 資料更新：)/g, "點閱數：")
      .replace(/更新日期 \d{3}-\d{2}-\d{2}(?= 瀏覽人次 \.\.$)/, "更新日期");
  }
  if (sourceId === "SRC-NTPC-ESERVICE-LTC" || sourceId === "SRC-NTPC-ESERVICE-AD") {
    return text.replace(/瀏覽人次：\d+(?= 回最上方$)/, "瀏覽人次：");
  }
  if (sourceId === "SRC-NTPC-CAREYOU-BRANCH" || sourceId === "SRC-NTPC-CAREYOU-LTCTS") {
    return text.replace(/瀏覽人數：[\d,]+ 網站最後更版時間：\d{4}-\d{2}-\d{2} 今日日期：\d{4}-\d{2}-\d{2}(?= 有其他問題嗎？)/, "網站統計");
  }
  if (sourceId === "SRC-LAW-L0070059") {
    return text.replace(/熱門詞彙： [^。]{1,100} 全國法規資料庫 最新訊息 中央法規/, "全國法規資料庫 最新訊息 中央法規")
      .replace(/瀏覽人次總計[： ][\d,]+人 本月瀏覽人次[： ][\d,]+人 目前使用人次[： ][\d,]+人 電子報訂閱(?:人數 )?[：]?[\d,]+人/g, "網站統計")
      .replace(/(本網站由法務部全國法規資料庫工作小組維運管理)\.{1,3}(?= 法務部地址)/, "$1");
  }
  return text;
}

export function isMojError(sourceId: string, text: string): boolean {
  return sourceId.startsWith("SRC-LAW-") &&
    /^Error Error Error This page can't be displayed\. Contact MOJ support for additional information\./.test(text);
}
