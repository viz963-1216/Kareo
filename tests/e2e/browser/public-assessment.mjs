// Public release only. Use anonymous answers and block all browser API calls.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolveReleaseTarget } from '../../../scripts/lib/release-target.mjs';
import { deploymentEvidence, observeDeployment } from '../deployment-evidence.mjs';

const args = process.argv.slice(2);
const target = resolveReleaseTarget(args);
const out = args.find((a) => a.startsWith('--out='))?.slice(6);
const baseUrl = 'https://kareo-tw.netlify.app';
assert.ok(!target.problems.length && target.env.key === baseUrl && out);
const before = await observeDeployment(target.env);
assert.equal(before.commit, target.commit);
const startedAt = new Date().toISOString();
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const snapshot = read('data/public-preview/published-knowledge.json');
const packs = 'contracts/knowledge/packs/';
const baseline = readdirSync(packs)
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => {
    const pack = read(packs + f);
    assert.equal(pack.intendedKnowledgeVersion, 'KB-2026-09-24-001');
    return pack.records.filter((r) => r.review.decision === 'APPROVED');
  });
const update = read(packs + 'updates/KP-2026-12-22-001.json');
assert.equal(update.intendedKnowledgeVersion, snapshot.version);
assert.equal(update.status, 'APPROVED');
assert.deepEqual(update.records.map(r => r.recordId), ['KR-2026-023', 'KR-2026-024']);
const approved = baseline.filter(r => !['KR-2026-012','KR-2026-013'].includes(r.recordId));
assert.equal(approved.length, 19);
for (const record of update.records) {
  assert.equal(record.status, 'APPROVED');
  assert.equal(record.review.decision, 'APPROVED');
  approved.push(record);
}
assert.deepEqual(snapshot.records.map(r=>r.packRecordId).sort(),approved.map(r=>r.recordId).sort());
assert.ok(approved.length && approved.length === snapshot.records.length);
for (const record of snapshot.records) {
  const source = approved.find((a) => a.recordId === record.packRecordId);
  for (const field of ['title', 'summary', 'ruleData']) assert.deepEqual(record[field], source[field]);
}
async function get(path) {
  const res = await fetch(baseUrl + path, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  assert.equal(res.status, 200);
  return res.json();
}
const scope = await get('/kareo-public-version.json');
assert.equal(scope.cloudPersonalCollection, false);
assert.equal(scope.formalConsentActivated, false);
assert.equal(scope.demo, false);
assert.equal(scope.publicReadApi, 'real');
assert.equal((await get('/api/v1/knowledge/status')).data.version, snapshot.version);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const violations = [];
const checks = [];
try {
  for (const width of [375, 1366]) {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
      serviceWorkers: 'block',
      colorScheme: width === 375 ? 'dark' : 'light',
    });
    await context.route('**/*', (route) => {
      const request = route.request();
      const u = new URL(request.url());
      if (u.origin !== baseUrl) return route.abort();
      if (
        request.method() !== 'GET' ||
        u.pathname.startsWith('/api/') ||
        request.headers()['x-kareo-session-token']
      ) {
        violations.push('Unexpected request from public assessment');
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(35000);
    page.on('pageerror', () => violations.push('Unexpected page error'));
    await page.goto(baseUrl + '/consent', { waitUntil: 'domcontentloaded' });
    const box = page.locator('.start-care .checkbox input');
    const start = page.getByRole('button', { name: '同意並開始評估' });
    assert.equal(await box.isChecked(), false);
    await start.click();
    await page.locator('#read-help').filter({ hasText: '勾選' }).waitFor();
    await page.locator('.start-care a[href="/privacy"]').click();
    const policy = page.locator('dialog[open] .public-policy');
    await policy.locator('summary').filter({ hasText: '以後開放' }).click();
    const notice = await policy.innerText();
    assert.ok(notice.includes('尚未生效') && notice.includes('本次同意不包含雲端儲存個案'));
    await page.getByRole('button', { name: '返回評估' }).click();
    assert.equal(await box.isChecked(), false);
    assert.equal(
      await page.getByRole('link', { name: '不做評估，直接查長照資源' }).getAttribute('href'),
      '/resources',
    );
    await box.check();
    await start.click();
    await page.locator('.guide-choices label').first().click();
    const next = page.locator('.assessment-actions .primary');
    await next.click();
    for (let i = 0; i < 5; i++) {
      const answer = page.locator('.answer-list button').nth(i === 0 ? 3 : 1);
      await answer.press('Enter');
      await page.waitForFunction((n) => document.querySelector('progress')?.value === n, i + 3);
    }
    const location = page.locator('#location select');
    if (width === 375) {
      assert.equal(await location.first().inputValue(), '');
    } else {
      await location.first().selectOption('臺北市');
      await location.last().selectOption('萬華區');
    }
    await next.click();
    await page.locator('#summary-heading').waitFor();
    const main = page.locator('main');
    const services = await main.locator('.plain-services li').allInnerTexts();
    assert.ok(services.some((t) => t.includes('居家照顧')) && services.some((t) => t.includes('輔具')));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (width === 375) {
      assert.ok(!(await main.innerText()).includes('附近'));
      assert.equal(await main.locator('a[href^="/recommendations/"]').count(), 0);
      page.once('dialog', (d) =>
        d.type() === 'confirm' && d.message().startsWith('離開可能清除') ? d.accept() : d.dismiss(),
      );
      await main.locator('.no-location a').filter({ hasText: '選地區' }).click();
      await location.first().waitFor();
      assert.equal(await location.count(), 2);
    } else {
      await page.getByText('查補助和自己要付的費用', { exact: true }).click();
      const panel = await main
        .locator('details.result-tools')
        .filter({ has: page.locator('.knowledge-version') })
        .innerText();
      const rule = (type) => snapshot.records.find((r) => r.ruleData?.type === type).ruleData;
      const b = rule('BENEFIT_AMOUNTS');
      for (const v of [
        b.careAndProfessionalMonthly[2],
        b.careAndProfessionalMonthly[8],
        b.respiteYearly[2],
        b.respiteYearly[8],
        b.assistiveDevice3Years.GROUP_1,
        b.assistiveDevice3Years.GROUP_2.amount,
      ]) {
        assert.ok(panel.includes(v.toLocaleString('en-US')));
      }
      for (const rate of Object.values(rule('COPAY_RATES').rates.CARE_AND_PROFESSIONAL)) {
        assert.ok(new RegExp('(?:^|[^0-9])' + rate + '%').test(panel));
      }
      for (const label of [
        '1966',
        '可能',
        '不是您的核定結果',
        '全國法規資料庫',
        '各長照需要等級的給付額度',
        '長照身分別與部分負擔比率',
        '照管專員',
        snapshot.version,
      ])
        assert.ok(panel.includes(label), label);
      assert.doesNotMatch(await main.innerText(), /已核定|您可獲得/);
    }
    checks.push({ width, serviceCount: services.length });
    await context.close();
  }
} finally {
  await browser.close();
}
assert.deepEqual(violations, []);
const deployment = deploymentEvidence(before, await observeDeployment(target.env), target.commit);
assert.ok(deployment.matches && before.deployId && before.deployId === deployment.after.deployId);
const results = [
  [
    'E2E-10',
    'No-location service suggestions, no nearby claims or recommendation requests; area link opened both selectors.',
  ],
  [
    'E2E-05',
    'Taipei public assessment showed service suggestions and benefit ranges matching approved records, with 1966 and estimate disclaimer.',
  ],
  [
    'E2E-35',
    'Official sources and version matched published API status and pack content. Checked monthly, respite and equipment amounts and copay percentages. No guaranteed award language.',
  ],
].map(([caseId, evidence]) => ({ caseId, status: 'PASS', evidence }));
writeFileSync(
  out,
  JSON.stringify(
    {
      schemaVersion: 2,
      runId: 'assessment-' + startedAt,
      apiMode: 'real',
      baseUrl,
      commit: target.commit,
      startedAt,
      finishedAt: new Date().toISOString(),
      operator: 'tests/e2e/browser/public-assessment.mjs',
      scope: 'PUBLIC_BROWSER_ONLY_NO_CLOUD_CASES',
      deployment,
      checks,
      results,
    },
    null,
    2,
  ) + '\n',
  { flag: 'wx' },
);
console.log('Public assessment checks passed');
