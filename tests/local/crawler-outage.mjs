// Deliberately isolated. The only source server is an ephemeral loopback listener.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { TEST_CONSENT } from './stack.mjs';
import { assessmentBody } from './verify.mjs';

export async function verifyOutages({ db, baseUrl }, version, sourceId) {
  assert.match(baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(process.env.SUPABASE_URL, baseUrl);
  assert.equal((await db.query('select current_database() as name')).rows[0].name, 'kareo_local_integration_test');
  const { crawlSource, createHttpFetcher } = await import('../../apps/api/dist/services/crawlerService.js');
  const { SupabaseKnowledgeRepository } = await import('../../apps/api/dist/repositories/supabaseKnowledgeRepository.js');
  const repo = new SupabaseKnowledgeRepository();
  const api = async (path, body, token) => {
    const res = await fetch(baseUrl + '/api/v1/' + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Kareo-Session-Token': token } : {}) },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 200, path);
    const result = await res.json();
    assert.equal(result.success, true);
    return result.data;
  };
  const { sessionId, sessionToken } = await api('session', {});
  await api('consent', { sessionId, ...TEST_CONSENT, accepted: true }, sessionToken);
  const snapshot = async () => (await db.query(`
    select m.knowledge_record_id, r.content_fingerprint,
      (select count(*) from knowledge_changes) as change_count
    from knowledge_version_records m join knowledge_records r on m.knowledge_record_id=r.id
    where m.version_id=$1 and r.status='PUBLISHED' order by 1`, [version])).rows;
  const before = await snapshot();
  assert.equal(before.length, 21);
  const hits = new Set();
  const server = createServer((req, res) => {
    hits.add(req.url);
    if (req.url === '/timeout') return;
    if (req.url === '/http') return res.writeHead(503).end();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<html><body><script>void 0</script></body></html>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const verified = [];
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    for (const [name, reason] of [['timeout', /逾時|abort/i], ['http', /HTTP 503/], ['format', /格式改變/]]) {
      const { run, changeCreated } = await crawlSource(repo, sourceId, origin + '/' + name,
        createHttpFetcher(name === 'timeout' ? 1000 : 5000));
      assert.ok(hits.has('/' + name));
      assert.equal(changeCreated, false);
      const stored = await db.query(`select error_message from crawler_runs where id=$1 and source_id=$2
        and status='FAILED' and finished_at is not null and changes_detected=0 and snapshot_id is null`,
        [run.id, sourceId]);
      assert.equal(stored.rowCount, 1);
      assert.match(stored.rows[0].error_message, reason);
      assert.deepEqual(await snapshot(), before);
      assert.equal((await api('knowledge/status')).version, version);
      const result = await api('assessments', assessmentBody(sessionId), sessionToken);
      assert.equal(result.knowledgeVersion, version);
      assert.ok(result.assessmentId);
      verified.push(name);
    }
    console.log('PASS isolated crawler outages and subsequent assessments:', verified.join(', '));
    return verified;
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
