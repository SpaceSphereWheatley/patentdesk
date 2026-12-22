'use strict';
// Browser tests for the case header: click a value to copy it, the pencil opens
// «Rediger sak» with that field focused. NOT part of `npm test`; run with:
// node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');
const { CASE_ID } = h;

let chromium = null;
let browser = null;
let skipReason = null;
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

// Opens the case with a filing date and a stubbed clipboard that records writes.
async function open(opts) {
  const s = await h.openCase(browser, 1440, Object.assign({ numClaims: 3 }, opts || {}));
  await s.page.evaluate((id) => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
    const d = loadSakData(id); d.filingDate = '2026-01-05'; saveSakData(id, d);
    renderSak(id);
    window.scrollTo(0, 0);
  }, CASE_ID);
  return s;
}
const copied = (p) => p.evaluate(() => window.__copied.slice());
const toast = (p) => p.locator('.save-toast').last().textContent();

e2e('AC1: clicking the case number copies it exactly and shows a toast', async () => {
  const s = await open(); const p = s.page;
  await p.click('#sak-page-title');
  assert.deepEqual(await copied(p), ['20261235']);
  assert.match(await toast(p), /Kopiert: 20261235/);
  await s.close();
});

e2e('AC2/AC3/AC4: title, filing date (without its label) and deadline copy as shown', async () => {
  const s = await open(); const p = s.page;
  await p.click('#sak-meta-line [data-sak-copy="title"]');
  await p.locator('#sak-tl li', { hasText: 'Innlevert' }).locator('time').click();
  const shownDue = (await p.locator('#sak-frist-date').textContent()).trim();
  await p.click('#sak-frist-date');
  const got = await copied(p);
  assert.equal(got[0], 'Testsak for kravnotater');
  assert.equal(got[1], await p.evaluate(() => toDisplay('2026-01-05')));
  assert.ok(!/Innlevert/.test(got[1]));
  assert.equal(got[2], shownDue);
  assert.equal(got[2], await p.evaluate(() => toDisplay('2026-12-15')));
  await s.close();
});

e2e('AC4: with a buffer the deadline copies the real deadline, not the planned date', async () => {
  const s = await open(); const p = s.page;
  await p.evaluate((id) => { dispatch('CASE_FIELD_UPDATE', { id: id, patch: { caseBuffer: 3 } }); renderSak(id); }, CASE_ID);
  const shown = (await p.locator('#sak-frist-date').textContent()).trim();
  const real = await p.evaluate(() => toDisplay('2026-12-15'));
  assert.notEqual(shown, real, 'shown date is the planned one');
  await p.click('#sak-frist-date');
  assert.deepEqual(await copied(p), [real]);
  assert.match(await toast(p), new RegExp('Kopiert: ' + real.replace(/\./g, '\\.')));
  await s.close();
});

e2e('priority date copies only the date, not its label', async () => {
  const s = await open(); const p = s.page;
  await p.evaluate((id) => { const d = loadSakData(id); d.priorityDate = '2025-06-30'; saveSakData(id, d); renderSak(id); }, CASE_ID);
  await p.locator('#sak-tl li', { hasText: 'Prioritet' }).locator('time').click();
  const got = await copied(p);
  assert.deepEqual(got, [await p.evaluate(() => toDisplay('2025-06-30'))]);
  assert.ok(!/Prioritet/.test(got[0]));
  await s.close();
});

e2e('AC5: buffer and missing values have no copy target', async () => {
  const s = await open(); const p = s.page;
  const keys = await p.$$eval('#sak-meta-line [data-sak-copy]', (els) => els.map((e) => e.dataset.sakCopy));
  assert.deepEqual(keys, ['title']);
  await s.close();
});

e2e('AC6: the pencil opens «Rediger sak» with the field focused (Ny)', async () => {
  const s = await open(); const p = s.page;
  for (const [sel, id] of [['#sak-frist [data-sak-edit="due"]', 'f-due-date'],
    ['#sak-meta-line [data-sak-edit="title"]', 'f-title'],
    ['#sak-tl [data-sak-edit="filing"]', 'f-filing-date'],
    ['.sak-title-row [data-sak-edit="caseNumber"]', 'f-case-number']]) {
    await p.hover(sel); await p.click(sel);
    await p.waitForFunction((want) => document.activeElement && document.activeElement.id === want, id);
    await p.evaluate(() => closeModal());
  }
  assert.deepEqual(await copied(p), [], 'pencil does not copy');
  await s.close();
});

e2e('AC6: an Oppdrag pencil focuses the Oppdrag fields', async () => {
  const s = await open({ type: 'oppdrag' }); const p = s.page;
  await p.hover('#sak-frist [data-sak-edit="due"]');
  await p.click('#sak-frist [data-sak-edit="due"]');
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'f-due-date-op');
  await p.evaluate(() => closeModal());
  await p.hover('#sak-meta-line [data-sak-edit="duration"]');
  await p.click('#sak-meta-line [data-sak-edit="duration"]');
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'f-duration');
  await s.close();
});

e2e('AC7: pencil is hidden until hover; Enter copies', async () => {
  const s = await open(); const p = s.page;
  const pen = '.sak-title-row [data-sak-edit="caseNumber"]';
  assert.equal(await p.$eval(pen, (e) => getComputedStyle(e).opacity), '0');
  await p.hover('#sak-page-title');
  await p.waitForFunction((sel) => getComputedStyle(document.querySelector(sel)).opacity === '1', pen);
  await p.focus('#sak-frist-date');
  await p.keyboard.press('Enter');
  assert.equal((await copied(p)).length, 1);
  await s.close();
});

e2e('AC8: read-only tab hides pencils but still copies', async () => {
  const s = await open(); const p = s.page;
  await p.evaluate(() => document.documentElement.classList.add('pd-readonly'));
  assert.equal(await p.$eval('[data-sak-edit="due"]', (e) => getComputedStyle(e).display), 'none');
  await p.click('#sak-page-title');
  assert.deepEqual(await copied(p), ['20261235']);
  await s.close();
});

e2e('AC9: selecting part of a value does not copy the whole value', async () => {
  const s = await open(); const p = s.page;
  const box = await p.locator('#sak-meta-line [data-sak-copy="title"]').boundingBox();
  await p.mouse.move(box.x + 4, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 5 });
  await p.mouse.up();
  assert.deepEqual(await copied(p), []);
  await s.close();
});

e2e('meta line: one separator per field, none inside a field', async () => {
  const s = await open(); const p = s.page;
  const inner = await p.$$eval('#sak-meta-line .sak-hf span, #sak-meta-line .sak-hf button',
    (els) => els.map((e) => getComputedStyle(e, '::before').content));
  inner.forEach((c) => assert.ok(c === 'none' || c === 'normal', 'inner ::before ' + c));
  await s.close();
});
