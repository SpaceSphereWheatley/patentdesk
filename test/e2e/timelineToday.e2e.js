'use strict';
// Browser tests for the «i dag» line on Hjem: it opens 20 % into the visible
// width (further when recently overdue cases need it) and carries the date.
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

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
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const mk = (id, n, status, due, extra) => Object.assign({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: 'sak', duration: null, caseBuffer: null
}, extra);

async function openApp(cases, horizon) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date('2026-12-03T09:00:00') });
  await page.goto(APP_URL);
  await page.evaluate(([cs, h]) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '9');
    localStorage.setItem('pt_cases', cs);
    localStorage.setItem('pt_tl_view', JSON.stringify({ home: { horizon: h, axisMode: 'month', typeFilter: ['ny', 'viderebehandling', 'fristarkiv', 'oppdrag'] } }));
  }, [JSON.stringify(cases), horizon]);
  await page.reload();
  await page.waitForTimeout(300);
  return { page, close: () => ctx.close() };
}

// Hvor langt inn i synsfeltet i dag-linja står, som andel av bredden
const todayShare = (page) => page.evaluate(() => {
  const line = document.querySelector('#home-tl-host .tl-today-line');
  const scroll = line.closest('.tl-track').parentElement.closest('[class*="scroll"]') || line.closest('.tl-track').parentElement.parentElement;
  const a = line.getBoundingClientRect(), s = scroll.getBoundingClientRect();
  return (a.left - s.left) / s.width;
});

e2e('i dag opens 20 % into the visible width and shows the date', async () => {
  for (const h of [90, 365]) {
    const { page, close } = await openApp([mk('a', '26/04512', 'ny', '2026-12-18'), mk('b', '26/04788', 'ny', '2027-01-15')], h);
    const share = await todayShare(page);
    assert.ok(Math.abs(share - 0.2) < 0.02, 'horizon ' + h + ': today at ' + share.toFixed(3));
    assert.equal(await page.locator('#home-tl-host .tl-today-lbl').textContent(), 'I dag 3. des');
    assert.equal(await page.locator('#home-tl-host .tl-past').count(), 1);
    if (h === 90 && process.env.E2E_SHOT) await page.locator('#home-tl-host').screenshot({ path: process.env.E2E_SHOT });
    await close();
  }
});

e2e('a recently overdue case is fully in view when the timeline opens', async () => {
  // Frist for to dager siden: arbeidsvinduet når ~16 dager tilbake, innenfor 18
  const { page, close } = await openApp([mk('a', '26/01111', 'ny', '2026-12-01')], 90);
  const r = await page.evaluate(() => {
    const bar = document.querySelector('#home-tl-host .tl-bar');
    const scroll = bar.closest('.tl-track').parentElement.parentElement;
    return { bar: bar.getBoundingClientRect().left, view: scroll.getBoundingClientRect().left };
  });
  assert.ok(r.bar >= r.view, 'bar starts at ' + r.bar + ', view at ' + r.view);
  await close();
});
