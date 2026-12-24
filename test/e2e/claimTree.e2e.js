'use strict';
// Browser tests for the status dots in the claims tree («kravtreet»).
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js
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
const NODE = (n) => '#sak-claims-tree [data-kt-num="' + n + '"]';
const TRI = (n, f) => '#sak-claims-tbody .sak-tri-btn[data-claim="' + n + '"][data-field="' + f + '"]';

// Krav 6 er selvstendig og 7 avhenger av 6.
e2e('i.v. gir gul ring og stiplet strek, og formelle feil gir et merke på grå prikk', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(TRI(6, 'novelty'));
  await page.keyboard.press('4');
  assert.equal(await page.locator(NODE(6) + ' .kt-dot-null').count(), 1);
  assert.ok((await page.locator(NODE(6) + ' .kt-formal-mark').boundingBox()).width > 0);
  await page.keyboard.press('8');
  for (const n of [6, 7]) {
    assert.equal(await page.locator(NODE(n) + ' .kt-dot-skip').count(), 1);
    assert.equal(await page.locator(NODE(n) + ' .kt-formal-mark').count(), 0);
  }
  assert.equal(await page.locator('.kt-group-skip').evaluate((el) => getComputedStyle(el).borderLeftStyle), 'dashed');
  const title = await page.locator(NODE(6)).getAttribute('title');
  assert.match(title, /^Krav 6: ikke vurdert pga\. formelle feil \(klarhet\)$/);
  assert.equal(await page.locator(NODE(6) + ' [role="img"]').getAttribute('aria-label'), title);
  await close();
});

e2e('et valgt selvstendig krav markeres som et valgt uselvstendig krav', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  const bg = (n) => page.locator(NODE(n)).evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.mouse.move(0, 0);
  const plain = await bg(6);
  await page.focus(TRI(5, 'novelty'));
  await page.keyboard.press('ArrowDown');
  const root = await bg(6);
  await page.keyboard.press('ArrowDown');
  assert.notEqual(root, plain);
  assert.equal(await bg(7), root);
  assert.equal(await bg(6), plain);
  await close();
});

// Regression: bare tabellen flyttet markeringen når fokus kom med Tab eller klikk.
e2e('markeringen i treet følger kravet du går til med fokus eller klikk', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  const marked = () => page.locator('#sak-claims-tree .kt-active').evaluateAll((els) => els.map((el) => el.dataset.ktNum));
  await page.focus(TRI(5, 'novelty'));
  assert.deepEqual(await marked(), ['5']);
  await page.focus(TRI(6, 'novelty'));
  assert.deepEqual(await marked(), ['6']);
  await page.click(TRI(7, 'formal'));
  assert.deepEqual(await marked(), ['7']);
  await page.keyboard.press('Escape');
  assert.deepEqual(await marked(), []);
  await close();
});
