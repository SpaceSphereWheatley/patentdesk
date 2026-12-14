'use strict';
// Browser tests for «⇄ Planlegg» on Hjem: the proposal is shown in the same
// timeline, a click keeps a case where it is, «Bruk» saves and «Angre» undoes.
// NOT part of `npm test`; run with: node --test test/e2e/*.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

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

const mk = (id, n, status, due, extra) => Object.assign({
  id, caseNumber: n, status, dueDate: due, title: 'Sak ' + n, notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: 'sak', duration: null, caseBuffer: null
}, extra);

// Tirsdag 1. desember 2026 (som i mockupen)
const CASES = [
  mk('o', 'O-114', 'ny', '2026-12-04', { type: 'oppdrag', duration: 2 }),
  mk('a', '26/04512', 'ny', '2026-12-18'),
  mk('b', '25/09931', 'viderebehandling', '2026-12-16'),
  mk('f', '25/08877', 'fristarkiv', '2026-12-15'),
  mk('c', '26/04788', 'ny', '2027-01-15'),
  mk('d', '26/05012', 'ny', '2027-01-22')
];

async function openApp(cases) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date('2026-12-01T09:00:00') });
  await page.goto(APP_URL);
  await page.evaluate((cs) => {
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '9');
    localStorage.setItem('pt_cases', cs);
    localStorage.setItem('pt_tl_view', JSON.stringify({ home: { horizon: 90, axisMode: 'week', typeFilter: ['ny', 'viderebehandling', 'fristarkiv', 'oppdrag'] } }));
  }, JSON.stringify(cases));
  await page.reload();
  await page.waitForTimeout(250);
  return { page, close: () => ctx.close() };
}
const strip = (p) => p.locator('#home-tl-host .tl-plan-strip');
const buffers = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('pt_cases')).reduce((o, c) => { o[c.id] = c.caseBuffer; return o; }, {}));

e2e('Planlegg shows the proposal in the Hjem timeline and locks the horizon and types', async () => {
  const { page, close } = await openApp(CASES);
  assert.equal(await strip(page).isVisible(), false);
  await page.click('#home-tl-host .tl-plan-btn');
  await page.waitForTimeout(150);
  assert.equal(await strip(page).isVisible(), true);
  assert.match(await strip(page).innerText(), /flyttes/);
  assert.ok(await page.locator('#home-timeline .tl-bar-plan-moved').count() >= 1);
  assert.ok(await page.locator('#home-timeline .tl-plan-ghost').count() >= 1);
  assert.equal(await page.locator('#home-tl-host [data-tl-horizon="90"]').isDisabled(), true);
  assert.equal(await page.locator('#home-tl-host .tl-type-chip').first().isDisabled(), true);
  assert.equal(await page.locator('#home-timeline .tl-bar.draggable').count(), 0);
  if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT });
  // Ingenting er lagret ennå
  assert.deepEqual(Object.values(await buffers(page)).filter((b) => b != null), []);
  await close();
});

e2e('Clicking a moved bar keeps it; the list shows it and can move it again', async () => {
  const { page, close } = await openApp(CASES);
  await page.click('#home-tl-host .tl-plan-btn');
  await page.waitForTimeout(150);
  const key = await page.locator('#home-timeline .tl-bar-plan-moved').first().getAttribute('data-plan-key');
  await page.locator('#home-timeline .tl-bar[data-plan-key="' + key + '"]').click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#home-timeline .tl-bar-plan-kept[data-plan-key="' + key + '"]').count(), 1);
  await page.click('#home-tl-host [data-plan-act="list"]');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#home-tl-host .tl-plan-list').isVisible(), true);
  await page.click('#home-tl-host [data-feature="plan-unkeep"]');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#home-timeline .tl-bar-plan-kept').count(), 0);
  await close();
});

