// Public disclosure regression. No user profile, cloud consent or personal payload.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const sites = ['https://kareo-tw.netlify.app', 'https://kareo.viz963.workers.dev'];
const review = JSON.parse(readFileSync('contracts/legal/proposals/2026-10-05-r1.review.json', 'utf8'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const browser = await chromium.launch({ channel: 'chrome', headless: true });

async function get(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(45000) });
  assert.equal(response.status, 200, new URL(url).pathname);
  return response;
}

async function verify(base, width) {
  const context = await browser.newContext({
    viewport: { width, height: 850 }, serviceWorkers: 'block', acceptDownloads: true,
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    let violations = 0;
    page.on('pageerror', () => violations++);
    // Relay same-origin GETs only. Do not forward cookies, request headers or request bodies.
    await context.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.protocol === 'data:') return route.continue();
      if (url.origin !== base || req.method() !== 'GET' || req.headers()['x-kareo-session-token'] ||
          (url.pathname.startsWith('/api/') && url.pathname !== '/api/v1/providers')) {
        violations++;
        return route.abort();
      }
      try {
        const res = await get(url);
        await route.fulfill({ status: res.status, contentType: res.headers.get('content-type') || 'text/plain',
          body: Buffer.from(await res.arrayBuffer()) });
      } catch {
        violations++;
        await route.abort().catch(() => {});
      }
    });
    await page.goto(base + '/consent', { waitUntil: 'domcontentloaded' });
    const box = page.locator('.start-care .checkbox input');
    assert.equal(await box.isChecked(), false);
    await page.locator('.start-care summary').filter({ hasText: '個人資料告知' }).click();
    const copy = page.locator('.start-care a[download]');
    const download = page.waitForEvent('download');
    await copy.click();
    const file = await download;
    const notice = readFileSync(await file.path(), 'utf8');
    const version = await page.locator('.start-care .eyebrow').innerText();
    const id = version.match(/\d{4}-\d{2}-\d{2}-r\d+/)?.[0];
    assert.ok(id);
    assert.equal(file.suggestedFilename(), 'Kareo-consent-' + id + '.txt');
    for (const term of [id, 'viz963@gmail.com', '不代表已勾選同意', '不包含雲端儲存個案',
      await page.locator('.start-care .checkbox span').innerText()]) assert.ok(notice.includes(term));
    await page.locator('.start-care a[href="/privacy"]').click();
    const policy = page.locator('dialog[open] .public-policy');
    const link = await policy.locator('a[download^="Kareo-consent-"]').getAttribute('href');
    assert.equal(link, await copy.getAttribute('href'));
    assert.equal(decodeURIComponent(link.slice(link.indexOf(',') + 1)), notice);
    await policy.locator('summary').filter({ hasText: '以後開放' }).click();
    const draft = policy.locator('a[download]').filter({ hasText: '尚未生效' });
    await draft.waitFor();
    assert.equal(await draft.getAttribute('href'), '/privacy/versions/' + review.intendedVersion + '-proposed.txt');
    await page.getByRole('button', { name: '返回評估' }).click();
    assert.equal(await box.isChecked(), false);
    await page.locator('.start-bar button').click();
    await page.locator('#read-help').filter({ hasText: '勾選' }).waitFor();
    assert.equal(await box.isChecked(), false);
    await page.getByRole('link', { name: '不做評估，直接查長照資源' }).click();
    await page.locator('article.resource-card').first().waitFor();
    assert.equal(new URL(page.url()).pathname, '/resources');
    assert.equal(violations, 0);
    return { width, id, hash: digest(notice), optOut: 'resources' };
  } finally { await context.close(); }
}

try {
  const reports = await Promise.all(sites.map(async base => {
    const version = async () => (await (await get(base + '/kareo-version.json')).json()).commit;
    const commit = await version();
    assert.match(commit, /^[a-f0-9]{40}$/);
    const path = '/privacy/versions/' + review.intendedVersion + '-proposed.txt';
    const bytes = await (await get(base + path)).arrayBuffer();
    assert.equal(digest(Buffer.from(bytes)), review.fullTextSha256);
    const cases = await Promise.all([375, 1440].map(width => verify(base, width)));
    assert.equal(await version(), commit);
    return { base, commit, cases };
  }));
  assert.equal(new Set(reports.flatMap(r => r.cases.map(c => c.hash))).size, 1);
  console.log(JSON.stringify({ scope: 'PUBLIC_NOTICE_AND_OPT_OUT_ONLY', reports }));
} finally { await browser.close(); }
