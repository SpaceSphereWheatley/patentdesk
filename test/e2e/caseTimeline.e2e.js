'use strict';
// Browser test: the case timeline in the deadline block, and «Historikk».
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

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

async function open(width, over) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const cs = Object.assign({
    id: 'tl', caseNumber: '20261298', type: 'sak', status: 'viderebehandling', dueDate: '2099-12-15', title: 'Tidslinje',
    history: [
      { type: 'status', date: '2026-01-05T09:00:00.000Z', from: null, to: 'ny' },
      { type: 'status', date: '2026-02-05T09:00:00.000Z', from: 'ny', to: 'fristarkiv' },
      { type: 'status', date: '2026-05-05T09:00:00.000Z', from: 'fristarkiv', to: 'viderebehandling', received: '2026-05-01' }
    ]
  }, over || {});
  await page.addInitScript((json) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '14');
    localStorage.setItem('pt_cases', json);
  }, JSON.stringify([cs]));
  await page.goto(APP_URL);
  await page.evaluate(() => navigateTo('sak/tl'));
  await page.waitForSelector('#sak-page-title');
  return { page, close: () => ctx.close() };
}
const histButton = (page) => page.locator('#btn-sak-history').isVisible();

e2e('an application shows the timeline instead of the Historikk button', async () => {
  const { page, close } = await open(1440);
  assert.equal(await page.locator('#sak-tl li').count(), 3);
  assert.equal(await histButton(page), false);
  await close();
});

e2e('an oppdrag keeps the Historikk button and has no timeline', async () => {
  const { page, close } = await open(1440, { type: 'oppdrag', status: 'ny', duration: 3 });
  assert.equal(await page.locator('#sak-tl').isVisible(), false);
  assert.equal(await histButton(page), true);
  await close();
});

e2e('an application without a deadline still shows the timeline', async () => {
  const { page, close } = await open(1440, { dueDate: '' });
  assert.equal(await page.locator('#sak-tl li').count(), 2);
  assert.equal(await page.locator('#sak-frist-date').isVisible(), false);
  await close();
});

e2e('narrow screen: the timeline is below the deadline', async () => {
  const { page, close } = await open(600);
  const note = await page.locator('.sak-frist-info').boundingBox();
  const tl = await page.locator('#sak-tl').boundingBox();
  assert.ok(tl.y >= note.y + note.height);
  await close();
});

e2e('re-dating «Mottatt svar» in the dialog moves that row, its received date, and keeps focus', async () => {
  const { page, close } = await open(1440);
  await page.click('.sak-tl-more');
  const row = page.locator('.hist-modal-item', { hasText: 'Mottatt svar' });
  await row.locator('.hist-date-edit-btn').click();
  await row.locator('.hist-date-input').fill('2026.04.20');
  await row.locator('.hist-date-save-btn').click();
  const h = await page.evaluate(() => cases[0].history);
  assert.equal(h[2].received, '2026-04-20');
  assert.equal(h[1].date, '2026-02-05T09:00:00.000Z');
  assert.match(await page.locator('#sak-tl li', { hasText: 'Mottatt svar' }).textContent(), /2026\.04\.20/);
  await page.click('#btn-history-close');
  await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('sak-tl-more'));
  await close();
});

e2e('«Vis alle endringer» adds the other rows and is off again next time', async () => {
  const { page, close } = await open(1440);
  await page.click('.sak-tl-more');
  assert.equal(await page.locator('.hist-modal-item').count(), 3);
  await page.check('#history-all');
  assert.equal(await page.locator('.hist-modal-item').count(), 4);
  await page.click('#btn-history-close');
  await page.click('.sak-tl-more');
  assert.equal(await page.locator('#history-all').isChecked(), false);
  await close();
});

e2e('a date in the Historikk dialog is copied with one click', async () => {
  const { page, close } = await open(1440);
  await page.evaluate(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
  });
  await page.click('.sak-tl-more');
  await page.locator('.hist-modal-item', { hasText: '1. uttalelse sendt til søker' }).locator('[data-hist-copy]').click();
  assert.deepEqual(await page.evaluate(() => window.__copied), ['2026.02.05']);
  await close();
});

e2e('pencils: shown on row hover, open the right field, hidden in a read-only tab', async () => {
  const { page, close } = await open(1440);
  await page.evaluate(() => {
    const d = defaultSakData(0); d.priorityDate = '2025-01-05'; d.filingDate = '2026-01-02'; saveSakData('tl', d);
    medlLog = [{ id: 'm', caseId: 'tl', caseNumber: '20261298', reader: 'Kari', sent: '2026-02-01', returned: '2026-02-02' }];
    renderSak('tl');
  });
  for (const [label, key, field] of [['Prioritet', 'priority', 'f-priority-date'], ['Sendt til medlesing', 'medl', 'f-medl-reader']]) {
    const row = page.locator('#sak-tl li', { hasText: label });
    const pen = row.locator('[data-sak-edit="' + key + '"]');
    await page.mouse.move(0, 0);
    await page.waitForFunction((k) => getComputedStyle(document.querySelector('#sak-tl [data-sak-edit="' + k + '"]')).opacity === '0', key);
    await row.locator('time').hover();
    await page.waitForFunction((k) => getComputedStyle(document.querySelector('#sak-tl [data-sak-edit="' + k + '"]')).opacity === '1', key);
    await pen.click();
    await page.waitForFunction((want) => document.activeElement && document.activeElement.id === want, field);
    await page.evaluate(() => closeModal());
  }
  await page.evaluate(() => document.body.classList.add('pd-readonly'));
  assert.equal(await page.locator('#sak-tl [data-sak-edit]').first().isVisible(), false);
  await close();
});

e2e('selecting part of a date in the dialog does not copy it', async () => {
  const { page, close } = await open(1440);
  await page.evaluate(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
  });
  await page.click('.sak-tl-more');
  const box = await page.locator('[data-hist-copy]').first().boundingBox();
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 10, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => window.__copied), []);
  await close();
});
