// A separate disposable stack keeps this matrix within the normal session quota.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { TEST_CONSENT, startLocalStack } from './stack.mjs';
import { assessmentBody } from './verify.mjs';

const stack = await startLocalStack({ databaseUrl: process.env.KAREO_LOCAL_PG_URL, postgrestBinary: process.env.KAREO_LOCAL_POSTGREST });
const results = [];
try {
  assert.match(stack.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
  async function post(path, body, token) {
    const response = await fetch(stack.baseUrl + '/api/v1/' + path, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Kareo-Session-Token': token } : {}) },
      body: JSON.stringify(body),
    });
    const json = await response.json();
    assert.equal(response.status, 200, json.error?.code);
    assert.equal(json.success, true);
    return json.data;
  }
  async function session() {
    const s = await post('session');
    await post('consent', { sessionId: s.sessionId, ...TEST_CONSENT, accepted: true }, s.sessionToken);
    return s;
  }
  const assess = (s, values) => post('assessments', { ...assessmentBody(s.sessionId), ...values }, s.sessionToken);
  async function test(id, detail, run) {
    await run();
    results.push({ id, detail, status: 'PASS' });
    console.log('PASS', id, detail);
  }
  await test('LOCAL-52', 'Certificate choices and invalid inputs through HTTP', async () => {
    const s = await session();
    for (const disabilityCertificate of ['YES', 'NO', 'UNKNOWN']) {
      const a = await assess(s, { disabilityCertificate });
      const text = JSON.stringify(a.careNeedProfile.summary);
      assert.equal(text.includes('與長照給付分開申請'), disabilityCertificate === 'YES');
      assert.equal(text.includes('若領有身心障礙證明'), disabilityCertificate === 'UNKNOWN');
      if (disabilityCertificate === 'NO') assert.ok(!text.includes('身心障礙福利補助'));
    }
    const invalid = await session();
    for (const field of ['incomeCategory', 'disabilityCertificate']) {
      const r = await fetch(stack.baseUrl + '/api/v1/assessments', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', 'X-Kareo-Session-Token': invalid.sessionToken },
        body: JSON.stringify({ ...assessmentBody(invalid.sessionId), [field]: 'INVALID' }),
      });
      const json = await r.json();
      assert.equal(r.ok, false);
      assert.equal(json.error.code, 'VALIDATION_ERROR');
      assert.equal(json.success, false);
    }
  });
  await test('LOCAL-53', 'Income choices, published care rates and rounded monthly estimates', async () => {
    const pack = JSON.parse(readFileSync('contracts/knowledge/packs/KP-2026-09-23-001.json', 'utf8'));
    const rule = type => pack.records.find(r => r.ruleData?.type === type && r.review.decision === 'APPROVED').ruleData;
    const rates = rule('COPAY_RATES').rates.CARE_AND_PROFESSIONAL;
    const limits = Object.values(rule('BENEFIT_AMOUNTS').careAndProfessionalMonthly);
    const choices = { LOW_INCOME: 1, MIDDLE_LOW_INCOME: 1, ALLOWANCE: 2, GENERAL: 3, UNKNOWN: null };
    let s, index = 0;
    for (const [incomeCategory, tier] of Object.entries(choices)) {
      if (index++ % 3 === 0) s = await session();
      const a = await assess(s, { incomeCategory });
      assert.equal(a.knowledgeVersion, 'KB-2026-09-24-001');
      const text = JSON.stringify(a.careNeedProfile.summary);
      assert.ok(text.includes('須經照管專員評估核定後才確定'));
      assert.equal(text.includes('依您選擇的經濟身分'), tier !== null);
      if (!tier) {
        assert.ok(text.includes('使用長照服務需依長照身分別自付部分費用'));
        for (const rate of Object.values(rates)) assert.ok(text.includes(rate + '%'));
        continue;
      }
      assert.ok(text.includes('長照身分別約為第 ' + tier + ' 類'));
      const rate = rates[tier];
      assert.ok(text.includes('照顧及專業服務' + (rate ? ' ' + rate + '%' : '可能免自付')));
      const estimate = text.match(/照顧及專業服務：若核定第 [^。]+/u)?.[0];
      assert.ok(estimate, incomeCategory);
      if (!rate) assert.ok(estimate.includes('您在額度內可能免自付'));
      else for (const amount of [Math.min(...limits), Math.max(...limits)]) {
        const expected = Math.floor(amount * rate / 100).toLocaleString('en-US');
        assert.ok(estimate.includes('約自付 ' + expected + ' 元'), incomeCategory);
      }
    }
  });
  assert.equal(results.length, 2);
  mkdirSync('local-evidence', { recursive: true });
  writeFileSync('local-evidence/benefits.json', JSON.stringify({ releaseAcceptance: false, syntheticOnly: true, results }, null, 2));
} finally {
  await stack.close();
}
