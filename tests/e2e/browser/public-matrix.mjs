// Public-only regression checks. Never emits a private-flow release PASS.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const sites = ['https://kareo-tw.netlify.app', 'https://kareo.viz963.workers.dev'];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
async function check(base, width) {
  const keyboard = width === 1440;
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: !keyboard,
    isMobile: !keyboard, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(25000);
  p.on('dialog', d=>d.type()==='confirm' && d.message().startsWith('離開可能清除')?d.accept():d.dismiss());
  const errors = [];
  p.on('pageerror', () => errors.push('uncaught error'));
  const key = k => p.keyboard.press(k);
  async function tab(el) {
    await el.waitFor({ state: 'attached' });
    for (let i=0; i<90; i++) {
      if (await el.evaluate(e=>e===document.activeElement)) return;
      await key('Tab');
    }
    throw Error('Cannot tab to ' + el);
  }
  async function activate(el, press='Enter') {
    if (keyboard) { console.log(base,'keyboard',el.toString()); await tab(el); await key(press); }
    else await el.tap();
  }
  async function fit() {
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1), 'overflow at '+new URL(p.url()).pathname);
  }
  await ctx.route('**/*', async route=>{
    const req=route.request(), u=new URL(req.url());
    if (req.method()!=='GET' || req.headers()['x-kareo-session-token'] ||
      (u.pathname.startsWith('/api/') && !/^\/api\/v1\/providers(\/|$)/.test(u.pathname))) {
      errors.push('unexpected request');
      return route.abort();
    }
    if (u.origin!==base) return route.abort();
    try {
      const r=await fetch(u.href,{redirect:'error',signal:AbortSignal.timeout(45000)});
      assert.equal(r.status,200);
      await route.fulfill({status:r.status,contentType:r.headers.get('content-type')||'text/plain',body:Buffer.from(await r.arrayBuffer())});
    } catch { errors.push('GET '+u.pathname); await route.abort().catch(()=>{}); }
  });
  try {
    await p.goto(base+'/',{waitUntil:'domcontentloaded'});
    await p.locator('.home-intro .primary').waitFor();
    await fit();
    if(keyboard) {
      await activate(p.locator('.skip-link'));
      assert.equal(await p.evaluate(()=>document.activeElement.id),'main-content');
    }
    await activate(p.locator('.home-intro .primary'));
    const box=p.locator('.start-care .checkbox input');
    assert.equal(await box.isChecked(),false);
    await activate(box,'Space');
    await activate(p.locator('.start-bar button'));
    await p.locator('#guide-title').waitFor();
    await activate(p.locator(keyboard?'.guide-choices input':'.guide-choices label').first(),'Space');
    const next=p.locator('.assessment-actions .primary');
    await activate(next);
    for(let i=0;i<5;i++) {
      await p.waitForFunction(()=>document.querySelector('.answer-list button:enabled'));
      // Separate deliberate taps from the form's double-tap protection.
      if (!keyboard) await p.waitForTimeout(650);
      await activate(p.locator('.answer-list button').nth(i===0?3:1));
      await p.waitForFunction(n=>document.querySelector('progress')?.value===n,i+3,{timeout:8000});
    }
    const selects=p.locator('#location select');
    for(const [el,value] of [[selects.first(),'臺北市'],[selects.last(),'中正區']]) {
      if(keyboard) {
        await tab(el);
        const index=await el.evaluate((e,v)=>Array.from(e.options).findIndex(o=>o.value===v),value);
        assert.ok(index>0);
        await key('Home');
        for(let i=0;i<index;i++) await key('ArrowDown');
      } else await el.selectOption(value);
      assert.equal(await el.inputValue(),value);
    }
    await activate(next);
    await p.locator('#summary-heading').waitFor();
    await fit();
    await activate(p.locator('a[href="/recommendations/HOME_CARE"]').first());
    const cards=p.locator('.provider-card');
    await cards.first().waitFor();
    const count=await cards.count();
    assert.ok(count>0 && count<=3);
    await fit();
    const detail=cards.first().locator('a[href^="/providers/"]');
    const href=await detail.getAttribute('href');
    await activate(detail);
    await p.locator('.provider-details').first().waitFor();
    assert.equal(new URL(p.url()).pathname,href);
    assert.equal(await p.locator('a[href="/match"]').count(),0);
    await fit();
    assert.deepEqual(errors,[]);
    console.log('PASS',base,width,keyboard?'keyboard':'touch',count);
  } catch(e) {
    console.error('FAIL',base,width,new URL(p.url()).pathname,errors,e.message.slice(0,260));
    process.exitCode=1;
  } finally { await ctx.close(); }
}
try {
  await Promise.all(sites.map(async base=>{
    const version=async()=> (await (await fetch(base+'/kareo-version.json',{redirect:'error'})).json()).commit;
    const before=await version();
    assert.match(before,/^[a-f0-9]{40}$/);
    await Promise.all([375,768,1440].map(width=>check(base,width)));
    assert.equal(await version(),before);
    console.log('Stable',base,before);
  }));
} finally { await browser.close(); }
