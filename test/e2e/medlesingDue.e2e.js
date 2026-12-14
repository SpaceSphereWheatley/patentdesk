'use strict';
// Browser tests for «Jeg medleser»: frist, kortet på Hjem, redigering i
// detaljvisningen, notat som lagres mens du skriver, angre og påkrevd frist.
// NOT part of `npm test`; run with: node --test test/e2e/medlesingDue.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { APP_URL, serveApp } = require('./appOrigin');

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

const TODAY = new Date('2026-12-17T09:00:00'); // torsdag
const rec = (id, n, over) => Object.assign({ id, caseNumber: n, saksbehandler: 'Kari', type: 'normal',
  date: '2026-12-10', checklist: {}, completed: false, notat: '' }, over || {});

async function openApp(readings, schema) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(TODAY);
  await page.addInitScript(([rd, sv]) => {
    if (window.name === '__seeded') return;
    window.name = '__seeded';
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', sv);
    localStorage.setItem('pt_cases', '[]');
    localStorage.setItem('pt_medlesing', rd);
    localStorage.setItem('pt_medlesere', JSON.stringify([{ name: 'Kari', active: true }, { name: 'Ola', active: true }]));
  }, [JSON.stringify(readings), schema || '11']);
  await page.goto(APP_URL);
  await page.waitForFunction(() => typeof navigateTo === 'function' && typeof medlesing !== 'undefined');
  return { page, close: () => ctx.close() };
}
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('pt_medlesing')));

e2e('Hjem: card lists readings with 3 workdays or fewer and overdue, hides completed and later ones', async () => {
  const { page, close } = await openApp([
    rec('over', '1001', { due: '2026-12-15' }),
    rec('tir', '1003', { due: '2026-12-22' }),            // 3 arbeidsdager
    rec('ons', '1004', { due: '2026-12-23' }),            // 4 → ikke med
    rec('done', '1005', { due: '2026-12-15', completed: true })
  ]);
  await page.evaluate(() => navigateTo('hjem'));
  await page.waitForFunction(() => !document.getElementById('home-medl-due').hidden);
  const rows = await page.locator('#home-medl-due-list .home-medl-due-row').evaluateAll((els) => els.map((e) => e.dataset.id));
  assert.deepEqual(rows, ['over', 'tir']);
  assert.match(await page.locator('#home-medl-due-list').textContent(), /2d forfalt/);
  assert.match(await page.locator('#home-medl-due-list').textContent(), /3 arb\.dager/);
  await page.locator('.home-medl-due-row[data-id="tir"]').click();
  await page.waitForFunction(() => document.getElementById('medl-detail-view').style.display === 'block');
  assert.equal(await page.inputValue('#medl-d-casenumber'), '1003');
  await close();
});

e2e('Hjem: no card when nothing is close', async () => {
  const { page, close } = await openApp([rec('a', '1', { due: '2027-01-30' })]);
  await page.evaluate(() => navigateTo('hjem'));
  await page.waitForFunction(() => document.getElementById('home-medl-out') !== null);
  assert.equal(await page.locator('#home-medl-due').isVisible(), false);
  await close();
});

e2e('migration: an old reading gets its date as due and stays editable', async () => {
  const { page, close } = await openApp([rec('old', '2001')], '10');
  const s = await stored(page);
  assert.equal(s[0].due, '2026-12-10');
  await close();
});

