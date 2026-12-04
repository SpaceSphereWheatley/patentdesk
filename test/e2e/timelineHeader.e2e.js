'use strict';
// Browser tests: tidslinje-headeren (kontrollene samlet til høyre) og
// tidslinjen i «Legg til sak» bygget med samme widget, nederst i dialogen.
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
const TODAY = new Date('2026-12-04T09:00:00');
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const mk = (id, n, status, due, type) => ({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: type || 'sak', duration: type === 'oppdrag' ? 3 : null, caseBuffer: null
});
const CASES = [
  mk('a', '20261235', 'ny', '2026-12-20'),
  mk('b', '20250871', 'ny', '2026-11-25'),
  mk('c', '20240412', 'viderebehandling', '2027-01-10'),
  mk('d', '20231120', 'fristarkiv', '2027-01-30'),
  mk('e', 'OPP-1', 'ny', '2026-12-18', 'oppdrag')
];

async function openApp(width) {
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
  }, JSON.stringify(CASES));
  await page.reload();
  await page.waitForTimeout(200);
  return { page, errors, close: () => ctx.close() };
}
const go = (p, name) => p.evaluate((n) => navigateTo(n), name).then(() => p.waitForTimeout(150));
const box = (p, sel) => p.locator(sel).first().evaluate((el) => {
  const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
});
async function openAdd(page) {
  await go(page, 'ny');
  await page.evaluate(() => openModal());
  await page.waitForTimeout(200);
}

// ── Headeren: kontrollene står samlet til høyre ───────────────────────────

e2e('AC12: horisontvalget står i høyregruppen, helt til høyre, på Hjem og på lista', async () => {
  const { page, errors, close } = await openApp();
  for (const [name, host] of [['hjem', '#home-tl-host'], ['ny', '#cases-tl-host']]) {
    await go(page, name);
    const header = await box(page, host + ' .tl-header');
    const right  = await box(page, host + ' .tl-header-right');
    const hz     = await box(page, host + ' .tl-header-right .tl-horizon-group');
    assert.ok(Math.abs(right.right - header.right) <= 1, name + ': gruppen står inntil høyre kant');
    assert.ok(hz.left >= right.left - 1 && hz.right <= right.right + 1, name + ': horisonten er i gruppen');
  }
  // Hjem: horisont før «Planlegg»
  await go(page, 'hjem');
  const order = await page.evaluate(() => Array.from(
    document.querySelectorAll('#home-tl-host .tl-header-right > *')).map((el) => el.className));
  assert.ok(order[0].indexOf('tl-horizon-group') >= 0, 'horisont først: ' + order.join(' | '));
  assert.ok(order[1].indexOf('tl-plan-ctl') >= 0, 'Planlegg etter horisont: ' + order.join(' | '));
  assert.deepEqual(errors, []);
  await close();
});

e2e('AC12: smalt vindu — høyregruppen brytes samlet og står fortsatt til høyre', async () => {
  const { page, close } = await openApp(820);
  await go(page, 'hjem');
  const header = await box(page, '#home-tl-host .tl-header');
  const right  = await box(page, '#home-tl-host .tl-header-right');
  const chips  = await box(page, '#home-tl-host .tl-type-toggle');
  assert.ok(Math.abs(right.right - header.right) <= 1, 'inntil høyre kant');
  // horisonten og «Planlegg» står på samme linje
  const hz   = await box(page, '#home-tl-host .tl-horizon-group');
  const plan = await box(page, '#home-tl-host .tl-plan-ctl');
  assert.ok(Math.abs((hz.top + hz.bottom) / 2 - (plan.top + plan.bottom) / 2) <= 6, 'samme linje');
  assert.ok(right.left >= chips.left - 1);
  await close();
});

// ── Dialogen: samme widget, nederst ───────────────────────────────────────

