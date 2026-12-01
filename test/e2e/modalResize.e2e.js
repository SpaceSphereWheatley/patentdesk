'use strict';
// Browser tests for the resizable large dialogs («Legg til sak» and
// «Rediger sjekkliste-mal»): the dialog stays centred while an edge follows
// the pointer, the size is remembered, double-click resets it, arrow keys
// resize it, and narrow windows get the standard size without handles.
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

async function openPage(viewport) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', '[]');
  });
  await page.goto(APP_URL);
  return { ctx, page };
}

const ADD = '#modal-backdrop .modal';
const CLE = '#cle-backdrop .modal';
async function openAdd(page) {
  await page.evaluate(() => openModal(null));
  await page.waitForTimeout(400); // åpningsanimasjonen
}
async function box(page, sel) { return page.locator(sel).boundingBox(); }
async function stored(page) { return page.evaluate(() => JSON.parse(localStorage.getItem('pt_modal_size'))); }

e2e('dragging the right edge widens the dialog symmetrically, the edge follows the pointer', async () => {
  const { ctx, page } = await openPage();
  await openAdd(page);
  const b0 = await box(page, ADD);
  const h = await box(page, ADD + ' .mr-e');
  const x = h.x + h.width / 2, y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 4 });
  await page.mouse.move(x + 100, y, { steps: 4 });
  const mid = await box(page, ADD);
  assert.ok(Math.abs(mid.width - (b0.width + 200)) <= 1, 'width ' + mid.width);
  assert.ok(Math.abs((mid.x + mid.width / 2) - (b0.x + b0.width / 2)) <= 1, 'centred while dragging');
  assert.ok(Math.abs((mid.x + mid.width) - (x + 100)) <= 6, 'edge under the pointer');
  await page.mouse.up();
  const s = await stored(page);
  assert.ok(s.add && Math.abs(s.add.w - (b0.width + 200)) <= 1);
  assert.equal(s.cle, undefined, 'only the changed dialog is stored');
  // Dialogen er fortsatt åpen etter at draget slapp utenfor den
  assert.ok(await page.locator('#modal-backdrop.open').count());
  await ctx.close();
});

e2e('the size is remembered after a reload, and double-click resets it', async () => {
  const { ctx, page } = await openPage();
  await page.evaluate(() => localStorage.setItem('pt_modal_size', JSON.stringify({ add: { w: 900, h: 600 } })));
  await page.reload();
  await openAdd(page);
  let b = await box(page, ADD);
  assert.equal(Math.round(b.width), 900);
  assert.equal(Math.round(b.height), 600);
  assert.ok(Math.abs((b.x + b.width / 2) - 700) <= 1, 'centred horizontally');
  assert.ok(Math.abs((b.y + b.height / 2) - 450) <= 1, 'centred vertically');
  await page.locator(ADD + ' .mr-s').dblclick();
  b = await box(page, ADD);
  assert.ok(b.width <= 600, 'back to default width');
  assert.equal(await stored(page), null, 'entry removed');
  await ctx.close();
});

e2e('bottom edge on the checklist editor grows the height, centred vertically', async () => {
  const { ctx, page } = await openPage();
  await page.evaluate(() => { _cleKind = 'sak'; renderCle(); openBackdrop('cle-backdrop'); });
  await page.waitForTimeout(400);
  const b0 = await box(page, CLE);
  const h = await box(page, CLE + ' .mr-s');
  const x = h.x + h.width / 2, y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 50, { steps: 4 });
  await page.mouse.up();
  const b1 = await box(page, CLE);
  assert.ok(Math.abs(b1.height - (b0.height - 100)) <= 1, 'height ' + b1.height);
  assert.ok(Math.abs((b1.y + b1.height / 2) - (b0.y + b0.height / 2)) <= 1, 'centred');
  assert.ok((await stored(page)).cle);
  await ctx.close();
});

e2e('arrow keys on a handle resize by 20 px, Shift by 100 px', async () => {
  const { ctx, page } = await openPage();
  await openAdd(page);
  const b0 = await box(page, ADD);
  await page.locator(ADD + ' .mr-w').focus();
  await page.keyboard.press('ArrowLeft');
  let b = await box(page, ADD);
  assert.ok(Math.abs(b.width - (b0.width + 20)) <= 1);
  await page.keyboard.press('Shift+ArrowRight');
  b = await box(page, ADD);
  assert.ok(Math.abs(b.width - (b0.width - 80)) <= 1);
  await ctx.close();
});

e2e('the size is clamped to the window, and the saved value is kept', async () => {
  const { ctx, page } = await openPage({ width: 1000, height: 700 });
  await page.evaluate(() => localStorage.setItem('pt_modal_size', JSON.stringify({ add: { w: 1400, h: 900 } })));
  await openAdd(page);
  const b = await box(page, ADD);
  assert.equal(Math.round(b.width), 960);
  assert.equal(Math.round(b.height), 644);
  assert.deepEqual((await stored(page)).add, { w: 1400, h: 900 });
  await ctx.close();
});

e2e('narrow windows: no handles and the standard size', async () => {
  const { ctx, page } = await openPage({ width: 500, height: 800 });
  await page.evaluate(() => localStorage.setItem('pt_modal_size', JSON.stringify({ add: { w: 900, h: 600 } })));
  await openAdd(page);
  assert.equal(await page.locator(ADD + ' .mr-e').isVisible(), false);
  const b = await box(page, ADD);
  assert.ok(b.width <= 500 * 0.92 + 1, 'width ' + b.width);
  await ctx.close();
});

e2e('corrupt stored data opens the dialog at the standard size', async () => {
  const { ctx, page } = await openPage();
  await page.evaluate(() => localStorage.setItem('pt_modal_size', '{not json'));
  await openAdd(page);
  const b = await box(page, ADD);
  assert.ok(b.width <= 600 && b.width > 500);
  await ctx.close();
});
