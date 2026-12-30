'use strict';
// Browser tests for flytting av mothold: håndtak, Alt + ↑/↓, dra og slipp,
// angre, og at det er låst etter første brev.
// NOT part of `npm test`. Run with:  node --test test/e2e/docMove.e2e.js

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

const LIST = '#sak-docs-mothold';
const refs = (page) => page.evaluate((id) => JSON.parse(localStorage.getItem('pt_sak_' + id)).docs.map((d) => d.id + ':' + d.ref), h.CASE_ID);
const claimDocs = (page) => page.evaluate((id) => JSON.parse(localStorage.getItem('pt_sak_' + id)).claims
  .slice(0, 2).map((c) => [c.noveltyDoc, c.inventiveDocs]), h.CASE_ID);

e2e('Alt + ↓, dra og angre flytter motholdet og kravkoblingene', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  assert.equal(await page.locator(LIST + ' .mh-grip').count(), 2);
  const before = await claimDocs(page);
  const catsBefore = await page.locator(LIST + ' .mh-row[data-idx="0"] .mh-cats').textContent();

  await page.focus(LIST + ' .mh-grip[data-idx="0"]');
  await page.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await refs(page), ['D1:EP 1234567 A1', 'D2:WO 2020/123456 A1']);
  const swap = (x) => (x === 'D1' ? 'D2' : x === 'D2' ? 'D1' : x);
  assert.deepEqual(await claimDocs(page), before.map(([n, inv]) => [swap(n), inv.map(swap)]));
  assert.equal(await page.evaluate(() => document.activeElement.dataset.idx), '1', 'fokus følger motholdet');
  // Kategoriene følger dokumentet
  assert.equal(await page.locator(LIST + ' .mh-row[data-idx="1"] .mh-cats').textContent(), catsBefore.replace(/^D1/, 'D2'));
  assert.match(await page.locator('#undo-toast').textContent(), /D1 er nå D2/);

  // Dra tilbake til toppen
  // Playwright ruller siden selv når målet beveger seg: vent til radene har glidd ferdig
  await page.waitForFunction((sel) => !Array.from(document.querySelectorAll(sel)).some((r) => r.getAnimations().length), LIST + ' .mh-row');
  await page.dragAndDrop(LIST + ' .mh-grip[data-idx="1"]', LIST + ' .mh-row[data-idx="0"]', { targetPosition: { x: 40, y: 2 } });
  assert.deepEqual(await refs(page), ['D1:WO 2020/123456 A1', 'D2:EP 1234567 A1']);
  assert.deepEqual(await claimDocs(page), before);

  // Angre siste flytting: rekkefølgen og kravkoblingene fra før draget
  await page.evaluate(() => dispatch('CASE_UNDO', {}));
  assert.deepEqual(await refs(page), ['D1:EP 1234567 A1', 'D2:WO 2020/123456 A1']);
  assert.deepEqual(await claimDocs(page), before.map(([n, inv]) => [swap(n), inv.map(swap)]));
  await close();
});

e2e('Alt + ↑ på første og Alt + ↓ på siste gjør ingenting', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(LIST + ' .mh-grip[data-idx="0"]');
  await page.keyboard.press('Alt+ArrowUp');
  await page.focus(LIST + ' .mh-grip[data-idx="1"]');
  await page.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await refs(page), ['D1:WO 2020/123456 A1', 'D2:EP 1234567 A1']);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.idx), '1', 'fokus blir stående');
  assert.equal(await page.locator('#undo-toast').count(), 0, 'ingen angre-toast');
  await close();
});

e2e('ett mothold: ingen håndtak', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.evaluate((id) => {
    const sak = JSON.parse(localStorage.getItem('pt_sak_' + id));
    sak.docs = sak.docs.slice(0, 1);
    sak.claims.forEach((c) => { c.noveltyDoc = c.noveltyDoc === 'D1' ? 'D1' : null; c.inventiveDocs = (c.inventiveDocs || []).filter((x) => x === 'D1'); });
    localStorage.setItem('pt_sak_' + id, JSON.stringify(sak));
    navigateTo('sak/' + id);
  }, h.CASE_ID);
  await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 1, LIST + ' .mh-row');
  assert.equal(await page.locator(LIST + ' .mh-grip').count(), 0);
  await close();
});

e2e('skrivebeskyttet fane: ingen flytting', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.evaluate(() => { window._realRO = window.isReadOnlyTab; window.isReadOnlyTab = () => true; });
  await page.focus(LIST + ' .mh-grip[data-idx="0"]');
  await page.keyboard.press('Alt+ArrowDown');
  await page.evaluate((id) => dispatch('DOC_MOVE', { id: id, from: 1, to: 0 }), h.CASE_ID);
  await page.dragAndDrop(LIST + ' .mh-grip[data-idx="1"]', LIST + ' .mh-row[data-idx="0"]', { targetPosition: { x: 40, y: 2 } });
  assert.deepEqual(await refs(page), ['D1:WO 2020/123456 A1', 'D2:EP 1234567 A1']);
  await page.evaluate(() => { window.isReadOnlyTab = window._realRO; });
  await close();
});

e2e('motholdet du redigerer, blir i redigering etter flyttingen', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  // Begge radene er tomme og dermed i redigering; lukk D2 med «Ferdig»
  await page.evaluate(() => mhToggleEdit(1, true));
  assert.equal(await page.locator(LIST + ' .mh-row[data-idx="1"] .mh-details input').count(), 0, 'D2 lukket');
  // Markøren står i et felt på D1 mens D2 dras øverst (fokus blir i feltet,
  // som i nettlesere der et klikk på en knapp ikke flytter fokus)
  await page.focus(LIST + ' .mh-row[data-idx="0"] .mh-details input');
  await page.evaluate((id) => dispatch('DOC_MOVE', { id: id, from: 1, to: 0 }), h.CASE_ID);
  assert.deepEqual(await refs(page), ['D1:EP 1234567 A1', 'D2:WO 2020/123456 A1']);
  assert.ok(await page.locator(LIST + ' .mh-row[data-idx="1"] .mh-details input').count() > 0, 'WO (nå D2) fortsatt i redigering');
  assert.equal(await page.locator(LIST + ' .mh-row[data-idx="0"] .mh-details input').count(), 0, 'EP (nå D1) fortsatt lukket');
  await close();
});

e2e('ingen håndtak i Rapport eller etter første brev', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.click('.sak-seg-btn[data-mh-view="report"]');
  assert.equal(await page.locator(LIST + ' .mh-grip').count(), 0);
  await page.click('.sak-seg-btn[data-mh-view="full"]');
  await page.evaluate((id) => {
    const cs = loadCases();
    const c = cs.find((x) => x.id === id);
    c.status = 'fristarkiv';
    c.history.push({ type: 'status', from: 'ny', to: 'fristarkiv', date: '2026-11-01T08:00:00.000Z' });
    localStorage.setItem('pt_cases', JSON.stringify(cs));
    cases = loadCases(); navigateTo('sak/' + id);
  }, h.CASE_ID);
  await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 2, LIST + ' .mh-row');
  assert.equal(await page.locator(LIST + ' .mh-grip').count(), 0);
  // Logikken avviser også
  await page.evaluate((id) => dispatch('DOC_MOVE', { id: id, from: 1, to: 0 }), h.CASE_ID);
  assert.deepEqual(await refs(page), ['D1:WO 2020/123456 A1', 'D2:EP 1234567 A1']);
  await close();
});