e2e('AC1: tidslinjen i dialogen står under feltene og over knappene, i begge faner', async () => {
  const { page, errors, close } = await openApp();
  await openAdd(page);
  for (const tab of ['#modal-tab-sak', '#modal-tab-bulk']) {
    await page.click(tab);
    await page.waitForTimeout(100);
    const pane = await box(page, tab === '#modal-tab-sak' ? '#modal-pane-sak' : '#modal-pane-bulk');
    const tl   = await box(page, '.modal-timeline-section');
    const foot = await box(page, '#btn-save');
    assert.ok(tl.top >= pane.bottom - 1, tab + ': under feltene');
    assert.ok(tl.bottom <= foot.top + 1, tab + ': over knappene');
    assert.equal(await page.locator('#modal-timeline .tl-track').count(), 1, tab + ': sporet er tegnet');
  }
  assert.deepEqual(errors, []);
  await close();
});

e2e('AC1: dialogen bruker widgeten — etikett, ingen sakstypechips, utkastforklaring', async () => {
  const { page, close } = await openApp();
  await openAdd(page);
  const sec = '.modal-timeline-section';
  assert.equal(await page.locator(sec + ' .home-timeline-wrap').count(), 1, 'bygget med buildTimelineWidget');
  assert.equal(await page.locator(sec + ' .tl-type-chip').count(), 0, 'ingen sakstypechips');
  assert.match(await page.locator(sec + ' .tl-header').innerText(), /forhåndsvisning/i);
  const legend = await page.locator(sec + ' .tl-legend').innerText();
  assert.match(legend, /Eksisterende saker/);
  assert.match(legend, /Nye \(ikke lagret ennå\)/);
  // de gamle håndskrevne kontrollene er borte
  assert.equal(await page.locator('[data-modal-horizon], #modal-axis-toggle').count(), 0);
  await close();
});

e2e('AC1: horisont og mnd/uke i dialogen virker, huskes og er uavhengig av Hjem', async () => {
  const { page, close } = await openApp();
  const homeBefore = await page.evaluate(() => _tlConfig['home-timeline'].horizon);
  await openAdd(page);
  const sec = '.modal-timeline-section';
  await page.click(sec + ' [data-tl-horizon="180"]');
  await page.click(sec + ' .tl-toggle-track');
  const cfg = await page.evaluate(() => _tlConfig['modal-timeline']);
  assert.equal(cfg.horizon, 180);
  assert.equal(cfg.axisMode, 'week');
  assert.equal(await page.locator(sec + ' [data-tl-horizon="180"]').getAttribute('class'), 'tl-horizon-btn active');
  assert.equal(await page.evaluate(() => _tlConfig['home-timeline'].horizon), homeBefore, 'Hjem er uendret');
  await page.reload();
  await page.waitForTimeout(200);
  await openAdd(page);
  assert.match(await page.locator(sec + ' [data-tl-horizon="180"]').getAttribute('class'), /\bactive\b/, 'huskes');
  assert.match(await page.locator(sec + ' .tl-toggle-track').getAttribute('class'), /\bon\b/, 'uke huskes');
  await close();
});

e2e('AC2: «Én sak» tegner utkastet i forhåndsvisningen, og ingenting kan dras', async () => {
  const { page, close } = await openApp();
  await openAdd(page);
  await page.click('#modal-tab-sak');
  await page.fill('#f-case-number', '20250577');
  await page.fill('#f-due-date', '2027.01.18');
  await page.locator('#f-due-date').dispatchEvent('input');
  await page.waitForTimeout(150);
  assert.ok(await page.locator('#modal-timeline .tl-bar-draft').count() >= 1, 'utkastet vises');
  assert.equal(await page.locator('#modal-timeline .tl-bar.draggable').count(), 0);
  // horisont og mnd/uke tegner på nytt uten å miste utkastet
  await page.click('.modal-timeline-section [data-tl-horizon="180"]');
  assert.ok(await page.locator('#modal-timeline .tl-bar-draft').count() >= 1, 'utkastet blir ved horisontbytte');
  await page.click('.modal-timeline-section .tl-toggle-track');
  assert.ok(await page.locator('#modal-timeline .tl-bar-draft').count() >= 1, 'utkastet blir ved mnd/uke');
  await close();
});
