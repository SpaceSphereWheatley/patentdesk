'use strict';
// Browser tests for «ikke vurdert pga. formelle feil» (i.v.) in the claims table.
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
const txt = async (p, n, f) => (await p.locator(TRI(n, f)).textContent()).trim();
const claimOf = (p, n) => p.evaluate(([id, k]) => {
  const c = loadSakData(id).claims.find((x) => x.num === k);
  return { skipped: c.skipped === undefined ? 'x' : c.skipped, formal: c.formal, novelty: c.novelty, inventive: c.inventive };
}, [h.CASE_ID, n]);

// Krav 6 er selvstendig; 7–11 avhenger av 6, og 12 av 11.
e2e('8 merker kravet, uselvstendige følger på alle nivåer, fokus står, og 8 igjen angrer', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(TRI(6, 'novelty'));
  await page.keyboard.press('8');
  for (const n of [6, 7, 12]) assert.equal(await txt(page, n, 'novelty'), 'i.v.');
  assert.equal(await txt(page, 6, 'inventive'), 'i.v.');
  assert.deepEqual(await claimOf(page, 6), { skipped: true, formal: true, novelty: null, inventive: null });
  assert.equal((await claimOf(page, 7)).formal, false, 'formelle feil følger ikke med');
  assert.match(await page.locator('#sak-result-summary').textContent(), /Ikke vurdert pga\. formelle feil:6–12/);
  assert.ok(await page.evaluate((s) => document.activeElement === document.querySelector(s), TRI(6, 'novelty')));
  await page.keyboard.press('8');
  assert.equal(await txt(page, 12, 'novelty'), '—');
  await close();
});

e2e('et klikk på et uselvstendig krav vurderer det likevel, med eget mothold; ? følger igjen', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(TRI(6, 'novelty'));
  await page.keyboard.press('8');
  await page.click(TRI(7, 'novelty'));
  assert.equal(await txt(page, 7, 'novelty'), '✓');
  assert.equal((await claimOf(page, 7)).skipped, false);
  assert.equal(await txt(page, 8, 'novelty'), 'i.v.');
  await page.click('#sak-claims-tbody [data-doc-pop="7"][data-field="novelty"]');
  await page.click('#sak-claims-tbody .doc-pop [data-doc-pick="D2"]');
  assert.match(await page.locator('#sak-claims-tbody [data-doc-pop="7"][data-field="novelty"]').textContent(), /D2/);
  await page.focus(TRI(7, 'novelty'));
  await page.keyboard.press('?');
  assert.equal(await txt(page, 7, 'novelty'), 'i.v.');
  await close();
});

e2e('menyen for formelle feil har valget; tidligere vurdering kommer tilbake', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(TRI(1, 'novelty'));
  await page.keyboard.press('4');
  await page.click('#sak-claims-tbody [data-doc-pop="1"][data-field="formal"]');
  await page.click('#sak-claims-tbody .doc-pop [data-claim-skip="1"]');
  assert.equal(await txt(page, 1, 'novelty'), 'i.v.');
  assert.equal(await page.locator('.doc-pop [data-claim-skip="1"][aria-checked="true"]').count(), 1);
  assert.equal(await txt(page, 2, 'novelty'), 'i.v.', 'et krav med egen vurdering følger også');
  await page.click('#sak-claims-tbody .doc-pop [data-claim-skip="1"]');
  assert.equal(await txt(page, 1, 'novelty'), '✓');
  assert.equal(await txt(page, 2, 'novelty'), '✗');
  await close();
});

for (const w of [1400, 960]) {
  e2e('@' + w + ': i.v. holder seg inne i cellen, og raden blir ikke høyere', async () => {
    const { page, close } = await h.openCase(browser, w);
    const rowH = () => page.evaluate(() => document.querySelector('#sak-claims-tbody tr[data-claim="6"]').getBoundingClientRect().height);
    const before = await rowH();
    await page.focus(TRI(6, 'novelty'));
    await page.keyboard.press('8');
    assert.ok(Math.abs(await rowH() - before) < 1.5);
    for (const f of ['novelty', 'inventive']) {
      const r = await page.evaluate((s) => {
        const b = document.querySelector(s), td = b.closest('td').getBoundingClientRect(), x = b.getBoundingClientRect();
        return x.left >= td.left && x.right <= td.right;
      }, TRI(6, f));
      assert.ok(r, f);
    }
    await close();
  });
}
