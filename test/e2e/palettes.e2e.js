'use strict';
// Nettlesertester for fargepalettene (Innstillinger › Utseende): valget gjelder
// med en gang, overlever omlasting, en ukjent verdi gir Standard, og grafen
// tegnes på nytt med palettens farger.
// IKKE en del av `npm test`; kjør med: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_URL = pathToFileURL(process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html')).href;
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

// Tom app (ingen saker): kriterium 11
async function openApp(palette) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2026-12-01T09:00:00') });
  await page.goto(APP_URL);
  await page.evaluate((pal) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '9');
    localStorage.setItem('pt_user_name', 'Test');
    if (pal !== null) localStorage.setItem('pt_palette', pal);
  }, palette === undefined ? null : palette);
  await page.reload();
  await page.waitForTimeout(250);
  return { page, errors, close: () => ctx.close() };
}

const bodyBg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const drawerBg = (page) => page.evaluate(() => getComputedStyle(document.getElementById('main-drawer')).backgroundColor);

async function openUtseende(page) {
  await page.click('.nav-tab[data-page="innstillinger"]');
  await page.click('[data-settings-tab="utseende"]');
}

e2e('Standard uten lagret palett: ingen data-palette, Standard er valgt', async () => {
  const { page, errors, close } = await openApp();
  assert.equal(await page.getAttribute('html', 'data-palette'), null);
  assert.equal(await bodyBg(page), 'rgb(245, 246, 248)');
  await openUtseende(page);
  assert.equal(await page.getAttribute('[data-palette-id="standard"]', 'aria-checked'), 'true');
  assert.equal(await page.locator('#palette-picker [role="radio"]').count(), 7);
  assert.deepEqual(errors, []);
  await close();
});

e2e('valg gjelder med en gang og overlever omlasting', async () => {
  const { page, errors, close } = await openApp();
  await openUtseende(page);
  await page.click('[data-palette-id="patentstyret"]');
  assert.equal(await page.getAttribute('html', 'data-palette'), 'patentstyret');
  assert.equal(await bodyBg(page), 'rgb(255, 254, 245)');
  assert.equal(await drawerBg(page), 'rgb(0, 52, 46)', 'sidepanelet får palettens farge');
  assert.equal(await page.getAttribute('[data-palette-id="patentstyret"]', 'aria-checked'), 'true');
  assert.equal(await page.getAttribute('[data-palette-id="standard"]', 'aria-checked'), 'false');
  assert.equal(await page.evaluate(() => localStorage.getItem('pt_palette')), 'patentstyret');
  await page.reload();
  await page.waitForTimeout(200);
  assert.equal(await page.getAttribute('html', 'data-palette'), 'patentstyret');
  assert.equal(await bodyBg(page), 'rgb(255, 254, 245)');
  assert.deepEqual(errors, []);
  await close();
});

e2e('paletten er satt før <body> finnes (ingen blink i Standard)', async () => {
  const { page, close } = await openApp('skog');
  // Ved neste lasting: noter data-palette i det øyeblikket <body> legges inn
  await page.addInitScript(() => {
    new MutationObserver(function(muts, obs) {
      if (document.body) { window.__palAtBody = document.documentElement.getAttribute('data-palette'); obs.disconnect(); }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.__palAtBody), 'skog');
  await close();
});

e2e('ukjent eller skadelig lagret verdi gir Standard', async () => {
  for (const bad of ['finnes', 'skog"><b>', 'SKOG']) {
    const { page, errors, close } = await openApp(bad);
    const attr = await page.getAttribute('html', 'data-palette');
    assert.ok(attr === null || attr === 'finnes', 'bare a–z settes: ' + JSON.stringify(attr));
    assert.equal(await bodyBg(page), 'rgb(245, 246, 248)', bad);
    await openUtseende(page);
    assert.equal(await page.getAttribute('[data-palette-id="standard"]', 'aria-checked'), 'true');
    assert.deepEqual(errors, []);
    await close();
  }
});

e2e('piltastene flytter valget i radiogruppen', async () => {
  const { page, close } = await openApp();
  await openUtseende(page);
  await page.focus('[data-palette-id="standard"]');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getAttribute('html', 'data-palette'), 'patentstyret');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.paletteId), 'patentstyret');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getAttribute('html', 'data-palette'), null);
  await page.keyboard.press('End');
  assert.equal(await page.getAttribute('html', 'data-palette'), 'noytral');
  await close();
});

e2e('grafen og alle sider tegnes uten feil i hver palett, også uten saker', async () => {
  const ids = ['standard', 'patentstyret', 'skifer', 'skog', 'sand', 'lavendel', 'noytral'];
  for (const id of ids) {
    const { page, errors, close } = await openApp(id);
    for (const p of ['hjem', 'ny', 'oppdrag', 'op', 'fristarkiv', 'statistikk', 'innstillinger']) {
      await page.click('.nav-tab[data-page="' + p + '"]');
      await page.waitForTimeout(80);
    }
    assert.deepEqual(errors, [], id);
    await close();
  }
});

e2e('grafen får nye farger når paletten byttes mens statistikken vises', async () => {
  const { page, errors, close } = await openApp();
  await page.click('.nav-tab[data-page="statistikk"]');
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => window._chartInstance && window._chartInstance.data.datasets[0].borderColor);
  await page.evaluate(() => { choosePalette('patentstyret'); });
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => window._chartInstance && window._chartInstance.data.datasets[0].borderColor);
  assert.ok(before && after && before !== after, JSON.stringify([before, after]));
  assert.deepEqual(errors, []);
  await close();
});

e2e('«Slett alle data» setter Standard tilbake med en gang', async () => {
  const { page, errors, close } = await openApp('skifer');
  assert.equal(await page.getAttribute('html', 'data-palette'), 'skifer');
  await page.evaluate(() => { dispatch('DATA_DELETE_ALL', { scope: 'browser' }); });
  await page.waitForTimeout(150);
  assert.equal(await page.getAttribute('html', 'data-palette'), null);
  assert.equal(await bodyBg(page), 'rgb(245, 246, 248)');
  assert.equal(await page.evaluate(() => localStorage.getItem('pt_palette')), null);
  assert.deepEqual(errors, []);
  await close();
});

e2e('valg av palett ber om at arbeidsfilen skrives', async () => {
  const { page, close } = await openApp();
  await openUtseende(page);
  await page.evaluate(() => { window.__wfCalls = 0; scheduleWorkFileWrite = function() { window.__wfCalls++; }; });
  await page.click('[data-palette-id="skog"]');
  assert.equal(await page.evaluate(() => window.__wfCalls), 1);
  await close();
});
