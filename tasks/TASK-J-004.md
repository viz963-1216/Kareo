# TASK-J-004 — Release + Lead Operations + Recovery Readiness

> 2026-12-24 · J-004-r24 [D-05 分階段復原規則](../docs/D05_RECOVERY.md) 取代舊版對指定還原環境的要求。低量階段驗證受控邏輯備份與隔離復原。留存評估達 1,000 筆、收據涉及 800 個工作階段或復原風險升高時重評 C。D-05 仍未啟用。

歷史提交版本：J-004-r17（2026-10-08）。本輪恢復 release 公開查詢部署並停用不必要的 Netlify 自動部署；r16摘要易讀性、r15新北資料匯入已完成。完整正式營運仍待驗收。

Owner: Jerry  
Status: r24 分階段復原設計及唯讀預警完成，正式營運驗收仍待完成。

歷史紀錄：r9 營運者取消額外真人客服／權利演練，技術流程採合成整合驗證；實際申請的身分／代理權限核對仍適用。r8 雲端唯讀觀察：2筆刪除紀錄／2筆停用Session、健康／接洽／聯絡0，前後基準不變。每日清理首次自動事件、完整實體備份／副本退役、原 MVP Lead 接件及部署回滾仍待驗；release gate CLOSED。
Plan revision: 2026-09-19 / 10-22 MVP

## 2026-10-11 r21：同區輔具店面（Jerry 核准）

Demo ASSISTIVE_DEVICE 改以 ACTIVE、有效服務類別及店面所在地篩選，不要求到府服務範圍；行政區必須與居住地相同，不跨區補足，完整住址按同區已定位店面直線距離排序，行政區隨機並保留首次名單。明示「到府服務、品項、租賃及補助資格需另洽商家」。不把未知到府範圍標為已確認，不將輔具資源中心混入店面名單。居家照顧／護理、正式後端及 D-05 不變。沿用 r20 Allowed Paths，Submission Version J-004-r21。

## 2026-10-11 r20：同區推薦修正

沿用 r19 授權範圍，另授權 `/apps/api/tests/publicProviderPreview.test.ts` 更新依賴 Demo adapter 的既有測試；不得修改正式後端業務邏輯。候選所在地 city／district 必須同居住地，保留服務範圍資格，完整住址距離排序與行政區隨機均適用；空結果查詢連結保留同區。驗收含南港 exact／district、雙北41行政區三服務、零家／不足三家、返回名單穩定。部署限現有公開資料 Demo，完整 J-003／D-05 不採計通過。

## 2026-10-11 r19：Demo 居住地與推薦（Jerry 明確委託）

本輪額外授權 `/apps/web/**`、`/data/residence/**`、`/scripts/geo/**`、`/docs/**`、`/tasks/**`、CI。輸入為本分頁选填地址／行政區及公开機構名單，輸出為服務範圍相符的距離或隨機 Top 3。不得改 `/apps/api/**`、Supabase、Kareocar、正式同意 registry 或收集個案到雲端。驗收：完整門牌在瀏覽器精確定位，距離由未四捨五入值排序，無地址則行政區隨機且同評估保留；不匹配不猜測；無座標揭露涵蓋範圍；住址不在網路請求／需求摘要／API payload；卡片移除原因但保留官方资格警示。允許透過 staging PR、release promotion 部署当前 Demo，不採計為正式 E2E。

## 2026-10-08 r17：公開查詢部署

Jerry 明確指定 release 為正式部署來源，現有 Kareo 驗收DB繼續使用。允許先恢復公開GET查詢；同意／健康／Lead 不因此啟用，不把 Netlify production context 當作完整正式營運。完整 gate 繼續如實失敗／待驗。

## Goal / 目標

在 J-003 完整驗收通過後，以可回復的方式把原始 MVP 發布到 production，並確認 Lead 有真人接件、知識每日更新與隱私流程可操作。目標 2026-10-22；未通過 release gate 不得宣稱完成。

## Prerequisite / 前置條件

