# J-003-r34 — Docker 復原演練

GitHub Actions 的 Docker recovery rehearsal 在送往 staging、release、main 的 PR 和推送至 staging 時執行。也可在 Actions 選擇 Run workflow。使用 GitHub 託管的標準 Ubuntu 執行器，無須開啟個人電腦或提供雲端資料庫密碼。每個分支只保留最新執行，逾時上限 10 分鐘。

1. 在全新的 PostgreSQL 17 容器套用 Kareo 的 Supabase migrations，建立兩筆合成評估和一筆測試轉介。僅使用隨機的本機連接埠及一次性密碼。
2. 建立 pg_dump 自訂格式備份、pg_basebackup 實體備份。檢查 SHA-256 與 pg_verifybackup，之後才向來源資料庫提出刪除要求。收據另存於執行器記憶體。
3. 分別在獨立容器以 pg_restore 和實體資料目錄復原。逐表比對筆數，核對刪除前狀態。混入異專案收據的批次必須被拒且不更動測試紀錄。正確重播須清除目標聯絡資料、保留對照組評估，重試須為零筆刪除。
4. 移除容器及測試磁碟區。僅上傳 synthetic-postgres-recovery 的 JSON 摘要，保存七天。失敗時查 Actions 步驟記錄。

邏輯備份沿用[正式加密腳本](../../docs/ENCRYPTED_BACKUP.md)，使用一次性 age 身分核對密文摘要、解密、錯誤私鑰及損壞檔案。實體備份僅留於臨時測試磁碟區。

在具備 age、age-keygen、Python 3、flock、GNU coreutils、Docker Engine 及 Node 22 的拋棄式 Linux 環境可從 repo 根目錄執行

```sh
npm ci --prefix tests/db --ignore-scripts --no-audit --no-fund
node tests/db/docker-recovery.mjs
```

此流程驗證應用資料庫的復原能力。Supabase 代管備份、Auth、Storage、Netlify Blobs 及供應商副本汰換均不在範圍內。既有 Local HTTP integration 負責 PostgREST 與 API。此流程不備份正式資料、不部署網站、不計入 49 項正式驗收，亦不解除 D-05。
