'use strict';
// Browser tests: «Belegg per dag», the strip under the track in the big
// Arbeidsplan view (⤢). NOT part of `npm test`; run with:
// node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { APP_URL, serveApp } = require('./appOrigin'); // http, ikke file:// (se appOrigin.js)
let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});
after(async () => { if (browser) await browser.close(); });
const TODAY = new Date('2026-12-04T09:00:00'); // fredag
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const mk = (id, n, status, due, type) => ({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: type || 'sak', duration: type === 'oppdrag' ? 3 : null, caseBuffer: null
});
// Tre forfalte Ny-saker: 300 % de ti første arbeidsdagene (▲), så Ny-vinduer
const BUSY = [
  mk('o1', '20250001', 'ny', '2026-11-20'),
  mk('o2', '20250002', 'ny', '2026-11-25'),
  mk('o3', '20250003', 'ny', '2026-11-27'),
  mk('a', '20261235', 'ny', '2027-01-20'),
  mk('c', '20240412', 'viderebehandling', '2027-01-10'),
  mk('d', '20231120', 'fristarkiv', '2027-01-30'),
];
const MANY = [];
for (let i = 0; i < 30; i++) MANY.push(mk('m' + i, '2025' + String(2000 + i), 'ny', '2027-01-15'));

async function openApp(cases, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1440, height: opts.height || 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(TODAY);
  await page.goto(APP_URL);
  await page.evaluate(({ cs, rows }) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '7');
    localStorage.setItem('pt_cases', cs);
    if (rows) localStorage.setItem('pt_big_tl_layout', 'rows');
  }, { cs: JSON.stringify(cases), rows: !!opts.rows });
  await page.reload();
  await page.waitForFunction(() => typeof navigateTo === 'function' && !!document.querySelector('#home-timeline .tl-track'));
  await page.evaluate(() => navigateTo('hjem'));
  return { page, errors, close: () => ctx.close() };
}
async function openBig(page) {
  await page.click('#home-tl-host .tl-expand-btn');
  await page.waitForFunction(() => document.getElementById('big-tl-backdrop').classList.contains('open') &&
    !!document.querySelector('#big-timeline .tl-bk'));
}

e2e('the strip is under the track in the big view only, hidden from screen readers, with its legend', async () => {
  const { page, errors, close } = await openApp(BUSY);
  assert.equal(await page.locator('#home-timeline .tl-bk').count(), 0, 'not on Hjem');
  await openBig(page);
  const strip = page.locator('#big-timeline .tl-bk');
  assert.equal(await strip.count(), 1);
  assert.equal(await strip.getAttribute('aria-hidden'), 'true');
  const pos = await page.evaluate(() => ({
    track: document.querySelector('#big-timeline .tl-track').getBoundingClientRect().bottom,
    strip: document.querySelector('#big-timeline .tl-bk').getBoundingClientRect().top,
  }));
  assert.ok(pos.strip >= pos.track, 'below the track: ' + JSON.stringify(pos));
  assert.match(await page.locator('#big-tl-host .tl-legend').innerText(), /Belegg per dag/);
  assert.doesNotMatch(await page.locator('#home-tl-host .tl-legend').innerText(), /Belegg per dag/);
  assert.deepEqual(errors, []);
  await close();
});

e2e('one column per workday from today, none on weekends, matching beleggDailyCurve', async () => {
  const { page, close } = await openApp(BUSY);
  await openBig(page);
  const r = await page.evaluate(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const curve = beleggDailyCurve(365, medlLog, t);
    return { cols: document.querySelectorAll('#big-timeline .tl-bk-col').length,
      workdays: curve.filter((d) => d.workday).length };
  });
  assert.equal(r.cols, r.workdays);
  // The first column starts at the today line; Saturday 5 Dec has none
  const x = await page.evaluate(() => {
    const cols = [...document.querySelectorAll('#big-timeline .tl-bk-col')].map((c) => c.getBoundingClientRect());
    const line = document.querySelector('#big-timeline .tl-today-line').getBoundingClientRect();
    const dayPx = cols[1].left - cols[0].left; // fre → man is 3 days
    return { first: cols[0].left, todayLine: line.left, gap: dayPx, w: cols[0].width };
  });
  assert.ok(Math.abs(x.first - x.todayLine) < x.w, 'first column at today: ' + JSON.stringify(x));
  assert.ok(Math.abs(x.gap - 3 * x.w) < 2, 'Friday → Monday skips the weekend: ' + JSON.stringify(x));
  await close();
});

