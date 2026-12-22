// Fixed, owner-authorized replacement. No arbitrary file, project, version or decision inputs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getSupabaseClient } from '../apps/api/dist/repositories/supabaseClient.js';
import { SupabaseAdminKnowledgeRepository } from '../apps/api/dist/repositories/supabaseAdminKnowledgeRepository.js';
import { SupabaseKnowledgeRepository } from '../apps/api/dist/repositories/supabaseKnowledgeRepository.js';
import { requireOperator } from '../apps/api/dist/services/internalOperatorService.js';
import { runImportKnowledgePackCli } from '../apps/api/dist/scripts/importKnowledgePack.js';
import { computeContentFingerprint } from '../apps/api/dist/services/contentFingerprint.js';
import { decideKnowledgeRecord, publishKnowledgeVersion } from '../apps/api/dist/services/adminKnowledgeService.js';

const previous = 'KB-2026-09-24-001', next = 'KB-2026-12-22-001';
const path = 'contracts/knowledge/packs/updates/KP-2026-12-22-001.json';
const expected = {
  "KR-2026-012": "sha256:61d591ba96c6ecfd1ec1ada63cd2a966c7b1fabb19883ea4e54cc73bd1b74269",
  "KR-2026-013": "sha256:bb6fef29ee5e6d9d414d93e13ce1dc6a705278845475e7d3d0f1e61a0a418803",
  "KR-2026-023": "sha256:2ccc2f58aa0ad81e79f2077d87afefa0a3870c43f739ba285256a74102ee85f5",
  "KR-2026-024": "sha256:63c08a0dc0a7b2e4bbd246f64b46f9e5d1d10cabb0e15a2f634cfea94feb2006"
};
const replacements = [['KR-2026-012','KR-2026-023'], ['KR-2026-013','KR-2026-024']];
const admin = new SupabaseAdminKnowledgeRepository();
const knowledge = new SupabaseKnowledgeRepository();
const read = file => readFileSync(file, 'utf8');
let stage = 'configuration';

export async function publishNtpc(operatorId) {
  const env = process.env;
  const local = /^http:\/\/127\.0\.0\.1:\d+$/.test(env.SUPABASE_URL ?? '');
  if (local) {
    assert.equal(operatorId, 'LOCAL-SYNTHETIC-OPERATOR');
    assert.equal(env.KAREO_LOCAL_DISPOSABLE, '1');
  } else {
    assert.equal(env.SUPABASE_URL, 'https://ojawadobnaxduxybqolk.supabase.co');
    assert.equal(env.GITHUB_REPOSITORY, 'viz963-1216/Kareo');
    assert.equal(env.GITHUB_REF, 'refs/heads/staging');
    assert.equal(operatorId, 'OP-SU-ZIJIE-ACCEPTANCE');
  }
  const pack = JSON.parse(read(path));
  assert.equal(createHash('sha256').update(JSON.stringify(pack)).digest('hex'),
    '62aa38984458a229d761407d3c57f303a6d4bf727b730fb67ebd3380dc145f55');
  const authorize = () => requireOperator(admin, operatorId, env.KAREO_OPERATOR_KEY, 'KNOWLEDGE_PUBLISHER');
  stage = 'publisher authorization';
  await authorize();
  const client = getSupabaseClient();
  const select = async query => {
    const { data, error } = await query;
    assert.ok(!error && Array.isArray(data));
    return data;
  };
  const active = () => select(client.from('knowledge_records').select('pack_record_id,content_fingerprint').eq('status','PUBLISHED'));
  stage = 'baseline';
  const plan = await admin.computePublishPlan();
  const before = await active();
  assert.equal(before.length, 21);
  if (plan.currentVersionId === next) {
    for (const [old, id] of replacements) {
      assert.ok(!before.some(r => r.pack_record_id === old));
      assert.equal(before.find(r=>r.pack_record_id===id)?.content_fingerprint, expected[id]);
    }
    return 'already published';
  }
  assert.equal(plan.currentVersionId, previous);
  for (const [old] of replacements) assert.equal(before.find(r=>r.pack_record_id===old)?.content_fingerprint, expected[old]);
  stage = 'protected import';
  const code = await runImportKnowledgePackCli(['--commit','--operator-id',operatorId,path,'docs/knowledge/source-registry.md'],env,{
    operatorRepo:admin, knowledgeRepo:knowledge, readFile:read, log:()=>{}, error:()=>{}
  });
  assert.equal(code,0);
  stage = 'match reviewed content';
  const records = await knowledge.findRecordsByPackId(pack.packId);
  assert.equal(records.length,2);
  for (const [,id] of replacements) {
    const r = records.find(item=>item.packRecordId===id);
    assert.equal(r?.contentFingerprint,expected[id]);
    assert.equal(computeContentFingerprint(r),expected[id]);
    assert.ok(['CONFLICT','NEEDS_REVIEW','APPROVED'].includes(r.status));
  }
  for (const [old,id] of replacements) {
    const r = records.find(item=>item.packRecordId===id);
    if (r.status==='APPROVED') continue;
    await authorize();
    if (r.status==='CONFLICT') {
      // Explicit Jerry decision for these two fingerprints only. Never edit the published rows.
      stage = 'stage owner-resolved conflict '+id;
      const moved = await select(client.from('knowledge_records').update({status:'NEEDS_REVIEW'})
        .eq('pack_id',pack.packId).eq('pack_record_id',id).eq('id',r.id)
        .eq('status','CONFLICT').eq('content_fingerprint',expected[id]).select('id'));
      assert.equal(moved.length,1);
    }
    stage = 'audited decision '+id;
    await decideKnowledgeRecord(admin, operatorId, r.id, {decision:'APPROVED',confirm:true,
      reason:'Jerry approved '+id+' replacing '+old+' via https://github.com/viz963-1216/Kareo/pull/197#issuecomment-7933264990',
      expectedContentFingerprint:expected[id]});
  }
  stage = 'exact publish preview';
  const preview = await admin.computePublishPlan();
  assert.equal(preview.currentVersionId,previous);
  assert.equal(preview.targetVersionId,next);
  assert.ok(preview.canPublish && preview.previewToken);
  assert.deepEqual([preview.publishedRecordCount,preview.supersededRecordCount,preview.carriedForwardCount,preview.totalRecordCount],[2,2,19,21]);
  assert.deepEqual(preview.newRecords.map(r=>r.id).sort(),records.map(r=>r.id).sort());
  stage = 'publish';
  await authorize();
  const result = await publishKnowledgeVersion(admin,operatorId,{versionId:next,previewToken:preview.previewToken,confirm:true});
  assert.equal(result.versionId,next);
  stage = 'verify';
  const goal = Object.fromEntries(before.map(r=>[r.pack_record_id,r.content_fingerprint]));
  for (const [old,id] of replacements) { delete goal[old]; goal[id]=expected[id]; }
  const after = await active();
  assert.equal(after.length,21);
  assert.deepEqual(Object.fromEntries(after.map(r=>[r.pack_record_id,r.content_fingerprint])),goal);
  return 'published 2, retained 19, total 21';
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try { console.log(await publishNtpc('OP-SU-ZIJIE-ACCEPTANCE')); }
  catch { console.error('Stopped at '+stage); process.exitCode=1; }
}
