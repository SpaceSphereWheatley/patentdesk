'use strict';
// Browser tests for P/E fra datoene og varselet om for sent publisert.
// NOT part of `npm test`. Run with:  node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');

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

const ROW = (i) => '#sak-docs-mothold .mh-row[data-idx="' + i + '"]';
const sak = (page) => page.evaluate((id) => JSON.parse(localStorage.getItem('pt_sak_' + id)), h.CASE_ID);

async function open() {
  const s = await h.openCase(browser, 1400);
  await s.page.evaluate((id) => {
    dispatch('CASE_EDIT', Object.assign({}, cases[0], { id, caseBuffer: null, filingDate: '2025-03-10', priorityDate: '2024-03-12' }));
  }, h.CASE_ID);
  return s;
}
async function typeDate(page, i, field, value) {
  if (await page.locator(ROW(i) + ' [data-field="' + field + '"]').count() === 0) await page.click(ROW(i) + ' [data-mh-edit]');
  await page.fill(ROW(i) + ' [data-field="' + field + '"]', value);
  await page.press(ROW(i) + ' [data-field="' + field + '"]', 'Tab');
}

e2e('P settes fra datoen, og kan slås av igjen', async () => {
  const { page, close } = await open();
  await typeDate(page, 0, 'pubDate', '2024.06.01');
  assert.equal((await sak(page)).docs[0].p, true);
  assert.equal(await page.getAttribute(ROW(0) + ' [data-flag="p"]', 'aria-pressed'), 'true');
  await page.click(ROW(0) + ' [data-flag="p"]');
  assert.equal((await sak(page)).docs[0].p, false);
  await typeDate(page, 0, 'pubDate', '2024.06.02');
  assert.equal((await sak(page)).docs[0].p, false, 'valget står når konklusjonen er den samme');
  await close();
});

e2e('for sent publisert: varselet vises og forsvinner', async () => {
  const { page, close } = await open();
  await typeRef(page, 1, 'US 1234567 B2');
  await typeDate(page, 1, 'pubDate', '2025.09.11');
  const late = page.locator(ROW(1) + ' .mh-late');
  assert.match(await late.textContent(), /2025\.09\.11/);
  assert.equal(await late.isVisible(), true);
  await typeDate(page, 1, 'pubDate', '2023.01.01');
  assert.equal(await late.isVisible(), false);
  await close();
});

e2e('E for NO-dokument tar det ut av oppfinnelseshøyden, og kan angres', async () => {
  const { page, close } = await open();
  await page.evaluate((id) => {
    dispatch('DOC_FIELD_CHANGE', { id, idx: 0, field: 'ref', value: 'NO 345678 B1' });
    rerenderMhDocs();
  }, h.CASE_ID);
  await typeDate(page, 0, 'effDate', '2023.01.01');
  await typeDate(page, 0, 'pubDate', '2025.06.01');
  let d = await sak(page);
  assert.equal(d.docs[0].e, true);
  assert.deepEqual(d.claims[0].inventiveDocs, ['D2']);
  await page.click('#btn-undo-action');
  d = await sak(page);
  assert.equal(d.docs[0].e, false);
  assert.equal(d.docs[0].pubDate, '2025-06-01', 'datoen blir stående');
  assert.deepEqual(d.claims[0].inventiveDocs, ['D1', 'D2']);
  await close();
});

e2e('endret prioritetsdato setter P, men ikke etter første brev', async () => {
  const { page, close } = await open();
  await typeDate(page, 0, 'pubDate', '2023.06.01');
  assert.equal((await sak(page)).docs[0].p, false);
  const edit = (prio) => page.evaluate(([id, prio]) => {
    dispatch('CASE_EDIT', Object.assign({}, cases[0], { id, caseBuffer: null, filingDate: '2025-03-10', priorityDate: prio }));
  }, [h.CASE_ID, prio]);
  await edit('2023-01-01');
  assert.equal((await sak(page)).docs[0].p, true);
  await page.evaluate(() => { cases[0].history.push({ type: 'status', from: 'ny', to: 'fristarkiv', date: '2026-10-02T08:00:00.000Z' }); });
  await edit('2024-03-12');
  assert.equal((await sak(page)).docs[0].p, true, 'ikke slått av etter brevet');
  await close();
});

// ── Nummeret endres, og OPS ─────────────────────────

async function typeRef(page, i, value) {
  await page.fill(ROW(i) + ' .mh-ref-inp', value);
  await page.press(ROW(i) + ' .mh-ref-inp', 'Tab');
}

