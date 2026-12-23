'use strict';
// Browser tests for formelle feil-typer: keys 4–7, the chip and its picker,
// clearing on «nei», and the summary rows.
//
// NOT part of `npm test`. Run with:  node --test test/e2e/*.e2e.js
// If Playwright or Chromium is unavailable, every test is skipped, not failed.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');

let chromium = null;
let browser = null;
let skipReason = null;

try { ({ chromium } = require('playwright')); }
catch (e) { skipReason = 'playwright not installed'; }

before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});

after(async () => { if (browser) await browser.close(); });

function e2e(name, fn) {
  test(name, async (t) => {
    if (skipReason) { t.skip(skipReason); return; }
    await fn(t);
  });
}

const CHIP = (n) => '#sak-claims-tbody [data-doc-pop="' + n + '"][data-field="formal"]';
const TRI  = (n, f) => '#sak-claims-tbody .sak-tri-btn[data-claim="' + n + '"][data-field="' + f + '"]';
const claimOf = (page, n) => page.evaluate(([id, num]) => {
  const c = JSON.parse(localStorage.getItem('pt_sak_' + id)).claims[num - 1];
  return { formal: c.formal, types: c.formalTypes };
}, [h.CASE_ID, n]);

e2e('4 og 5 i kravtabellen setter klarhet og støtte; chipen viser KS; N skjuler typene, Y gir dem tilbake', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(TRI(2, 'novelty'));
  await page.keyboard.press('4');
  await page.keyboard.press('5');
  assert.deepEqual(await claimOf(page, 2), { formal: true, types: ['klarhet', 'stotte'] });
  assert.equal((await page.locator(CHIP(2)).textContent()).trim(), 'KS');
  await page.keyboard.press('3');
  await page.keyboard.press('n');
  assert.equal((await claimOf(page, 2)).formal, false);
  assert.equal(await page.locator(CHIP(2)).count(), 0, 'ingen chip når formelle feil = nei');
  assert.doesNotMatch(await page.locator('#sak-result-summary').textContent(), /Klarhet/, 'typer i ro telles ikke');
  // Et feilklikk koster ingenting: ja igjen gir typene tilbake
  await page.keyboard.press('y');
  assert.equal((await page.locator(CHIP(2)).textContent()).trim(), 'KS');
  await close();
});

e2e('chipen åpner velgeren; et klikk slår en type av/på; «velg» når ingen er valgt', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(TRI(3, 'inventive'));
  await page.keyboard.press('y');           // vurdert, så kravet står i sammendraget
  await page.focus(TRI(3, 'formal'));
  await page.keyboard.press('y');
  assert.equal((await page.locator(CHIP(3)).textContent()).trim(), 'velg');
  await page.click(CHIP(3));
  await page.click('#sak-claims-tbody .doc-pop [data-formal-pick="enhet"]');
  assert.deepEqual(await claimOf(page, 3), { formal: true, types: ['enhet'] });
  assert.equal(await page.locator('#sak-claims-tbody .doc-pop [data-formal-pick="enhet"][aria-checked="true"]').count(), 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#sak-claims-tbody .doc-pop').count(), 0);
  assert.match(await page.locator('#sak-result-summary').textContent(), /Enhetlighet \(1\)/);
  await close();
});

e2e('@960: knapp og chip med alle fire typer holder seg inne i den smale kolonnen', async () => {
  const { page, close } = await h.openCase(browser, 960);
  await page.focus(TRI(2, 'novelty'));
  for (const k of ['4', '5', '6', '7']) await page.keyboard.press(k);
  assert.equal((await page.locator(CHIP(2)).textContent()).trim(), 'KSEA');
  const box = await page.evaluate((sel) => {
    const chip = document.querySelector(sel);
    const td = chip.closest('td');
    const btn = td.querySelector('.sak-tri-btn');
    const r = (el) => el.getBoundingClientRect();
    return { td: r(td), chip: r(chip), btn: r(btn), thW: document.getElementById('sak-th-formal').getBoundingClientRect().width };
  }, CHIP(2));
  assert.ok(box.chip.right <= box.td.right, 'chip inside cell ' + JSON.stringify(box));
  assert.ok(box.btn.left >= box.td.left, 'button inside cell');
  assert.ok(Math.abs(box.chip.top - box.btn.top) < 8, 'same line');
  assert.equal(Math.round(box.thW), 72, 'kolonnen er like smal som før');
  await close();
});

e2e('velgeren lukkes ved klikk utenfor', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(TRI(2, 'novelty'));
  await page.keyboard.press('4');
  await page.click(CHIP(2));
  assert.equal(await page.locator('#sak-claims-tbody .doc-pop').count(), 1);
  await page.click('#sak-th-novelty');
  assert.equal(await page.locator('#sak-claims-tbody .doc-pop').count(), 0);
  assert.deepEqual(await claimOf(page, 2), { formal: true, types: ['klarhet'] }, 'klikket utenfor endrer ingenting');
  await close();
});

e2e('ux#12 sifrene 4–7: i kravtabellen setter de type og siden står; utenfor tabellen navigerer 4; 8 er ikke navigasjon i tabellen', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await page.focus(TRI(2, 'novelty'));
  await page.keyboard.press('4');
  assert.equal((await page.locator(CHIP(2)).textContent()).trim(), 'K');
  assert.equal(await page.evaluate(() => activePage), 'sak');
  await page.keyboard.press('8');
  assert.equal(await page.evaluate(() => activePage), 'sak', '8 navigerer ikke i tabellen (merker kravet, se claimSkip.e2e.js)');
  assert.deepEqual(await claimOf(page, 2), { formal: true, types: ['klarhet'] });
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('4');
  assert.equal(await page.evaluate(() => activePage), 'oppdrag', 'utenfor tabellen er 4 sidenavigasjon');
  await close();
});

for (const w of [800, 420]) {
  e2e('ux#13 @' + w + ': velgeren på siste krav ligger i visningen og alle fire valg kan klikkes', async () => {
    const { page, close } = await h.openCase(browser, w);
    await page.focus(TRI(12, 'novelty'));
    await page.keyboard.press('4');
    await page.click(CHIP(12));
    const res = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      return Array.from(document.querySelectorAll('#sak-claims-tbody .doc-pop [data-formal-pick]')).map((el) => {
        el.scrollIntoView({ block: 'nearest' });
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { t: el.dataset.formalPick, inside: r.left >= 0 && r.right <= vw && r.top >= 0 && r.bottom <= vh, hit: !!top && el.contains(top) };
      });
    });
    assert.equal(res.length, 4);
    res.forEach((o) => { assert.ok(o.inside, 'inne i visningen: ' + JSON.stringify(o)); assert.ok(o.hit, 'klikkbar: ' + JSON.stringify(o)); });
    await close();
  });
}
