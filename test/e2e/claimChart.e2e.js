'use strict';
// Browser tests for the «Kravkart» tab: the newest search export (.xlsx) in the
// case folder gives a tab with suggested combinations and a table with one mark
// per feature. NOT part of `npm test`; run with: node --test test/e2e/claimChart.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { xlsx, CLAIMS, analysis, DOCS, bigSheets } = require('../xlsxFixture');

let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
const APP_FILE = process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html');

const EXPORT = 'IPRally_Test_case_2026-12-04_1307_GMT.xlsx';
const GOOD = Buffer.from(xlsx({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': analysis(DOCS) }));
let server = null, base = '';
const state = { listing: null, files: {}, chunked: false };

before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; return; }
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/PatentDesk.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(APP_FILE));
    } else if (url.pathname === '/docs/list') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(state.listing));
    } else if (url.pathname === '/docs' && state.files[url.searchParams.get('file')]) {
      const body = state.files[url.searchParams.get('file')];
      if (state.chunked) {
        // Uten Content-Length: størrelsen er ukjent til alt er sendt
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Transfer-Encoding': 'chunked' });
        for (let i = 0; i < body.length; i += 1 << 20) res.write(body.subarray(i, i + (1 << 20)));
        res.end();
      } else {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        res.end(body);
      }
    } else { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://localhost:' + server.address().port;
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });
function e2e(name, fn) { test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); }); }

