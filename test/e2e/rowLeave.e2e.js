'use strict';
// Browser tests for rows that leave the list calmly and the deadline-change
// highlight (v4.124.0). NOT part of `npm test`; run:
//   node --test --test-reporter=dot test/e2e/rowLeave.e2e.js

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./claimsNotesHarness');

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

async function openList() {
  const s = await h.openCase(browser, 1440);
  const p = s.page;
  await p.evaluate(() => {
    const base = cases[0];
    for (let i = 0; i < 4; i++) {
      const c = JSON.parse(JSON.stringify(base));
      c.id = 'x' + i; c.caseNumber = '2026000' + i; c.title = 'Sak ' + i; c.dueDate = '2027-01-1' + i;
      cases.push(c);
    }
    saveCases();
    window._ghosts = 0; window._dueMarks = 0;
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.classList && n.classList.contains('case-ghost')) window._ghosts++;
    }))).observe(document.getElementById('case-list'), { childList: true });
    new MutationObserver((ms) => ms.forEach((m) => {
      if (m.target.classList && m.target.classList.contains('case-due-changed')) window._dueMarks++;
    })).observe(document.getElementById('case-list'), { attributes: true, subtree: true, attributeFilter: ['class'] });
    navigateTo('ny');
  });
  await p.waitForFunction(() => document.querySelectorAll('#case-list .case-card[data-id^="x"]').length === 4);
  return s;
}

// Walks the real dialog chain (confirm, tags, due date) by clicking the primary
// button of whichever dialog is open, with the app idle for > 3 s in between.
async function walkDialogs(p) {
  for (let step = 0; step < 6; step++) {
    const open = await p.evaluate(() => !!document.querySelector('.modal-backdrop.open button.btn-primary'));
    if (!open) return;
    await p.waitForTimeout(step === 0 ? 3300 : 100);
    await p.evaluate(() => {
      document.querySelector('.modal-backdrop.open button.btn-primary').click();
    });
    await p.waitForTimeout(80);
  }
  // the dialogs keep their own date suggestion (monthsFromToday)
}

e2e('status change through the real dialog chain leaves one inert ghost and focus moves to a neighbour', async () => {
  const s = await openList();
  const p = s.page;
  await p.evaluate(() => document.querySelector('#case-list .case-card[data-id="x1"]').focus());
  await p.evaluate(() => { window._ghosts = 0; runStatusTransition('x1', 'fristarkiv'); });
  await walkDialogs(p);
  await p.waitForFunction(() => cases.find((c) => c.id === 'x1').status === 'fristarkiv');
  await p.waitForFunction(() => window._ghosts === 1);
  const r = await p.evaluate(() => {
    const g = document.querySelector('#case-list .case-ghost');
    return {
      ghosts: window._ghosts,
      live: !!document.querySelector('#case-list .case-card[data-id="x1"]'),
      inert: g ? g.hasAttribute('inert') : null, hidden: g ? g.getAttribute('aria-hidden') : null,
      dataId: g ? g.hasAttribute('data-id') : null,
      focused: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null,
      tab0: Array.from(document.querySelectorAll('#case-list .case-card[tabindex="0"]')).map((e) => e.dataset.id || 'ghost')
    };
  });
  assert.equal(r.ghosts, 1);
  assert.equal(r.live, false);
  assert.equal(r.inert, true);
  assert.equal(r.hidden, 'true');
  assert.equal(r.dataId, false);
  assert.ok(['x0', 'x2'].includes(r.focused), 'focus on neighbour, got ' + r.focused);
  assert.deepEqual(r.tab0, [r.focused]);
  await p.waitForFunction(() => !document.querySelector('#case-list .case-ghost'));
  await s.close();
});

e2e('a deadline change through Rediger (CASE_EDIT) highlights the row after a long idle', async () => {
  const s = await openList();
  const p = s.page;
  await p.waitForTimeout(3300);
  await p.evaluate(() => { window._dueMarks = 0; const c = cases.find((x) => x.id === 'x2'); dispatch('CASE_EDIT', { id: 'x2', caseNumber: c.caseNumber, title: c.title, dueDate: '2026-12-17', tags: '', notes: '' }); });
  await p.waitForFunction(() => window._dueMarks >= 1);
  assert.equal(await p.evaluate(() => window._ghosts), 0);
  await s.close();
});

e2e('a render caused by an outside write (no action) gives no ghost and no highlight', async () => {
  const s = await openList();
  const p = s.page;
  await p.evaluate(() => {
    window._ghosts = 0; window._dueMarks = 0;
    const c = cases.find((x) => x.id === 'x2'); c.status = 'fristarkiv'; c.dueDate = '2026-12-30';
    render();
  });
  await p.waitForFunction(() => !document.querySelector('#case-list .case-card[data-id="x2"]'));
  await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => [window._ghosts, window._dueMarks, document.querySelectorAll('.case-ghost').length]), [0, 0, 0]);
  await s.close();
});
