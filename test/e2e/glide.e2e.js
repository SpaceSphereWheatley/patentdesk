'use strict';
// Browser tests for the belegg and «⇄ Planlegg» glide (presentation only).
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { APP_URL, serveApp } = require('./appOrigin'); // http, ikke file:// (se appOrigin.js)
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

// Tirsdag 1. desember 2026 (som i mockupen)
const CASES = [
  mk('o', 'O-114', 'ny', '2026-12-04', { type: 'oppdrag', duration: 2 }),
  mk('a', '26/04512', 'ny', '2026-12-18'),
  mk('b', '25/09931', 'viderebehandling', '2026-12-16'),
  mk('f', '25/08877', 'fristarkiv', '2026-12-15'),
  mk('c', '26/04788', 'ny', '2027-01-15'),
  mk('d', '26/05012', 'ny', '2027-01-22')
];

async function openApp(cases, reducedMotion) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: reducedMotion || 'no-preference' });
  await serveApp(ctx);
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date('2026-12-01T09:00:00') });
  await page.goto(APP_URL);
  await page.evaluate((cs) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '9');
    localStorage.setItem('pt_cases', cs);
    localStorage.setItem('pt_tl_view', JSON.stringify({ home: { horizon: 90, axisMode: 'week', typeFilter: ['ny', 'viderebehandling', 'fristarkiv', 'oppdrag'] } }));
  }, JSON.stringify(cases));
  await page.reload();
  await page.waitForTimeout(250);
  return { page, close: () => ctx.close() };
}
const buffers = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('pt_cases')).reduce((o, c) => { o[c.id] = c.caseBuffer; return o; }, {}));
const glidingNow = (p) => p.evaluate(() => !!document.querySelector('#home-timeline .tl-track.tl-gliding'));

e2e('Planlegg: bars glide in, and «Bruk» leaves a fading ghost and a ring; buffers as before', async () => {
  const { page, close } = await openApp(CASES);
  assert.equal(await glidingNow(page), false, 'first render does not glide');
  await page.click('#home-tl-host .tl-plan-btn');
  assert.equal(await glidingNow(page), true, 'the proposal glides');
  await page.clock.runFor(400);
  assert.equal(await glidingNow(page), false, 'the class goes away after the glide');
  const moved = await page.locator('#home-timeline .tl-bar-plan-moved').count();
  assert.ok(moved >= 1);
  await page.click('#home-tl-host [data-plan-act="apply"]');
  assert.equal(await page.locator('#home-timeline .tl-glide-ghost').count(), moved);
  assert.equal(await page.locator('#home-timeline .tl-glide-ring').count(), moved);
  assert.ok(Object.values(await buffers(page)).some((b) => b != null), '«Bruk» saved caseBuffer');
  await page.clock.runFor(1500);
  assert.equal(await page.locator('#home-timeline .tl-glide-ghost').count(), 0);
  assert.equal(await page.locator('#home-timeline .tl-glide-ring').count(), 0);
  await close();
});

e2e('Belegg: the final number is in the DOM at once while the count runs', async () => {
  const { page, close } = await openApp(CASES);
  assert.equal(await page.evaluate(() => document.getElementById('belegg-pct').classList.contains('is-counting')), false, 'first render does not count');
  const r = await page.evaluate(() => {
    var before = computeBelegg(beleggHorizon).pct1;
    AppState.cases = cases.concat([Object.assign({}, cases[1], { id: 'z', caseNumber: 'Z-1' })]);
    renderBeleggCard();
    var el = document.getElementById('belegg-pct');
    return { before, final: computeBelegg(beleggHorizon).pct1, text: el.textContent, counting: el.classList.contains('is-counting'),
      glide: document.getElementById('home-card-belegg').classList.contains('belegg-glide') };
  });
  assert.notEqual(r.before, r.final);
  assert.equal(r.text, r.final + '%');
  assert.equal(r.counting, true);
  assert.equal(r.glide, true);
  await close();
});

e2e('reduced motion: no glide, no count', async () => {
  const { page, close } = await openApp(CASES, 'reduce');
  await page.click('#home-tl-host .tl-plan-btn');
  assert.equal(await glidingNow(page), false);
  const counting = await page.evaluate(() => {
    AppState.cases = cases.concat([Object.assign({}, cases[1], { id: 'z', caseNumber: 'Z-1' })]);
    renderBeleggCard();
    return document.getElementById('belegg-pct').classList.contains('is-counting');
  });
  assert.equal(counting, false);
  await close();
});
