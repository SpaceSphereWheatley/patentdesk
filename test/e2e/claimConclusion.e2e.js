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

e2e('Engelsk kopierer konklusjonen slik kravene står nå, og melder uferdige krav; teksten vises bare i varselet', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await stubClipboard(page);
  assert.equal(await page.locator('[data-sak-section="claims"] #sak-conclusion button').count(), 2);
  await page.click('#btn-concl-en');
  await toastSays(page, 'Ikke ferdig vurdert: krav 3–12');
  assert.match(await page.evaluate(() => window.__copied), /^The subject matter of claim 2 is not novel, and the subject matter of claim 1 does not/);
  await page.focus(TRI(6, 'novelty'));
  await page.keyboard.press('8');
  await page.click('#btn-concl-en');
  await page.waitForFunction(() => /claims 6-12 are not assessed/.test(window.__copied));
  assert.doesNotMatch(await page.locator('[data-sak-section="claims"]').innerText(), /The subject matter/);
  await close();
});

e2e('Norsk kopierer den norske konklusjonen og melder uferdige krav', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await stubClipboard(page);
  assert.equal(await page.locator('#btn-concl-no').textContent(), 'Norsk');
  await page.click('#btn-concl-no');
  await toastSays(page, 'Norsk konklusjon kopiert. Ikke ferdig vurdert: krav 3–12');
  assert.match(await page.evaluate(() => window.__copied), /^Krav 2 mangler nyhet, og krav 1 mangler oppfinnelseshøyde\. \[Kravene 3-12:/);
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

const POP = '.copied-toast:not(.toast-leaving)';
e2e('varselet viser nøyaktig teksten som ble kopiert, ett om gangen, og ligger i skjermen', async () => {
  for (const width of [1400, 420]) {
    const { page, close } = await h.openCase(browser, width);
    await stubClipboard(page);
    await page.click('#btn-concl-en');
    await page.waitForSelector(POP);
    await page.click('#btn-concl-no');
    await page.waitForFunction((s) => /^Krav 2 mangler/.test((document.querySelector(s + ' .copied-toast-text') || {}).textContent), POP);
    assert.equal(await page.locator(POP).count(), 1);
    assert.equal(await page.locator(POP + ' .copied-toast-text').textContent(), await page.evaluate(() => window.__copied));
    const b = await page.locator(POP).boundingBox();
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= 900, JSON.stringify(b));
    // Et vanlig varsel etterpå legger seg over, ikke oppå
    await page.evaluate(() => window.showToast('Annet varsel'));
    const over = await page.evaluate((s) => {
      const pop = document.querySelector(s), t = [...document.querySelectorAll('.save-toast')].pop();
      return parseFloat(getComputedStyle(t).height) > 0 && t.style.bottom !== pop.style.bottom &&
        parseFloat(t.style.bottom.slice(5)) >= parseFloat(pop.style.bottom.slice(5)) + pop.offsetHeight;
    }, POP);
    assert.ok(over, 'overlapper');
    await close();
  }
});

e2e('varselet lukkes av seg selv, venter mens musen er på det, og lukkes med × og Esc', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await stubClipboard(page);
  await page.clock.install();
  await page.click('#btn-concl-no');
  await page.waitForSelector(POP);
  await page.clock.runFor(9000);
  assert.equal(await page.locator(POP).count(), 1);
  await page.hover(POP + ' .copied-toast-text');
  await page.clock.runFor(20000);
  assert.equal(await page.locator(POP).count(), 1, 'pauset');
  await page.mouse.move(5, 5);
  await page.clock.runFor(2000);
  assert.equal(await page.locator(POP).count(), 0, 'lukket av tiden');
  await page.click('#btn-concl-no');
  await page.waitForSelector(POP);
  await page.focus(POP + ' .copied-toast-text');
  await page.clock.runFor(20000);
  assert.equal(await page.locator(POP).count(), 1, 'pauset av fokus');
  await page.focus('#btn-concl-no');
  await page.clock.runFor(11000);
  assert.equal(await page.locator(POP).count(), 0, 'lukket etter fokus');
  for (const how of ['click', 'Escape']) {
    await page.click('#btn-concl-no');
    await page.waitForSelector(POP);
    if (how === 'click') await page.click(POP + ' .toast-close');
    else { await page.focus(POP + ' .toast-close'); await page.keyboard.press('Escape'); }
    assert.equal(await page.locator(POP).count(), 0, how);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-concl-no', 'fokus tilbake: ' + how);
    await page.clock.runFor(500);
  }
  await close();
});

e2e('varselet lukkes når du forlater saken, og vises ikke når kopieringen feiler', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await stubClipboard(page);
  await page.click('#btn-concl-no');
  await page.waitForSelector(POP);
  await page.evaluate(() => window.navigateTo('hjem'));
  assert.equal(await page.locator(POP).count(), 0, 'navigering');
  await page.goBack();
  await page.waitForSelector('#btn-concl-no');
  await page.click('#btn-concl-no');
  await page.waitForSelector(POP);
  await page.goForward();
  await page.waitForFunction((s) => !document.querySelector(s), POP, { timeout: 3000 });
  await page.goBack();
  await page.waitForSelector('#btn-concl-no');
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('x')); document.execCommand = () => false; });
  await page.click('#btn-concl-no');
  await toastSays(page, 'Kunne ikke kopiere');
  assert.equal(await page.locator(POP).count(), 0, 'feil');
  await close();
});

e2e('et nytt klikk viser kravene slik de står nå', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await stubClipboard(page);
  await page.click('#btn-concl-no');
  await page.waitForSelector(POP);
  assert.match(await page.locator(POP + ' .copied-toast-text').textContent(), /Kravene 3-12: vurderingen/);
  await page.focus(TRI(6, 'novelty'));
  await page.keyboard.press('8');
  await page.click('#btn-concl-no');
  await page.waitForFunction((s) => /kravene 6-12 er ikke vurdert/.test((document.querySelector(s + ' .copied-toast-text') || {}).textContent), POP);
  await close();
});

e2e('varselet og Angre dekker ikke hverandre, uansett rekkefølge', async () => {
  for (const width of [420, 800, 1400]) for (const undoFirst of [false, true]) {
    const { page, close } = await h.openCase(browser, width);
    await stubClipboard(page);
    const undo = () => page.evaluate(() => window.showUndoToast('Mothold D1 fjernet'));
    if (undoFirst) await undo();
    await page.click('#btn-concl-no');
    await page.waitForSelector(POP);
    if (!undoFirst) await undo();
    // Vent til varslene har glidd på plass
    await page.waitForFunction((s) => {
      const a = document.querySelector(s).getBoundingClientRect(), b = document.getElementById('undo-toast').getBoundingClientRect();
      return document.getAnimations().every((x) => x.animationName === 'undoShrink' || x.playState !== 'running') &&
        (a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    }, POP, { timeout: 4000 });
    await close();
  }
});

e2e('× ruller ikke siden tilbake til knappen', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await stubClipboard(page);
  await page.click('#btn-concl-no');
  await page.waitForSelector(POP);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const y = await page.evaluate(() => window.scrollY);
  await page.click(POP + ' .toast-close');
  assert.equal(await page.evaluate(() => window.scrollY), y);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-concl-no');
  await close();
});
