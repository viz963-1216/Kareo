-- Read-only triage, never change review status. Keep different baselines separate.
with pending as (
  select k.pack_record_id as record, k.source_id as src, c.id, c.detected_at, c.new_content as body,
    c.knowledge_record_id, c.old_content_hash, c.new_content_hash
  from knowledge_changes c join knowledge_records k on k.id=c.knowledge_record_id
  where c.status='NEEDS_REVIEW'
), normalized as (
  select *,case
    when src like 'SRC-LAW-%' and body like 'Error Error Error This page can''t be displayed. Contact MOJ support for additional information.%' then null
    when src in ('SRC-TPE-HEALTH-LTC-APPLY','SRC-TPE-DOSW-HOME-CARE','SRC-TPE-DOSW-LTC-TRANSPORT','SRC-TPE-HEALTH-RESPITE-NEWS') then
      regexp_replace(regexp_replace(body,'點閱數：\s*[\d,]+(?= 資料更新：)','點閱數：','g'),'更新日期 \d{3}-\d{2}-\d{2}(?= 瀏覽人次 \.\.$)','更新日期')
    when src in ('SRC-NTPC-ESERVICE-LTC','SRC-NTPC-ESERVICE-AD') then regexp_replace(body,'瀏覽人次：\d+(?= 回最上方$)','瀏覽人次：')
    when src in ('SRC-NTPC-CAREYOU-BRANCH','SRC-NTPC-CAREYOU-LTCTS') then
      regexp_replace(body,'瀏覽人數：[\d,]+ 網站最後更版時間：\d{4}-\d{2}-\d{2} 今日日期：\d{4}-\d{2}-\d{2}(?= 有其他問題嗎？)','網站統計')
    when src='SRC-LAW-L0070059' then
      regexp_replace(regexp_replace(regexp_replace(body,'熱門詞彙： [^。]{1,100} 全國法規資料庫 最新訊息 中央法規','全國法規資料庫 最新訊息 中央法規'),'瀏覽人次總計[： ][\d,]+人 本月瀏覽人次[： ][\d,]+人 目前使用人次[： ][\d,]+人 電子報訂閱(?:人數 )?[：]?[\d,]+人','網站統計','g'),'(本網站由法務部全國法規資料庫工作小組維運管理)\.{1,3}(?= 法務部地址)','\1')
    else new_content_hash end as comparable
  from pending
)
select record,src,case when comparable is null then 'SOURCE_ERROR' else 'REVIEW' end as kind,
  count(*) as copies, min(detected_at) as first_seen, max(detected_at) as last_seen,
  (array_agg(id order by detected_at desc,id))[1] as latest_change
from normalized group by record,src,knowledge_record_id,old_content_hash,comparable
order by record,last_seen desc;