- J-003 完整驗收（release 模式）通過；B-011b 通過。
- D-05 同意版本 ACTIVE（含位置告知）；D-06 主要接件人為蘇子傑，週一至週五 09:00–21:00；不設備援接件人，以暫停媒合入口處理無法接件情形。回覆時限尚待核准，不得自行承諾。
- B-009 每日知識更新在部署環境有觸發紀錄（原始 MVP 必要項，無替代方案）。
- 可提前準備 checklist 與 runbook。
- 2026-10-07 [營運者取消額外真人客服演練](../docs/acceptance/D05-2026-10-07-owner-rehearsal-cancellation.md)：HPR-01～03 不再是前置／阻擋；以既有合成 HTTP/CLI/SQL 驗證工具。實際申請身分核對與 D-06 Lead 接件責任保留。

## 開始前必讀

`AGENTS.md`、`docs/PRODUCT_SPEC.md`、`docs/ARCHITECTURE.md`、`docs/DATA_MODEL.md`、`docs/API_CONTRACT.md`、`docs/GIT_RULES.md`、`tasks/README.md`。
高順位規格優先；本任務不自行定義新欄位、API 或產品規則。需要的規格先由 J-002 合併。

## Allowed Paths / Forbidden Paths

Allowed: `/docs/**`、`/tasks/**`、`/.github/**`、`/scripts/**`、root 部署設定
Forbidden: 所有未列出的路徑；不得提交 secret、真實個資或更改其他模組業務邏輯。

2026-10-07 r7 中心驗收補充：Jerry 既有委託範圍包含 `/tests/scripts/erasure-readiness.test.mjs`；僅測內部工具安全，不修改 A/B/C 業務邏輯。

## Deliverables / 驗收

- [ ] `docs/RELEASE_CHECKLIST.md`：確認 staging/production 資料隔離、環境變數、DB migration、網域、HTTPS、API routes、知識與 Provider 版本，保護既有 Kareocar。
- [ ] 指定接件人以合成 Lead 實演查看、接洽、狀態更新與失敗處理；沒有實際接件責任人不得宣稱媒合申請可營運。
- [ ] 確認隱私/同意/預估免責文案、刪除請求管道與清理排程可執行；測試資料清理。
- [ ] 設定錯誤/可用性觀測及責任人，log 不含個資；記錄 Netlify/Supabase 預算與額度告警、超額時行為（MVP 不使用 AI 服務，D-01）。需要付費或更換平台另由 Jerry 決策，任務不授權自動購買。
- [ ] 備份並在隔離測試環境演練還原，記錄可接受資料損失/恢復時間與結果；前端/Functions 能回復上一版，DB 使用相容 migration/前向修復方案，不以刪 production 資料回滾。
- [ ] staging→release Release PR，固定 release commit 與版本；發布後使用合成資料 smoke test，確認可用再開放正式流程。開放條件不滿足保留整合中提示並回報原因。
- [ ] `docs/RELEASE_RUNBOOK.md` 記錄發布、回滾、接件、告警與維護責任；交接人實際可取得必要權限。

## Target

10/19 功能凍結；10/20–10/21 發布演練與 smoke；10/22 交付。這是排程目標，未通過 release gate 不得冒稱完成。完整後台及會員系統不在 MVP。Crawler B-009 屬原始 MVP，release gate 列為必要項。


## Submission / Completion

從最新 `staging` 建立 `feat/j-004-mvp`，PR → `staging`，不得直接 push staging/release。
Submission Version 從 `J-004-r1` 起，退回後遞增。PR 必填 Added / Changed / Fixed / Known Issues / Tests or QA / Scope Check，逐項附驗收證據；未通過不得標記完成。模組合併不等於全站已上線。

## 變更紀錄

- 2026-09-23 J-002-r4：Goal／前置整併；移除 AI 預算項目；B-009 不再以 D-11 為替代；位置告知納入同意版本條件。

## r2 準備交付（2026-09-29）

修正發布前／後 gate 順序、接件責任與未核准時限；新增唯讀 smoke 與演練紀錄範本 docs/RELEASE_REHEARSAL.md。這些文件與本機測試不代表 J-004 已完成，真人及隔離環境演練均仍待執行。

## r3 操作準備（2026-10-03）

新增 docs/PRIVACY_REQUEST_RUNBOOK.md，涵蓋收件、最少身分確認、停止聯繫、正式工具處理、核對、回覆與備份再刪除；Jerry 已確認信箱能收信與回覆。更新發布固定目標表、回滾及隔離還原步驟與最新演練狀態。文件準備完成，不勾選未執行的 Deliverables；D-05仍DRAFT、release gate仍CLOSED，整體J-004未完成。

