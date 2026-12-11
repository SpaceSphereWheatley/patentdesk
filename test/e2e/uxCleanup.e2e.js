'use strict';
// Browser checks for the 2026-12 UX cleanup: the belegg «Hva teller?» panel,
// the onboarding footer, the confirm dialog title and the number shortcuts.
// NOT part of `npm test`; run with:
//   node --test --test-reporter=dot test/e2e/uxCleanup.e2e.js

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

function inDays(n) {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const CASES = [
  { id: 'a', caseNumber: '20260001', status: 'ny', type: 'sak', title: 'A', dueDate: inDays(20), createdAt: '2026-10-01T08:00:00.000Z', history: [] },
  { id: 'b', caseNumber: '20260002', status: 'ny', type: 'sak', title: 'B', dueDate: inDays(-3), createdAt: '2026-10-01T08:00:00.000Z', history: [] },
  { id: 'c', caseNumber: '20260003', status: 'fristarkiv', type: 'sak', title: 'C', dueDate: inDays(30), createdAt: '2026-10-01T08:00:00.000Z', history: [] },
];

async function openApp(width, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: width, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(([cs, onb]) => {
    if (window.name === '__seeded' || sessionStorage.getItem('__seeded')) return; // window.name: se claimsNotesHarness
    window.name = '__seeded';
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    if (onb) localStorage.setItem('pt_onboarding_completed', '1');
    localStorage.setItem('pt_schema_version', '9');
    localStorage.setItem('pt_cases', cs);
  }, [JSON.stringify(opts.cases || CASES), !opts.onboarding]);
  await page.goto(APP_URL);
  await page.waitForTimeout(150);
  return { page, close: () => ctx.close() };
}
const focusId = (p) => p.evaluate(() => (document.activeElement && document.activeElement.id) || '');

e2e('Belegg «Hva teller?» opens by click and keyboard, closes with Esc and returns focus', async () => {
  const s = await openApp(1440);
  const p = s.page;
  await p.evaluate(() => navigateTo('hjem'));
  await p.waitForTimeout(100);
  assert.equal(await p.isVisible('#belegg-why'), false);
  await p.click('#belegg-why-btn');
  assert.equal(await p.isVisible('#belegg-why'), true);
  assert.equal(await p.getAttribute('#belegg-why-btn', 'aria-expanded'), 'true');
  assert.equal(await focusId(p), 'belegg-why-title');
  // The shown % and the panel's % are the same number
  const shown = (await p.textContent('#belegg-pct')).replace('%', '').trim();
  assert.match(await p.textContent('#belegg-why-title'), new RegExp('^' + shown + ' %'));
  assert.match(await p.textContent('#belegg-why'), /20260002/);
  assert.match(await p.textContent('#belegg-why'), /Fristarkiv/);
  await p.keyboard.press('Escape');
  assert.equal(await p.isVisible('#belegg-why'), false);
  assert.equal(await focusId(p), 'belegg-why-btn');
  // Keyboard: Enter and Space on the button
  await p.keyboard.press('Enter');
  assert.equal(await p.isVisible('#belegg-why'), true);
  await p.keyboard.press('Escape');
  await p.focus('#belegg-why-btn');
  await p.keyboard.press(' ');
  assert.equal(await p.isVisible('#belegg-why'), true);
  // A click outside closes it
  await p.mouse.click(5, 890);
  assert.equal(await p.isVisible('#belegg-why'), false);
  await s.close();
});

e2e('Belegg «Hva teller?» with no cases says so', async () => {
  const s = await openApp(1440, { cases: [] });
  const p = s.page;
  await p.evaluate(() => navigateTo('hjem'));
  await p.click('#belegg-why-btn');
  assert.match(await p.textContent('#belegg-why'), /Ingen saker teller i belegget nå/);
  await s.close();
});

e2e('onboarding: «Hopp over» and the other footer buttons stay on one line at 1440, 800 and 420 px', async () => {
  for (const w of [1440, 800, 420]) {
    const s = await openApp(w, { onboarding: true });
    const p = s.page;
    await p.waitForSelector('#onboarding-backdrop.open');
    const lines = await p.evaluate(() => ['btn-onb-back', 'btn-onb-skip', 'btn-onb-next'].map((id) => {
      const b = document.getElementById(id);
      const lh = parseFloat(getComputedStyle(b).lineHeight) || 16;
      const cs = getComputedStyle(b);
      const inner = b.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      return { id: id, lines: Math.round(inner / lh), right: b.getBoundingClientRect().right };
    }));
    lines.forEach((l) => assert.equal(l.lines, 1, w + ' px ' + l.id + ' ' + JSON.stringify(l)));
    lines.forEach((l) => assert.ok(l.right <= w, w + ' px ' + l.id + ' outside the window'));
    await s.close();
  }
});

e2e('the confirm dialog names the action (Ny → Fristarkiv)', async () => {
  const s = await openApp(1440);
  const p = s.page;
  await p.evaluate(() => runStatusTransition('a', 'fristarkiv'));
  await p.waitForSelector('#complete-backdrop.open');
  assert.equal(await p.textContent('#complete-modal-title'), 'Send til Fristarkiv');
  assert.equal(await p.textContent('#btn-complete-confirm'), 'Send til Fristarkiv');
  await s.close();
});

e2e('number keys follow the nav order', async () => {
  const s = await openApp(1440);
  const p = s.page;
  const expect = ['hjem', 'ny', 'viderebehandling', 'oppdrag', 'op', 'fristarkiv', 'medlesing', 'avsluttet'];
  for (let i = 0; i < expect.length; i++) {
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await p.keyboard.press(String(i + 1));
    await p.waitForTimeout(60);
    assert.equal(await p.evaluate(() => activePage), expect[i], 'key ' + (i + 1));
  }
  await s.close();
});

e2e('review: Esc in a dialog over the panel leaves the panel; leaving Hjem closes it; re-render keeps focus', async () => {
  const s = await openApp(1440);
  const p = s.page;
  await p.evaluate(() => navigateTo('hjem'));
  await p.click('#belegg-why-btn');
  await p.focus('#belegg-why .bw-case[data-sak-id="a"]');
  await p.evaluate(() => renderBeleggCard());
  assert.equal(await p.evaluate(() => document.activeElement.dataset.sakId), 'a', 'focus kept after re-render');
  await p.evaluate(() => openModal(null));
  await p.waitForSelector('.modal-backdrop.open');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  assert.equal(await p.isVisible('#belegg-why'), true, 'panel stays when Esc closed the dialog');
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press('2');
  await p.waitForTimeout(80);
  assert.equal(await p.evaluate(() => document.getElementById('belegg-why').hidden), true, 'closed on leaving Hjem');
  assert.equal(await p.getAttribute('#belegg-why-btn', 'aria-expanded'), 'false');
  await s.close();
});
