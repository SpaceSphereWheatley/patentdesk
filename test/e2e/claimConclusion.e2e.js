'use strict';
// Browser tests for «Konklusjon» under the claims table.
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
const TRI = (n, f) => '#sak-claims-tbody .sak-tri-btn[data-claim="' + n + '"][data-field="' + f + '"]';

const stubClipboard = (page) => page.evaluate(() => {
  window.__copied = null;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } });
});
const toastSays = (page, s) => page.waitForFunction((x) => document.body.innerText.includes(x), s);

e2e('Engelsk kopierer konklusjonen slik kravene står nå, og melder uferdige krav; teksten vises ikke', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await stubClipboard(page);
  assert.equal(await page.locator('[data-sak-section="claims"] #sak-conclusion button').count(), 2);
  await page.click('#btn-concl-en');
  await toastSays(page, 'Ikke ferdig vurdert: krav 3–12');
  assert.match(await page.evaluate(() => window.__copied), /^The subject matter of claim 2 is not novel, and the subject matter of claim 1 does not/);
  await page.focus(TRI(6, 'novelty'));
  await page.keyboard.press('8');
  await page.click('#btn-concl-en');
  await page.waitForFunction(() => /claims 6, 7, 8, 9, 10, 11 and 12 are not assessed/.test(window.__copied));
  assert.doesNotMatch(await page.locator('body').innerText(), /The subject matter/);
  await close();
});

e2e('Norsk kopierer den norske konklusjonen og melder uferdige krav', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await stubClipboard(page);
  assert.equal(await page.locator('#btn-concl-no').textContent(), 'Norsk');
  await page.click('#btn-concl-no');
  await toastSays(page, 'Norsk konklusjon kopiert. Ikke ferdig vurdert: krav 3–12');
  assert.match(await page.evaluate(() => window.__copied), /^Krav 2 mangler nyhet, og krav 1 mangler oppfinnelseshøyde\. \[Kravene 3, 4/);
  await close();
});

e2e('skjult uten krav, og når ingen krav er vurdert', async () => {
  for (const numClaims of [0, 3]) {
    const { page, close } = await h.openCase(browser, 1400, { numClaims });
    assert.equal(await page.locator('#sak-conclusion').count(), 1);
    assert.equal(await page.locator('#sak-conclusion').isHidden(), true, numClaims + ' krav');
    await close();
  }
});

e2e('vises uansett status', async () => {
  for (const status of ['ny', 'fristarkiv', 'viderebehandling', 'avsluttet']) {
    const { page, close } = await h.openCase(browser, 1400, { status });
    assert.equal(await page.locator('#sak-conclusion').isVisible(), true, status);
    await close();
  }
});

e2e('går ikke utenfor boksen på smal skjerm', async () => {
  const { page, close } = await h.openCase(browser, 420);
  const over = await page.evaluate(() => { const e = document.getElementById('sak-conclusion'); return e.scrollWidth - e.clientWidth; });
  assert.ok(over <= 0, 'overflow ' + over);
  await close();
});
