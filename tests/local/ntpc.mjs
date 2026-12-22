import { verifyOutages } from './crawler-outage.mjs';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LOCAL_OPERATOR, startLocalStack } from './stack.mjs';

// Disposable database only. A real withdrawal is never performed by the release job.
const path = resolve('contracts/knowledge/packs/updates/KP-2026-12-22-001.json');
const pack = JSON.parse(readFileSync(path, 'utf8'));
const previous = 'KB-2026-09-24-001';
const next = pack.intendedKnowledgeVersion;
const stack = await startLocalStack({ databaseUrl: process.env.KAREO_LOCAL_PG_URL, postgrestBinary: process.env.KAREO_LOCAL_POSTGREST });
try {
  const { db, baseUrl, cli } = stack;
  assert.match(baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
  const members = async version => (await db.query(`select k.pack_record_id as id from knowledge_records k
    join knowledge_version_records m on m.knowledge_record_id=k.id where m.version_id=$1 order by 1`, [version])).rows.map(r=>r.id);
  const before = await members(previous);
  assert.equal(before.length, 21);
  const expected = before.filter(id=>!['KR-2026-012','KR-2026-013'].includes(id)).concat(['KR-2026-023','KR-2026-024']).sort();
  assert.equal(expected.length, 21);
  process.env.KAREO_OPERATOR_KEY = stack.operatorKey;
  const { publishNtpc } = await import('../../scripts/publish-ntpc-dec22.mjs');
  assert.equal(await publishNtpc(LOCAL_OPERATOR),'published 2, retained 19, total 21');
  assert.equal(await publishNtpc(LOCAL_OPERATOR),'already published');
  assert.deepEqual(await members(next), expected);
  assert.deepEqual(await members(previous), before);
  const current = async () => (await db.query("select pack_record_id from knowledge_records where status='PUBLISHED' order by 1")).rows.map(r=>r.pack_record_id);
  assert.deepEqual(await current(), expected);
  const rows = (await db.query("select pack_record_id, summary, rule_data from knowledge_records where status='PUBLISHED' and pack_id=$1 order by 1",[pack.packId])).rows;
  assert.deepEqual(rows, pack.records.map(r=>({ pack_record_id:r.recordId, summary:r.summary, rule_data:r.ruleData })));
  const outages = await verifyOutages(stack, next, pack.records[0].source.sourceId);
  // Only the disposable stack may exercise writes and repeated synthetic changes.
  const { observeDay } = await import('../../scripts/check-crawler-day.mjs');
  const { SupabaseKnowledgeRepository } = await import('../../apps/api/dist/repositories/supabaseKnowledgeRepository.js');
  const { crawlSource, computeBytesHash } = await import('../../apps/api/dist/services/crawlerService.js');
  const repo = new SupabaseKnowledgeRepository();
  const sources = pack.records.map(r=>r.source.sourceId);
  const registry = new Map(sources.map(id=>[id,{active:true,authority:'LOCAL'}]));
  const day = new Date();
  const observe = ()=>observeDay(registry,day);
  assert.equal((await observe()).pendingOnRepeat,2);
  const fetchLocal = (id, rawBytes, text, target=repo)=>crawlSource(target,id,baseUrl,async ()=>({
    ok:true, rawBytes, text, errorMessage:null, contentType:text===null?'application/pdf':'text/html',
  }));
  const record = await repo.findLatestRecordBySourceId(sources[0]);
  // Packs store an excerpt, not the original page. Supply a known complete local
  // baseline for this one comparison without altering any published DB record.
  const html = '<p>Local unchanged source</p>';
  const bytesHtml = Buffer.from(html);
  class LocalBaseline extends SupabaseKnowledgeRepository {
    async findLatestRecordBySourceId(id) {
      assert.equal(id,sources[0]);
      assert.ok(record);
      return {...record, contentHash:computeBytesHash(bytesHtml), rawText:html};
    }
  }
  const same = await fetchLocal(sources[0],bytesHtml,html,new LocalBaseline());
  assert.equal(same.run.status,'SUCCESS');
  assert.equal(same.changeCreated,false);
  assert.equal((await observe()).complete,false);
  const bytes=Buffer.from('%PDF-1.7\\nsynthetic-local-only\\n%%EOF');
  const pdf=await fetchLocal(sources[1],bytes,null);
  assert.equal(pdf.run.status,'SUCCESS');
  assert.equal(pdf.run.contentHash,computeBytesHash(bytes));
  assert.equal(pdf.changeCreated,true);
  const saved=await repo.findLatestSnapshotBySourceId(sources[1]);
  assert.deepEqual(Buffer.from(saved.rawBytes),bytes);
  const daily=await observe();
  assert.equal(daily.complete,true);
  assert.equal(daily.html,1);
  assert.equal(daily.pdf,1);
  assert.equal(daily.changes,1);
  assert.equal(daily.pendingOnRepeat,0);
  const repeated=await fetchLocal(sources[1],bytes,null);
  assert.equal(repeated.run.status,'SUCCESS');
  assert.equal(repeated.changeCreated,false);
  assert.equal((await observe()).complete,false,'duplicate successes must not certify the day');
  const changes=await db.query("select status from knowledge_changes where new_content_hash=$1",[pdf.run.contentHash]);
  assert.deepEqual(changes.rows,[{status:'NEEDS_REVIEW'}]);
  assert.deepEqual(await current(),expected);
  console.log('PASS isolated HTML unchanged, PDF snapshot, repeat skip and pending change deduplication');
  async function post(endpoint, body, token) {
    const res = await fetch(baseUrl+'/api/v1/admin/'+endpoint, {method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json',...(token?{'X-Kareo-Admin-Token':token}:{})},body:JSON.stringify(body)});
    assert.equal(res.status, 200, endpoint);
    return (await res.json()).data;
  }
  const session = await post('session',{operatorId:LOCAL_OPERATOR,operatorKey:stack.operatorKey});
  await post('knowledge/withdraw',{withdrawVersionId:next,republishVersionId:previous,reason:'Local NTPC rollback rehearsal',confirm:true},session.adminToken);
  assert.deepEqual(await current(),before);
  assert.deepEqual(await members(next),expected);
  mkdirSync('local-evidence',{recursive:true});
  writeFileSync('local-evidence/ntpc.json',JSON.stringify({previous,next,outages,daily,carried:19,replaced:2,restored:21,releaseAcceptance:false}));
  console.log('PASS isolated NTPC import, repeat, approval, replacement and withdrawal');
} finally { await stack.close(); }