## r4 現有驗收環境與恢復工具（2026-10-04）

Jerry 指定現有 Kareo 為驗收並暫不建立付費正式 DB。#71 與六個來源模組 PR 已合併；既有核准 migration 0019～0022 已套用，35 資源／30 服務／98 範圍／19 特約縣市已匯入，原始業務資料完整保留。21 表應用快照在本機 PGlite 還原並逐列雙向比對通過；這不是 Supabase physical 還原或正式 RPO/RTO。每日清理沿用受保護 DATA_STEWARD CLI，workflow 預設未啟用，人工執行預設 dry-run。12 個操作工具測試通過。詳見 `docs/acceptance/J004-2026-10-04-acceptance-environment.md`；未完成項目仍不勾選。

## J-004-r5：合成備份再刪除（2026-10-05）

LOCAL-39／40 已在 PGlite 應用資料還原後，重套真實本機 HTTP 產生的合成撤回／刪除紀錄與既有 SQL 清理，通過；涵蓋還原復活的負向對照、四類健康資料、聯絡清空、同意證據、無關有效資料與冪等重試。原始快照與請求只存記憶體，報告只列筆數。這不是雲端實體備份還原，也尚未交付正式獨立刪除紀錄保存或無 token 權利工具；不勾選完整 J-004。

## 2026-10-07 雲端操作更新

受保護工具及真實 Supabase／Blobs 13項檢查通過；私人實際部署空白Session建立、DELETE及失效5項通過，既有清理workflow dry-run／commit實跑成功。每日清理開關已啟用；首次自動事件仍待觀察。單列合成還原不是實體備份演練，不勾選完整還原／發布。J-003 Integrated仍否，D-05 DRAFT；目前未正式發布。證據見 docs/acceptance/J003-2026-10-07-cloud-retention.md。


2026-10-07 r25準備補充：[實際6份Physical清冊與隔離還原檢查點](../docs/acceptance/D05-2026-10-07-backup-inventory.md)已完成；沒有點Restore、覆寫共用驗收資料庫或新增付費專案。實體備份恢復／副本退休仍待核對，不勾選完整還原或正式發布。每日更新及清理已固定已驗證Ubuntu24.04；來源仍有2失敗，首次自動清理待驗。

## 2026-10-07 J-004-r7：移除刪除紀錄前的唯讀檢查

新增受保護既有 staging 環境入口，個人 DATA_STEWARD 驗證後讀獨立紀錄與真實 HEAD 筆數，前後改變或錯誤即停止。只觀察健康資料、Session 停用、接洽／聯絡清除，另列保留案件與同意證據；永不授權 purge／ACTIVE，備份退役六條件維持待驗。11 項新增安全測試通過，實際雲端執行另記；詳見 [r7 報告](../docs/acceptance/J004-2026-10-07-erasure-readiness.md)。

2026-10-07 J-004-r8：#100 八項CI及Preview成功後合併；staging 52e28ee 的雲端唯讀流程37635755368成功，2筆紀錄／2筆DELETED、四健康表及對應Lead／同意0。獨立前後SQL的Session全列摘要及筆數相同，未執行清理／權利寫入或purge。實體還原／副本退役仍待驗；[真人權利演練案例](../docs/acceptance/D05-2026-10-07-human-rights-rehearsal.md)已備妥，尚未採計真人執行。

## r9 營運者取消額外客服演練（2026-10-07）

HPR-01～03 標記 CANCELLED_BY_OWNER；不再要求額外真人訓練報告。同步權利操作手冊、Gate 0、決策與驗收看板；保留實際申請核對及原 MVP 接件、實體備份、副本退役與部署條件。取消不是 PASS；新合成整合執行另附精確 commit 與結果，不填入 49 項部署 E2E。

## r10 獨立可分享 demo（2026-10-07）

Jerry 核准虛構個案展示站：展示隱私說明與完整前端流程可先通過，正式 D-05 與部署 E2E 分開。使用獨立 demo-pages／GitHub Pages（Netlify 額度阻擋時），禁止將 mock 展示部署到 kareo-tw／Kareocar；建置與部署腳本限定靜態檔案及既定站台，不送雲端個案。詳見 [展示報告](../docs/acceptance/J004-2026-10-07-shareable-demo.md)。


