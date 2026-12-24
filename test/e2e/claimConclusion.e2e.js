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

e2e('teksten følger kravtabellen, varsler om uferdige krav og kopieres', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.evaluate(() => {
    window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } });
  });
  const text = page.locator('#sak-concl-text');
  assert.match(await text.textContent(), /^The subject matter of claim 2 is not novel, and the subject matter of claim 1 does not/);
  assert.match(await page.locator('#sak-concl-warn').textContent(), /krav 3–12$/);
  assert.equal(await page.locator('[data-sak-section="claims"] #sak-conclusion #sak-concl-text').count(), 1);
  await page.focus(TRI(6, 'novelty'));
  await page.keyboard.press('8');
  assert.match(await text.textContent(), /claims 6, 7, 8, 9, 10, 11 and 12 are not assessed/);
  await page.click('#btn-concl-copy');
  await page.waitForFunction(() => window.__copied !== null);
  assert.equal(await page.evaluate(() => window.__copied), await text.textContent());
  await close();
});

e2e('Norsk er synlig, men uferdig: ingen tekst å kopiere; Engelsk gir teksten tilbake', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.click('[data-concl-lang="no"]');
  assert.equal(await page.locator('[data-concl-lang="no"]').getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#sak-concl-text').textContent(), /ikke klar ennå/);
  assert.equal(await page.locator('#btn-concl-copy').isDisabled(), true);
  assert.equal(await page.locator('#sak-concl-warn').isHidden(), true);
  await page.click('[data-concl-lang="en"]');
  assert.match(await page.locator('#sak-concl-text').textContent(), /^The subject matter/);
  assert.equal(await page.locator('#btn-concl-copy').isDisabled(), false);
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
