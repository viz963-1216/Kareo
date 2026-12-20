// Deployed public lookup regression. Never supply a mock response or a user profile.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolveReleaseTarget } from '../../../scripts/lib/release-target.mjs';
import { observeDeployment, deploymentEvidence } from '../deployment-evidence.mjs';

const args = process.argv.slice(2),
  target = resolveReleaseTarget(args);
const out = args.find((a) => a.startsWith('--out='))?.slice(6);
const baseUrl = 'https://kareo-tw.netlify.app';
assert.ok(!target.problems.length && target.env.key === baseUrl && out);
const before = await observeDeployment(target.env);
assert.equal(before.commit, target.commit);
const startedAt = new Date().toISOString();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const checks = [],
  violations = [];
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(35000);
  const listPath = '/api/v1/providers';
  await context.route('**/*', async (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (
      u.pathname.startsWith('/api/') &&
      (u.origin !== baseUrl ||
        r.method() !== 'GET' ||
        !/^\/api\/v1\/providers(?:\/[\w-]+)?$/.test(u.pathname) ||
        r.headers()['x-kareo-session-token'])
    ) {
      violations.push('unexpected API request');
      return route.abort();
    }
    return route.continue();
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const search = page.getByRole('searchbox');
  async function checkForm() {
    const fields = page.locator('main input:not([type=checkbox]),main textarea');
    assert.equal(await fields.count(), 1);
    assert.equal(await fields.getAttribute('type'), 'search');
  }
  async function list(action, params = {}) {
    const [res] = await Promise.all([
      page.waitForResponse((r) => new URL(r.url()).pathname === listPath),
      action(),
    ]);
    assert.equal(res.status(), 200);
    const u = new URL(res.url());
    for (const [k, v] of Object.entries(params)) assert.equal(u.searchParams.get(k), String(v), k);
    const { success, data } = await res.json();
    assert.equal(success, true);
    assert.ok(data.items.length > 0);
    await page.getByRole('heading', { name: data.items[0].name, exact: true }).first().waitFor();
    assert.deepEqual(
      await page.locator('article.resource-card h3').allTextContents(),
      data.items.map((i) => i.name),
    );
    await checkForm();
    checks.push({ filters: params, page: data.page, shown: data.items.length });
    console.log('checked', params);
    return data;
  }
  await page.goto(baseUrl + '/');
  const first = await list(() =>
    page.locator('main').getByRole('link', { name: '查詢長照資源', exact: true }).click(),
  );
  assert.equal(first.page, 1);
  const next = await list(() => button('下一頁').click(), { page: 2 });
  assert.equal(next.page, 2);
  assert.ok(!next.items.some((x) => first.items.some((y) => x.id === y.id)));
  const filter = async (city, district, q) => {
    await page.locator('select:has(option[value="SERVICE_PROVIDER"])').selectOption('SERVICE_PROVIDER');
    await page.locator('select:has(option[value="HOME_CARE"])').selectOption('HOME_CARE');
    await page.locator('#resource-city').selectOption(city);
    await page.locator('select:has(option)').filter({ hasText: '不限行政區' }).selectOption(district);
    await search.fill(q);
    return { city, district, resourceCategory: 'SERVICE_PROVIDER', serviceType: 'HOME_CARE', q };
  };
  const query = () => button('查詢').click();
  const tp = await filter('臺北市', '萬華區', '聖若瑟');
  const match = (d, p) =>
    assert.ok(
      d.items.every(
        (i) =>
          i.city === p.city &&
          i.district === p.district &&
          i.name.includes(p.q) &&
          i.services.includes('HOME_CARE') &&
          i.resourceCategory === p.resourceCategory,
      ),
    );
  match(await list(query, tp), tp);
  const nt = await filter('新北市', '板橋區', '安毅');
  await context.setOffline(true);
  try {
    const [failed] = await Promise.all([
      page.waitForEvent('requestfailed', { predicate: (r) => new URL(r.url()).pathname === listPath }),
      query(),
    ]);
    assert.ok(failed.failure());
    await page.getByRole('alert').filter({ hasText: '暫時無法取得資料' }).waitFor();
    assert.equal(await page.locator('article.resource-card').count(), 0);
  } finally {
    await context.setOffline(false);
  }
  const found = await list(() => button('再試一次').click(), nt);
  match(found, nt);
  const item = found.items[0];
  const [detail] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === listPath + '/' + item.id),
    page.locator('article.resource-card').first().getByRole('link', { name: '查看詳細資料' }).click(),
  ]);
  assert.equal(detail.status(), 200);
  assert.equal((await detail.json()).data.id, item.id);
  await page.getByRole('heading', { name: item.name, level: 1, exact: true }).waitFor();
  assert.ok((await page.locator('main').innerText()).includes(item.address));
  assert.equal(await page.locator('main input,main textarea,main a[href="/match"]').count(), 0);
  assert.deepEqual(violations, []);
} finally {
  await browser.close();
}
const deployment = deploymentEvidence(before, await observeDeployment(target.env), target.commit);
assert.ok(deployment.matches && before.deployId === deployment.after.deployId);
const report = {
  schemaVersion: 2,
  runId: 'lookup-' + startedAt,
  apiMode: 'real',
  baseUrl,
  commit: target.commit,
  startedAt,
  finishedAt: new Date().toISOString(),
  operator: 'tests/e2e/browser/public-lookup.mjs',
  deployment,
  checks,
  results: [
    {
      caseId: 'E2E-44',
      status: 'PASS',
      evidence:
        'Fresh Chromium home to public lookup. Real provider responses matched card names and pages 1/2. Both cities, district, category, service and name filters verified. Browser offline showed error without stale results, online retry and detail matched real data. No session API, private inputs or write requests to Kareo API.',
    },
  ],
};
writeFileSync(out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log('E2E-44 PASS');