2026-10-07 r11：可分享的虛構個案展示站已發布 https://viz963-1216.github.io/Kareo/；實際公開瀏覽器已完成評估→結果→Top 3→媒合示範與重設。驗證及展示操作見 docs/acceptance/J004-2026-10-07-shareable-demo.md。DEMO_APPROVED 只限展示，正式 release 維持原閘門。

## 2026-10-08 J-004-r12／A-008-r1

Jerry 要求公開網址改用真實機構及依輸入條件計算，不再固定 demo 回應。新增 [A-008](TASK-A-008.md)：真實資料與可追溯範圍；本輪重用正式規則引擎／資源 filter，保留原 35 筆並補一筆真實輔具商家。公開資料版不送雲端個案、不建立 Lead、不代替完整 J-003／D-05。詳見 [r12 報告](../docs/acceptance/J004-2026-10-08-real-public-data.md)。

## J-004-r13／A-008-r2 — 官方資源擴充（2026-10-08）

依 Jerry 本回合四項決定完成中央跨模組實作：居服名冊、輔具官方分類、17 中心／分站公共服務、移除中心上限與大量資料分頁。追加 0029 public_info migration；same-source sidecar 經既有原子匯入，不增瀏覽器資料库權限。公開資料版更新由本輪 PR 通過後部署，驗收環境差額匯入另附證據。正式 D-05、J-003 Integrated、49 項部署 E2E 不由資料／本機驗證代替。

## J-004-r14／A-008-r3 — 公開頁回查收尾

跨名冊同門牌路段中文／數字別名合併三組，原始列及分类不丟失；新增 gate 防止重複家數與手機／0800 誤截為市話。最後完整主電話與逐列來源可追溯，原 36 筆核心資料不變。目前 canonical 800 筆；詳見 r14 官方名冊報告與執行驗證紀錄。

2026-10-08 r15 收尾：#109 已合併，驗收 Supabase 差額匯入完成且逐欄讀回一致；原800及子表保留，總1118／ACTIVE1117，新北官方居服可用365。公開 Pages 真實資料快照已發布，實際操作新北365／板橋159與DB一致；非瀏覽器即時DB查詢。八項CI、50項LOCAL HTTP及71項資料QA通過，完整正式發布仍待驗。詳見 [實際執行證據](../docs/acceptance/J004-2026-10-08-ntpc-home-care.md#executed-closeout--2026-10-08)。

## J-004-r16／C-009-r2 — 摘要閱讀調整

依 Jerry 明確要求，初評200字內、完整補助可展開，個管師摘要保留完整原文並條列。前端87測試與real build通過；實際虛構條件操作為111字、25個完整政策重點。公開資料版發布紀錄見本PR conversation；[本輪報告](../docs/acceptance/C009-2026-10-08-readable-summary.md)。不改資料库／正式同意，不代替49部署E2E。

## 2026-10-11 J-004-r22／A-008-r6 — 完整居家護理名冊

Jerry 授權中心整合 147 家官方機構：差額匯入144家、保留原1118及舊3家核心、公開前端支援名冊缺電話、精確門牌展示位置與 release 發布。允許本輪資料 gate、前端公開回應／卡片、build-demo、CI、資料匯入及驗收文件修改；不得改正式同意／健康資料／RLS／其他專案。範圍與驗證見 [本輪報告](../docs/acceptance/J004-2026-10-11-home-nursing-catalog.md)。

## 2026-10-12 r23：Kareo 公開網址發布

Jerry 要求將已完成版本發布到 Netlify 正式網址，取消 Demo 呈現並最後處理正式個案資料蒐集的隱私啟用。Allowed Paths：apps/web/**、scripts/**、tests/web/**、tests/scripts/**、.github/workflows/ci.yml、netlify.toml、docs/**、tasks/**；沿用既有 Jerry 跨模組整合授權。Forbidden：apps/api 業務程式、data、正式同意 registry、Supabase 寫入／權限、Kareocar。

驗收：一般首頁與 BrowserRouter、無 Demo 標籤或入口、實際唯讀機構與制度 API、分頁內初評與住址運算、沒有個案寫入與假媒合成功、需求摘要與同區建議可操作、舊 /demo/ 正確導向、精確 release SHA 與正式 Netlify 發布證據。已發現但尚未收錄的622家居家醫療參與機構與新北輔具完整清冊不冒稱本輪完成；D-05／完整 J-003 狀態不變。
