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
const state = { listing: null, files: {} };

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
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      res.end(state.files[url.searchParams.get('file')]);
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
