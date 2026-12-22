-- Read-only rollout check for the 18 registered targets as of 2026-12-22.
-- Pin the Taipei observation day here when replaying. This cannot prove the scheduler trigger.
with params as (select (now() at time zone 'Asia/Taipei')::date as day),
expected(source_id, pdf) as (values
  ('SRC-LAW-L0020178-T', true),
  ('SRC-LAW-L0070040', false),
  ('SRC-LAW-L0070059', false),
  ('SRC-LAW-L0070059-T2', true),
  ('SRC-LAW-L0070059-T3', true),
  ('SRC-LAW-L0070059-T5', true),
  ('SRC-MOHW-1966-APPLY', false),
  ('SRC-NTPC-CAREYOU-BRANCH', false),
  ('SRC-NTPC-CAREYOU-LTCTS', false),
  ('SRC-NTPC-ESERVICE-AD', false),
  ('SRC-NTPC-ESERVICE-LTC', false),
  ('SRC-TPE-DOSW-AD-TOPUP-ITEMS', true),
  ('SRC-TPE-DOSW-AD-TOPUP-PLAN', true),
  ('SRC-TPE-DOSW-HOME-CARE', false),
  ('SRC-TPE-DOSW-HOME-MOD-NOTES', true),
  ('SRC-TPE-DOSW-LTC-TRANSPORT', false),
  ('SRC-TPE-HEALTH-LTC-APPLY', false),
  ('SRC-TPE-HEALTH-RESPITE-NEWS', false)
), latest as (
  select distinct on (r.source_id) r.*
  from crawler_runs r cross join params p
  where r.started_at >= (p.day::timestamp at time zone 'Asia/Taipei')
    and r.started_at < ((p.day + 1)::timestamp at time zone 'Asia/Taipei')
  order by r.source_id, r.started_at desc, r.id desc
), observations as (
  select e.source_id, r.status, r.changes_detected,
    (r.status = 'SUCCESS' and r.finished_at is not null
      and s.crawler_run_id = r.id and s.source_id = e.source_id
      and octet_length(s.raw_bytes) > 0
      and case when e.pdf then s.extraction_method_version = 'none'
        and r.content_hash = s.raw_hash and s.content_type ilike 'application/pdf%'
      else s.extraction_method_version = 'html-strip-v2'
        and s.content_type ilike 'text/html%' and r.content_hash = s.normalized_hash end
    ) is true as verified
  from expected e left join latest r using (source_id)
  left join crawler_snapshots s on s.id = r.snapshot_id
)
select (select day from params) as taipei_day, count(*) as expected,
  count(status) as observed, count(*) filter (where verified) as verified,
  sum(changes_detected) as changes, bool_and(verified) as rollout_observed,
  array_agg(source_id order by source_id) filter (where not verified) as pending
from observations;
