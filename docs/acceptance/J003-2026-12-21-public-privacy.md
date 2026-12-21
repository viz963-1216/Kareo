# J-003-r46｜公開版更新後驗收

[Netlify 正式站](https://kareo-tw.netlify.app/) 的 release `7f0018134ea7fbabe78242a268fe6b054a44d926`。每份結果均核對前後部署。未套用舊版或其他站點的紀錄。

```sh
node scripts/acceptance-gate.mjs --mode=release --base-url=https://kareo-tw.netlify.app --commit=7f0018134ea7fbabe78242a268fe6b054a44d926
```

129 PASS、0 FAIL、35 PENDING，排除 35 份舊版紀錄。退出碼 1，P0 尚未通過。部署 E2E 共 14/49 通過，包含 05、10、12、16、21、25、26、27、35、39、44、45、47、49。紀錄位於 tests/e2e/results/*-7f00181.json。

- [PR #192](https://github.com/viz963-1216/Kareo/pull/192) 的 Chromium 檢查涵蓋同意頁、無定位、補助及公開查詢。44 採較晚的完整瀏覽器紀錄。48 缺少無發布版本等情境，維持待驗。
- 21 筆發布內容比對通過。12/18 至 12/21 共 72 次來源檢查成功。36 筆知識變更待審，未自動核准。
- 機構資料四表比對相符。匯入回滾檢查使用 tests/db/verify-cloud-provider-rollback.sql，未留下測試機構。
- 未新建 session、評估或媒合，未啟用 D-05。舊版已通過的 01、03、17 須另行驗證。完整同意流程、異常注入與管理操作仍待適當環境與條件。
