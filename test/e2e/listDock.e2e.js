'use strict';
// Browser tests: Arbeidsplan står fast nederst på sakslistene, som på Hjem
// (felles .tl-dock). NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_URL = pathToFileURL(process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html')).href;
let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});
after(async () => { if (browser) await browser.close(); });
const TODAY = new Date('2026-12-04T09:00:00');
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const mk = (id, n, status, due, type) => ({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: type || 'sak', duration: type === 'oppdrag' ? 3 : null, caseBuffer: null
});
// Mange Ny-saker, så lista blir lengre enn vinduet
const MANY = [];
for (let i = 0; i < 18; i++) {
  const d = new Date(Date.UTC(2026, 11, 8 + i * 3)).toISOString().slice(0, 10);
  MANY.push(mk('n' + i, '2025' + String(1000 + i), 'ny', d));
}
MANY.push(mk('v', '20240412', 'viderebehandling', '2027-01-10'));
MANY.push(mk('f', '20231120', 'fristarkiv', '2027-01-30'));
MANY.push(mk('o', 'OPP-1', 'ny', '2026-12-18', 'oppdrag'));

async function openApp(cases, width) {
  const ctx = await browser.newContext({ viewport: { width: width || 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // Fast «i dag», så fiksturens datoer ikke driver med kalenderen
  await page.clock.setFixedTime(TODAY);
  await page.goto(APP_URL);
  await page.evaluate((cs) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '7');
    localStorage.setItem('pt_cases', cs);
  }, JSON.stringify(cases));
  await page.reload();
  await page.waitForTimeout(200);
  return { page, errors, close: () => ctx.close() };
}
const go = (p, name) => p.evaluate((n) => navigateTo(n), name).then(() => p.waitForTimeout(200));
const rect = (p, sel) => p.locator(sel).evaluate((el) => {
  const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, h: r.height };
});
const lift = (p) => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--toast-lift').trim());

e2e('AC3: Arbeidsplan står fast nederst på alle arbeidslistene, like bred som på Hjem', async () => {
  const { page, errors, close } = await openApp(MANY);
  await go(page, 'hjem');
  const home = await rect(page, '#home-dock');
  for (const name of ['ny', 'viderebehandling', 'fristarkiv', 'oppdrag', 'op']) {
    await go(page, name);
    const pos = await page.locator('#cases-tl-dock').evaluate((el) => getComputedStyle(el).position);
    assert.equal(pos, 'fixed', name);
    const d = await rect(page, '#cases-tl-dock');
    assert.ok(Math.abs(d.bottom - 900) <= 1, name + ': i bunnen av vinduet (' + d.bottom + ')');
    assert.ok(Math.abs(d.left - home.left) <= 1 && Math.abs(d.right - home.right) <= 1, name + ': samme bredde som Hjem');
  }
  // og står fast når lista blas
  await go(page, 'ny');
  const before0 = await rect(page, '#cases-tl-dock');
  await page.mouse.wheel(0, 2000);
  await page.waitForTimeout(150);
  const after0 = await rect(page, '#cases-tl-dock');
  assert.ok(Math.abs(after0.top - before0.top) <= 1, 'flytter seg ikke ved scroll');
  assert.deepEqual(errors, []);
  await close();
});

e2e('AC3: siste sak i lista kan blas fram over feltet', async () => {
  const { page, close } = await openApp(MANY);
  await go(page, 'ny');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  const last = await page.locator('#case-list > *').last().evaluate((el) => el.getBoundingClientRect().bottom);
  const dock = await rect(page, '#cases-tl-dock');
  assert.ok(last <= dock.top + 1, 'siste rad ' + last + ' over feltet ' + dock.top);
  await close();
});

e2e('AC4: å slå sammen gjelder per område og huskes; lista har ingen oppsummering', async () => {
  const { page, close } = await openApp(MANY);
  await go(page, 'ny');
  await page.locator('#cases-tl-toggle').click();
  assert.equal(await page.locator('#cases-tl-host').isVisible(), false);
  assert.equal(await page.locator('#cases-tl-dock .tl-dock-summary').count(), 0, 'ingen oppsummering på lista');
  const collapsed = await rect(page, '#cases-tl-dock');
  assert.ok(collapsed.h < 80, 'sammenslått stripe er lav: ' + collapsed.h);
  await go(page, 'hjem');
  assert.equal(await page.locator('#home-dock-toggle').getAttribute('aria-expanded'), 'true', 'Hjem påvirkes ikke');
  await page.reload();
  await page.waitForTimeout(200);
  await go(page, 'fristarkiv');
  assert.equal(await page.locator('#cases-tl-toggle').getAttribute('aria-expanded'), 'false', 'huskes');
  await close();
});

e2e('AC5: varslene løftes over feltet på Hjem og arbeidslistene, ikke ellers', async () => {
  const { page, close } = await openApp(MANY);
  await go(page, 'ny');
  const h = (await rect(page, '#cases-tl-dock')).h;
  assert.equal(await lift(page), Math.round(h) + 'px', 'løftet på Ny');
  await page.locator('#cases-tl-toggle').click();
  await page.waitForTimeout(100);
  const hc = (await rect(page, '#cases-tl-dock')).h;
  assert.equal(await lift(page), Math.round(hc) + 'px', 'følger sammenslått høyde');
  await go(page, 'avsluttet');
  assert.equal(await lift(page), '0px', 'Alle saker: ingen dock');
  await go(page, 'innstillinger');
  assert.equal(await lift(page), '0px', 'Innstillinger');
  await go(page, 'hjem');
  assert.notEqual(await lift(page), '0px', 'Hjem');
  await close();
});

e2e('AC11: smalt vindu og sammenslått meny — feltet holder seg innenfor vinduet', async () => {
  const { page, close } = await openApp(MANY, 820);
  await go(page, 'ny');
  const d = await rect(page, '#cases-tl-dock');
  const main = await rect(page, '.main-content');
  assert.ok(d.right <= 820 + 1, 'innenfor høyre kant');
  assert.ok(Math.abs(d.left - main.left) <= 1, 'starter der innholdet starter: ' + d.left + ' / ' + main.left);
  await close();
});

e2e('tom liste: feltet virker uten feil', async () => {
  const { page, errors, close } = await openApp([]);
  await go(page, 'ny');
  assert.equal(await page.locator('#cases-tl-dock').evaluate((el) => getComputedStyle(el).position), 'fixed');
  await page.locator('#cases-tl-toggle').click();
  await page.locator('#cases-tl-toggle').click();
  assert.deepEqual(errors, []);
  await close();
});
