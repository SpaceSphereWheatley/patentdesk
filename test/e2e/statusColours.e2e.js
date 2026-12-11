'use strict';
// B: samme statusfarger i hele appen (4.109.0). Sporfargene (--trk-*) er fasiten:
// statusmerket på sakssiden, merkene i sidefelt og lister, diagrammet i Statistikk
// og hendelsesloggen skal ha samme farge som sporet i Standard, Skog og Patentstyret.
// Sett E2E_SHOT_DIR for å lagre skjermbilder til manuell sjekk.
// IKKE en del av `npm test`; kjør med: node --test test/e2e/statusColours.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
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

const SHOT_DIR = process.env.E2E_SHOT_DIR || null;
async function shot(page, name, locator) {
  if (!SHOT_DIR) return;
  const target = locator ? page.locator(locator).first() : page;
  await target.screenshot({ path: path.join(SHOT_DIR, name + '.png') });
}

// Fargen en variabel får i nettleseren, som rgb(...)
function varColour(page, name) {
  return page.evaluate((n) => {
    const el = document.createElement('span');
    el.style.color = 'var(' + n + ')';
    document.body.appendChild(el);
    const c = getComputedStyle(el).color;
    el.remove();
    return c;
  }, name);
}

// Lager merkene slik appen gjør, og leser fargen
function pillColours(page) {
  return page.evaluate(() => {
    const box = document.createElement('div');
    box.innerHTML = '<span class="status-pill s-ny">Ny</span><span class="status-pill s-fristarkiv">Fristarkiv</span>' +
      '<span class="status-pill s-viderebehandling">Viderebehandling</span><span class="status-pill s-avsluttet">Avsluttet</span>' +
      '<span class="log-badge log-ny">Ny</span><span class="log-badge log-videre">Videre</span>';
    document.body.appendChild(box);
    const out = Array.from(box.children).map((e) => getComputedStyle(e).color);
    box.remove();
    return out;
  });
}

for (const pal of ['standard', 'skog', 'patentstyret']) {
  e2e(pal + ': statusmerker, sakssiden, diagram og logg har sporets farger', async () => {
    const s = await h.openCase(browser, 1440, { numClaims: 3 });
    const p = s.page;
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.evaluate((id) => { choosePalette(id); }, pal);
    await p.waitForTimeout(100);

    const ny = await varColour(p, '--trk-active');
    const videre = await varColour(p, '--trk-videre');
    const wait = await varColour(p, '--trk-wait-text');
    const [pNy, pFrist, pVidere, pAvsl, lNy, lVidere] = await pillColours(p);
    if (pal !== 'standard') assert.equal(pNy, ny, 'Ny-merket'); // Standard: litt mørkere for 4.5:1, testet i palettes.test.js
    assert.equal(pFrist, wait, 'Fristarkiv-merket er sand');
    assert.equal(pVidere, videre, 'Videre-merket');
    assert.equal(pAvsl, await varColour(p, '--s-avsl-text'), 'Avsluttet er uendret nøytral');
    assert.equal(lNy, ny, 'logg Ny');
    assert.equal(lVidere, videre, 'logg Videre');

    // Sakssiden: statusmerket ved saksnummeret (Ny-sak)
    await p.evaluate(() => window.scrollTo(0, 0));
    const chip = p.locator('#sak-status-chip');
    assert.match(await chip.getAttribute('class'), /tone-ny/);
    assert.equal(await chip.evaluate((e) => getComputedStyle(e).color), await varColour(p, '--s-ny-text'));
    await shot(p, pal + '-sakssiden', '.sak-header, #sak-status-chip');
    await shot(p, pal + '-sidefelt', '#main-drawer');

    // Statistikk: linjen i diagrammet har Ny-fargen fra sporet
    await p.evaluate(() => navigateTo('statistikk'));
    await p.waitForTimeout(250);
    const border = await p.evaluate(() => window._chartInstance && window._chartInstance.data.datasets[0].borderColor);
    assert.ok(border, 'diagrammet er tegnet');
    assert.equal(await p.evaluate((c) => { const e = document.createElement('span'); e.style.color = c; document.body.appendChild(e); const r = getComputedStyle(e).color; e.remove(); return r; }, border), ny, 'diagramlinjen');
    await shot(p, pal + '-statistikk');
    assert.deepEqual(errors, []);
    await s.close();
  });
}
