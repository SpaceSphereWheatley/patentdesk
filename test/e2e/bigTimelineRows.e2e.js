'use strict';
// Browser tests: «Pakket / Én per linje» i stor visning av Arbeidsplan (⤢).
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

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
const TODAY = new Date('2026-12-04T09:00:00');
function e2e(name, fn) {
  test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); });
}

const mk = (id, n, status, due, title) => ({
  id, caseNumber: n, status, dueDate: due, title: title || 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: 'sak', duration: null, caseBuffer: null
});
const CASES = [
  mk('a', '20261235', 'ny', '2027-01-20', 'Tredje <b>sak</b> med en veldig lang tittel som må kuttes med tre prikker i kolonnen'),
  mk('b', '20250871', 'ny', '2026-11-25', 'Forfalt'),
  mk('c', '20240412', 'viderebehandling', '2027-01-10'),
  mk('d', '20231120', 'fristarkiv', '2027-01-30'),
  mk('e', '20220001', 'avsluttet', '2026-12-01')
];
const ACTIVE = 4;

async function openApp(cases) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(TODAY);
  await page.goto(APP_URL);
  await page.evaluate((cs) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '7');
    localStorage.setItem('pt_cases', cs);
  }, JSON.stringify(cases));
  await page.reload();
  await page.waitForFunction(() => typeof navigateTo === 'function' && !!document.querySelector('#home-timeline .tl-track'));
  // Alle sakstyper i utsnittet (stor visning arver valget fra Hjem)
  await page.evaluate(() => { _tlConfig['home-timeline'].typeFilter = ['ny', 'fristarkiv', 'viderebehandling', 'oppdrag', 'op']; renderTimeline({ target: 'home-timeline' }); });
  return { page, errors, close: () => ctx.close() };
}
async function openBig(page) {
  await page.click('#home-tl-host .tl-expand-btn');
  await page.waitForFunction(() => document.getElementById('big-tl-backdrop').classList.contains('open') && !!document.querySelector('#big-timeline .tl-bar'));
}
const sw = '#big-tl-host .tl-layout-toggle';
const isRows = (p) => p.evaluate(() => !!document.querySelector('#big-timeline .tl-track .tl-rowlbls'));

e2e('standard er Pakket; bryteren slår Én per linje av og på', async () => {
  const { page, errors, close } = await openApp(CASES);
  await openBig(page);
  assert.equal(await page.locator(sw).getAttribute('aria-checked'), 'false');
  assert.equal(await page.locator(sw).getAttribute('data-feature'), 'timeline-layout');
  assert.equal(await isRows(page), false);
  await page.click(sw);
  await page.waitForFunction(() => !!document.querySelector('#big-timeline .tl-rowlbls'));
  assert.equal(await page.locator(sw).getAttribute('aria-checked'), 'true');
  await page.click(sw);
  await page.waitForFunction(() => !document.querySelector('#big-timeline .tl-rowlbls'));
  assert.equal(await page.locator(sw).getAttribute('aria-checked'), 'false');
  assert.deepEqual(errors, []);
  await close();
});

e2e('én rad per sak (36 px), sortert etter planlagt ferdig, Avsluttet utelatt, tittel escapet og kuttet', async () => {
  const { page, close } = await openApp(CASES);
  await openBig(page);
  await page.click(sw);
  await page.waitForFunction(() => !!document.querySelector('#big-timeline .tl-rowlbls'));
  const info = await page.evaluate(() => {
    const lbls = [...document.querySelectorAll('#big-timeline .tl-rowlbl')];
    const track = document.querySelector('#big-timeline .tl-track');
    return {
      cns: lbls.map((l) => l.querySelector('.tl-rowlbl-cn').textContent),
      tops: lbls.map((l) => l.offsetTop - lbls[0].offsetTop), // layout, ikke åpne-animasjonen
      hs: lbls.map((l) => l.offsetHeight),
      trackH: track.offsetHeight,
      barRows: [...document.querySelectorAll('#big-timeline .tl-bar:not([data-history])')].map((b) => [b.dataset.cn, b.dataset.row, b.style.top]),
      title0: lbls.map((l) => l.querySelector('.tl-rowlbl-title')).find((t) => t.textContent.indexOf('Tredje') >= 0),
      hasB: !!document.querySelector('#big-timeline .tl-rowlbl-title b'),
      ell: (() => { const t = [...document.querySelectorAll('.tl-rowlbl-title')].find((x) => x.textContent.indexOf('Tredje') >= 0);
        return { over: t.scrollWidth > t.clientWidth, css: getComputedStyle(t).textOverflow }; })()
    };
  });
  assert.deepEqual(info.cns, ['20250871', '20240412', '20261235', '20231120']);
  assert.equal(info.cns.length, ACTIVE);
  assert.deepEqual(info.tops, [0, 36, 72, 108]);
  assert.deepEqual(info.hs, [36, 36, 36, 36]);
  assert.equal(info.trackH, 4 * 36 + 8); // pad + rader (sporet er border-box)
  assert.equal(info.barRows.length, ACTIVE, 'én bjelke per sak');
  assert.equal(new Set(info.barRows.map((b) => b[1])).size, ACTIVE, 'ingen rad deles');
  assert.equal(info.hasB, false, 'tittelen er escapet');
  assert.equal(info.ell.css, 'ellipsis');
  assert.ok(info.ell.over, 'lang tittel kuttes');
  await close();
});

