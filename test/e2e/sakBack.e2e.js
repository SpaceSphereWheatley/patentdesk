'use strict';
// Browser test: the "Tilbake" button on the case page must always leave the
// case, also when the case was opened straight from the address (no earlier
// page in the history). NOT part of `npm test`.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

let chromium = null, browser = null, skipReason = null;
try { ({ chromium } = require('playwright')); } catch (e) { skipReason = 'playwright not installed'; }
before(async () => {
  if (skipReason) return;
  try { browser = await chromium.launch(); }
  catch (e) { skipReason = 'Chromium could not be launched: ' + String(e.message || e).split('\n')[0]; }
});
after(async () => { if (browser) await browser.close(); });
function e2e(name, fn) { test(name, async (t) => { if (skipReason) { t.skip(skipReason); return; } await fn(t); }); }

const { APP_URL: APP, serveApp } = require('./appOrigin'); // http, ikke file:// (se appOrigin.js)
const CASE = {
  id: 'backcase', caseNumber: '20261301', status: 'ny', dueDate: '2026-12-15', title: 'Tilbake-sak', notes: '', tags: '',
  createdAt: '2026-10-01T08:00:00.000Z', history: [{ status: 'ny', date: '2026-10-01T08:00:00.000Z' }],
  type: 'sak', duration: null, caseBuffer: null
};

async function newPage(url) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  await page.addInitScript((cs) => {
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify([cs]));
  }, CASE);
  await page.goto(url);
  await page.waitForTimeout(150);
  return { page, close: () => ctx.close() };
}
const hash = (p) => p.evaluate(() => location.hash);

e2e('Tilbake after opening the case from a list goes back to that list', async () => {
  const s = await newPage(APP + '#alle-saker');
  await s.page.evaluate(() => navigateTo('sak/backcase'));
  assert.match(await hash(s.page), /^#sak\//);
  await s.page.click('#btn-sak-back');
  await s.page.waitForTimeout(150);
  assert.equal(await hash(s.page), '#alle-saker');
  await s.close();
});

e2e('Tilbake on a case opened straight from the address leaves the case (no history to go back to)', async () => {
  const s = await newPage(APP + '#sak/20261301');
  assert.equal(await s.page.locator('#view-sak').isVisible(), true, 'the case page is open');
  await s.page.click('#btn-sak-back');
  await s.page.waitForTimeout(200);
  assert.equal(await s.page.locator('#view-sak').isVisible(), false, 'the case page is closed');
  assert.equal(await hash(s.page), '#hjem');
  await s.close();
});

e2e('Tilbake still goes back after a reload of the case page', async () => {
  const s = await newPage(APP + '#alle-saker');
  await s.page.evaluate(() => navigateTo('sak/backcase'));
  await s.page.reload();
  await s.page.waitForTimeout(150);
  assert.equal(await s.page.locator('#view-sak').isVisible(), true);
  await s.page.click('#btn-sak-back');
  await s.page.waitForTimeout(200);
  assert.equal(await hash(s.page), '#alle-saker');
  await s.close();
});

// v4.92.1: a case opened from a scrolled list starts at the top, and back
// returns to the list where you left it — with and without the grow animation.
// The due date is relative to today: overdue cases make the fixed timeline dock
// tall enough to cover the list, and a hard-coded date goes overdue with time.
const FUTURE_DUE = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
const MANY = Array.from({ length: 30 }, (_, i) => Object.assign({}, CASE, { dueDate: FUTURE_DUE, id: 'm' + i, caseNumber: '2026' + (2000 + i), title: 'Sak ' + i }));
async function manyPage(noVt) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await serveApp(ctx);
  const page = await ctx.newPage();
  await page.addInitScript(([cs, noVt]) => {
    if (noVt) delete Document.prototype.startViewTransition;
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_cases', JSON.stringify(cs));
  }, [MANY, noVt]);
  await page.goto(APP + '#ny');
  await page.waitForTimeout(150);
  return { page, close: () => ctx.close() };
}
for (const noVt of [false, true]) {
  e2e('a case opened from a scrolled list starts at the top' + (noVt ? ' (no View Transitions)' : ''), async () => {
    const s = await manyPage(noVt);
    // Scroll the list, then click the card that is at the top of the screen
    // (a raw mouse click: Playwright's own click would scroll the page first)
    await s.page.evaluate(() => window.scrollTo(0, 500));
    const y = await s.page.evaluate(() => window.scrollY);
    assert.ok(y > 0, 'the list is scrolled');
    const hit = await s.page.evaluate(() => {
      // A card near the top of the screen, clicked on a point that is really
      // on it (not under the fixed timeline dock or a banner)
      for (const e of document.querySelectorAll('#case-list .case-card')) {
        const r = e.getBoundingClientRect();
        if (r.bottom < 60 || r.top > 400) continue;
        for (let y = Math.max(r.top, 61) + 4; y < Math.min(r.bottom, 400); y += 4) {
          if (e.contains(document.elementFromPoint(r.left + 200, y))) return { id: e.dataset.id, x: r.left + 200, y };
        }
      }
      return null;
    });
    const id = hit.id;
    await s.page.mouse.click(hit.x, hit.y);
    await s.page.waitForTimeout(300);
    assert.equal(await s.page.evaluate(() => activeSakId), id);
    assert.equal(await s.page.evaluate(() => window.scrollY), 0, 'case page at the top');
    assert.ok(await s.page.locator('#btn-sak-back').isVisible(), 'header in view');
    await s.page.click('#btn-sak-back');
    await s.page.waitForTimeout(300);
    assert.equal(await s.page.evaluate(() => window.scrollY), y, 'list back where you left it');
    await s.close();
  });
}

