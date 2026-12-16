'use strict';
// Browser tests for the case list as a keyboard target (v4.122.0).
// NOT part of `npm test`; run: node --test --test-reporter=dot test/e2e/caseListKeys.e2e.js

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
function e2e(name, fn) { test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); }); }

const HIST = [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }];
const CASES = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, caseNumber: '2026100' + i, status: 'ny', dueDate: '2027-02-0' + (i + 1),
  title: 'Sak ' + id, notes: '', tags: '', createdAt: '2026-10-01T08:00:00.000Z', history: HIST, type: 'sak', duration: null, caseBuffer: null }));

async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((cs) => {
    if (window.name === '__seeded') return;
    window.name = '__seeded';
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify(cs));
  }, CASES);
  await page.goto(APP_URL + '#ny');
  await page.waitForSelector('#case-list .case-card');
  return { page, errors, close: () => ctx.close() };
}
const active = (p) => p.evaluate(() => { const a = document.activeElement; return a ? (a.dataset.id && a.classList.contains('case-card') ? 'card:' + a.dataset.id : a.className || a.tagName) : null; });

e2e('the list is one Tab stop', async () => {
  const s = await open();
  const r = await s.page.evaluate(() => ({
    zero: Array.from(document.querySelectorAll('#case-list [tabindex="0"]')).length,
    focusable: Array.from(document.querySelectorAll('#case-list .case-card, #case-list button')).filter((e) => e.tabIndex >= 0).length
  }));
  assert.deepEqual(r, { zero: 1, focusable: 1 });
  await s.page.focus('#case-list .case-card[data-id="a"]');
  await s.page.keyboard.press('ArrowDown');
  assert.equal(await active(s.page), 'card:b');
  await s.page.keyboard.press('End');
  assert.equal(await active(s.page), 'card:d');
  await s.page.keyboard.press('Home');
  assert.equal(await active(s.page), 'card:a');
  await s.page.keyboard.press('ArrowUp');
  assert.equal(await active(s.page), 'card:a');
  assert.deepEqual(s.errors, []);
  await s.close();
});

e2e('arrows and Enter are ignored while focus is in the ⏱ / ⋯ buttons', async () => {
  const s = await open();
  for (const sel of ['.btn-card-hist', '.btn-card-more']) {
    await s.page.focus('#case-list .case-card[data-id="a"] ' + sel);
    await s.page.keyboard.press('ArrowDown');
    assert.ok((await active(s.page)).indexOf('btn-card') !== -1, sel + ' keeps focus');
  }
  await s.page.keyboard.press('Enter');
  await s.page.waitForTimeout(150);
  assert.equal(await s.page.evaluate(() => activePage), 'ny', 'Enter on ⋯ did not open the case');
  await s.page.keyboard.press('Escape');
  await s.close();
});

e2e('«m» opens the menu and focuses the first item; arrows/Enter in the menu do not move rows or open the case; Esc closes and returns to the row', async () => {
  const s = await open();
  await s.page.focus('#case-list .case-card[data-id="b"]');
  await s.page.keyboard.press('m');
  assert.equal(await s.page.locator('.card-dropdown').count(), 1);
  assert.ok((await active(s.page)).indexOf('card-dropdown-item') !== -1);
  await s.page.keyboard.press('ArrowDown');
  assert.ok((await active(s.page)).indexOf('card-dropdown-item') !== -1 || (await active(s.page)).indexOf('btn') !== -1, 'focus stayed in the menu');
  assert.equal(await s.page.evaluate(() => activePage), 'ny');
  await s.page.keyboard.press('Escape');
  assert.equal(await s.page.locator('.card-dropdown').count(), 0);
  assert.equal(await active(s.page), 'card:b');
  await s.close();
});

e2e('Tab out of an open menu closes it', async () => {
  const s = await open();
  await s.page.focus('#case-list .case-card[data-id="b"]');
  await s.page.keyboard.press('m');
  await s.page.keyboard.press('Tab');
  assert.equal(await s.page.locator('.card-dropdown').count(), 0);
  const landed = await s.page.evaluate(() => {
    const a = document.activeElement;
    return { inList: !!a.closest('#case-list'), cls: a.className || a.tagName };
  });
  assert.equal(landed.inList, false, 'focus left the list, landed on ' + landed.cls);
  await s.close();
});

e2e('Enter on a row opens the case', async () => {
  const s = await open();
  await s.page.focus('#case-list .case-card[data-id="c"]');
  await s.page.keyboard.press('Enter');
  await s.page.waitForFunction(() => activePage === 'sak' && activeSakId === 'c');
  await s.close();
});

e2e('focus stays on the same case id after a re-render, and nearest row when it is gone', async () => {
  const s = await open();
  await s.page.focus('#case-list .case-card[data-id="c"]');
  await s.page.evaluate(() => render());
  assert.equal(await active(s.page), 'card:c');
  assert.equal(await s.page.evaluate(() => document.querySelector('#case-list .case-card[tabindex="0"]').dataset.id), 'c');
  await s.page.evaluate(() => { cases = cases.filter((x) => x.id !== 'c'); render(); });
  assert.equal(await active(s.page), 'card:d', 'same position');
  await s.close();
});

e2e('Historikk is in the ⋯ menu and returns focus to the row', async () => {
  const s = await open();
  await s.page.focus('#case-list .case-card[data-id="a"]');
  await s.page.keyboard.press('m');
  assert.match(await s.page.locator('.card-dropdown .btn-hist-item').innerText(), /Historikk/);
  await s.page.keyboard.press('Enter');
  await s.page.waitForSelector('#history-backdrop.open, #history-backdrop[aria-hidden="false"]', { timeout: 3000 }).catch(() => {});
  await s.page.keyboard.press('Escape');
  await s.page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('case-card'));
  assert.equal(await active(s.page), 'card:a');
  await s.close();
});

e2e('choosing a menu item that re-renders the list leaves focus on the same row', async () => {
  const s = await open();
  await s.page.focus('#case-list .case-card[data-id="b"]');
  await s.page.keyboard.press('m');
  await s.page.focus('.card-dropdown .btn-active-toggle');
  await s.page.keyboard.press('Enter');
  await s.page.waitForFunction(() => document.querySelector('#case-list .case-card[data-id="b"].is-active-case'));
  assert.equal(await active(s.page), 'card:b');
  await s.close();
});

e2e('capital M (Caps Lock / Shift) also opens the menu', async () => {
  const s = await open();
  await s.page.focus('#case-list .case-card[data-id="a"]');
  await s.page.keyboard.press('Shift+M');
  assert.equal(await s.page.locator('.card-dropdown').count(), 1);
  await s.close();
});