e2e('nytt land på nummeret: E fjernes og varselet vises; NO setter E', async () => {
  const { page, close } = await open();
  await typeDate(page, 0, 'effDate', '2023.01.01');
  await typeDate(page, 0, 'pubDate', '2025.06.01');
  await typeRef(page, 0, 'NO 345678 B1');
  assert.equal((await sak(page)).docs[0].e, true);
  await typeRef(page, 0, 'US 1234567 B2');
  assert.equal((await sak(page)).docs[0].e, false);
  assert.equal(await page.locator(ROW(0) + ' [data-flag="e"].mh-flag-suggest').count(), 0);
  assert.equal(await page.locator(ROW(0) + ' .mh-late').isVisible(), true);
  await close();
});

e2e('«Rediger sak» forkaster et gammelt angresteg for motholdene', async () => {
  const { page, close } = await open();
  await typeDate(page, 0, 'effDate', '2023.01.01');
  await typeDate(page, 0, 'pubDate', '2025.06.01');
  await typeRef(page, 0, 'NO 345678 B1');
  assert.equal(await page.locator('#btn-undo-action').count(), 1);
  await page.evaluate((id) => {
    dispatch('CASE_EDIT', Object.assign({}, cases[0], { id, caseBuffer: null, filingDate: '2025-03-10', priorityDate: '2022-01-01' }));
  }, h.CASE_ID);
  assert.equal(await page.evaluate(() => undoSnapshot), null);
  await close();
});

// OPS er stubbet: publiseringsdatoen kommer fra svaret
async function stubOps(page, pubDate) {
  const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.context().route('https://ops.epo.org/**', (route) => {
    if (route.request().url().includes('/auth/accesstoken')) return route.fulfill(json({ access_token: 't', expires_in: '1200' }));
    return route.fulfill(json({ 'ops:world-patent-data': { 'exchange-documents': { 'exchange-document': { '@kind': 'A1',
      'bibliographic-data': { 'publication-reference': { 'document-id': [{ '@document-id-type': 'epodoc', date: { $: pubDate() } }] } } } } } }));
  });
  await page.evaluate(() => { localStorage.setItem(OPS_KEY_KEY, 'k'); localStorage.setItem(OPS_SECRET_KEY, 's'); });
}
const waitDoc = (page, field, value) => page.waitForFunction(([id, f, v]) =>
  JSON.parse(localStorage.getItem('pt_sak_' + id)).docs[0][f] === v, [h.CASE_ID, field, value], { timeout: 5000 });

e2e('OPS: dato fra oppslaget setter P, og «Erstatt» tar flaggene fra det nye dokumentet', async () => {
  const { page, close } = await open();
  let pub = '20240601';
  await stubOps(page, () => pub);
  await typeRef(page, 0, 'US 9123456 B2');
  await waitDoc(page, 'p', true);
  pub = '20200101';
  await typeRef(page, 0, 'US 8000000 B2');
  await page.click('#btn-mh-replace-ok');
  await waitDoc(page, 'pubDate', '2020-01-01');
  await waitDoc(page, 'p', false);
  await close();
});

e2e('«Erstatt» som feiler: E følger likevel det nye nummeret', async () => {
  const { page, close } = await open();
  await typeDate(page, 0, 'effDate', '2023.01.01');
  await typeDate(page, 0, 'pubDate', '2025.06.01');
  await typeRef(page, 0, 'NO 345678 B1');
  assert.equal((await sak(page)).docs[0].e, true);
  await page.context().route('https://ops.epo.org/**', (route) => route.request().url().includes('/auth/accesstoken')
    ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 't', expires_in: '1200' }) })
    : route.fulfill({ status: 404, body: '' }));
  await page.evaluate(() => { localStorage.setItem(OPS_KEY_KEY, 'k'); localStorage.setItem(OPS_SECRET_KEY, 's'); });
  await typeRef(page, 0, 'US 9123456 B2');
  await page.click('#btn-mh-replace-ok');
  await waitDoc(page, 'e', false);
  assert.equal(await page.locator(ROW(0) + ' .mh-late').isVisible(), true);
  await close();
});

e2e('«Erstatt» til et NO-nummer: de gamle datoene tar ikke motholdet ut av oppfinnelseshøyden', async () => {
  const { page, close } = await open();
  await typeRef(page, 0, 'US 9123456 B2');
  await typeDate(page, 0, 'effDate', '2023.01.01');
  await typeDate(page, 0, 'pubDate', '2025.06.01');
  const before = (await sak(page)).claims[0].inventiveDocs;
  assert.ok(before.includes('D1'));
  await stubOps(page, () => '20200101');
  await typeRef(page, 0, 'NO 345678 B1');
  await page.click('#btn-mh-replace-ok');
  await waitDoc(page, 'pubDate', '2020-01-01');
  const d = await sak(page);
  assert.equal(d.docs[0].e, false);
  assert.deepEqual(d.claims[0].inventiveDocs, before);
  await close();
});