e2e('re-showing the case you are on keeps your place', async () => {
  const s = await manyPage(false);
  await s.page.evaluate(() => navigateTo('sak/m3'));
  await s.page.waitForTimeout(150);
  await s.page.evaluate(() => window.scrollTo(0, 400));
  const y = await s.page.evaluate(() => window.scrollY);
  await s.page.evaluate(() => navigateTo('sak/m3'));
  await s.page.waitForTimeout(150);
  assert.equal(await s.page.evaluate(() => window.scrollY), y);
  await s.close();
});

e2e('a reload keeps the scroll position, on a list and on a case', async () => {
  const s = await manyPage(false);
  await s.page.evaluate(() => window.scrollTo(0, 500));
  await s.page.waitForTimeout(400); // the position is saved 250 ms after scrolling stops
  await s.page.reload();
  await s.page.waitForTimeout(300);
  assert.equal(await s.page.evaluate(() => window.scrollY), 500, 'list');
  await s.page.evaluate(() => navigateTo('sak/m3'));
  await s.page.waitForTimeout(150);
  await s.page.evaluate(() => window.scrollTo(0, 300));
  await s.page.waitForTimeout(400);
  await s.page.reload();
  await s.page.waitForTimeout(300);
  assert.equal(await s.page.evaluate(() => window.scrollY), 300, 'case');
  await s.page.click('#btn-sak-back');
  await s.page.waitForTimeout(300);
  assert.equal(await s.page.evaluate(() => window.scrollY), 500, 'back to the list after the reload');
  await s.close();
});

e2e('forward returns to where you were on the case', async () => {
  const s = await manyPage(false);
  await s.page.evaluate(() => navigateTo('sak/m3'));
  await s.page.waitForTimeout(150);
  await s.page.evaluate(() => window.scrollTo(0, 300));
  await s.page.waitForTimeout(400);
  await s.page.goBack();
  await s.page.waitForTimeout(300);
  await s.page.goForward();
  await s.page.waitForTimeout(300);
  assert.equal(await s.page.evaluate(() => activeSakId), 'm3');
  assert.equal(await s.page.evaluate(() => window.scrollY), 300);
  await s.close();
});