const ID = 'kkA';
async function open(opts) {
  opts = Object.assign({ caseOver: {}, sakOver: {}, noSak: false, width: 1240 }, opts || {});
  const ctx = await browser.newContext({ viewport: { width: opts.width, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const c = Object.assign({
    id: ID, caseNumber: '20260412', status: 'ny', dueDate: '2026-12-18', title: 'Forankringssystem', notes: '', tags: '',
    createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
    type: 'sak', duration: null, caseBuffer: null
  }, opts.caseOver);
  const sak = Object.assign({ numClaims: 0, filingDate: '', priorityDate: '', checklist: [], classes: [], docs: [], claims: [], files: [] }, opts.sakOver);
  await page.addInitScript(([cc, s]) => {
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify([cc]));
    if (s) localStorage.setItem('pt_sak_' + cc.id, JSON.stringify(s));
    localStorage.setItem('pt_doc_root', 'C:\\Saker');
  }, [c, opts.noSak ? null : sak]);
  await page.goto(base + '/PatentDesk.html');
  await page.evaluate((id) => navigateTo('sak/' + id), ID);
  await page.waitForTimeout(300);
  return { page, errors, close: () => ctx.close() };
}
const tab = (p) => p.locator('#sak-tab-kk');

e2e('the tab appears only for an application with an export in its folder', async () => {
  state.files = { [EXPORT]: GOOD };
  state.listing = { exists: true, files: ['Claims.pdf'] };
  let s = await open();
  assert.equal(await tab(s.page).isVisible(), false);
  await s.close();
  state.listing = { exists: true, files: ['Claims.pdf', EXPORT] };
  s = await open();
  assert.equal(await tab(s.page).isVisible(), true);
  await s.close();
  s = await open({ caseOver: { type: 'oppdrag', duration: 2 } });
  assert.equal(await tab(s.page).isVisible(), false);
  await s.close();
});


const useSheets = (sheets) => { state.files = { [EXPORT]: Buffer.from(xlsx(sheets)) }; state.listing = { exists: true, files: [EXPORT] }; state.chunked = false; };
const useGood = () => { state.files = { [EXPORT]: GOOD }; state.listing = { exists: true, files: [EXPORT] }; state.chunked = false; };
const ready = async (page) => { await tab(page).click(); await page.waitForSelector('#kk-table .kk-cell'); };
const selBlock = (p) => p.locator('#kk-sel');
const chosen = (p) => p.locator('#kk-sel .kk-pn').allInnerTexts();
const box = (p, pn) => p.locator('#kk-table [aria-label="Velg ' + pn + '"]');

e2e('the tab shows one muted note, suggestions with nothing chosen, and never the tool name', async () => {
  useGood();
  const s = await open();
  await ready(s.page);
  const text = await s.page.locator('#sak-kk').innerText();
  assert.match(text, /Maskinforslag – ikke en vurdering/);
  assert.match(text, /Søkeeksport 04\.12\.2026 13:07 GMT · 6 dokumenter · 5 trekk/);
  assert.match(await s.page.locator('#kk-next-h').innerText(), /Beste kombinasjoner/);
  assert.match(await s.page.locator('.kk-x-banner').innerText(), /Mulig nyhetsskadelig – kontroller mot dokumentet:\s*B2$/);
  assert.match(await s.page.locator('#kk-sug-h').innerText(), /Størst dekning av krav 1/);
  // The note has no filled box
  const bg = await s.page.locator('.kk-note').evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.match(bg, /rgba\(0, 0, 0, 0\)|transparent/);
  // Nothing is chosen: no chosen block, no ticked boxes, no titles in the suggestions
  assert.equal(await selBlock(s.page).isHidden(), true);
  assert.equal(await s.page.locator('#sak-kk input:checked').count(), 0);
  assert.doesNotMatch(await s.page.locator('#kk-dd-list').innerText(), /turbine|ballast/i);
  assert.doesNotMatch(await s.page.locator('#kk-table thead').innerText(), /Rang/);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('three suggestions first, «Vis alle» shows the rest; a keyboard pick chooses both documents and keeps focus on the list', async () => {
  useGood();
  const s = await open();
  await ready(s.page);
  assert.equal(await s.page.locator('.kk-opt').count(), 3);
  await s.page.click('#kk-more');
  const opts = await s.page.locator('.kk-opt').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  assert.deepEqual(opts.map((o) => o.replace(/:.*/, '')), ['1. Velg B2 og F6', '2. Velg B2 og A1', '3. Velg A1 og C3', '4. Velg C3 og E5']);
  assert.equal(await s.page.locator('#kk-more').innerText(), 'Vis færre');
  await s.page.focus('#kk-dd-list');
  await s.page.keyboard.press('ArrowDown');
  await s.page.keyboard.press('ArrowDown');
  await s.page.keyboard.press('Enter');
  assert.equal(await s.page.evaluate(() => document.activeElement.id), 'kk-dd-list', 'focus stays on the list');
  assert.deepEqual(await chosen(s.page), ['A1', 'C3']);
  assert.equal(await box(s.page, 'A1').isChecked(), true);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('one click adds the next best document; boxes add and remove; rows never move; «Fjern alle» clears', async () => {
  useGood();
  const s = await open();
  await ready(s.page);
  const order = () => s.page.locator('#kk-table tbody .kk-pn').allInnerTexts();
  const before = await order();
  await box(s.page, 'C3').click();
  assert.deepEqual(await order(), before);
  assert.equal(await s.page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Velg C3', 'focus stays on the box');
  assert.match(await s.page.locator('#kk-next-h').innerText(), /Beste D2 for C3/);
  await s.page.click('.kk-opt >> nth=0');
  assert.deepEqual(await chosen(s.page), ['C3', 'A1']);
  assert.match(await s.page.locator('#kk-next-h').innerText(), /Beste neste dokument til de valgte/);
  await s.page.click('.kk-opt >> nth=0');
  assert.equal((await chosen(s.page)).length, 3, 'a third document, the others stay');
  assert.match(await selBlock(s.page).innerText(), /Valgte \(3\)[\s\S]*Sammen[\s\S]*3\/3 i krav 1/);
  await s.page.locator('#kk-sel [aria-label="Velg C3"]').click();
  assert.equal((await chosen(s.page)).includes('C3'), false);
  assert.equal(await box(s.page, 'C3').isChecked(), false);
  await s.page.click('[data-kk-clear]');
  assert.equal(await selBlock(s.page).isHidden(), true);
  assert.equal(await s.page.locator('#sak-kk input:checked').count(), 0);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('a circle opens the reasoning under its row; headers show the claim and feature text; Esc closes them', async () => {
  useGood();
  const s = await open();
  await ready(s.page);
  const cell = s.page.locator('#kk-table tbody tr').nth(0).locator('.kk-cell').nth(0);
  await cell.click();
  const why = s.page.locator('#kk-table tr.kk-why');
  assert.equal(await why.count(), 1);
  assert.match(await why.innerText(), /Til stede.*B2 · F1\.1/s);
  const prevIsRow = await why.evaluate((tr) => tr.previousElementSibling.classList.contains('kk-hl'));
  assert.equal(prevIsRow, true);
  const fit = await s.page.evaluate(() => {
    const box = document.querySelector('.kk-why-box').getBoundingClientRect(), wrap = document.getElementById('kk-wrap').getBoundingClientRect();
    return box.right <= wrap.right + 1;
  });
  assert.equal(fit, true);
  await s.page.keyboard.press('Escape');
  assert.equal(await why.count(), 0, 'Esc closes the reasoning row');
  assert.equal(await s.page.evaluate(() => document.activeElement.classList.contains('kk-cell')), true, 'focus returns to the circle');
  await s.page.click('#kk-table [data-kk-hc="0"]');
  assert.match(await s.page.locator('#kk-info').innerText(), /Krav 1 · selvstendig\s+An anchoring system/);
  await s.page.keyboard.press('Escape');
  assert.doesNotMatch(await s.page.locator('#kk-info').innerText(), /selvstendig/, 'Esc closes the text box');
  await s.page.click('#kk-table [data-kk-hf="F2.1"]');
  assert.match(await s.page.locator('#kk-info').innerText(), /F2\.1 · K2\s+Chain sections/);
  await s.close();
});

e2e('the choice survives a switch to Oversikt and back, within the same case', async () => {
  useGood();
  const s = await open();
  await ready(s.page);
  await s.page.click('.kk-opt >> nth=1');
  await s.page.click('#sak-tab-overview');
  await s.page.click('#sak-tab-kk');
  await s.page.waitForSelector('#kk-table .kk-cell');
  assert.deepEqual(await chosen(s.page), ['B2', 'A1']);
  await s.close();
});

e2e('a file that cannot be read gives a message instead of a broken tab', async () => {
  state.files = { [EXPORT]: Buffer.from('not a spreadsheet') };
  state.listing = { exists: true, files: [EXPORT] };
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('.kk-msg-err');
  assert.match(await s.page.locator('.kk-msg-err').innerText(), /ikke en gyldig \.xlsx/);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('a sheet without the feature columns says what is missing', async () => {
  useSheets({ 'Claims and Features': [['x', 'y']], 'Feature Chart - Full Analysis': analysis(DOCS) });
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('.kk-msg-err');
  assert.match(await s.page.locator('.kk-msg-err').innerText(), /Filen ser ikke ut som et trekkart.*kolonnen «Feature #»/);
  await s.close();
});

// Et trekkart med mange trekk: krav 1 med fire trekk, krav 2–22 med ett hver (F4.10-lange id-er).
function wideChart(nClaims) {
  const claims = [['Claim #', 'Claim Text', 'Feature #', 'Feature Description']];
  const ids = [];
  for (let k = 1; k <= nClaims; k++) {
    const n = k === 1 ? 4 : 1;
    for (let j = 1; j <= n; j++) {
      const id = 'F' + k + '.' + (k === 1 ? j : j + 9);
      ids.push(id);
      claims.push([j === 1 ? 'Claim ' + k : '', j === 1 ? (k === 1 ? 'A system.' : 'The system of claim 1.') : '', id, 'Feature ' + id]);
    }
  }
  const head = ['#', 'Publication Number', 'Title'].concat(ids, ['Relevance']);
  const rows = [head.map(() => ''), head];
  for (let d = 0; d < 8; d++) rows.push([String(d + 1), 'EP' + (1000000 + d) + 'A1', 'Document number ' + d + ' with a fairly long title text'].concat(ids.map((_, i) => ((i + d) % 3 ? '[Present] yes' : '[Absent] no')), ['Low']));
  return Buffer.from(xlsx({ 'Claims and Features': claims, 'Feature Chart - Full Analysis': rows }));
}

e2e('at 1000 px and 25 features Publikasjon keeps its room and the feature headings fit', async () => {
  state.files = { [EXPORT]: wideChart(22) };
  state.listing = { exists: true, files: [EXPORT] };
  state.chunked = false;
  const s = await open({ width: 1000 });
  await ready(s.page);
  const m = await s.page.evaluate(() => {
    const pub = document.querySelector('#kk-table tbody td.kk-s2').getBoundingClientRect();
    const pn = document.querySelector('#kk-table tbody .kk-pn').getBoundingClientRect();
    const wrap = document.getElementById('kk-wrap');
    const clipped = [].filter.call(document.querySelectorAll('#kk-table [data-kk-hf]'), (b) => b.scrollWidth > b.parentElement.clientWidth + 1).length;
    return { pubW: pub.width, pnVisible: pn.width > 0 && pn.right <= pub.right + 1, scrolls: wrap.scrollWidth > wrap.clientWidth, clipped, n: document.querySelectorAll('#kk-table [data-kk-hf]').length };
  });
  assert.equal(m.n, 25);
  assert.ok(m.pubW >= 280, 'Publikasjon is ' + m.pubW + ' px');
  assert.ok(m.pnVisible, 'the publication number shows');
  assert.ok(m.scrolls, 'the table scrolls sideways');
  assert.equal(m.clipped, 0, 'no feature heading is cut');
  await s.page.evaluate(() => { document.getElementById('kk-wrap').scrollLeft = 300; });
  const covered = await s.page.evaluate(() => {
    const pub = document.querySelector('#kk-table tbody td.kk-s2').getBoundingClientRect();
    const wrap = document.getElementById('kk-wrap').getBoundingClientRect();
    return (wrap.right - pub.right) / wrap.width;
  });
  assert.ok(covered > 0.3, 'at least 30 % of the width shows features (was ' + covered.toFixed(2) + ')');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('150 documents × 30 features: the two header rows and the left columns stay put while scrolling', async () => {
  useSheets(bigSheets(150, 30));
  const s = await open({ width: 1440 });
  await ready(s.page);
  const rows = await s.page.locator('#kk-table tbody tr').count();
  assert.ok(rows > 40, rows + ' rows');
  await s.page.evaluate(() => { const w = document.getElementById('kk-wrap'); w.scrollTop = 1200; w.scrollLeft = 500; });
  await s.page.waitForTimeout(100);
  const m = await s.page.evaluate(() => {
    const wrap = document.getElementById('kk-wrap').getBoundingClientRect();
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    const g = r('#kk-table thead tr.kk-hr1 th:last-child'), f = r('#kk-table thead tr.kk-hr2 th:last-child');
    const sc = r('#kk-table thead tr.kk-hr2 th.kk-s1'), pub = r('#kk-table thead tr.kk-hr2 th.kk-s2');
    const cellTop = document.querySelector('#kk-table tbody tr:not(.kk-why) .kk-cell').getBoundingClientRect().top;
    return { wrapTop: wrap.top, wrapLeft: wrap.left, gTop: g.top, fTop: f.top, scLeft: sc.left, pubLeft: pub.left, scrolled: document.getElementById('kk-wrap').scrollTop };
  });
  assert.ok(m.scrolled > 500, 'the table did scroll');
  assert.ok(Math.abs(m.gTop - m.wrapTop) <= 1, 'claim row is at the top of the area: ' + m.gTop + ' vs ' + m.wrapTop);
  assert.ok(Math.abs(m.fTop - (m.wrapTop + 26)) <= 2, 'feature row sits under it: ' + m.fTop);
  assert.ok(Math.abs(m.scLeft - m.wrapLeft) <= 2 && Math.abs(m.pubLeft - (m.wrapLeft + 56)) <= 2, 'the score and publication columns stay at the left');
  const t = await s.page.evaluate(() => { const e = document.querySelector('#kk-table tbody .kk-pub-t'); return { title: e.title, h: e.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(e).lineHeight) }; });
  assert.match(t.title, /^Document number \d+ with a rather long title/, 'the full title is in the tooltip');
  assert.ok(t.h <= t.lh * 2 + 2, 'the title clamps to two lines');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('hidden documents are counted with a way back, and a document with unreadable cells is never hidden', async () => {
  useGood();
  let s = await open();
  await ready(s.page);
  assert.match(await s.page.locator('#kk-count').innerText(), /^Skjuler 2 dokumenter uten treff i krav 1 · Vis alle · 2 av dem har treff i andre krav$/);
  assert.equal(await s.page.locator('#kk-table .kk-pn', { hasText: 'D4' }).count(), 0);
  await s.page.click('#kk-count [data-kk-hide="0"]');
  assert.match(await s.page.locator('#kk-count').innerText(), /^Viser alle 6 dokumenter · Skjul dokumenter uten treff i krav 1$/);
  assert.equal(await s.page.locator('#kk-table .kk-pn', { hasText: 'D4' }).count(), 1);
  assert.equal(await s.page.locator('#kk-table .kk-pn', { hasText: 'F6' }).count(), 1);
  await s.page.click('#kk-count [data-kk-hide="1"]');
  assert.equal(await s.page.locator('#kk-table .kk-pn', { hasText: 'D4' }).count(), 0);
  await s.close();
  // D4 has no hits in claim 1 but one unreadable cell there: it stays
  const rows = analysis(DOCS);
  rows[5][3] = 'weird';   // D4 F1.1
  useSheets({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': rows });
  s = await open();
  await ready(s.page);
  assert.equal(await s.page.locator('#kk-table .kk-pn', { hasText: 'D4' }).count(), 1, 'not hidden');
  assert.match(await s.page.locator('#kk-count').innerText(), /^Skjuler 1 dokument uten treff/, 'only F6 is hidden');
  await s.close();
});

e2e('when the filter hides every row, the table says so and offers «Vis alle»', async () => {
  const rows = analysis([['P1', 'one', '00010'], ['P2', 'two', '00001']]);
  useSheets({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': rows });
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('.kk-none');
  assert.match(await s.page.locator('.kk-none').innerText(), /Ingen dokumenter har treff i krav 1\. Vis alle dokumentene/);
  await s.page.click('.kk-none [data-kk-hide="0"]');
  assert.equal(await s.page.locator('#kk-table .kk-cell').count() > 0, true);
  await s.close();
});

e2e('cell shapes: filled, half-filled (utledet), ring, ring with ? (unknown); absent is quiet, not red', async () => {
  const rows = analysis(DOCS);
  rows[3][3] = '[Present] The lines inherently form a catenary.';   // B2 F1.1 utledet
  rows[3][7] = 'weird';                                              // B2 F3.1 unknown
  useSheets({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': rows });
  const s = await open();
  await ready(s.page);
  assert.match(await s.page.locator('.kk-note').innerText(), /1 celle uten kjent status/);
  const cls = async (a) => s.page.locator('#kk-table .kk-cell[aria-label="' + a + '"] .kk-dot').getAttribute('class');
  assert.match(await cls('B2, F1.2: finnes'), /kk-y/);
  assert.match(await cls('B2, F1.1: finnes (utledet)'), /kk-h/);
  assert.match(await cls('B2, F2.1: ikke funnet'), /kk-n/);
  assert.match(await cls('B2, F3.1: ukjent status'), /kk-u/);
  const colors = await s.page.evaluate(() => {
    const col = (v) => { const e = document.createElement('i'); e.style.color = v; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
    const ring = getComputedStyle(document.querySelector('#kk-table .kk-dot.kk-n')).borderTopColor;
    return { ring, muted: col('var(--muted-text)'), red: col('var(--text-on-no)'), legend: document.querySelectorAll('.kk-legend .kk-dot').length };
  });
  assert.equal(colors.ring, colors.muted, 'absent is the muted ring');
  assert.notEqual(colors.ring, colors.red, 'not red');
  assert.equal(colors.legend, 3, 'three legend entries; unknown has none');
  await s.page.locator('#kk-table .kk-cell[aria-label="B2, F3.1: ukjent status"]').click();
  assert.match(await s.page.locator('.kk-why').innerText(), /Ukjent status[\s\S]*kunne ikke leses/);
  const st = await s.page.evaluate(() => {
    const col = (v) => { const e = document.createElement('i'); e.style.color = v; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; };
    return { st: getComputedStyle(document.querySelector('.kk-why-st')).color, red: col('var(--text-on-no)') };
  });
  assert.notEqual(st.st, st.red, 'an unreadable status is not shown as a negative finding');
  assert.match(await s.page.locator('.kk-x-banner').innerText(), /Mulig nyhetsskadelig/);
  await s.close();
});

e2e('the banner counts «utledet» cells in the document with all the features', async () => {
  const rows = analysis(DOCS);
  rows[3][3] = '[Present] This inherently forms it.';   // B2 F1.1
  rows[3][4] = '[Present] It is implicitly there.';     // B2 F1.2
  useSheets({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': rows });
  const s = await open();
  await ready(s.page);
  assert.match(await s.page.locator('.kk-x-banner').innerText(), /B2\s*\(2 utledet\)/);
  await s.page.click('.kk-x-btn');
  assert.match(await s.page.locator('.kk-x-banner').innerText(), /valgt/);
  assert.deepEqual(await chosen(s.page), ['B2']);
  await s.close();
});

const TWO = [
  ['Claim #', 'Claim Text', 'Feature #', 'Feature Description'],
  ['Claim 1', 'An apparatus comprising a and b.', 'F1.1', 'a'], ['', '', 'F1.2', 'b'],
  ['Claim 2', 'The apparatus of claim 1, wherein c.', 'F2.1', 'c'],
  ['Claim 3', 'A method of using an apparatus, comprising d and e.', 'F3.1', 'd'], ['', '', 'F3.2', 'e']
];
const TWODOCS = [['#', 'Publication Number', 'Title', 'F1.1', 'F1.2', 'F2.1', 'F3.1', 'F3.2'],
  ['1.0', 'P1', 'one', '[Present] x', '[Present] x', '[Absent] x', '[Absent] x', '[Absent] x'],
  ['2.0', 'P2', 'two', '[Absent] x', '[Absent] x', '[Absent] x', '[Present] x', '[Present] x'],
  ['3.0', 'P3', 'three', '[Present] x', '[Absent] x', '[Present] x', '[Present] x', '[Absent] x']];

e2e('«Rangér på» appears only with several independent claims and re-ranks on the chosen claim', async () => {
  useGood();
  let s = await open();
  await ready(s.page);
  assert.equal(await s.page.locator('#kk-target').count(), 0);
  await s.close();
  useSheets({ 'Claims and Features': TWO, 'Feature Chart - Full Analysis': TWODOCS });
  s = await open();
  await ready(s.page);
  assert.deepEqual(await s.page.locator('#kk-target option').allInnerTexts(), ['K1', 'K3']);
  assert.match(await s.page.locator('#kk-sug-h').innerText(), /krav 1/);
  const first = async () => (await s.page.locator('#kk-table tbody tr').nth(0).locator('.kk-pn').innerText());
  assert.equal(await first(), 'P1');
  await s.page.selectOption('#kk-target', '2');
  assert.match(await s.page.locator('#kk-sug-h').innerText(), /Størst dekning av krav 3/);
  assert.match(await s.page.locator('#kk-table thead tr.kk-hr2 th.kk-s1').innerText(), /Krav 3/);
  assert.equal(await first(), 'P2', 'the document with most of claim 3 comes first');
  assert.equal(await s.page.locator('#kk-table tbody tr').nth(0).locator('.kk-sc').innerText(), '2/2');
  assert.match(await s.page.locator('.kk-x-banner').innerText(), /P2/);
  assert.equal(await s.page.evaluate(() => document.activeElement.id), 'kk-target');
  // The choice is kept when the claim changes, so the two claims can be compared
  await s.page.click('.kk-opt >> nth=0');
  const picked = await chosen(s.page);
  await s.page.selectOption('#kk-target', '0');
  assert.deepEqual(await chosen(s.page), picked);
  assert.match(await selBlock(s.page).innerText(), /i krav 1/);
  await s.page.selectOption('#kk-target', '2');
  assert.match(await selBlock(s.page).innerText(), /i krav 3/);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('the «Tilbake» button is there on the Dokumenter tab, also in focus mode, and leaves the case', async () => {
  useGood();
  const s = await open();
  await s.page.click('#sak-tab-docs');
  await s.page.waitForTimeout(200);
  const back = s.page.locator('#btn-sak-back');
  assert.equal(await back.isVisible(), true, 'visible on the Dokumenter tab');
  const focusBtn = s.page.locator('#dp-focus-toggle');
  assert.equal(await focusBtn.isVisible(), true);
  await focusBtn.click();
  await s.page.waitForTimeout(200);
  assert.equal(await s.page.evaluate(() => document.body.classList.contains('dp-focus-mode')), true, 'focus mode is on');
  const arrow = s.page.locator('#btn-sak-back-bar');
  assert.equal(await arrow.isVisible(), true, 'visible in focus mode');
  assert.equal(await arrow.getAttribute('aria-label'), 'Tilbake');
  const box = await arrow.boundingBox();
  assert.ok(box && box.width >= 28 && box.width < 80, 'a compact button: ' + (box && box.width));
  await arrow.click();
  await s.page.waitForTimeout(300);
  assert.notEqual(await s.page.evaluate(() => document.body.dataset.page), 'sak', 'left the case');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('text from the file is shown as text, never as HTML', async () => {
  const evil = '<img src=x onerror="window.__xss=1">';
  const claims = CLAIMS.map((r, i) => i === 1 ? [r[0], r[1] + evil, r[2], r[3] + evil] : r);
  const rows = analysis([['"><b id="pwn">A1</b>' + evil, 'Title ' + evil, '11111'], ['B2', 'Plain', '00011']]);
  rows[2][3] = '[Present] inherently ' + evil;
  useSheets({ 'Claims and Features': claims, 'Feature Chart - Full Analysis': rows });
  const s = await open();
  await ready(s.page);
  await s.page.locator('#kk-table [data-kk-chk]').first().click();
  await s.page.click('#kk-table [data-kk-hc="0"]');
  await s.page.click('#kk-table [data-kk-hf="F1.1"]');
  await s.page.locator('#kk-table tbody tr').nth(0).locator('.kk-cell').nth(0).click();
  await s.page.waitForTimeout(200);
  const r = await s.page.evaluate(() => ({ xss: window.__xss || 0, imgs: document.querySelectorAll('#sak-kk img').length, pwn: !!document.getElementById('pwn'),
    why: document.querySelector('.kk-why-text').innerHTML }));
  assert.equal(r.xss, 0);
  assert.equal(r.imgs, 0);
  assert.equal(r.pwn, false);
  assert.match(r.why, /<mark>inherently<\/mark> &lt;img/);
  assert.match(await s.page.locator('.kk-why-text').innerText(), /<img src=x/);
  await s.close();
});

e2e('a file too big and without a stated size is stopped with a message', async () => {
  const big = Buffer.alloc(21 * 1024 * 1024, 1);
  state.files = { [EXPORT]: big };
  state.listing = { exists: true, files: [EXPORT] };
  state.chunked = true;
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('.kk-msg-err');
  assert.match(await s.page.locator('.kk-msg-err').innerText(), /for stor/);
  assert.deepEqual(s.errors, []);
  state.chunked = false;
  await s.close();
});

e2e('«utledet» shows only on a positive, un-negated hit', async () => {
  const rows = analysis(DOCS);
  rows[2][3] = '[Absent] The document does not inherently disclose this; it is implicitly different.';   // A1 F1.1
  rows[2][4] = '[Present] It does not inherently show this.';                                           // A1 F1.2
  rows[2][5] = '[Present] This inherently forms it.';                                                    // A1 F1.3
  useSheets({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': rows });
  const s = await open();
  await ready(s.page);
  const a1 = (i) => s.page.locator('#kk-table .kk-cell[aria-label^="A1, F1.' + i + ':"]');
  await a1(1).click();
  assert.equal(await s.page.locator('.kk-why-text mark').count(), 0, 'absent: no highlight');
  assert.equal(await s.page.locator('.kk-why .kk-tag').count(), 0);
  await a1(2).click();
  assert.equal(await s.page.locator('.kk-why-text mark').count(), 0, 'negated: no highlight');
  assert.equal(await s.page.locator('.kk-why .kk-tag').count(), 0);
  assert.match(await a1(2).getAttribute('aria-label'), /: finnes$/);
  await a1(3).click();
  assert.equal(await s.page.locator('.kk-why .kk-tag').count(), 1);
  assert.match(await a1(3).getAttribute('aria-label'), /finnes \(utledet\)/);
  await s.close();
});

e2e('focus returns to the novelty button after it is used, and to the header after Esc in the text box', async () => {
  useGood();
  const s = await open();
  await ready(s.page);
  await s.page.locator('.kk-x-btn').focus();
  await s.page.keyboard.press('Enter');
  assert.equal(await s.page.evaluate(() => document.activeElement.classList.contains('kk-x-btn')), true, 'focus stays on the novelty button');
  await s.page.click('#kk-table [data-kk-hf="F1.2"]');
  await s.page.locator('.kk-close[data-kk-iclose]').focus();
  await s.page.keyboard.press('Escape');
  assert.equal(await s.page.evaluate(() => document.activeElement.dataset.kkHf), 'F1.2', 'focus goes to the heading that opened the box');
  await s.close();
});

e2e('the chosen target claim and the link colour survive: tab switch keeps «Rangér på», links use the primary colour', async () => {
  useSheets({ 'Claims and Features': TWO, 'Feature Chart - Full Analysis': TWODOCS });
  const s = await open();
  await ready(s.page);
  await s.page.selectOption('#kk-target', '2');
  await s.page.click('#sak-tab-overview');
  await s.page.click('#sak-tab-kk');
  await s.page.waitForSelector('#kk-table .kk-cell');
  assert.equal(await s.page.inputValue('#kk-target'), '2');
  assert.match(await s.page.locator('#kk-sug-h').innerText(), /krav 3/);
  const c = await s.page.evaluate(() => {
    const col = (v) => { const e = document.createElement('i'); e.style.color = v; document.body.appendChild(e); const x = getComputedStyle(e).color; e.remove(); return x; };
    return { link: getComputedStyle(document.querySelector('#kk-table a.kk-pn')).color, primary: col('var(--primary)') };
  });
  assert.equal(c.link, c.primary, 'Espacenet links use var(--primary), not the browser blue');
  await s.close();
});


// ── «+ Legg til» i motholdslisten ──
const PNDOCS = DOCS.map((d, i) => ['EP100002' + (i + 1) + 'A1', d[1], d[2]]);
const usePn = () => { state.files = { [EXPORT]: Buffer.from(xlsx({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': analysis(PNDOCS) })) }; state.listing = { exists: true, files: [EXPORT] }; state.chunked = false; };
const savedDocs = (p) => p.evaluate((id) => (JSON.parse(localStorage.getItem('pt_sak_' + id)) || {}).docs, ID);
const citCell = (p, ref) => p.locator('#kk-table tr', { has: p.locator('a.kk-pn', { hasText: ref }) }).locator('td.kk-cit');

e2e('a document is added to the cited list with one click, undo takes it back', async () => {
  usePn();
  const s = await open();
  await ready(s.page);
  const ref = 'EP1000022A1';
  assert.match(await s.page.locator('#kk-table thead').innerText(), /Mothold/);
  assert.deepEqual(await savedDocs(s.page), [], 'nothing is written before the click');
  const before = await s.page.locator('#kk-table .kk-cell').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));
  await citCell(s.page, ref).locator('[data-kk-cite]').click();
  const docs = await savedDocs(s.page);
  assert.equal(docs.length, 1);
  assert.equal(docs[0].id, 'D1');
  assert.equal(docs[0].ref, ref);
  assert.equal(docs[0].pubDate, ''); assert.equal(docs[0].d, false); assert.equal(docs[0].p, false);
  assert.match(await citCell(s.page, ref).innerText(), /^D1$/);
  assert.equal(await citCell(s.page, ref).locator('[data-kk-cite]').count(), 0, 'no button once it is in the list');
  assert.equal(await s.page.evaluate(() => document.activeElement && document.activeElement.dataset.kkCited), String(await s.page.locator('#kk-table tr', { has: s.page.locator('a.kk-pn', { hasText: ref }) }).locator('[data-kk-citcell]').getAttribute('data-kk-citcell')), 'focus moves to the «D1» mark');
  assert.deepEqual(await s.page.locator('#kk-table .kk-cell').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label'))), before, 'the feature cells are unchanged');
  assert.match(await s.page.locator('#undo-toast').innerText(), /D1 lagt til i motholdslisten/);
  await s.page.click('#btn-undo-action');
  assert.deepEqual(await savedDocs(s.page), [], 'Angre removes it again');
  assert.equal(await citCell(s.page, ref).locator('[data-kk-cite]').count(), 1, 'the button is back after Angre');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('a document already in the list shows its D number and cannot be added again', async () => {
  usePn();
  const have = { id: 'D1', ref: 'EP 1 000 022 B1', pubDate: '', effDate: '', p: false, e: false, d: false };
  const s = await open({ sakOver: { docs: [have] } });
  await ready(s.page);
  const cell = citCell(s.page, 'EP1000022A1');
  assert.match(await cell.innerText(), /^D1$/);
  assert.equal(await cell.locator('button').count(), 0);
  assert.equal(await citCell(s.page, 'EP1000021A1').locator('[data-kk-cite]').count(), 1, 'other documents still have the button');
  await citCell(s.page, 'EP1000021A1').locator('[data-kk-cite]').click();
  const docs = await savedDocs(s.page);
  assert.deepEqual(docs.map((d) => d.id + ':' + d.ref), ['D1:EP 1 000 022 B1', 'D2:EP1000021A1'], 'the second is appended with the next number');
  await s.close();
});

e2e('a number that is not a publication number gets a dash, not a button; the open reasoning stays open after adding', async () => {
  useGood();
  let s = await open();
  await ready(s.page);
  assert.equal(await s.page.locator('#kk-table [data-kk-cite]').count(), 0);
  assert.match(await citCell(s.page, 'B2').innerText(), /–/);
  await s.close();
  usePn();
  s = await open();
  await ready(s.page);
  await s.page.locator('#kk-table .kk-cell').first().click();
  assert.equal(await s.page.locator('.kk-why').count() > 0, true, 'the reasoning is open');
  await s.page.locator('#kk-table [data-kk-cite]').first().click();
  assert.equal(await s.page.locator('.kk-why').count() > 0, true, 'adding a document does not close it');
  await s.close();
});

e2e('the open reasoning row spans as many columns as a document row', async () => {
  usePn();
  const s = await open();
  await ready(s.page);
  await s.page.locator('#kk-table .kk-cell').first().click();
  const n = await s.page.evaluate(() => {
    const cols = (tr) => Array.from(tr.children).reduce((a, td) => a + (td.colSpan || 1), 0);
    const why = document.querySelector('#kk-table tr.kk-why');
    return { why: cols(why), row: cols(document.querySelector('#kk-table tbody tr:not(.kk-why)')) };
  });
  assert.equal(n.why, n.row);
  await s.close();
});

e2e('a stale button adds nothing: no save notice and an earlier Angre survives', async () => {
  usePn();
  const s = await open();
  await ready(s.page);
  // The document appears in the list from another place while the table is open
  await s.page.evaluate((id) => {
    const k = 'pt_sak_' + id, d = JSON.parse(localStorage.getItem(k));
    d.docs = [{ id: 'D1', ref: 'EP1000022A1', pubDate: '', effDate: '', p: false, e: false, d: false },
              { id: 'D2', ref: 'EP9999999A1', pubDate: '', effDate: '', p: false, e: false, d: false }];
    localStorage.setItem(k, JSON.stringify(d));
  }, ID);
  // An earlier action with an Angre waiting: removing D2
  await s.page.evaluate((id) => dispatch('DOC_REMOVE', { id, idx: 1 }), ID);
  assert.equal((await savedDocs(s.page)).length, 1);
  await s.page.evaluate(() => { window.__saved = 0; const f = window.noteSaved; window.noteSaved = function() { window.__saved++; return f.apply(this, arguments); }; });
  await citCell(s.page, 'EP1000022A1').locator('[data-kk-cite]').click();
  assert.equal((await savedDocs(s.page)).length, 1, 'still one document');
  assert.equal(await s.page.evaluate(() => window.__saved), 0, 'no save side effects');
  assert.equal(await s.page.evaluate(() => document.activeElement && document.activeElement.dataset.kkCited != null), true, 'focus lands on the «D1» mark');
  await s.page.click('#btn-undo-action');
  assert.deepEqual((await savedDocs(s.page)).map((d) => d.id), ['D1', 'D2'], 'the earlier Angre still works');
  assert.match(await citCell(s.page, 'EP1000022A1').innerText(), /^D1$/, 'the cell now shows the real state');
  await s.close();
});

e2e('a case without saved case details gets its list created, and Angre empties it again', async () => {
  usePn();
  const s = await open({ noSak: true });
  await ready(s.page);
  await citCell(s.page, 'EP1000021A1').locator('[data-kk-cite]').click();
  assert.deepEqual((await savedDocs(s.page)).map((d) => d.ref), ['EP1000021A1']);
  await s.page.click('#btn-undo-action');
  assert.deepEqual(await savedDocs(s.page), []);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('the frame closes the table on the right: a narrow table is not left open, a wide one still scrolls', async () => {
  usePn();
  let s = await open();
  await ready(s.page);
  const m = await s.page.evaluate(() => {
    const w = document.getElementById('kk-wrap'), t = document.getElementById('kk-table');
    return { wrap: w.getBoundingClientRect().width, table: t.getBoundingClientRect().width, overflow: w.scrollWidth > w.clientWidth };
  });
  assert.ok(m.wrap - m.table <= 20, 'the frame ends at the table (frame ' + m.wrap + ', table ' + m.table + ')');
  assert.equal(m.overflow, false, 'no needless horizontal scroll');
  await s.close();
  useSheets(bigSheets(40, 25));
  s = await open();
  await ready(s.page);
  const b = await s.page.evaluate(() => {
    const w = document.getElementById('kk-wrap'), t = document.getElementById('kk-table');
    const now = w.getBoundingClientRect().width;
    w.style.maxWidth = '';
    const free = w.getBoundingClientRect().width;
    return { wrap: now, free, table: t.getBoundingClientRect().width, overflow: w.scrollWidth > w.clientWidth };
  });
  assert.ok(b.table > b.wrap && b.overflow, 'a wide table scrolls inside the frame');
  assert.ok(Math.abs(b.wrap - b.free) <= 1, 'and the frame is as wide as it can be (' + b.wrap + ' vs ' + b.free + ')');
  await s.close();
});

e2e('mothold numbers follow the document everywhere; adding and Angre update them at once', async () => {
  usePn();
  const have = (id, ref, extra) => Object.assign({ id, ref, pubDate: '', effDate: '', p: false, e: false, d: false }, extra);
  // D4 (ballast) has nothing in claim 1, so it would be hidden if it were not a mothold
  const s = await open({ sakOver: { docs: [have('D1', 'EP1000022A1'), have('D2', 'EP1000024A1', { withdrawn: true })] } });
  await ready(s.page);
  const banner = s.page.locator('.kk-x-banner'), list = s.page.locator('#kk-dd-list');
  assert.equal(await banner.locator('.kk-mot').innerText(), 'D1');
  assert.ok(await list.locator('.kk-mot', { hasText: 'D1' }).count() > 0, 'in the suggestions');
  assert.match(await citCell(s.page, 'EP1000024A1').innerText(), /^D2 utgått$/);
  await box(s.page, 'EP1000021A1').click();
  const sel = selBlock(s.page);
  assert.equal(await sel.locator('.kk-mot').count(), 0);
  await citCell(s.page, 'EP1000021A1').locator('[data-kk-cite]').click();
  assert.equal(await sel.locator('.kk-mot').innerText(), 'D3', 'the chosen document is updated');
  await s.page.click('#btn-undo-action');
  assert.equal(await sel.locator('.kk-mot').count(), 0, 'and again after Angre');
  assert.doesNotMatch(await s.page.locator('#sak-kk').innerText(), /\bD3\b/);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('a cited list with only NPL gives no mothold marks and hides documents as before', async () => {
  usePn();
  const npl = { id: 'D1', ref: 'Smith, J. (2019), Mooring handbook', npl: true, pubDate: '', effDate: '', p: false, e: false, d: false };
  let s = await open({ sakOver: { docs: [npl] } });
  await ready(s.page);
  assert.equal(await s.page.locator('.kk-mot').count(), 0);
  const withNpl = await s.page.locator('#kk-table tbody tr').count();
  await s.close();
  s = await open();
  await ready(s.page);
  assert.equal(await s.page.locator('#kk-table tbody tr').count(), withNpl);
  await s.close();
});

e2e('with only one document in the export, ticking it works', async () => {
  useSheets({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': analysis([DOCS[0]]) });
  const s = await open();
  await ready(s.page);
  await s.page.locator('#kk-table [data-kk-chk]').click();
  assert.equal(await s.page.locator('#kk-table tr.kk-is-sel').count(), 1);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('the feature marks sit close to the number, and the claim labels line up with them', async () => {
  usePn();
  const s = await open();
  await ready(s.page);
  await s.page.locator('#kk-table [data-kk-chk]').first().click();
  const m = await s.page.evaluate(() => {
    const x = (sel) => document.querySelector(sel).getBoundingClientRect();
    return { gap: x('#kk-dd-list .kk-row').left - x('#kk-dd-list .kk-pn').right,
      list: x('#kk-labels .kk-klab').left - x('#kk-dd-list .kk-mini').left,
      sel: x('#kk-sel .kk-klab').left - x('#kk-sel .kk-mini').left,
      sum: x('.kk-line-sum').height };
  });
  assert.ok(m.gap <= 30, 'gap ' + m.gap);
  assert.ok(Math.abs(m.list) <= 1, 'list labels off by ' + m.list);
  assert.ok(Math.abs(m.sel) <= 1, 'chosen labels off by ' + m.sel);
  assert.ok(m.sum <= 30, '«Sammen» stays on one line: ' + m.sum);
  await s.close();
});

e2e('«Velg motholdene» ticks the mothold in the case with one click, and keeps what was chosen', async () => {
  usePn();
  const have = (id, ref, extra) => Object.assign({ id, ref, pubDate: '', effDate: '', p: false, e: false, d: false }, extra);
  let s = await open({ sakOver: { docs: [have('D1', 'EP1000022A1'), have('D2', 'EP1000021B1'), have('D3', 'EP1000024A1', { withdrawn: true }), have('D4', 'US9999999B2')] } });
  await ready(s.page);
  const btn = s.page.locator('#kk-case-sel');
  assert.equal(await btn.innerText(), 'Velg motholdene (D1, D2)');
  assert.match(await s.page.locator('#kk-case-w').innerText(), /D4 er ikke i eksporten/);
  const above = await s.page.evaluate(() => document.getElementById('kk-case-sel').getBoundingClientRect().bottom <= document.querySelector('.kk-card').getBoundingClientRect().top);
  assert.equal(above, true, 'the button is above the cards');
  await box(s.page, 'EP1000023A1').click();
  await btn.focus();
  await s.page.keyboard.press('Enter');
  assert.deepEqual((await chosen(s.page)).slice(0, 3), ['EP1000023A1', 'EP1000022A1', 'EP1000021A1']);
  assert.equal((await chosen(s.page)).includes('EP1000024A1'), false, 'a withdrawn mothold is left out');
  assert.equal(await btn.isDisabled(), true, 'nothing more to choose');
  assert.equal(await s.page.evaluate(() => document.getElementById('sak-kk').contains(document.activeElement)), true, 'focus stays in the tab');
  await s.page.click('[data-kk-clear]');
  assert.equal(await btn.isDisabled(), false);
  assert.deepEqual(s.errors, []);
  await s.close();
  // No mothold: no button. «+ Legg til» brings it, Angre removes it
  s = await open();
  await ready(s.page);
  assert.equal(await s.page.locator('#kk-case-sel').count(), 0);
  await citCell(s.page, 'EP1000021A1').locator('[data-kk-cite]').click();
  assert.equal(await s.page.locator('#kk-case-sel').innerText(), 'Velg motholdet (D1)');
  await s.page.click('#btn-undo-action');
  assert.equal(await s.page.locator('#kk-case-sel').count(), 0);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('«Velg motholdene» is grey when no mothold is in the export, and works for an export with one document', async () => {
  const have = (id, ref, extra) => Object.assign({ id, ref, pubDate: '', effDate: '', p: false, e: false, d: false }, extra);
  usePn();
  let s = await open({ sakOver: { docs: [have('D1', 'US9999999B2'), have('D2', 'WO2020999999A1'), have('D3', 'Hansen', { npl: true, title: 'Artikkel' })] } });
  await ready(s.page);
  assert.equal(await s.page.locator('#kk-case-sel').isDisabled(), true);
  assert.match(await s.page.locator('#kk-case-w').innerText(), /D1 og D2 er ikke i eksporten · D3 er NPL/);
  assert.deepEqual(s.errors, []);
  await s.close();
  // Only NPL: the text, but no button that can never be used
  s = await open({ sakOver: { docs: [have('D1', 'Hansen', { npl: true, title: 'Artikkel' }), have('D2', 'Olsen', { npl: true, title: 'Bok' })] } });
  await ready(s.page);
  assert.equal(await s.page.locator('#kk-case-w').innerText(), 'D1 og D2 er NPL');
  assert.equal(await s.page.locator('#kk-case-sel').count(), 0);
  assert.deepEqual(s.errors, []);
  await s.close();
  useSheets({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': analysis([['EP1000021A1', 'Hit', '11100']]) });
  s = await open({ sakOver: { docs: [have('D1', 'EP1000021A1'), have('D2', 'US9999999B2')] } });
  await ready(s.page);
  assert.match(await s.page.locator('#kk-case-w').innerText(), /D2 er ikke i eksporten/);
  await s.page.click('#kk-case-sel');
  assert.equal(await box(s.page, 'EP1000021A1').isChecked(), true);
  assert.equal(await s.page.locator('#kk-case-sel').isDisabled(), true);
  assert.equal(await s.page.evaluate(() => document.getElementById('sak-kk').contains(document.activeElement)), true, 'focus stays in the tab');
  await box(s.page, 'EP1000021A1').click();
  assert.equal(await s.page.locator('#kk-case-sel').isDisabled(), false);
  assert.deepEqual(s.errors, []);
  await s.close();
});
