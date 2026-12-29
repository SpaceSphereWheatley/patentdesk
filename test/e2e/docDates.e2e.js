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