e2e('detail: case number, saksbehandler, date and due can be changed; undo restores', async () => {
  const { page, close } = await openApp([rec('m', '3001', { due: '2026-12-30' })]);
  await page.evaluate(() => navigateTo('medlesing/m'));
  await page.waitForFunction(() => document.getElementById('medl-detail-view').style.display === 'block');
  await page.fill('#medl-d-casenumber', '3002');
  await page.locator('#medl-d-casenumber').press('Tab');
  await page.selectOption('#medl-d-saksbehandler', 'Ola');
  await page.fill('#medl-d-due', '2026.12.31');
  await page.locator('#medl-d-due').press('Tab');
  let s = await stored(page);
  assert.equal(s[0].caseNumber, '3002');
  assert.equal(s[0].saksbehandler, 'Ola');
  assert.equal(s[0].due, '2026-12-31');
  // Frist før dato avvises, feltet settes tilbake
  await page.fill('#medl-d-due', '2026.12.01');
  await page.locator('#medl-d-due').press('Tab');
  assert.equal((await stored(page))[0].due, '2026-12-31');
  assert.equal(await page.inputValue('#medl-d-due'), '2026.12.31');
  // Angre siste endring (frist)
  await page.fill('#medl-d-due', '2027.01.05');
  await page.locator('#medl-d-due').press('Tab');
  await page.locator('#btn-undo-action').click();
  s = await stored(page);
  assert.equal(s[0].due, '2026-12-31');
  await close();
});

e2e('detail: the note is saved while typing, without leaving the field', async () => {
  const { page, close } = await openApp([rec('m', '4001', { due: '2026-12-30' })]);
  await page.evaluate(() => navigateTo('medlesing/m'));
  await page.waitForFunction(() => document.getElementById('medl-detail-view').style.display === 'block');
  await page.locator('#medl-d-notat').click();
  await page.keyboard.type('Mangler D2');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('pt_medlesing'))[0].notat === 'Mangler D2');
  // Fokus står fortsatt i feltet, teksten er urørt
  assert.equal(await page.evaluate(() => document.activeElement.id), 'medl-d-notat');
  await close();
});

e2e('delete can be undone', async () => {
  const { page, close } = await openApp([rec('m', '5001', { due: '2026-12-30' })]);
  await page.evaluate(() => dispatch('MEDLESING_DELETE', { id: 'm' }));
  assert.equal((await stored(page)).length, 0);
  await page.locator('#btn-undo-action').click();
  assert.equal((await stored(page))[0].id, 'm');
  await close();
});

e2e('new: due is required; ongoing duplicate blocked; completed duplicate needs a second click', async () => {
  const { page, close } = await openApp([rec('p', '6001', { due: '2026-12-30' }), rec('f', '6002', { due: '2026-12-11', completed: true })]);
  await page.evaluate(() => navigateTo('medlesing'));
  await page.locator('#btn-medl-new').click();
  await page.fill('#medl-new-casenumber', '6003');
  await page.selectOption('#medl-new-saksbehandler', 'Kari');
  await page.locator('#btn-medl-new-save').click();
  assert.match(await page.locator('#medl-new-error').textContent(), /Frist/);
  await page.fill('#medl-new-due', '2026.12.22');
  await page.fill('#medl-new-casenumber', '6001');
  await page.locator('#btn-medl-new-save').click();
  assert.match(await page.locator('#medl-new-error').textContent(), /pågående/);
  await page.fill('#medl-new-casenumber', '6002');
  await page.locator('#btn-medl-new-save').click();
  assert.match(await page.locator('#medl-new-error').textContent(), /fullført/);
  assert.equal((await stored(page)).length, 2);
  await page.locator('#btn-medl-new-save').click();
  const s = await stored(page);
  assert.equal(s.length, 3);
  assert.equal(s[2].due, '2026-12-22');
  await close();
});

e2e('list: ongoing first by due, with a Frist column', async () => {
  const { page, close } = await openApp([
    rec('f', '7001', { due: '2026-12-01', completed: true, date: '2026-12-15' }),
    rec('late', '7002', { due: '2027-01-20' }),
    rec('soon', '7003', { due: '2026-12-18' })
  ]);
  await page.evaluate(() => navigateTo('medlesing'));
  await page.waitForFunction(() => document.querySelectorAll('#medl-tbody tr').length === 3);
  const order = await page.locator('#medl-tbody tr').evaluateAll((trs) => trs.map((t) => t.dataset.id));
  assert.deepEqual(order, ['soon', 'late', 'f']);
  const ths = (await page.locator('#medl-list-view table').first().locator('thead th').allTextContents()).map((t) => t.trim());
  assert.ok(ths.includes('Frist'));
  await close();
});
