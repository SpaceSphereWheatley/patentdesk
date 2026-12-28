'use strict';
// Browser tests for «Konklusjon-mal» (Innstillinger).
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
const F = (id, i) => '#concl-fields textarea[data-field="' + id + '"]' + (i == null ? '' : '[data-i="' + i + '"]');
const isOpen = (p) => p.evaluate(() => document.getElementById('concl-backdrop').classList.contains('open'));
async function openEditor(page) {
  await page.evaluate(() => {
    window.navigateTo('innstillinger');
    const b = document.getElementById('btn-concl-tpl-open');
    const pane = b.closest('[id^="settings-pane-"]');
    if (pane) document.getElementById('settings-tab-' + pane.id.replace('settings-pane-', '')).click();
  });
  await page.click('#btn-concl-tpl-open');
  await page.waitForSelector('#concl-backdrop.open');
}

e2e('endre, se eksempelet, lagre, og kopier på saken; overlever omlasting', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await openEditor(page);
  await page.fill(F('notNovel', 0), '{k} er kjent <b>x</b>');
  assert.match(await page.textContent('#concl-preview'), /Krav 1 er kjent <b>x<\/b>/);
  assert.equal(await page.locator('#concl-preview span b').count(), 0, 'HTML tegnes som tekst');
  await page.click('#btn-concl-tpl-save');
  assert.equal(await isOpen(page), false);
  assert.equal(await page.textContent('#concl-settings-summary'), 'Egen tekst: norsk');
  await page.reload();
  await page.evaluate((id) => {
    window.navigateTo('sak/' + id);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } });
  }, h.CASE_ID || 'e2enotes');
  await page.click('#btn-concl-no');
  await page.waitForFunction(() => /^Krav 2 er kjent <b>x<\/b>, og krav 1/.test(window.__copied || ''));
  assert.equal(await page.locator('.copied-toast-text b').count(), 0);
  await close();
});

e2e('uten {k} kan du ikke lagre; editoren går til språket og feltet med feilen', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await openEditor(page);
  await page.fill(F('noStep', 1), 'uten krav');
  await page.click('[data-concl-lang="en"]');
  await page.click('#btn-concl-tpl-save');
  assert.equal(await isOpen(page), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('pt_conclusion_tpl')), null);
  assert.equal(await page.getAttribute('[data-concl-lang="no"]', 'aria-pressed'), 'true');
  assert.deepEqual(await page.evaluate(() => { const a = document.activeElement; return [a.dataset.field, a.dataset.i, a.getAttribute('aria-invalid')]; }), ['noStep', '1', 'true']);
  assert.match(await page.textContent('#concl-status'), /\{k\}/);
  await page.fill(F('noStep', 1), '{k} mangler det');
  assert.equal(await page.getAttribute(F('noStep', 1), 'aria-invalid'), 'false');
  await page.click('#btn-concl-tpl-save');
  assert.equal(await isOpen(page), false);
  await close();
});

e2e('bytte av språk beholder endringene; Tilbakestill gjelder bare språket du ser; Avbryt lagrer ikke', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await openEditor(page);
  await page.fill(F('end'), 'Norsk slutt');
  await page.click('[data-concl-lang="en"]');
  await page.fill(F('end'), 'English end');
  await page.click('#btn-concl-tpl-reset');
  assert.equal(await page.inputValue(F('end')), '[Additional info here]');
  await page.click('[data-concl-lang="no"]');
  assert.equal(await page.inputValue(F('end')), 'Norsk slutt');
  await page.click('#btn-concl-tpl-cancel');
  assert.equal(await page.evaluate(() => localStorage.getItem('pt_conclusion_tpl')), null);
  await page.click('#btn-concl-tpl-open');
  assert.equal(await page.inputValue(F('end')), '[Tilleggsinformasjon her]');
  await close();
});

e2e('dialogen får plass, og knappene er synlige, også på smal og lav skjerm', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await openEditor(page);
  for (const [width, height] of [[1400, 900], [1100, 600], [420, 700]]) {
    await page.setViewportSize({ width, height });
    const r = await page.evaluate(() => {
      const m = document.querySelector('#concl-backdrop .modal').getBoundingClientRect(), s = document.getElementById('btn-concl-tpl-save').getBoundingClientRect();
      const b = document.getElementById('concl-fields').parentElement;
      return { l: m.left, r: m.right, b: s.bottom, sr: s.right, over: b.scrollWidth - b.clientWidth, fields: b.clientHeight };
    });
    assert.ok(r.l >= 0 && r.r <= width && r.b <= height && r.sr <= r.r && r.over <= 0 && r.fields >= 120, width + ': ' + JSON.stringify(r));
  }
  await close();
});

e2e('eksport og import tar malen med, og Slett alt fjerner den', async () => {
  const { page, close } = await h.openCase(browser, 1400);
  await openEditor(page);
  await page.fill(F('end'), 'Min slutt');
  await page.click('#btn-concl-tpl-save');
  const r = await page.evaluate(() => {
    const file = JSON.parse(JSON.stringify(window.makeExportPayload()));
    window.dispatch('DATA_DELETE_ALL', { scope: 'browser' });
    const gone = [localStorage.getItem('pt_conclusion_tpl'), document.getElementById('concl-settings-summary').textContent];
    const now = () => [(JSON.parse(localStorage.getItem('pt_conclusion_tpl')) || { no: {} }).no.end || null, document.getElementById('concl-settings-summary').textContent];
    window.dispatch('DATA_IMPORT', { mode: 'replace', data: file });
    const back = now();
    window.dispatch('DATA_IMPORT', { mode: 'replace', data: Object.assign({}, file, { conclusionTemplate: null }) });
    return { sent: file.conclusionTemplate.no.end, gone, back, std: now() };
  });
  assert.deepEqual(r, { sent: 'Min slutt', gone: [null, 'Standardtekst'], back: ['Min slutt', 'Egen tekst: norsk'], std: [null, 'Standardtekst'] });
  await close();
});
