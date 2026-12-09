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
  const { computeBelegg } = loadFunctions(['computeBelegg', 'beleggCaseDays', 'countsInBelegg', 'countsAsPotentialBelegg',
    'isUnassigned', 'canBeUnassigned', 'workWindowDays', 'workWindowStart', 'overduePenaltyOffsets', 'effDueFor',
    'getEffectiveDueDate', 'bufferAppliesTo', 'typeBufferFor', 'bufferDaysFor'], {
    vars: ['OVERDUE_PENALTY_WORKDAYS'],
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
