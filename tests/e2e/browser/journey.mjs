// Never use a deployed URL or real credentials. A dedicated runner owns the entire database.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { startLocalStack } from '../../local/stack.mjs';

const cases = [
  { width: 412, height: 915, location: 'none', touch: true, expired: true },
  { width: 375, height: 812, location: 'district', touch: true, gps: 1 },
  { width: 768, height: 1024, location: 'city', touch: true, lostResponse: true, gps: 2 },
  { width: 1440, height: 900, location: 'district', keyboard: true },
  { width: 390, height: 844, location: 'none', touch: true, gps: 3 },
];
const results = [];
async function journey(browser, stack, scenario) {
  const { width, height, location, keyboard = false, touch = false } = scenario;
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    serviceWorkers: 'block',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  // Inject just the browser sensor failure, never the API response.
  if (scenario.gps)
    await context.addInitScript((code) => {
      Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
        value: (_, fail) =>
          queueMicrotask(() => fail({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 })),
      });
    }, scenario.gps);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const origin = stack.baseUrl;
  const calls = [],
    errors = [];
  let leadAttempts = 0,
    committedBeforeDisconnect = false;
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/v1/leads' && request.method() === 'POST') {
      leadAttempts++;
      if (scenario.lostResponse && leadAttempts === 1) {
        // Commit normally but simulate the connection dropping before Chrome receives the reply.
        const response = await route.fetch({ maxRedirects: 0 });
        committedBeforeDisconnect = response.ok();
        await response.dispose();
        return route.abort('connectionreset');
      }
    }
    return route.continue();
  });
  page.on('pageerror', () => errors.push('pageerror'));
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith('/api/')) calls.push({ kind: path.split('/')[3], status: r.status() });
  });
  const count = async () =>
    (
      await stack.db.query(
        'select (select count(*)::int from assessments) assessments, (select count(*)::int from leads) leads, (select count(*)::int from recommendation_runs) recommendations',
      )
    ).rows[0];
  let stage = 'home';
  const key = (k) => page.keyboard.press(k);
  const main = page.locator('main');
  const submit = () => activate(main.locator('form button[type=submit]'));
  const link = (name) => main.getByRole('link', { name, exact: true }).first();
  const button = (name) => main.getByRole('button', { name, exact: true });
  async function focus(el) {
    await el.waitFor();
    for (let i = 0; i < 90; i++) {
      if (await el.evaluate((e) => e === document.activeElement)) return;
      await key('Tab');
    }
    throw Error('Not reachable via Tab');
  }
  async function activate(el, press = 'Enter') {
    if (keyboard) {
      await focus(el);
      await key(press);
    } else if (touch) await el.tap();
    else await el.click();
  }
  async function choose(label, value) {
    const el = main.getByRole('combobox', { name: new RegExp('^' + label) }).first();
    if (keyboard) {
      await focus(el);
      const index = await el.evaluate((e, v) => Array.from(e.options).findIndex((o) => o.value === v), value);
      assert.ok(index >= 0);
      await key('Home');
      for (let i = 0; i < index; i++) await key('ArrowDown');
    } else await el.selectOption(value);
    assert.equal(await el.inputValue(), value);
  }
  async function screen(name, heading) {
    stage = name;
    await main.getByRole('heading', { name: heading, level: 1 }).waitFor();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'horizontal overflow',
    );
  }
  try {
    const before = await count();
    await page.goto(origin);
    if (keyboard) {
      await activate(page.locator('.skip-link'));
      assert.ok(
        await page.evaluate(
          () => location.hash === '#main-content' || document.activeElement?.id === 'main-content',
        ),
      );
    }
    await activate(main.getByRole('link', { name: /開始免費長照評估/ }).first());
    await screen('consent', /服務說明與同意/);
    const fullText = main.locator('details pre');
    await fullText.waitFor({ state: 'attached' });
    assert.ok((await fullText.textContent()).trim().length > 0);
    assert.equal(await main.getByRole('link', { name: '不同意，直接查長照資源' }).getAttribute('href'), '/resources');
    const agree = main.getByRole('checkbox');
    assert.ok(!(await agree.isChecked()));
    await activate(agree, 'Space');
    await page.waitForSelector('main form button[type=submit]:enabled');
    await submit();
    await screen('background', /告訴我們目前/);
    if (scenario.gps) {
      stage = 'gps';
      await activate(button('使用目前位置（選填）'));
      await activate(button('我了解，取得目前位置'));
      const reason = ['', '您未允許瀏覽器提供位置', '目前無法取得位置', '取得位置逾時'][scenario.gps];
      await main.locator('.gps-box [role=alert]').filter({ hasText: reason }).waitFor();
      await button('再試一次使用目前位置').waitFor();
    }
    await choose('年齡範圍', '75_84');
    await choose('居住情況', 'WITH_FAMILY');
    await choose('照顧者情況', 'FAMILY_LIMITED');
    if (location !== 'none') await choose('縣市', '臺北市');
    if (location === 'district') await choose('行政區', '萬華區');
    await choose('行動狀況', 'NEEDS_ASSISTANCE');
    await choose('日常生活協助程度', 'PARTIAL_ASSISTANCE');
    await submit();
    await screen('needs', /整理可能需要/);
    await choose('居家照顧', 'YES');
    for (const field of ['居家醫療', '輔具', '長照交通']) await choose(field, 'NO');
    if (scenario.unpublished || scenario.expired) {
      stage = scenario.expired ? 'expired' : 'unpublished';
      const hasToken = () => page.evaluate(() => !!sessionStorage.getItem('kareo.sessionToken'));
      assert.ok(await hasToken());
      if (scenario.expired) {
        // Sequential scenarios on a disposable database. Select only this newly issued session.
        const expired = await stack.db.query(
          "update sessions set expires_at=now()-interval '1 second' where id=(select id from sessions order by created_at desc limit 1) and status='ACTIVE'",
        );
        assert.equal(expired.rowCount, 1);
      }
      const [reply] = await Promise.all([
        page.waitForResponse((r) => new URL(r.url()).pathname === '/api/v1/assessments'),
        submit(),
      ]);
      assert.equal(reply.status(), scenario.expired ? 401 : 503);
      assert.equal(
        (await reply.json()).error.code,
        scenario.expired ? 'SESSION_INVALID' : 'KNOWLEDGE_UNAVAILABLE',
      );
      const alert = main.getByRole('alert');
      await alert.waitFor();
      const message = await alert.innerText();
      assert.ok(!/postgres|stack trace|sessionToken|SES-|SQLSTATE/i.test(message));
      assert.equal(await main.getByRole('heading', { name: /依目前資料的初步預估/ }).count(), 0);
      if (scenario.expired) {
        assert.ok(!(await hasToken()) && message.includes('需要重新開始'));
        await activate(button('重新開始'));
        await page.waitForURL('**/session-ended');
        assert.equal(await main.locator('form,textarea,.case-manager-summary').count(), 0);
        assert.ok(!(await hasToken()));
      } else assert.ok(message.includes('1966'));
      assert.deepEqual(await count(), before);
      assert.equal(errors.length, 0);
      console.log('PASS', stage);
      return { ...scenario, status: 'PASS', apiCalls: calls.length };
    }
    await submit();
    await screen('result', /依目前資料的初步預估/);
    assert.equal((await count()).assessments, before.assessments + 1);
    stage = 'summary';
    const apiBeforeSummary = calls.length;
    await activate(button('產生給個管師／1966 的需求摘要'));
    const summary = main.locator('.case-manager-summary');
    await summary.waitFor();
    assert.match(await summary.innerText(), /1966/);
    await activate(button('複製文字'));
    await main.getByText('摘要文字已複製。', { exact: true }).waitFor();
    const copy = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(copy.includes('1966') && copy.includes('KB-') && !/SES-|09\d{8}|測試家屬/.test(copy));
    await page.emulateMedia({ media: 'print' });
    assert.ok(await summary.isVisible());
    assert.ok((await page.pdf({ format: 'A4' })).length > 1000);
    await page.emulateMedia({ media: 'screen' });
    assert.ok(copy.includes('建議詢問 1966／照管專員的問題'));
    assert.equal(await summary.locator('a[href]').count(), 0);
    await activate(button('關閉摘要'));
    assert.equal(calls.length, apiBeforeSummary);
    if (location === 'none') {
      await main.locator('.no-location').waitFor();
      assert.equal(await link('查看服務單位').count(), 0);
      assert.ok(!(await main.innerText()).includes('附近'));
      const after = await count();
      assert.equal(after.recommendations, before.recommendations);
      assert.equal(after.leads, before.leads);
    } else {
      stage = 'recommendations';
      await activate(main.locator('a[href*="/recommendations/HOME_CARE"]').first());
      await link('查看詳細資料').waitFor();
      assert.ok((await count()).recommendations > before.recommendations);
      await activate(link('查看詳細資料'));
      stage = 'detail';
      await activate(link('我要媒合'));
      await screen('contact', /留下聯絡方式/);
      for (const [selector, value] of [
        ['input[name=name]', '測試家屬'],
        // Each synthetic household has its own phone. Retries keep the same value.
        ['input[type=tel]', '090000' + String(width).padStart(4, '0')],
      ]) {
        const el = main.locator(selector);
        if (keyboard) {
          await focus(el);
          await page.keyboard.insertText(value);
        } else await el.fill(value);
      }
      const consent = main.getByRole('checkbox');
      assert.ok(!(await consent.isChecked()));
      await activate(consent, 'Space');
      await activate(button('送出媒合需求'));
      if (scenario.lostResponse) {
        stage = 'retry';
        const retry = button('再試一次送出');
        await retry.waitFor();
        assert.ok(committedBeforeDisconnect);
        assert.equal((await count()).leads, before.leads + 1);
        assert.equal(await main.getByRole('heading', { name: '需求已送出' }).count(), 0);
        await activate(retry);
      }
      await screen('sent', /需求已送出/);
      assert.equal(leadAttempts, scenario.lostResponse ? 2 : 1);
      assert.equal((await count()).leads, before.leads + 1);
    }
    assert.equal(errors.length, 0);
    assert.ok(calls.length > 0 && calls.every((c) => c.status < 400));
    console.log('PASS', width, location);
    return { ...scenario, status: 'PASS', apiCalls: calls.length };
  } catch (err) {
    // Never log response bodies, form values, request headers or session identifiers.
    const hint = String(err.stack)
      .split('\n')
      .filter((l) => l.includes('journey.mjs'))
      .slice(0, 3);
    console.error(
      'FAIL',
      width,
      stage,
      err.name,
      hint,
      calls.map((c) => c.status),
    );
    throw new Error('Synthetic journey failed at ' + stage);
  } finally {
    await context.close();
  }
}
let stack, browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  stack = await startLocalStack({
    async beforeFirstPublication(origin, db) {
      assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
      const page = await browser.newPage({ serviceWorkers: 'block' });
      try {
        await page.route('**/*', (route) =>
          new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
        );
        const [response] = await Promise.all([
          page.waitForResponse((r) => new URL(r.url()).pathname === '/api/v1/knowledge/records'),
          page.goto(origin + '/info'),
        ]);
        assert.equal(response.status(), 503);
        assert.equal((await response.json()).error.code, 'KNOWLEDGE_UNAVAILABLE');
        await page.getByRole('heading', { name: '目前沒有已發布的長照資訊' }).waitFor();
        assert.ok(await page.locator('main a[href="tel:1966"]').count());
        assert.equal(await page.locator('.knowledge-card').count(), 0);
        results.push({ scenario: 'before-first-publication', status: 'PASS' });
        console.log('PASS unpublished knowledge guidance');
        results.push(
          await journey(
            browser,
            { baseUrl: origin, db },
            { width: 375, height: 812, location: 'none', touch: true, unpublished: true },
          ),
        );
      } finally {
        await page.close();
      }
    },
    databaseUrl: process.env.KAREO_LOCAL_PG_URL,
    postgrestBinary: process.env.KAREO_LOCAL_POSTGREST,
  });
  assert.match(stack.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
  for (const scenario of cases) {
    try {
      results.push(await journey(browser, stack, scenario));
    } catch {
      results.push({ ...scenario, status: 'FAIL' });
    }
  }
  mkdirSync('local-evidence', { recursive: true });
  writeFileSync(
    'local-evidence/browser.json',
    JSON.stringify(
      {
        releaseAcceptance: false,
        syntheticOnly: true,
        commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
        results,
      },
      null,
      2,
    ),
  );
  if (results.some((r) => r.status !== 'PASS')) process.exitCode = 1;
} finally {
  try {
    await browser?.close();
  } finally {
    await stack?.close();
  }
}
