'use strict';
// Browser tests for the checklist warning when a case is sent out: shown in the
// dialogs already used, never blocking. Run with: node --test test/e2e/*.e2e.js
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');
const { CASE_ID } = h;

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
const open = async (opts) => {
  const s = await h.openCase(browser, 1440, opts);
  await s.page.evaluate(() => window.scrollTo(0, 0)); // sakshodet med knappene er synlig
  return s;
};
const tickAll = (p) => p.evaluate((id) => {
  const d = loadSakData(id); d.checklist = {};
  getChecklistTemplate().forEach((g) => g.items.forEach((i) => { d.checklist[i.id] = true; }));
  saveSakData(id, d);
}, CASE_ID);
const addReader = (p) => p.evaluate(() => dispatch('MEDLESER_ADD', { name: 'Kari' }));
const status = (p) => p.evaluate(() => cases[0].status);

e2e('Send til medlesing: the warning lists open groups, does not block, and is absent when editing', async () => {
  const s = await open(); const p = s.page;
  await addReader(p);
  const before = await p.evaluate((id) => localStorage.getItem('pt_sak_' + id), CASE_ID);
  await p.click('#btn-sak-forward');
  assert.equal(await p.locator('#medl-send-warn').isVisible(), true);
  assert.deepEqual(await p.locator('#medl-send-warn li').allTextContents(),
    ['Forberedelse: 9 av 9 gjenstår', 'Gransking: 17 av 17 gjenstår', 'Rapport: 7 av 7 gjenstår']);
  await p.click('#btn-medl-send-confirm');
  assert.equal(await p.evaluate(() => medlLog.length), 1);
  assert.equal(await p.evaluate((id) => localStorage.getItem('pt_sak_' + id), CASE_ID), before, 'case details unchanged');
  await p.evaluate((id) => openMedlSendModal(id), CASE_ID);
  assert.equal(await p.locator('#medl-send-warn').isVisible(), false);
  await s.close();
});

e2e('Brev sendt from Ny: warned in the dialog, not again in the deadline dialog, and sent anyway', async () => {
  const s = await open(); const p = s.page;
  await p.evaluate((id) => runStatusTransition(id, 'fristarkiv'), CASE_ID);
  await p.click('#btn-complete-confirm');
  assert.equal(await p.locator('#tag-send-warn').isVisible(), true);
  await p.click('#btn-tag-confirm');
  assert.equal(await p.locator('#frist-send-warn').isVisible(), false);
  await p.click('#btn-frist-confirm');
  assert.equal(await status(p), 'fristarkiv');
  await s.close();
});

e2e('no warning when all is ticked, or when a Ny case is closed', async () => {
  const s = await open(); const p = s.page;
  await p.evaluate((id) => runStatusTransition(id, 'avsluttet'), CASE_ID);
  assert.equal(await p.locator('#tag-backdrop').isVisible(), true);
  assert.equal(await p.locator('#tag-send-warn').isVisible(), false);
  await p.click('#btn-tag-cancel');
  await tickAll(p);
  await p.evaluate((id) => runStatusTransition(id, 'fristarkiv', { skipConfirm: true }), CASE_ID);
  assert.equal(await p.locator('#tag-send-warn').isVisible(), false);
  await s.close();
});

e2e('Viderebehandling: Avgjør warns about the reply checklist; the direct way warns in the deadline dialog', async () => {
  const s = await open({ status: 'viderebehandling' }); const p = s.page;
  await p.click('#btn-sak-forward');
  assert.match(await p.locator('#videre-send-warn').textContent(), /Svar – runde \d+: 4 av 4 gjenstår/);
  await p.click('#btn-videre-fristarkiv');
  assert.equal(await p.locator('#frist-backdrop').isVisible(), true);
  assert.equal(await p.locator('#frist-send-warn').isVisible(), false, 'already warned');
  await p.click('#btn-frist-cancel');
  await p.evaluate((id) => runStatusTransition(id, 'fristarkiv'), CASE_ID);
  assert.equal(await p.locator('#frist-send-warn').isVisible(), true);
  await p.click('#btn-frist-confirm');
  assert.equal(await status(p), 'fristarkiv');
  await s.close();
});

e2e('a group name from the template is shown as text', async () => {
  const s = await open(); const p = s.page;
  await addReader(p);
  await p.evaluate((id) => {
    saveChecklistTemplate([{ phase: '<img src=x onerror="window.__pwned=1">', items: [{ id: 'q', label: 'Q', type: 'check' }] }]);
    openMedlSendModal(id);
  }, CASE_ID);
  assert.equal(await p.locator('#medl-send-warn img').count(), 0);
  assert.match(await p.locator('#medl-send-warn').textContent(), /<img src=x/);
  assert.equal(await p.evaluate(() => window.__pwned), undefined);
  await s.close();
});

e2e('every way to Brev sendt from Ny shows the warning: main button, status menu, ⋯ menu', async () => {
  const s = await open(); const p = s.page;
  const warned = async (how) => {
    await p.waitForSelector('#tag-backdrop.open');
    assert.equal(await p.locator('#tag-send-warn').isVisible(), true, how);
    await p.click('#btn-tag-cancel');
  };
  await p.click('#btn-sak-more');
  await p.click('.btn-send-no-medl');
  await warned('row menu');
  await p.click('#sak-status-chip');
  await p.click('#sak-status-btns [data-status="fristarkiv"]');
  await warned('status menu');
  // Etter medlesing er «Brev sendt» hovedknappen
  await addReader(p);
  await p.evaluate((id) => { dispatch('MEDL_SEND', { id, reader: 'Kari', sent: '2026-12-01' }); dispatch('MEDL_RETURN', { id }); renderSak(id); }, CASE_ID);
  await p.click('#btn-sak-forward');
  await warned('main button');
  await s.close();
});

e2e('Viderebehandling: the status menu goes to the deadline dialog with the warning', async () => {
  const s = await open({ status: 'viderebehandling' }); const p = s.page;
  await p.click('#sak-status-chip');
  await p.click('#sak-status-btns [data-status="fristarkiv"]');
  assert.equal(await p.locator('#frist-send-warn').isVisible(), true);
  await s.close();
});
