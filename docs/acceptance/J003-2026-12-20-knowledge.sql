-- Read-only E2E-25 verification. Return only content references and review metadata.
select r.pack_id as pack, r.pack_record_id as id, r.content_fingerprint as fp,
       v.version_id as version, e.decision, e.source,
       e.content_fingerprint = r.content_fingerprint as same,
       r.status, r.created_at <= k.published_at as imported_first
from knowledge_records r
join knowledge_version_records v on v.knowledge_record_id = r.id
join knowledge_versions k on k.id = v.version_id
left join knowledge_record_review_events e on e.knowledge_record_id = r.id
where k.status = 'PUBLISHED'
order by 1, 2;