e2e('venstre kolonne er klebrig når det scrolles sidelengs', async () => {
  const { page, close } = await openApp(CASES);
  await openBig(page);
  await page.click(sw);
  await page.waitForFunction(() => !!document.querySelector('#big-timeline .tl-rowlbls'));
  // Avstand til venstre kant av scrollboksen (uavhengig av åpne-animasjonen)
  const gap = () => page.evaluate(() => document.querySelector('#big-timeline .tl-rowlbl').getBoundingClientRect().left - document.getElementById('big-tl-scroll').getBoundingClientRect().left);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.modal-tl-big')).transform === 'none' && getComputedStyle(document.getElementById('big-tl-backdrop')).opacity === '1');
  const before = await gap();
  await page.evaluate(() => { document.getElementById('big-tl-scroll').scrollLeft += 400; });
  await page.waitForFunction(() => document.getElementById('big-tl-scroll').scrollLeft > 0);
  const after = await page.evaluate(() => ({
    left: document.querySelector('#big-timeline .tl-rowlbl').getBoundingClientRect().left,
    wrap: document.getElementById('big-tl-scroll').getBoundingClientRect().left,
    sl: document.getElementById('big-tl-scroll').scrollLeft,
    bar: document.querySelector('#big-timeline .tl-bar').getBoundingClientRect().left
  }));
  assert.ok(after.sl >= 400 || after.sl > 0);
  const afterGap = await gap();
  assert.ok(Math.abs(afterGap - before) <= 1, 'kolonnen står stille: ' + before + ' → ' + afterGap);
  assert.ok(afterGap < 40, 'kolonnen står ved venstre kant av synsfeltet');
  await close();
});

e2e('valget huskes etter reload (pt_big_tl_layout) og Pakket fjerner nøkkelen', async () => {
  const { page, close } = await openApp(CASES);
  await openBig(page);
  await page.click(sw);
  await page.waitForFunction(() => localStorage.getItem('pt_big_tl_layout') === 'rows');
  await page.reload();
  await page.waitForFunction(() => !!document.querySelector('#home-timeline .tl-track'));
  await openBig(page);
  await page.waitForFunction(() => !!document.querySelector('#big-timeline .tl-rowlbls'));
  assert.equal(await page.locator(sw).getAttribute('aria-checked'), 'true');
  await page.click(sw);
  await page.waitForFunction(() => localStorage.getItem('pt_big_tl_layout') === null);
  await close();
});

e2e('hover viser saken i detaljpanelet, og forfalt-båndet ligger i sakens rad', async () => {
  const { page, close } = await openApp(CASES);
  await openBig(page);
  await page.click(sw);
  await page.waitForFunction(() => !!document.querySelector('#big-timeline .tl-rowlbls'));
  await page.hover('#big-timeline .tl-bar[data-id="a"]');
  await page.waitForFunction(() => document.querySelector('#big-tl-detail .bt-cn').textContent === '20261235');
  const band = await page.evaluate(() => {
    const b = document.querySelector('#big-timeline .tl-overdue-band[data-id="b"]');
    const bar = document.querySelector('#big-timeline .tl-bar[data-id="b"]');
    return b && bar ? { bt: b.getBoundingClientRect().top, rowTop: bar.getBoundingClientRect().top, rowBottom: bar.getBoundingClientRect().bottom } : null;
  });
  assert.ok(band, 'forfalt-bånd finnes');
  assert.ok(band.bt >= band.rowBottom - 1 && band.bt < band.rowTop + 36, 'båndet under bjelken, i samme rad');
  await page.mouse.move(5, 5);
  await page.waitForFunction(() => /i utsnittet/.test(document.querySelector('#big-tl-detail .bt-sum') ? document.querySelector('#big-tl-detail .bt-sum').textContent : ''));
  await close();
});

e2e('små tidslinjer på Hjem beholder pakkede rader', async () => {
  const { page, close } = await openApp(CASES);
  await openBig(page);
  await page.click(sw);
  await page.waitForFunction(() => !!document.querySelector('#big-timeline .tl-rowlbls'));
  assert.equal(await page.locator('#home-timeline .tl-rowlbls').count(), 0);
  await close();
});
