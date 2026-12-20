import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolveReleaseTarget } from '../../../scripts/lib/release-target.mjs';
import { observeDeployment, deploymentEvidence } from '../deployment-evidence.mjs';

const args = process.argv.slice(2);
const target = resolveReleaseTarget(args);
const out = args.find((a) => a.startsWith('--out='))?.slice(6);
const baseUrl = 'https://kareo-tw.netlify.app';
assert.ok(!target.problems.length && target.env.key === baseUrl && out);
const before = await observeDeployment(target.env);
assert.equal(before.commit, target.commit);
const startedAt = new Date().toISOString();
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(new Date());
const date = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const checks = [];
const violations = [];
const endpoint = '/api/v1/knowledge/records';
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  await ctx.route('**/*', (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (
      r.method() !== 'GET' ||
      (u.pathname.startsWith('/api/') &&
        (u.origin !== baseUrl ||
          u.pathname !== endpoint ||
          r.headers()['x-kareo-session-token'] ||
          r.headers().authorization))
    ) {
      violations.push('unexpected request');
      return route.abort();
    }
    return route.continue();
  });
  const status = await ctx.request.get(baseUrl + '/api/v1/knowledge/status');
  assert.equal(status.status(), 200);
  const version = (await status.json()).data.version;
  assert.ok(version);
  const cards = page.locator('article.knowledge-card');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const heading = (name) => page.getByRole('heading', { name, exact: true });
  async function read(action, params = {}) {
    const [response] = await Promise.all([
      page.waitForResponse((r) => new URL(r.url()).pathname === endpoint),
      action(),
    ]);
    assert.equal(response.status(), 200);
    const query = new URL(response.url()).searchParams;
    for (const [k, v] of Object.entries(params)) assert.equal(query.get(k), String(v));
    const { success, data } = await response.json();
    assert.ok(success);
    assert.equal(data.knowledgeVersion, version);
    await page
      .getByText('知識版本：' + version, { exact: true })
      .first()
      .waitFor();
    assert.equal(await cards.count(), data.items.length);
    for (const [i, item] of data.items.entries()) {
      const card = cards.nth(i);
      assert.equal(await card.locator('h2').innerText(), item.title);
      assert.ok(item.effectiveFrom <= today && (item.effectiveTo === null || item.effectiveTo >= today));
      const facts = await card.locator('dd').allTextContents();
      assert.ok(item.source.publisher && item.source.title);
      assert.equal(facts[0], item.source.publisher);
      assert.equal(facts[1], date.format(new Date(item.effectiveFrom)));
      assert.ok(facts.at(-1).includes(item.source.title));
      if (item.source.url) {
        assert.equal(new URL(item.source.url).protocol, 'https:');
        assert.equal(await card.locator('a').getAttribute('href'), item.source.url);
      }
    }
    checks.push({ params, count: data.items.length, version });
    console.log('checked', params, data.items.length);
    return data;
  }
  const first = await read(() => page.goto(baseUrl + '/info'));
  const all = [...first.items];
  assert.ok(all.length > 0);
  for (let p = 2; p <= Math.ceil(first.totalCount / first.pageSize); p++) {
    const next = await read(() => button('下一頁').click(), { page: p });
    all.push(...next.items);
  }
  assert.equal(all.length, first.totalCount);
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  assert.ok((await page.locator('main').innerText()).includes('不判斷個人資格'));
  const form = page.locator('.knowledge-filter');
  const regions = ['TAIWAN', 'TAIPEI', 'NEW_TAIPEI'];
  const category = all[0].category;
  const emptyRegion = regions.find((j) => !all.some((x) => x.jurisdiction === j && x.category === 'RESPITE'));
  assert.ok(emptyRegion, 'Refresh empty-filter fixture');
  for (const params of [
    ...regions.map((jurisdiction) => ({ jurisdiction })),
    { category },
    { jurisdiction: emptyRegion, category: 'RESPITE' },
  ]) {
    await form
      .locator('select')
      .nth(0)
      .selectOption(params.jurisdiction || '');
    await form
      .locator('select')
      .nth(1)
      .selectOption(params.category || '');
    const filtered = await read(() => button('套用篩選').click(), params);
    const expected = all.filter((x) => Object.entries(params).every(([k, v]) => x[k] === v));
    assert.equal(filtered.totalCount, expected.length);
    assert.ok(filtered.items.every((x) => expected.some((y) => y.id === x.id)));
  }
  await heading('目前沒有符合條件的資訊').waitFor();
  await read(() => button('清除篩選，查看全部資訊').click());
  await ctx.setOffline(true);
  await button('下一頁').click();
  await heading('目前無法載入資訊，請稍後再試').waitFor();
  assert.equal(await cards.count(), 0);
  await ctx.setOffline(false);
  await read(() => button('重新載入資訊').click(), { page: 2 });
  assert.deepEqual(violations, []);
} finally {
  await browser.close();
}
const deployment = deploymentEvidence(before, await observeDeployment(target.env), target.commit);
assert.ok(deployment.matches && before.deployId === deployment.after.deployId);
const report = {
  schemaVersion: 2,
  runId: 'info-' + startedAt,
  apiMode: 'real',
  baseUrl,
  commit: target.commit,
  startedAt,
  finishedAt: new Date().toISOString(),
  operator: 'tests/e2e/browser/public-info.mjs',
  deployment,
  checks,
  results: [
    {
      caseId: 'E2E-48',
      status: 'PENDING',
      evidence:
        'Live Chrome verified published version, dates, sources, regions, category, empty result, offline error and retry without session or writes. Unpublished state still requires a deployed environment without a published version.',
    },
  ],
};
writeFileSync(out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log('Public info checks passed. E2E-48 remains PENDING.');
