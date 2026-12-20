# J-003-r33｜2026-12-18 公開站與隔離還原驗證

驗收目標 https://kareo-tw.netlify.app/ ，release 26d9812c7dcf86ac1f68680cf2d3af0c47293006。僅對此部署採計。未啟用 D-05 或更改個資功能。

## 部署驗收

在上述 commit 使用 scripts/acceptance-gate.mjs --mode=release 並指定完整 commit、base-url。共 121 PASS、0 FAIL、43 PENDING，另排除 13 份不同版本紀錄。49 項部署 E2E 中通過 01、03、12、16、17、21，其餘 43 項待驗，完整 MVP 不可發布。對應測試紀錄在 tests/e2e/results/*-26d9812.json。

- E2E-12、16 由瀏覽器自動化操作並核對公開 API。機構清單及詳情的名稱、電話、地址與地圖相符，錯誤 ID 回傳 404 且有返回提示。首頁與導覽列各自開啟交通平台登入頁。首頁只見 Netlify 框架，未嵌入交通平台。
- E2E-17 採用 run-token-expiry-e2e.mjs。空白測試工作階段經保護條件核對後才調整期限。過期回 401，有效但尚未同意回 403。完成的測試已收到刪除受理回應。先前中斷的另一筆空白測試已過期，未收到刪除受理回應。均未證實實體清除。
- p0-matrix.json 的 27 個 GET 通過，僅供元件驗證。清理工作流程已恢復，[試跑](https://github.com/viz963-1216/Kareo/actions/runs/50258011248) 當時計數 2 個工作階段、0 筆轉介、0 筆同意，未執行刪除。外部尚未套用的要求不在計數內。

## 只使用合成資料的本機演練

Windows PostgreSQL 17.12，EDB 安裝檔 SHA-256 a8cc32b7b87f849fe02f53a07a08f5f3fea1941bd607d347f1454e0502806a08。兩輪使用獨立來源與目標，僅監聽 loopback。各套用 29 份 migrations，依 tests/db/verify-concurrency.mjs 的 seedLead 建立合成案例、額外的對照評估與測試用 DATA_STEWARD。備份後在來源執行 request_session_deletion，測試用收據另存於備份外。

1. p0-recovery.json 使用 pg_dump -Fc 及 pg_restore --exit-on-error --single-transaction，先核對檔案 SHA-256。
2. p0-physical.json 使用 pg_basebackup -X stream --manifest-checksums=SHA256，通過 pg_verifybackup 後從該副本啟動。manifestSha256 是實體備份清單指紋，sha256 是同輪附帶產生的邏輯備份指紋。

兩輪還原後比對 29 張表的筆數，確認兩筆評估和一筆聯絡資料已復現。混入其他專案的批次被拒，資料保留。使用 LOCAL-SYNTHETIC 重播正確收據並執行清理後，目標工作階段已刪除、轉介已取消且聯絡資料清空，另一筆評估保留。再次重播清理為零筆。計時涵蓋本機目標啟動至驗證完畢，不能推算雲端 RTO。兩輪均已關閉資料庫。

## 尚未通過

本機收據沒有經過正式 Netlify Blobs。未驗證 Supabase 供應商實體還原、備份及其他可復原副本汰換。免費名額已滿，未暫停既有服務、建立付費專案或調整同意版本。仍須完成 D-05 其餘核准條件及部署回歸。P0 保持未結案。
