// Read only. Do not download raw snapshots, submit changes or invoke a second crawl.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { pendingCrawlerSources } from '../apps/api/dist/services/dailyCrawler.js';
import { parseSourceRegistry } from '../apps/api/dist/services/knowledgeImportService.js';
import { HTML_NORMALIZE_VERSION } from '../apps/api/dist/services/crawlerService.js';
import { getSupabaseClient } from '../apps/api/dist/repositories/supabaseClient.js';
import { SupabaseKnowledgeRepository } from '../apps/api/dist/repositories/supabaseKnowledgeRepository.js';

export async function observeDay(registry, now = new Date()) {
  const eligible = [...registry].filter(([, s])=>s.active && s.authority !== 'KAREO_DRIVE').map(([id])=>id);
  const pending = await pendingCrawlerSources(new SupabaseKnowledgeRepository(), registry, now);
  const day = new Date(now.getTime()+8*3600000).toISOString().slice(0,10);
  const start = Date.parse(day+'T00:00:00+08:00');
  const db = getSupabaseClient();
  async function read(query) {
    const { data, count, error } = await query.abortSignal(AbortSignal.timeout(30000));
    if (error || !data || data.length !== count) throw Error('Incomplete day evidence');
    return data;
  }
  const runs = await read(db.from('crawler_runs')
    .select('id,source_id,snapshot_id,finished_at,changes_detected,content_hash',{count:'exact'})
    .gte('started_at',new Date(start).toISOString()).lt('started_at',new Date(start+86400000).toISOString())
    .eq('status','SUCCESS').in('source_id',eligible));
  const ids = runs.map(r=>r.snapshot_id).filter(Boolean);
  const shots = ids.length ? await read(db.from('crawler_snapshots')
    .select('id,source_id,crawler_run_id,raw_hash,normalized_hash,extraction_method_version',{count:'exact'})
    .in('id',ids)) : [];
  let pdf=0, html=0, changes=0;
  for (const id of eligible) {
    const rows = runs.filter(r=>r.source_id===id);
    if (rows.length !== 1) continue;
    const r=rows[0];
    const s=shots.find(x=>x.id===r.snapshot_id && x.crawler_run_id===r.id && x.source_id===id);
    if (!s || !r.finished_at || ![0,1].includes(r.changes_detected) ||
        !/^sha256:[a-f0-9]{64}$/.test(s.raw_hash)) continue;
    if (s.extraction_method_version==='none' && s.normalized_hash===null && r.content_hash===s.raw_hash) pdf++;
    else if (s.extraction_method_version===HTML_NORMALIZE_VERSION &&
        /^sha256:[a-f0-9]{64}$/.test(s.normalized_hash) && r.content_hash===s.normalized_hash) html++;
    else continue;
    changes+=r.changes_detected;
  }
  return { day, eligible:eligible.length, successes:runs.length, pdf, html, changes,
    extraction:HTML_NORMALIZE_VERSION, pendingOnRepeat:pending.size,
    complete: pending.size===0 && html+pdf===eligible.length && runs.length===eligible.length };
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const report = await observeDay(parseSourceRegistry(readFileSync('docs/knowledge/source-registry.md','utf8')));
    console.log(JSON.stringify(report));
    if (!report.complete) process.exitCode=1;
  } catch {
    console.error('Daily crawler verification incomplete. Inspect scheduled runs and snapshot links.');
    process.exitCode=1;
  }
}
