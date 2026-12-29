'use strict';
// Browser test: Arbeidsplan-feltet har en høydegrense, også med mange forfalte
// saker. NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { APP_URL, serveApp } = require('./appOrigin');

let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});
after(async () => { if (browser) await browser.close(); });

const mk = (i, due) => ({
  id: 'c' + i, caseNumber: String(20250000 + i), status: 'ny', dueDate: due, title: 'Sak ' + i, notes: '', tags: '',
  createdAt: '2026-05-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-05-01T08:00:00.000Z' }],
  type: 'sak', duration: null, caseBuffer: null
});
const CASES = [];
for (let i = 0; i < 60; i++) CASES.push(mk(i, new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10)));
for (let i = 0; i < 5; i++) CASES.push(mk(100 + i, '2027-01-' + (15 + i)));

for (const height of [900, 650]) {
  test('dock stays under 60 % of a ' + height + ' px window, with the axis in view', async (t) => {
    if (skipReason) { t.skip(skipReason); return; }
    const ctx = await browser.newContext({ viewport: { width: 1366, height } });
    await serveApp(ctx);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.clock.setFixedTime(new Date('2026-12-29T09:00:00'));
    await page.goto(APP_URL);
    await page.evaluate((cs) => {
      localStorage.clear();
      localStorage.setItem('pt_onboarding_completed', '1');
      localStorage.setItem('pt_cases', cs);
    }, JSON.stringify(CASES));
    await page.reload();
    for (const [view, dock] of [['hjem', '#home-dock'], ['ny', '#cases-tl-dock']]) {
      await page.evaluate((v) => navigateTo(v), view);
      await page.waitForFunction((d) => document.querySelector(d + ' .tl-track.has-axis-lift'), dock);
      const m = await page.evaluate((d) => {
        const el = document.querySelector(d), sw = el.querySelector('.tl-scroll-wrap');
        const v = sw.getBoundingClientRect(), lbl = el.querySelector('.tl-tick-lbl').getBoundingClientRect();
        return { dock: el.offsetHeight, scrolls: sw.scrollHeight > sw.clientHeight, inView: lbl.top >= v.top && lbl.bottom <= v.bottom + 1 };
      }, dock);
      assert.ok(m.dock <= height * 0.6, view + ': ' + m.dock);
      assert.ok(m.scrolls, view + ': the track scrolls');
      assert.ok(m.inView, view + ': month label visible before scrolling');
    }
    // Hover a row whose bar is below the fold: it scrolls into view
    const id = 'c104';
    await page.locator('#case-list .case-card[data-id="' + id + '"]').hover();
    const seen = await page.evaluate((i) => {
      const sw = document.querySelector('#cases-tl-dock .tl-scroll-wrap'), v = sw.getBoundingClientRect();
      const b = sw.querySelector('.tl-bar[data-id="' + i + '"]').getBoundingClientRect();
      return b.top >= v.top - 1 && b.bottom <= v.bottom + 1;
    }, id);
    assert.ok(seen, 'linked bar in view');
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}
