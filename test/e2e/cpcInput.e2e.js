'use strict';
// Browser test for the CPC field: search without the slash, what Enter saves,
// and the message under the field. NOT part of `npm test`; run:
//   node --test --test-reporter=dot test/e2e/cpcInput.e2e.js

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

const DB = {
  'A44B1/126': { t: 'Buttons A', l: 1 }, 'A44B11/26': { t: 'Buttons B', l: 1 },
  'B63B35/14': { t: 'Boats', l: 1 }, 'B63B35/145': { t: 'Boats sub', l: 2 }, 'H04L9/32': { t: 'Crypto', l: 1 },
};

async function typeEnter(p, text) {
  await p.fill('#sak-class-assumed-input', text);
  await p.press('#sak-class-assumed-input', 'Enter');
}
const saved = (p, id) => p.evaluate((i) => (loadSakData(i).classes || []).map((c) => c.code), id);
const msg = (p) => p.textContent('#cpc-input-msg');

e2e('slashless search, Enter resolution and the unknown-code warning', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate((db) => _cpcLoaded(db), DB);

  // Search without the slash: exact match first.
  await p.fill('#sak-class-assumed-input', 'b63b3514');
  await p.dispatchEvent('#sak-class-assumed-input', 'input');
  const sug = await p.$$eval('#cpc-suggestions .cpc-suggestion', (els) => els.map((e) => e.dataset.code));
  assert.deepEqual(sug, ['B63B35/14', 'B63B35/145']);

  // Enter without picking saves the database code.
  await typeEnter(p, 'b63b3514');
  assert.deepEqual(await saved(p, CASE_ID), ['B63B35/14']);
  await typeEnter(p, 'h04l 9/32');
  assert.deepEqual(await saved(p, CASE_ID), ['B63B35/14', 'H04L9/32']);
  assert.equal(await msg(p), '');

  // A code already on the case is not added twice, however it is typed.
  await typeEnter(p, 'B63B 35/14');
  assert.deepEqual(await saved(p, CASE_ID), ['B63B35/14', 'H04L9/32']);

  // Ambiguous: nothing saved, message names both, a second Enter still saves nothing.
  await typeEnter(p, 'a44b1126');
  assert.match(await msg(p), /A44B1\/126 eller A44B11\/26/);
  await p.press('#sak-class-assumed-input', 'Enter');
  assert.deepEqual(await saved(p, CASE_ID), ['B63B35/14', 'H04L9/32']);
  assert.equal(await p.inputValue('#sak-class-assumed-input'), 'a44b1126');
  assert.ok(await p.isVisible('#cpc-input-msg'));

  // Unknown: warned first, saved on the second Enter, message cleared.
  await typeEnter(p, 'h04l 99/99');
  assert.match(await msg(p), /Fant ikke H04L99\/99/);
  assert.deepEqual(await saved(p, CASE_ID), ['B63B35/14', 'H04L9/32']);
  await p.press('#sak-class-assumed-input', 'Enter');
  assert.deepEqual(await saved(p, CASE_ID), ['B63B35/14', 'H04L9/32', 'H04L99/99']);
  assert.equal(await msg(p), '');
  assert.equal(await p.isVisible('#cpc-input-msg'), false);

  // Editing the text resets the warning: a new unknown code needs two Enters again.
  await typeEnter(p, 'x99');
  await p.fill('#sak-class-assumed-input', 'x98');
  await p.dispatchEvent('#sak-class-assumed-input', 'input');
  assert.equal(await msg(p), '');
  await p.press('#sak-class-assumed-input', 'Enter');
  assert.match(await msg(p), /Fant ikke X98/);
  assert.equal((await saved(p, CASE_ID)).length, 3);
  await s.close();
});

e2e('opening another case clears the CPC field, its message and the pending second Enter', async () => {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate((db) => _cpcLoaded(db), DB);

  await typeEnter(p, 'xyz12');
  assert.match(await msg(p), /Fant ikke XYZ12/);

  // Re-rendering the same case keeps what is typed.
  await p.evaluate((id) => renderSak(id), CASE_ID);
  assert.equal(await p.inputValue('#sak-class-assumed-input'), 'xyz12');
  assert.match(await msg(p), /Fant ikke XYZ12/);

  // A second case, then open it.
  await p.evaluate((id) => {
    const b = Object.assign({}, cases.find((c) => c.id === id), { id: 'e2ecpcb', caseNumber: '20261236' });
    cases.push(b);
    pdSetItem('pt_sak_e2ecpcb', JSON.stringify(Object.assign({}, loadSakData(id), { classes: [] })));
    navigateTo('sak/e2ecpcb');
  }, CASE_ID);
  await p.waitForFunction(() => activeSakId === 'e2ecpcb');
  assert.equal(await p.inputValue('#sak-class-assumed-input'), '');
  assert.equal(await msg(p), '');

  // The first Enter on case B warns again; nothing is saved.
  await typeEnter(p, 'xyz12');
  assert.match(await msg(p), /Fant ikke XYZ12/);
  assert.deepEqual(await saved(p, 'e2ecpcb'), []);
  await s.close();
});
