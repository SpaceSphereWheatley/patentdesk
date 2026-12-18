'use strict';
// Cross-review (datasafety on ux): follow-ups to the belegg panel, the
// Utviklingsliste tab and the checklist label fix.
process.env.TZ = 'Europe/Oslo';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// ── 1. Utviklingsliste in a read-only tab ──────────────────────────────────
function devLoad(readOnly) {
  const calls = { dispatch: 0, render: 0, blocked: 0 };
  const fns = loadFunctions(['_devTodoSet', '_devTodoAddFrom', 'devTodoAdd', '_devTodoText'], {
    vars: ['DEV_TODO_MAX_LEN'],
    globals: {
      devTodos: [], isReadOnlyTab: () => readOnly, uid: () => 'id1',
      dispatch: () => { calls.dispatch++; }, renderDevTodos: () => { calls.render++; },
      onReadOnlyWriteBlocked: () => { calls.blocked++; },
    },
  });
  return { fns, calls };
}
function fakeInput(v) { return { value: v, focused: 0, focus() { this.focused++; } }; }

test('C1: adding in a read-only tab keeps the typed text and writes nothing', () => {
  const { fns, calls } = devLoad(true);
  const inp = fakeInput('Ny ide');
  fns._devTodoAddFrom(inp);
  assert.strictEqual(inp.value, 'Ny ide');
  assert.strictEqual(calls.dispatch, 0);
  assert.strictEqual(calls.blocked, 1);
});

test('C1: adding in a writing tab clears the field and saves', () => {
  const { fns, calls } = devLoad(false);
  const inp = fakeInput('Ny ide');
  fns._devTodoAddFrom(inp);
  assert.strictEqual(inp.value, '');
  assert.strictEqual(calls.dispatch, 1);
});

test('C1: a blocked toggle/edit redraws the list so the control shows the stored state', () => {
  const { fns, calls } = devLoad(true);
  fns._devTodoSet([{ id: 'x', text: 'a', done: true }]);
  assert.strictEqual(calls.dispatch, 0);
  assert.strictEqual(calls.render, 1);
  assert.strictEqual(calls.blocked, 1);
});

// ── 3. one «today» for the figure and the breakdown ────────────────────────
test('C3: computeBelegg uses the day it is given', () => {
  const day = new Date(2026, 11, 10);
  const { computeBelegg } = loadFunctions(['computeBelegg', 'beleggCaseDays', 'beleggCaseOffsets', 'countsInBelegg', 'countsAsPotentialBelegg',
    'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart', 'overduePenaltyOffsets', 'effDueFor',
    'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor'], {
    
    globals: { cases: [{ id: 'a', caseNumber: '1', type: 'sak', status: 'ny', dueDate: '2026-12-15' }],
      workWindows: { ny: 10, viderebehandling: 3, oppdrag: 2 }, vacations: [], typeBuffers: { ny: 0, viderebehandling: 0 },
      isNonWorkday: () => false, medlLog: [] },
  });
  // Window 2026-12-06..15 seen from 12-10: offsets 0..5 → 6 days
  assert.strictEqual(computeBelegg(30, [], day).busy, 6);
});

// ── 9. the IPRally label through storage ───────────────────────────────────
test('C9: a stored (or imported) template with the old label is shown fixed; ids, so ticks, are kept', () => {
  const stored = [{ phase: 'Gransking', items: [{ id: 'iprrally', label: 'Søk i IPRrally', type: 'check' }] }];
  const { getChecklistTemplate } = loadFunctions(['getChecklistTemplate', 'fixChecklistLabels'], {
    vars: ['CHECKLIST_KEY', 'CHECKLIST_LABEL_FIXES'],
    globals: { CHECKLIST_DEFAULT: [], localStorage: { getItem: () => JSON.stringify(stored) }, console: { warn() {} } },
  });
  const t = getChecklistTemplate();
  assert.strictEqual(t[0].items[0].label, 'Søk i IPRally');
  assert.strictEqual(t[0].items[0].id, 'iprrally');
});

// ── 2. the open «Hva teller?» panel is not redrawn when nothing changed ────
function whyLoad(html) {
  let sets = 0, store = '';
  const panel = { hidden: false, scrollTop: 0, contains: () => false, querySelectorAll: () => [], querySelector: () => null,
    get innerHTML() { return store; }, set innerHTML(v) { sets++; store = v; } };
  const fns = loadFunctions(['renderBeleggWhy'], {
    vars: ['_beleggWhyHtml'],
    globals: { beleggHorizon: 60, beleggCounts: {}, isReadOnlyTab: () => false, beleggBreakdown: () => 0, beleggBreakdownHtml: () => html.v,
      document: { getElementById: () => panel, activeElement: null } },
  });
  return { fns, sets: () => sets, panel };
}
test('C2: an unchanged panel is not redrawn; a changed one is, and keeps scroll', () => {
  const html = { v: '<p>a</p>' };
  const { fns, sets, panel } = whyLoad(html);
  fns.renderBeleggWhy();
  fns.renderBeleggWhy();
  assert.strictEqual(sets(), 1);
  html.v = '<p>b</p>'; panel.scrollTop = 40;
  fns.renderBeleggWhy();
  assert.strictEqual(sets(), 2);
  assert.strictEqual(panel.scrollTop, 40);
});

// ── 5, 6, 8. markup ────────────────────────────────────────────────────────
const fs = require('fs'), path = require('path');
const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
test('C5: the belegg panel is a disclosure region, not a dialog', () => {
  assert.match(indexHtml, /id="belegg-why" role="region"/);
  assert.doesNotMatch(indexHtml, /id="belegg-why"[^>]*role="dialog"/);
});
test('C6: the dev-todo count badge is hidden from the tab name', () => {
  assert.match(indexHtml, /id="nav-devtodo-count" aria-hidden="true"/);
});
test('C8: owner tabs point to the «Eierverktøy» group name', () => {
  assert.match(indexHtml, /id="settings-nav-group-owner"/);
  assert.strictEqual((indexHtml.match(/aria-describedby="settings-nav-group-owner"/g) || []).length, 2);
});

// ── 14. the confirm dialog is reset on every open ──────────────────────────
test('C14: reopening without title/label does not keep the previous action text', () => {
  const els = {};
  ['complete-modal-title', 'btn-complete-confirm', 'complete-case-number', 'complete-action-desc'].forEach((i) => { els[i] = { textContent: '' }; });
  const { openCompleteConfirm } = loadFunctions(['openCompleteConfirm'], {
    globals: { pendingConfirmId: null, pendingConfirmCallback: null, openBackdrop: () => {}, document: { getElementById: (i) => els[i] } },
  });
  openCompleteConfirm('1', 'N1', 'd', null, 'Send til Fristarkiv', 'Send til Fristarkiv');
  assert.strictEqual(els['btn-complete-confirm'].textContent, 'Send til Fristarkiv');
  openCompleteConfirm('2', 'N2', '', null);
  assert.strictEqual(els['complete-modal-title'].textContent, 'Bekreft statusendring');
  assert.strictEqual(els['btn-complete-confirm'].textContent, 'Bekreft');
  assert.strictEqual(els['complete-action-desc'].textContent, '');
});