e2e('three overdue cases: red, cut at 200 % with ▲; the summary names the peak', async () => {
  const { page, close } = await openApp(BUSY);
  await openBig(page);
  const first = page.locator('#big-timeline .tl-bk-col').first();
  assert.match(await first.getAttribute('class'), /is-over/);
  assert.match(await first.getAttribute('class'), /is-capped/);
  const fill = await page.evaluate(() => {
    const c = document.querySelector('#big-timeline .tl-bk-col').getBoundingClientRect();
    const a = document.querySelector('#big-timeline .tl-bk-area').getBoundingClientRect();
    return Math.abs(c.height - a.height);
  });
  assert.ok(fill < 1.5, 'full height at the cap: ' + fill);
  assert.match(await page.locator('#big-tl-detail').innerText(), /Høyest belegg: 300 % \(fre 4\. des\)/);
  await close();
});

e2e('the curve ignores the type filters (it is total belegg, like the card)', async () => {
  const { page, close } = await openApp(BUSY);
  await openBig(page);
  const before = await page.locator('#big-timeline .tl-bk-col.is-over').count();
  await page.evaluate(() => { _tlConfig['big-timeline'].typeFilter = ['fristarkiv']; renderTimeline({ target: 'big-timeline' }); });
  assert.equal(await page.locator('#big-timeline .tl-bk-col.is-over').count(), before);
  await close();
});

e2e('no cases: flat strip, 0 % in the summary, no errors', async () => {
  const { page, errors, close } = await openApp([]);
  await openBig(page);
  const tall = await page.evaluate(() => [...document.querySelectorAll('#big-timeline .tl-bk-col')]
    .filter((c) => c.getBoundingClientRect().height > 0.5).length);
  assert.equal(tall, 0);
  assert.match(await page.locator('#big-tl-detail').innerText(), /Høyest belegg: 0 %/);
  assert.deepEqual(errors, []);
  await close();
});

e2e('Pakket: the track and the strip fit without vertical scrolling', async () => {
  const { page, close } = await openApp(BUSY);
  await openBig(page);
  const sc = await page.locator('#big-tl-scroll').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
  assert.ok(sc.sh <= sc.ch + 1, JSON.stringify(sc));
  await close();
});

e2e('Én per linje: the strip stays at the bottom while scrolling, and the last row is not behind it', async () => {
  const { page, close } = await openApp(MANY, { rows: true });
  await openBig(page);
  await page.waitForFunction(() => !!document.querySelector('#big-timeline .tl-rowlbls'));
  for (const where of ['top', 'bottom']) {
    const r = await page.evaluate((w) => {
      const sc = document.getElementById('big-tl-scroll');
      sc.scrollTop = w === 'top' ? 0 : sc.scrollHeight;
      const s = document.querySelector('#big-timeline .tl-bk').getBoundingClientRect();
      const box = sc.getBoundingClientRect();
      const bars = [...document.querySelectorAll('#big-timeline .tl-bar')].map((b) => b.getBoundingClientRect());
      const lowest = Math.max(...bars.map((b) => b.bottom));
      return { stripBottom: s.bottom, stripTop: s.top, boxBottom: box.bottom, lowest }; // same frame, so a scale-in transform affects both
    }, where);
    assert.ok(Math.abs(r.stripBottom - r.boxBottom) <= 4, where + ': strip at the bottom of the box ' + JSON.stringify(r));
    if (where === 'bottom') assert.ok(r.lowest <= r.stripTop + 0.5, 'last bar above the strip ' + JSON.stringify(r));
  }
  await close();
});
