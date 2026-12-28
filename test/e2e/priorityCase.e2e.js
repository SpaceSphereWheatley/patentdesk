'use strict';
// Browser test for «Prioritet fra annen søknad»: lagres fra «Legg til sak» og
// «Rediger sak», beholder en utsettelse når dialogen lagres på nytt, krysses
// av når datoene tilsier det, og fjernes når avkrysningen tas bort.
// NOT part of `npm test`; run with: node --test test/e2e/priorityCase.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_URL = pathToFileURL(process.env.E2E_APP_FILE || path.join(__dirname, '..', '..', 'PatentDesk.html')).href;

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

async function freshApp() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
  });
  await page.goto(APP_URL);
  return { page, errors, close: () => ctx.close() };
}

const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('pt_cases')));

async function openEdit(page, id) {
  await page.evaluate((cid) => { document.activeElement.blur(); openModal(cases.find((c) => c.id === cid)); }, id);
  await page.waitForSelector('#modal-row-priority', { state: 'visible' });
  // openModal setter markøren i saksnummeret litt etter åpning. Skjer det midt
  // i en fill, havner teksten der i stedet for i feltet testen fyller ut.
  await page.waitForFunction(() => document.activeElement.id === 'f-case-number');
}

e2e('save path: create with priority, keep a postponement on re-save, untick removes it', async () => {
  const { page, errors, close } = await freshApp();
  try {
    await page.evaluate(() => navigateTo('ny'));
    await page.evaluate(() => openModal(null));
    await page.evaluate(() => _modalSwitchTab('sak'));
    await page.waitForSelector('#modal-row-priority', { state: 'visible' });
    await page.fill('#f-case-number', 'NO20269999');
    await page.fill('#f-due-date', '2027.01.15');
    await page.fill('#f-title', 'Prio-sak');
    await page.check('#f-has-priority');
    await page.fill('#f-case-buffer', '-10');
    await page.click('#btn-save');
    let [c] = await stored(page);
    assert.equal(c.hasPriority, true);
    assert.equal(c.caseBuffer, -10);

    // Rediger bare tittelen: utsettelsen og flagget blir stående
    await openEdit(page, c.id);
    assert.equal(await page.$eval('#f-has-priority', (e) => e.checked), true);
    await page.fill('#f-title', 'Ny tittel');
    await page.click('#btn-save');
    [c] = await stored(page);
    assert.equal(c.caseBuffer, -10);
    assert.equal(c.hasPriority, true);

    // Ta bort avkrysningen: feltet fjernes, og fast frist gir ingen utsettelse
    await openEdit(page, c.id);
    await page.uncheck('#f-has-priority');
    await page.click('#btn-save');
    [c] = await stored(page);
    assert.equal('hasPriority' in c, false);
    assert.equal(c.caseBuffer, 0);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

e2e('opening «Rediger sak» does not tick the box from stored dates; changing a date in the dialog does', async () => {
  const { page, errors, close } = await freshApp();
  try {
    const id = await page.evaluate(() => {
      dispatch('CASE_CREATE', { caseNumber: 'NO20268888', dueDate: '2027.01.15', title: 'T', type: 'sak', status: 'ny',
        filingDate: '2026-06-01', priorityDate: '2025-06-03' });
      return cases[cases.length - 1].id;
    });
    await openEdit(page, id);
    assert.equal(await page.$eval('#f-has-priority', (e) => e.checked), false);
    // Åpne og lagre uendret beholder det lagrede (ikke merket)
    await page.click('#btn-save');
    assert.equal('hasPriority' in (await stored(page))[0], false);
    // Endrer eieren en dato i dialogen, krysses boksen av
    await openEdit(page, id);
    await page.evaluate(() => {
      const el = document.getElementById('f-priority-date');
      el.value = '2025.06.04';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assert.equal(await page.$eval('#f-has-priority', (e) => e.checked), true);
    await page.click('#btn-save');
    assert.equal((await stored(page))[0].hasPriority, true);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

e2e('«Planlagt ferdig»: the date fills in the buffer and back; a prio case can be planned far ahead', async () => {
  const { page, errors, close } = await freshApp();
  try {
    await page.evaluate(() => navigateTo('ny'));
    await page.evaluate(() => openModal(null));
    await page.evaluate(() => _modalSwitchTab('sak'));
    await page.waitForSelector('#f-planned-date', { state: 'visible' });
    await page.fill('#f-case-number', 'NO20268888');
    await page.fill('#f-due-date', '2028.12.14');
    await page.fill('#f-title', 'Lang frist');
    assert.match(await page.getAttribute('#f-planned-date', 'placeholder'), /2028\.12\.14/);
    await page.fill('#f-planned-date', '2027.06.01');
    assert.equal(await page.inputValue('#f-case-buffer'), '562');
    await page.fill('#f-case-buffer', '30');
    assert.equal(await page.inputValue('#f-planned-date'), '2028.11.14');

    // Uten prioritet: 3-månedersgrensen stopper lagringen
    await page.fill('#f-planned-date', '2027.06.01');
    await page.click('#btn-save');
    assert.match(await page.textContent('#field-error'), /høyst \d+ dager/);

    // Med prioritet: lagres
    await page.check('#f-has-priority');
    await page.fill('#f-planned-date', '2027.06.01');
    await page.click('#btn-save');
    const [c] = await stored(page);
    assert.equal(c.caseBuffer, 562);
    assert.equal(c.hasPriority, true);

    // Gjenåpnet: datoen vises igjen
    await openEdit(page, c.id);
    assert.equal(await page.inputValue('#f-planned-date'), '2027.06.01');
    // En dato etter fristen der saken ikke kan utsettes: feilmelding
    await page.uncheck('#f-has-priority');
    await page.fill('#f-planned-date', '2029.01.01');
    await page.click('#btn-save');
    assert.match(await page.textContent('#field-error'), /etter fristen/);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

async function newCaseModal(page) {
  await page.evaluate(() => navigateTo('ny'));
  await page.evaluate(() => openModal(null));
  await page.evaluate(() => _modalSwitchTab('sak'));
  await page.waitForSelector('#f-planned-date', { state: 'visible' });
}
const plannedVisible = (page) => page.locator('#f-planned-date').isVisible();

e2e('«Planlagt ferdig»: a date typed before the deadline is kept; hidden for Oppdrag and Fristarkiv', async () => {
  const { page, errors, close } = await freshApp();
  try {
    await newCaseModal(page);
    await page.fill('#f-case-number', 'NO20267777');
    await page.fill('#f-title', 'Dato først');
    await page.check('#f-has-priority');
    await page.fill('#f-planned-date', '2027.06.01');
    await page.fill('#f-due-date', '2028.12.14');
    assert.equal(await page.inputValue('#f-planned-date'), '2027.06.01');
    assert.equal(await page.inputValue('#f-case-buffer'), '562');
    // Skjult der buffer ikke gjelder
    await page.evaluate(() => setSelectedStatus('fristarkiv'));
    assert.equal(await plannedVisible(page), false);
    await page.evaluate(() => setSelectedStatus('oppdrag'));
    assert.equal(await plannedVisible(page), false);
    await page.evaluate(() => setSelectedStatus('ny'));
    assert.equal(await plannedVisible(page), true);
    // Statusbytte fram og tilbake: datoen du skrev står (også uten frist)
    await page.fill('#f-due-date', '');
    await page.fill('#f-planned-date', '2027.06.01');
    await page.evaluate(() => setSelectedStatus('viderebehandling'));
    await page.evaluate(() => setSelectedStatus('ny'));
    assert.equal(await page.inputValue('#f-planned-date'), '2027.06.01');
    await page.fill('#f-due-date', '2028.12.14');
    assert.equal(await page.inputValue('#f-case-buffer'), '562');
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

e2e('«Planlagt ferdig» on an existing case: ticking Prioritet keeps the typed date', async () => {
  const { page, errors, close } = await freshApp();
  try {
    await newCaseModal(page);
    await page.fill('#f-case-number', 'NO20266666');
    await page.fill('#f-due-date', '2028.12.14');
    await page.fill('#f-title', 'Eksisterende');
    await page.click('#btn-save');
    let [c] = await stored(page);
    assert.equal(c.caseBuffer ?? null, null);

    await openEdit(page, c.id);
    await page.fill('#f-planned-date', '2027.06.01');
    await page.click('#btn-save');
    assert.match(await page.textContent('#field-error'), /høyst \d+ dager/);
    await page.check('#f-has-priority');
    assert.equal(await page.inputValue('#f-planned-date'), '2027.06.01');
    await page.click('#btn-save');
    [c] = await stored(page);
    assert.equal(c.caseBuffer, 562);
    assert.equal(c.hasPriority, true);

    assert.deepEqual(errors, []);
  } finally { await close(); }
});
