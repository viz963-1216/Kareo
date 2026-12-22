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
  const args = ['--commit', '--operator-id', LOCAL_OPERATOR, path, resolve('docs/knowledge/source-registry.md')];
  assert.match(await cli('importKnowledgePack', args), /Result: DATA WRITTEN/);
  assert.match(await cli('importKnowledgePack', args), /Result: NO DATA WRITTEN/);
  assert.match(await cli('approveKnowledgePack', [path]), /Approved: 2/);
  const log = await cli('publishKnowledgeVersion', [LOCAL_OPERATOR, pack.review.reviewedBy, '--', path]);
  assert.ok(log.includes('Published version: ' + next));
  assert.match(log, /Superseded records \(replaced or expired\): 2/);
  assert.match(log, /Carried forward from previous version: 19/);
  assert.deepEqual(await members(next), expected);
  assert.deepEqual(await members(previous), before);
  const current = async () => (await db.query("select pack_record_id from knowledge_records where status='PUBLISHED' order by 1")).rows.map(r=>r.pack_record_id);
  assert.deepEqual(await current(), expected);
  const rows = (await db.query("select pack_record_id, summary, rule_data from knowledge_records where status='PUBLISHED' and pack_id=$1 order by 1",[pack.packId])).rows;
  assert.deepEqual(rows, pack.records.map(r=>({ pack_record_id:r.recordId, summary:r.summary, rule_data:r.ruleData })));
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
  writeFileSync('local-evidence/ntpc.json',JSON.stringify({previous,next,carried:19,replaced:2,restored:21,releaseAcceptance:false}));
  console.log('PASS isolated NTPC import, repeat, approval, replacement and withdrawal');
} finally { await stack.close(); }
