# J-003-r35 公開查詢與匯入驗收

2026-12-20，Netlify release 26d9812c7dcf86ac1f68680cf2d3af0c47293006。使用該版本執行 scripts/acceptance-gate.mjs 的 release 模式，123 PASS、0 FAIL、41 PENDING，13 份其他版本報告未採計。部署驗收通過 8／49，完整發布仍被阻擋。

- E2E-27 已執行 A-004 與 tests/db/verify-cloud-provider-rollback.sql，核對雲端四張表及正式來源欄位，依 id 排序後以 SHA-256 比對。服務與區域的外鍵失敗可完整回滾，有效控制組確實寫入後回滾，無殘留。詳見 tests/e2e/results/import-26d9812.json。
- E2E-44 [託管 Chrome 執行紀錄](https://github.com/viz963-1216/Kareo/actions/runs/50602076047)。首頁、兩頁各 20 筆、臺北市萬華區與新北市板橋區真實查詢、離線錯誤、連線復原與詳情均通過。詳見 tests/e2e/results/lookup-26d9812.json。
- Supabase deletion_runs 顯示 12 月 19 日與 20 日台北時間的非試跑清理成功，分別刪除 3 與 0 筆工作階段，轉介皆 0。查核時無 DELETION_REQUESTED。過期權杖不一定符合清理條件。這不證明含個資、備份副本及整體刪除流程已完成。

可從 Actions 手動觸發 Public lookup browser acceptance。在更新驗收工具的 PR 與 release push 也會執行。依 GitHub release 分支完整 SHA 核對部署前後版本及部署 ID。測試使用獨立瀏覽器，攔截非公開 API 並報錯，無模擬回應，僅保存公開篩選與結果摘要。下載 lookup-acceptance 後仍須對正確版本執行發布驗收，不自動認列其他版本或上線。
