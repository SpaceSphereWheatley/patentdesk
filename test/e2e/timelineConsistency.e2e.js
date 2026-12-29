'use strict';
// Browser tests: tidslinjene ser like ut (neste frist-farge, forklaringer) og
// den skjulte duplikat-boksen i «Legg til saker».
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { APP_URL, serveApp } = require('./appOrigin'); // http, ikke file:// (se appOrigin.js)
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

const mk = (id, status, due) => ({
  id, caseNumber: '2025000' + id, status, dueDate: due, title: 'Sak ' + id, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: 'sak', duration: null, caseBuffer: null
});
const CASES = [mk('1', 'ny', '2027-01-20'), mk('2', 'fristarkiv', '2027-01-30'), mk('3', 'viderebehandling', '2027-01-10')];

async function openApp() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-12-04T09:00:00'));
  await page.goto(APP_URL);
  await page.evaluate((cs) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '7');
    localStorage.setItem('pt_cases', cs);
  }, JSON.stringify(CASES));
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#home-timeline .tl-track'));
  return { page, errors, close: () => ctx.close() };
}
// Bakgrunnen på et element, og fargen en CSS-variabel gir
const bg = (page, sel) => page.$eval(sel, (el) => getComputedStyle(el).backgroundColor);
const varColor = (page, name) => page.evaluate((n) => {
  const d = document.createElement('div');
  d.style.backgroundColor = 'var(' + n + ')';
  document.body.appendChild(d);
  const c = getComputedStyle(d).backgroundColor;
  d.remove();
  return c;
}, name);

e2e('neste frist har fargen til fristblokken: din (Ny, VB) eller søkerens (Fristarkiv)', async () => {
  const { page, errors, close } = await openApp();
  for (const [id, token] of [['1', '--s-ny-bg'], ['2', '--s-frist-bg'], ['3', '--s-ny-bg']]) {
    await page.evaluate((i) => navigateTo('sak/' + i), id);
    await page.waitForSelector('#sak-tl li.tl-next');
    const want = await varColor(page, token);
    assert.equal(await bg(page, '#sak-tl li.tl-next'), want, 'tidslinjen ' + id);
    await page.evaluate((i) => openHistoryModal(i), id);
    assert.equal(await bg(page, '#history-modal-body li.tl-next'), want, 'Historikk ' + id);
    await page.evaluate(() => closeAllBackdrops());
  }
  assert.deepEqual(errors, []);
  await close();
});

e2e('forhåndsvisningen forklarer fargene stolpene har', async () => {
  const { page, close } = await openApp();
  await page.evaluate(() => openModal());
  const legend = await page.locator('#modal-tl-host .tl-legend').innerText();
  for (const t of ['Ny', 'Viderebehandling', 'Oppdrag', 'OP-sak', 'Utkast (ikke lagret)', 'Ferie', 'Fridag', 'Forfalt']) {
    assert.ok(legend.split('\n').map((s) => s.trim()).includes(t), 'mangler ' + t + ' i: ' + legend);
  }
  assert.doesNotMatch(legend, /Eksisterende saker|Fristarkiv/);
  await close();
});

e2e('«Til fordeling» har samme forklaring, med avkryssede saker', async () => {
  const { page, close } = await openApp();
  const legend = (await page.locator('#fd-tl-host .tl-legend').allTextContents()).join('');
  for (const t of ['Ny', 'Viderebehandling', 'Oppdrag', 'OP-sak', 'Avkrysset (ikke lagt til ennå)', 'Ferie', 'Fridag', 'Forfalt']) {
    assert.ok(legend.includes(t), 'mangler ' + t + ' i: ' + legend);
  }
  assert.doesNotMatch(legend, /Eksisterende saker/);
  await close();
});

e2e('stor visning: «Utført» med bryter og forklaring bare når den åpnes fra Hjem', async () => {
  const { page, errors, close } = await openApp();
  const chip = page.locator('#big-tl-host .tl-hist-chip');
  const legend = () => page.locator('#big-tl-host .tl-legend').innerText();
  await page.click('#home-tl-host .tl-expand-btn');
  assert.equal(await chip.isVisible(), true);
  assert.match(await legend(), /Utført/);
  await chip.click();
  assert.equal(await chip.getAttribute('aria-pressed'), 'false');
  await page.evaluate(() => closeAllBackdrops());
  // Valget i stor visning rører ikke Hjem
  assert.equal(await page.evaluate(() => _tlConfig['home-timeline'].showHistory), true);
  await page.evaluate(() => navigateTo('ny'));
  await page.click('#cases-tl-host .tl-expand-btn');
  assert.equal(await chip.isVisible(), false);
  assert.doesNotMatch(await legend(), /Utført/);
  assert.deepEqual(errors, []);
  await close();
});

e2e('duplikat-boksen i «Legg til saker» vises ikke når den er tom', async () => {
  const { page, close } = await openApp();
  await page.evaluate(() => openModal());
  assert.equal(await page.locator('#modal-bulk-dups').isVisible(), false);
  await close();
});
