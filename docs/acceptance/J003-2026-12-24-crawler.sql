-- Read-only daily counts. Compare successes with the previous successful snapshot per source.
with runs as (
 select (r.started_at at time zone 'Asia/Taipei')::date as day,r.source_id,r.status,r.changes_detected,r.content_hash,r.id,s.crawler_run_id,s.raw_bytes,s.raw_hash,s.normalized_hash,s.extraction_method_version method,
 lag(r.content_hash) over(partition by r.source_id order by r.started_at) prev
 from crawler_runs r left join crawler_snapshots s on s.id=r.snapshot_id and s.source_id=r.source_id
 where r.started_at >= '2026-12-22 00:00+08' and r.started_at < '2026-12-25 00:00+08' and r.status='SUCCESS'
)
select day, count(*) runs,count(distinct source_id) sources,
count(*) filter(where method='none' and substring(raw_bytes from 1 for 5)=convert_to('%PDF-','UTF8') and content_hash=raw_hash) pdf,
count(*) filter(where method='html-strip-v2' and content_hash=normalized_hash) html,
count(*) filter(where id=crawler_run_id and raw_hash='sha256:'||encode(sha256(raw_bytes),'hex')) raw_verified,
count(*) filter(where prev=content_hash) same,
count(*) filter(where prev=content_hash and changes_detected>0) repeat_insert,
sum(changes_detected) inserted,
count(*) filter(where changes_detected>0 and exists (select 1 from knowledge_changes c join knowledge_records k on c.knowledge_record_id=k.id where k.source_id=runs.source_id and c.new_content_hash=runs.content_hash and c.status='NEEDS_REVIEW' and (c.detected_at at time zone 'Asia/Taipei')::date=day)) queued
from runs where day>='2026-12-23' group by day order by day;
