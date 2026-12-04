'use strict';
// Browser tests for «Historikk» on Hjem: utført arbeid (brev sendt, avsluttet,
// oppdrag fullført) tegnes som grå, skraverte bjelker i fortiden.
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

const st = (date, from, to) => ({ type: 'status', date, from, to });
const mk = (id, n, status, due, history, extra) => Object.assign({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-09-01T08:00:00.000Z',
  history: [{ type: 'status', date: '2026-09-01T08:00:00.000Z', from: null, to: 'ny' }].concat(history || []),
  type: 'sak', duration: null, caseBuffer: null
}, extra);

const CASES = [
  mk('a', '26/04512', 'ny', '2026-12-18'),
  mk('f', '26/02210', 'fristarkiv', '2027-02-25', [st('2026-11-25T10:00:00.000Z', 'ny', 'fristarkiv')]),
  mk('v', '25/07710', 'fristarkiv', '2027-03-01', [
    st('2026-09-20T10:00:00.000Z', 'ny', 'fristarkiv'),
    st('2026-10-20T10:00:00.000Z', 'fristarkiv', 'viderebehandling'),
    st('2026-11-10T10:00:00.000Z', 'viderebehandling', 'fristarkiv'),
  ]),
  mk('x', '24/01234', 'avsluttet', '2026-11-01', [st('2026-10-28T10:00:00.000Z', 'ny', 'avsluttet')], { outcome: null }),
  mk('o', 'O-109', 'avsluttet', '2026-11-13', [st('2026-11-13T12:00:00.000Z', 'ny', 'avsluttet')], { type: 'oppdrag', duration: 2 }),
];

async function openApp(view) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.install({ time: new Date('2026-12-03T09:00:00') });
  await page.goto(APP_URL);
  await page.evaluate(([cs, v]) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '9');
    localStorage.setItem('pt_cases', cs);
    localStorage.setItem('pt_tl_view', v);
  }, [JSON.stringify(CASES), JSON.stringify(view || { home: { horizon: 90, axisMode: 'month', typeFilter: ['ny', 'oppdrag', 'op'] } })]);
  await page.reload();
  await page.waitForTimeout(300);
  return { page, errors, close: () => ctx.close() };
}
const done = (p) => p.locator('#home-timeline .tl-bar.tl-bar-done');
const chip = (p) => p.locator('#home-tl-host .tl-hist-chip');

e2e('Historikk is on by default and draws each piece of finished work, also closed cases', async () => {
  const { page, errors, close } = await openApp();
  assert.equal(await chip(page).getAttribute('aria-pressed'), 'true');
  // 26/02210 R1, 25/07710 R1 + R2, 24/01234 avsluttet, O-109 fullført
  assert.equal(await done(page).count(), 5);
  const labels = await done(page).evaluateAll((els) => els.map((e) => e.dataset.lbl).sort());
  assert.deepEqual(labels, ['24/01234', '25/07710 · R1', '25/07710 · R2', '26/02210', 'O-109']);
  // Ikke dra, ikke forfalt
  assert.equal(await page.locator('#home-timeline .tl-bar-done.draggable, #home-timeline .tl-bar-done.tl-bar-overdue').count(), 0);
  // Utført ligger under åpne saker de overlapper i tid
  const bad = await page.evaluate(() => {
    const bars = [...document.querySelectorAll('#home-timeline .tl-bar')].map((b) => {
      const r = b.getBoundingClientRect();
      return { done: b.classList.contains('tl-bar-done'), row: +b.dataset.row, l: r.left, r: r.right };
    });
    return bars.filter((d) => d.done && bars.some((o) => !o.done && o.l < d.r && d.l < o.r && o.row >= d.row));
  });
  assert.deepEqual(bad, []);
  if (process.env.E2E_SHOT) {
    await page.evaluate(() => { const w = document.getElementById('home-tl-scroll'); w.scrollLeft -= w.clientWidth * 0.35; });
    await page.waitForTimeout(250);
    await page.locator('#home-tl-host').screenshot({ path: process.env.E2E_SHOT });
  }
  assert.deepEqual(errors, []);
  await close();
});

e2e('the popup says what was done and where the case is now; a click opens the case', async () => {
  const { page, close } = await openApp();
  const bar = page.locator('#home-timeline .tl-bar-done[data-id="f"]');
  await bar.scrollIntoViewIfNeeded();
  await bar.focus();
  await page.clock.runFor(300);
  const txt = await page.locator('.tl-popup').textContent();
  assert.match(txt, /26\/02210/);
  assert.match(txt, /Brev sendt 25\.11\.2026 \(runde 1\) · nå i Fristarkiv/);
  await page.keyboard.press('Enter');
  await page.clock.runFor(300);
  assert.deepEqual(await page.evaluate(() => [activePage, activeSakId]), ['sak', 'f']);
  await close();
});

e2e('turning Historikk off hides the bars and is remembered', async () => {
  const { page, close } = await openApp();
  await chip(page).click();
  assert.equal(await done(page).count(), 0);
  assert.equal(await chip(page).getAttribute('aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pt_tl_view')).home.showHistory), false);
  await page.reload();
  await page.waitForTimeout(300);
  assert.equal(await done(page).count(), 0);
  await chip(page).click();
  assert.equal(await done(page).count(), 5);
  await close();
});

e2e('history follows no type chip: it shows even with no types selected', async () => {
  const { page, close } = await openApp({ home: { horizon: 90, axisMode: 'month', typeFilter: [] } });
  assert.equal(await done(page).count(), 5);
  assert.equal(await page.locator('#home-timeline .tl-bar:not(.tl-bar-done)').count(), 0);
  // «Ingen sakstyper valgt» skal ikke stå over bjelker som faktisk vises
  assert.equal(await page.locator('#home-timeline .tl-empty-msg').count(), 0);
  await close();
});

e2e('the list timeline and the modal preview show no history', async () => {
  const { page, close } = await openApp();
  assert.equal(await page.locator('#cases-timeline .tl-bar-done, #modal-timeline .tl-bar-done').count(), 0);
  await close();
});
