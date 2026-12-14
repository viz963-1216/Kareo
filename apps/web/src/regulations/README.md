# Kareo 長照法規索引 TW-LTC-20261214-r1

## 範圍與來源

- 中央部分使用[法務部全國法規 API](https://law.moj.gov.tw/api/swagger) 開放資料經 [mojLawSplitJSON 切分的 2026-12-11 快照](https://github.com/kong0107/mojLawSplitJSON/tree/7721918682c5c9a9127b7051ee504237c3e8169f/ch)。34 部法規包括長期照顧相關法規及老人福利、身障權益、輔具補助、原住民交通、家庭看護訓練與聘前講習。共 813 個條號（包含刪除條文占位），另有 34 個附件連結。保留異動日與分階段施行說明。並非所有條文均已施行。
- 166 筆碼別對應[申請及給付辦法](https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0070059)附表四及四之一，價格欄與內文僅作校閱，不作試算資料。跨列共用說明可能不完整，須核對 PDF。
- 參考[長照研究室 2026-09-18 函釋索引及給付資料](https://github.com/yinyi114work-ai/ltc-case-manager/tree/8f25cf016c53dc4637a10d9a9b753fad0b16dd71/law)所載政府文號、標題與公文資料。保留 157 筆書目，另增[衛部顧字第1151963257號函](https://www.health.taichung.gov.tw/3395450/post)。共 158 筆，包含附件及同文號系列，非 158 件獨立函釋。來源未附日期者不推算發文日。年度連結為[新北市政府中央函釋彙整](https://www.missing.ntpc.gov.tw/w/agecare/ann-central)，需用文號或標題查找。部分另提供政府網站對應公文。原始書目 66 筆有文字，僅保留具主旨且排除聯絡資訊疑慮的 47 筆節錄供內部核對，可能有 OCR 缺字，無逐字完整性保證。
- 雙北在地制度與全國摘要沿用 data/public-preview/published-knowledge.json 的有效已發布紀錄，不計入上述資料筆數。

## 內容邊界

公開版只讀 catalog.json 的書目與官方網址、topics.json 主題詞，以及有效已發布資料。bodies.json 為逐條校閱稿，僅供 Vite 開發模式載入。開啟 /info 下的法規查詢可校閱全文，亦可從首頁家庭工具箱進入。未核准的原文轉錄不會隨正式建置載入，不進入個人化建議與金額計算。查詢不寫入 URL、儲存空間或 API。

## 資料更新及審核

1. 更新前依各 PCode 重新取得法務部開放資料，逐一比對異動日、生效日、施行說明及附件。條次新增或刪除時以 PCode 與條號比對，勿依陣列位置覆蓋。重建索引時同步核對內文鍵與主題詞。
2. 碼別比對附表四及四之一，保留大小寫與尾碼。函釋按完整文號、日期與主旨核對年度清單，勿僅用數字部分去重。移除個案識別、署名、電話、信箱與收發文資訊。無原文或有爭議時保留索引。
3. 依專案內容包流程審核要提供民眾的制度說明，經 Jerry 核准、後端發布並更新已發布快照後顯示。更新 revision、來源版本、測試的預期筆數與 PR 記錄。
4. 在 apps/web 執行 npm test 和 npm run build。regulations.test.ts 檢查來源、筆數、文號衝突、全文與公開查詢。familyBrowser.test.ts 在 GitHub Linux runner 檢查兩種寬度。
