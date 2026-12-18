'use strict';
// Browser tests: stor visning (⤢) åpnes med et «setter seg»-glid: sporets høyde og
// bjelkenes topp animerte (layout hvert bilde) fra standardverdiene til det riktige
// utsnittet, akkurat mens dialogen åpnet. Sporet skal stå riktig fra første bilde.
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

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
const TODAY = new Date('2026-12-04T09:00:00');
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const mk = (id, n, status, due) => ({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ type: 'status', date: '2026-09-01T08:00:00.000Z', from: null, to: 'ny' }],
  type: 'sak', duration: null, caseBuffer: null
});
const CASES = [mk('a', '20250871', 'ny', '2026-11-25'), mk('b', '20261235', 'ny', '2027-01-20'), mk('c', '20240412', 'viderebehandling', '2027-01-10')];

async function openApp(cases, width) {
  const ctx = await browser.newContext({ viewport: { width: width || 1280, height: 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(TODAY);
  await page.goto(APP_URL);
  await page.evaluate((c) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '7');
    localStorage.setItem('pt_cases', c);
  }, JSON.stringify(cases));
  await page.reload();
  await page.waitForFunction(() => !!document.querySelector('#home-timeline .tl-track'));
  return { page, close: () => ctx.close() };
}


e2e('stor visning: sporet og bjelkene står på riktig sted fra første bilde, uten glid', async () => {
  const { page, close } = await openApp(CASES);
  try {
    const r = await page.evaluate(async () => {
      const geo = () => {
        const t = document.querySelector('#big-timeline .tl-track');
        return [t.getBoundingClientRect().height].concat([].map.call(document.querySelectorAll('#big-timeline .tl-bar'),
          (b) => Math.round(b.getBoundingClientRect().top - t.getBoundingClientRect().top)));
      };
      openBigTimeline('home-timeline');
      // to bilder etter åpning: lenge nok til at et glid har begynt, for kort til at det er ferdig
      await new Promise((res) => { let i = 0; (function f() { if (++i >= 3) res(); else requestAnimationFrame(f); })(); });
      const early = geo();
      await new Promise((res) => setTimeout(res, 800));
      return { early, late: geo() };
    });
    assert.ok(r.late.length > 1, 'bjelker finnes');
    assert.deepStrictEqual(r.early, r.late, 'sporet endrer seg ikke etter åpning');
  } finally { await close(); }
});
