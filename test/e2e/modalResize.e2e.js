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

// ── Review-runde 1 ────────────────────────────────────────────

// AC 8 / funn 1: topp, tidslinje, faner og bunnlinje står inne i dialogen ved minste størrelse
e2e('at the smallest size the footer stays inside «Legg til sak»', async () => {
  const { ctx, page } = await openPage();
  await page.evaluate(() => localStorage.setItem('pt_modal_size', JSON.stringify({ add: { w: 420, h: 320 } })));
  for (const tab of ['#modal-tab-bulk', '#modal-tab-sak']) {
    await openAdd(page);
    await page.click(tab);
    const m = await box(page, ADD);
    const f = await box(page, ADD + ' .modal-footer');
    assert.ok(f.y + f.height <= m.y + m.height + 0.5, tab + ': footer bottom ' + (f.y + f.height) + ' > dialog bottom ' + (m.y + m.height));
    const body = await page.locator(ADD + ' .modal-body-scroll:visible').boundingBox();
    assert.ok(body.height >= 90, tab + ': room for the scrolling body (' + body.height + ')');
    await page.evaluate(() => closeModal());
  }
  await ctx.close();
});

// Funn 3: en sidekant endrer bare bredden; høyden følger fortsatt innholdet
e2e('dragging a side edge stores only the width', async () => {
  const { ctx, page } = await openPage();
  await openAdd(page);
  const h = await box(page, ADD + ' .mr-w');
  const x = h.x + h.width / 2, y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y + 30, { steps: 4 });
  await page.mouse.up();
  assert.deepEqual(Object.keys((await stored(page)).add), ['w']);
  assert.equal(await page.locator(ADD).evaluate((el) => el.style.height), '');
  await ctx.close();
});

// AC 4: en åpen dialog krympes når vinduet blir mindre; den lagrede størrelsen står
e2e('an open dialog shrinks with the window, the saved size is kept', async () => {
  const { ctx, page } = await openPage();
  await page.evaluate(() => localStorage.setItem('pt_modal_size', JSON.stringify({ cle: { w: 1200, h: 800 } })));
  await page.evaluate(() => { _cleKind = 'sak'; renderCle(); openBackdrop('cle-backdrop'); });
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 900, height: 600 });
  await page.waitForTimeout(400);
  const b = await box(page, CLE);
  assert.equal(Math.round(b.width), 864);
  assert.equal(Math.round(b.height), 552);
  assert.ok(Math.abs((b.x + b.width / 2) - 450) <= 1 && Math.abs((b.y + b.height / 2) - 300) <= 1, 'centred');
  assert.deepEqual((await stored(page)).cle, { w: 1200, h: 800 });
  await ctx.close();
});

// AC 1: sjekkliste-editoren åpnes i lagret størrelse, midt på
e2e('the checklist editor opens centred at its saved size', async () => {
  const { ctx, page } = await openPage();
  await page.evaluate(() => localStorage.setItem('pt_modal_size', JSON.stringify({ cle: { w: 800, h: 500 } })));
  await page.evaluate(() => { _cleKind = 'sak'; renderCle(); openBackdrop('cle-backdrop'); });
  await page.waitForTimeout(400);
  const b = await box(page, CLE);
  assert.equal(Math.round(b.width), 800);
  assert.equal(Math.round(b.height), 500);
  assert.ok(Math.abs((b.x + b.width / 2) - 700) <= 1 && Math.abs((b.y + b.height / 2) - 450) <= 1);
  await ctx.close();
});

// AC 7 / funn 4: håndtakene er separatorer med navn og verdi, og kan nås med Tab
e2e('handles are focusable separators with a label and a value', async () => {
  const { ctx, page } = await openPage();
  await openAdd(page);
  const attrs = await page.locator(ADD + ' .mr-handle').evaluateAll((els) => els.map((el) => ({
    edge: el.dataset.mrEdge, role: el.getAttribute('role'), tab: el.tabIndex, label: el.getAttribute('aria-label'),
    now: Number(el.getAttribute('aria-valuenow')), min: Number(el.getAttribute('aria-valuemin')),
    max: Number(el.getAttribute('aria-valuemax')) })));
  const m = await page.locator(ADD).evaluate((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
  assert.deepEqual(attrs.map((a) => a.edge).sort(), ['e', 's', 'se', 'sw', 'w']);
  attrs.forEach((a) => {
    assert.equal(a.role, 'separator');
    assert.equal(a.tab, 0);
    assert.ok(a.label && a.label.length > 10);
    assert.equal(a.now, a.edge === 's' ? m.h : m.w, a.edge);
    assert.ok(a.min <= a.now && a.now <= a.max, a.edge);
  });
  // Nedre kant: piltast ned gjør dialogen 20 px høyere, og verdien følger
  const s = page.locator(ADD + ' .mr-s');
  await s.focus();
  await page.keyboard.press('ArrowDown');
  const h2 = await page.locator(ADD).evaluate((el) => el.offsetHeight);
  assert.ok(Math.abs(h2 - (m.h + 20)) <= 1, 'height ' + h2);
  assert.equal(Number(await s.getAttribute('aria-valuenow')), h2);
  // Hjørnet: høyre pil endrer bredden, ned endrer høyden
  await page.locator(ADD + ' .mr-se').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const m3 = await page.locator(ADD).evaluate((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
  assert.ok(Math.abs(m3.w - (m.w + 20)) <= 1 && Math.abs(m3.h - (h2 + 20)) <= 1);
  await ctx.close();
});

// AC 10: body-klassen som hindrer tekstmarkering og holder markøren, settes og fjernes
e2e('the dragging class is set during a drag and removed afterwards', async () => {
  const { ctx, page } = await openPage();
  await openAdd(page);
  const h = await box(page, ADD + ' .mr-se');
  const x = h.x + h.width / 2, y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y + 20, { steps: 2 });
  const during = await page.evaluate(() => document.body.className);
  assert.match(during, /\bmr-dragging\b/);
  assert.match(during, /\bmr-dragging-se\b/);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).userSelect), 'none');
  await page.mouse.up();
  assert.doesNotMatch(await page.evaluate(() => document.body.className), /mr-dragging/);
  await ctx.close();
});

// AC 8: tidslinjen i «Legg til sak» følger den nye bredden
e2e('the preview timeline fills the new width', async () => {
  const { ctx, page } = await openPage();
  await openAdd(page);
  const w0 = await page.locator('#modal-tl-scroll').evaluate((el) => el.clientWidth);
  await page.locator(ADD + ' .mr-e').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  const w1 = await page.locator('#modal-tl-scroll').evaluate((el) => el.clientWidth);
  assert.ok(Math.abs(w1 - (w0 + 200)) <= 2, w0 + ' → ' + w1);
  await ctx.close();
});