e2e('Bruk saves the buffers in one go, and Angre restores all of them', async () => {
  const { page, close } = await openApp(CASES);
  await page.click('#home-tl-host .tl-plan-btn');
  await page.waitForTimeout(150);
  const moved = await page.locator('#home-timeline .tl-bar-plan-moved').count();
  await page.click('#home-tl-host [data-plan-act="apply"]');
  await page.waitForTimeout(200);
  assert.equal(await strip(page).isVisible(), false);
  const after = await buffers(page);
  assert.equal(Object.values(after).filter((b) => b != null).length, moved);
  assert.match(await page.locator('#undo-toast').innerText(), /planlagt på nytt/);
  await page.click('#btn-undo-action');
  await page.waitForTimeout(200);
  assert.deepEqual(Object.values(await buffers(page)).filter((b) => b != null), []);
  await close();
});

e2e('Avbryt and Esc end the proposal without changing anything', async () => {
  const { page, close } = await openApp(CASES);
  await page.click('#home-tl-host .tl-plan-btn');
  await page.waitForTimeout(100);
  await page.click('#home-tl-host [data-plan-act="cancel"]');
  await page.waitForTimeout(100);
  assert.equal(await strip(page).isVisible(), false);
  await page.click('#home-tl-host .tl-plan-btn');
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  assert.equal(await strip(page).isVisible(), false);
  assert.equal(await page.locator('#home-tl-host [data-tl-horizon="90"]').isDisabled(), false);
  assert.deepEqual(Object.values(await buffers(page)).filter((b) => b != null), []);
  await close();
});

e2e('The menu changes the mode and recalculates an open proposal', async () => {
  const { page, close } = await openApp(CASES);
  await page.click('#home-tl-host .tl-plan-btn');
  await page.waitForTimeout(100);
  const lateText = await strip(page).innerText();
  await page.click('#home-tl-host .tl-plan-caret');
  await page.check('#home-tl-host input[name="tl-plan-mode"][value="early"]');
  await page.waitForTimeout(150);
  assert.equal(await strip(page).isVisible(), true);
  assert.notEqual(await strip(page).innerText(), lateText);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pt_plan_rules')).mode), 'early');
  await close();
});

e2e('A backlog that cannot be cleared within the horizon turns the strip yellow', async () => {
  const many = [];
  for (let i = 0; i < 30; i++) many.push(mk('v' + i, 'V' + i, 'viderebehandling', '2026-11-' + String(1 + i % 28).padStart(2, '0')));
  const { page, close } = await openApp(many);
  await page.click('#home-tl-host .tl-plan-btn');
  await page.waitForTimeout(200);
  assert.equal(await strip(page).evaluate((el) => el.classList.contains('is-warn')), true);
  assert.match(await strip(page).innerText(), /Bruk likevel/);
  await close();
});

e2e('Esc with a bar popup open closes the popup first, then the proposal', async () => {
  const { page, close } = await openApp(CASES);
  await page.click('#home-tl-host .tl-plan-btn');
  await page.waitForTimeout(150);
  await page.locator('#home-timeline .tl-bar-plan-moved').first().focus();
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.tl-popup').isVisible(), true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.tl-popup').isVisible(), false);
  assert.equal(await strip(page).isVisible(), true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  assert.equal(await strip(page).isVisible(), false);
  await close();
});

e2e('«Prio uten 3-månedersgrense» is greyed out at once when Ny is unticked in the open menu', async () => {
  const { page, close } = await openApp(CASES);
  await page.click('#home-tl-host .tl-plan-caret');
  const prio = page.locator('#home-tl-host [data-plan-prio-free]');
  assert.equal(await prio.isDisabled(), false);
  await page.uncheck('#home-tl-host [data-plan-movable="ny"]');
  assert.equal(await prio.isDisabled(), true);
  assert.equal(await prio.evaluate((e) => e.closest('label').classList.contains('is-disabled')), true);
  await page.check('#home-tl-host [data-plan-movable="ny"]');
  assert.equal(await prio.isDisabled(), false);
  await close();
});
