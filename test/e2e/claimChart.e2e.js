'use strict';
// Browser tests for the «Kravkart» tab: the newest search export (.xlsx) in the
// case folder gives a tab with the suggested D1 + D2 and a table with one mark
// per feature. NOT part of `npm test`; run with: node --test test/e2e/claimChart.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { xlsx, CLAIMS, analysis, DOCS } = require('../xlsxFixture');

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
  opts = Object.assign({ caseOver: {}, width: 1240 }, opts || {});
  const ctx = await browser.newContext({ viewport: { width: opts.width, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const c = Object.assign({
    id: ID, caseNumber: '20260412', status: 'ny', dueDate: '2026-12-18', title: 'Forankringssystem', notes: '', tags: '',
    createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
    type: 'sak', duration: null, caseBuffer: null
  }, opts.caseOver);
  const sak = { numClaims: 0, filingDate: '', priorityDate: '', checklist: [], classes: [], docs: [], claims: [], files: [] };
  await page.addInitScript(([cc, s]) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify([cc]));
    localStorage.setItem('pt_sak_' + cc.id, JSON.stringify(s));
    localStorage.setItem('pt_doc_root', 'C:\\Saker');
  }, [c, sak]);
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

e2e('the tab shows the novelty banner, the best pairs and the summary; the tool name is never shown', async () => {
  state.files = { [EXPORT]: GOOD };
  state.listing = { exists: true, files: [EXPORT] };
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('#kk-dd-btn');
  const text = await s.page.locator('#sak-kk').innerText();
  assert.match(text, /Maskinforslag – ikke en vurdering/);
  assert.match(text, /Søkeeksport 04\.12\.2026 13:07 GMT · 6 dokumenter · 5 trekk/);
  assert.doesNotMatch(text, /IPRally/i);
  assert.match(await s.page.locator('.kk-x-banner').innerText(), /Mulig nyhetshinder for krav 1:\s*B2/);
  await s.page.click('#kk-dd-btn');
  const opts = await s.page.locator('.kk-opt').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  assert.deepEqual(opts.map((o) => o.replace(/:.*/, '')), ['1. B2 og F6', '2. B2 og A1', '3. A1 og C3', '4. C3 og E5']);
  await s.page.keyboard.press('ArrowDown');
  await s.page.keyboard.press('ArrowDown');
  await s.page.keyboard.press('Enter');
  assert.match(await s.page.locator('#kk-summary').innerText(), /Mangler i D1 \(krav 1\): F1\.1 → i D2 ✓/);
  assert.equal(await s.page.locator('#kk-dd-pop').isHidden(), true);
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('a circle opens the reasoning under its row; headers show the claim and feature text', async () => {
  state.files = { [EXPORT]: GOOD };
  state.listing = { exists: true, files: [EXPORT] };
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('#kk-table .kk-cell');
  const cell = s.page.locator('#kk-table tbody tr').nth(0).locator('.kk-cell').nth(0);
  await cell.click();
  const why = s.page.locator('#kk-table tr.kk-why');
  assert.equal(await why.count(), 1);
  assert.match(await why.innerText(), /Til stede.*B2 · F1\.1/s);
  // The reasoning row sits directly under the clicked row and fits the visible table width
  const prevIsRow = await why.evaluate((tr) => tr.previousElementSibling.classList.contains('kk-hl'));
  assert.equal(prevIsRow, true);
  const fit = await s.page.evaluate(() => {
    const box = document.querySelector('.kk-why-box').getBoundingClientRect(), wrap = document.getElementById('kk-wrap').getBoundingClientRect();
    return box.right <= wrap.right + 1;
  });
  assert.equal(fit, true);
  await cell.click();
  assert.equal(await why.count(), 0);
  await s.page.click('#kk-table [data-kk-hc="0"]');
  assert.match(await s.page.locator('#kk-info').innerText(), /Krav 1 · selvstendig\s+An anchoring system/);
  await s.page.click('#kk-table [data-kk-hf="F2.1"]');
  assert.match(await s.page.locator('#kk-info').innerText(), /F2\.1 · K2\s+Chain sections/);
  await s.close();
});

e2e('picking D1 by hand ranks D2 for that D1, and D2 can never be D1', async () => {
  state.files = { [EXPORT]: GOOD };
  state.listing = { exists: true, files: [EXPORT] };
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('#kk-d1');
  const c3 = await s.page.locator('#kk-d1 option', { hasText: 'C3' }).getAttribute('value');
  await s.page.selectOption('#kk-d1', c3);
  assert.equal(await s.page.locator('#kk-dd-lbl').innerText(), 'BESTE D2 FOR VALGT D1');
  const d2opts = await s.page.locator('#kk-d2 option').allInnerTexts();
  assert.ok(!d2opts.some((t) => t.startsWith('C3 ')));
  assert.match(await s.page.locator('#kk-dd-btn').innerText(), /C3[\s\S]*A1/);
  await s.page.click('#kk-dd-btn');
  await s.page.click('[data-kk-back]');
  assert.equal(await s.page.locator('#kk-dd-lbl').innerText(), 'BESTE KOMBINASJON');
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

e2e('ved 1000 px og 25 trekk har Publikasjon fortsatt plass, og trekk-overskriftene får plass', async () => {
  state.files = { [EXPORT]: wideChart(22) };
  state.listing = { exists: true, files: [EXPORT] };
  state.chunked = false;
  const s = await open({ width: 1000 });
  await tab(s.page).click();
  await s.page.waitForSelector('#kk-table .kk-cell');
  const m = await s.page.evaluate(() => {
    const pub = document.querySelector('#kk-table tbody td.kk-s2').getBoundingClientRect();
    const pn = document.querySelector('#kk-table tbody .kk-pn').getBoundingClientRect();
    const wrap = document.getElementById('kk-wrap');
    const clipped = [].filter.call(document.querySelectorAll('#kk-table [data-kk-hf]'), (b) => b.scrollWidth > b.parentElement.clientWidth + 1).length;
    return { pubW: pub.width, pnVisible: pn.width > 0 && pn.right <= pub.right + 1, scrolls: wrap.scrollWidth > wrap.clientWidth, clipped, n: document.querySelectorAll('#kk-table [data-kk-hf]').length };
  });
  assert.equal(m.n, 25);
  assert.ok(m.pubW >= 200, 'Publikasjon er ' + m.pubW + ' px');
  assert.ok(m.pnVisible, 'publikasjonsnummeret vises');
  assert.ok(m.scrolls, 'tabellen ruller sidelengs');
  assert.equal(m.clipped, 0, 'ingen trekk-overskrift er kuttet');
  // Den faste kolonnen dekker ikke trekk-kolonnene når du ruller
  await s.page.evaluate(() => { document.getElementById('kk-wrap').scrollLeft = 300; });
  const covered = await s.page.evaluate(() => {
    const pub = document.querySelector('#kk-table tbody td.kk-s2').getBoundingClientRect();
    const wrap = document.getElementById('kk-wrap').getBoundingClientRect();
    return (wrap.right - pub.right) / wrap.width;
  });
  assert.ok(covered > 0.4, 'minst 40 % av bredden viser trekk');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('tekst fra filen vises som tekst, aldri som HTML', async () => {
  const evil = '<img src=x onerror="window.__xss=1">';
  const claims = CLAIMS.map((r, i) => i === 1 ? [r[0], r[1] + evil, r[2], r[3] + evil] : r);
  const rows = analysis([['"><b id="pwn">A1</b>' + evil, 'Title ' + evil, '11111'], ['B2', 'Plain', '00011']]);
  rows[2][3] = '[Present] inherently ' + evil;
  state.files = { [EXPORT]: Buffer.from(xlsx({ 'Claims and Features': claims, 'Feature Chart - Full Analysis': rows })) };
  state.listing = { exists: true, files: [EXPORT] };
  state.chunked = false;
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('#kk-table .kk-cell');
  await s.page.click('#kk-dd-btn');
  await s.page.keyboard.press('Escape');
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

e2e('en for stor fil uten oppgitt størrelse stoppes med en melding', async () => {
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

e2e('«utledet»-uthevingen vises ikke på «Ikke funnet» eller nektet tekst', async () => {
  const rows = analysis(DOCS);
  rows[2][3] = '[Absent] The document does not inherently disclose this; it is implicitly different.';
  rows[2][4] = '[Present] It does not inherently show this.';
  state.files = { [EXPORT]: Buffer.from(xlsx({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': rows })) };
  state.listing = { exists: true, files: [EXPORT] };
  state.chunked = false;
  const s = await open();
  await tab(s.page).click();
  await s.page.waitForSelector('#kk-table .kk-cell');
  await s.page.evaluate(() => { document.querySelector('#kk-hide') && (document.querySelector('#kk-hide').checked = false); });
  const a1 = (i) => s.page.locator('#kk-table .kk-cell[aria-label^="A1, F1.' + i + ':"]');
  await a1(1).click();
  assert.equal(await s.page.locator('.kk-why-text mark').count(), 0, 'Ikke funnet: ingen utheving');
  await a1(2).click();
  assert.equal(await s.page.locator('.kk-why-text mark').count(), 0, 'nektet: ingen utheving');
  assert.equal(await s.page.locator('.kk-why .kk-tag').count(), 0);
  await s.close();
});
