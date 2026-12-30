# J-004-r25｜Kareo 加密備份

| 用途 | 執行位置 | 時間與啟用方式 |
|---|---|---|
| 自動演練 | GitHub Actions 的 Docker recovery rehearsal | PR、推送 staging、手動觸發。合併到預設分支後每天台北時間 01:17 排程。僅合成資料和一次性金鑰。 |
| 實際備份 | 營運者管理的 Linux 主機，私有磁碟或已掛載的獨立儲存空間 | 安裝並啟用 systemd timer 後每天台北時間 02:17。關機錯過時開機補跑一次。GitHub 不會取得此服務的金鑰和資料庫授權。 |

## 範圍與限制

只匯出指定 Kareo 專案 PostgreSQL 的 public 結構與資料，涵蓋敏感欄位。沒有涵蓋 Auth、Storage 檔案、其他 schema、全域角色、供應商設定或外部刪除日誌。須另外維護相容角色、擴充套件、版本及獨立刪除紀錄。這個版本沒有啟用 D-05，沒有自動刪除舊檔、購買空間或發送外部訊息。

使用 pg_dump 自訂格式串流至 age 原生公鑰加密。僅寫入權限 0600 的密文，在所有階段成功且完成磁碟同步後，以硬連結發布唯一檔名。輸出是密文 SHA-256 及檔名，應在獨立受控日誌保存核對。匯出或加密錯誤會返回非零。若程序遭強制中止，隱藏的 .partial.* 檔可能殘留，不能當成有效備份。不得把備份、密碼、私鑰或還原結果放入 Git、GitHub 附件或共用資料夾。

## 正式設定

1. 在受控離線裝置以 `age-keygen -o kareo-identity.txt` 建立身分，另行保管可復原的私鑰副本。以 `age-keygen -y kareo-identity.txt` 核對公鑰。備份主機只放公鑰。新版 age 1.4 產生的 `age1pq1…` 混合式公鑰需要 age 1.4 或更新版執行備份與還原，既有 `age1…` 原生公鑰仍可使用。輪替後保留能解密尚未汰換備份的舊私鑰。
2. 使用有 systemd、Bash、Python 3、GNU coreutils、flock、age 及 PostgreSQL 17 客戶端的 Linux 主機。建立專用無登入帳戶和群組 kareo-backup。配置獨立私有位置 /var/lib/kareo-backups，目錄歸該帳戶、權限 0700，需支援 flock、硬連結和 sync。若為掛載磁碟，設定系統掛載相依性並讓未掛載的底層目錄維持 root 所有。確認可用容量、留存期限和人工汰換責任。
3. 將 scripts/backup/encrypt.sh 安裝到 /opt/kareo/scripts/backup/encrypt.sh，以 root 持有、不可由服務帳戶改寫。建立 root 私有的 /etc/kareo-backup/config，填入下列四項。CA 檔必須可由服務帳戶讀取，使用對應端點的可信 CA。直接連線時選 db.ojawadobnaxduxybqolk.supabase.co，或填控制台列出的東京 Session pooler 主機名，埠固定 5432。腳本自動為 pooler 的角色名附加專案識別碼。確認專用唯讀角色可以完整匯出預定範圍，不能以只匯出可見部分資料來規避 RLS。

   ```ini
   KAREO_BACKUP_HOST=db.ojawadobnaxduxybqolk.supabase.co
   KAREO_BACKUP_ROLE=backup_reader
   KAREO_BACKUP_CA=/etc/kareo-backup/ca.crt
   KAREO_BACKUP_RECIPIENT=替換為經核對的完整公鑰
   ```

4. 將 DB 密碼透過主機的安全管道寫入 /etc/kareo-backup/db-password，root 所有、0600。使用 systemd LoadCredential 讀取。不得使用 API 金鑰替代。將 scripts/backup/kareo-backup.service 和 kareo-backup.timer 安裝至 /etc/systemd/system/。
5. 先確認備份範圍、保存地點和損失／復原時間目標獲核定，再執行 `systemctl daemon-reload` 和 `systemctl start kareo-backup.service`。核對 `journalctl -u kareo-backup.service` 的成功狀態、檔名與摘要，並在安全隔離環境完成下方還原檢查。成功後以 `systemctl enable --now kareo-backup.timer` 啟用，使用 `systemctl list-timers kareo-backup.timer` 確認時間。停用後續排程用 `systemctl disable --now kareo-backup.timer`。停用不刪檔。
6. 每日核對最近成功時間、磁碟空間與摘要。排程失敗在 systemd 日誌及服務狀態可見，須另接營運者核准的通知管道。逾期、解密失敗或容量不足要查明並重試。不可因一次成功就視為完成副本汰換。

## 復原與驗收

在無對外流量的隔離環境核對密文摘要，先完整解密並確認成功，再還原。不要以未完成驗證的串流直接覆寫資料庫。下列示例將明文放在受控加密暫存卷，測後依核准方式清理。

```bash
set -euo pipefail
umask 077
age -d -i "$IDENTITY" -o "$PRIVATE_TMP/verified.dump" "$ARCHIVE"
pg_restore --list "$PRIVATE_TMP/verified.dump" >/dev/null
```

確認角色、擴充套件及目標相容性。備份包含 CREATE SCHEMA public，目標應為沒有同名結構的全新隔離資料庫。以 pg_restore 的單一交易及錯誤停止模式還原，核對表、列數、權限及 RLS。按 [復原手冊](RELEASE_RUNBOOK.md) 重播獨立刪除紀錄，驗證未受影響資料、重試與實測復原時間，完成前不得開放個案存取。合成驗證可依 [Docker 測試](../tests/db/DOCKER_RECOVERY.md) 重跑。
