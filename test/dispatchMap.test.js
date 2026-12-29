'use strict';
// _dispatch is a thin lookup into ACTION_HANDLERS (src/js/06-appstate.js).
// The list below is the set of `case` labels of the old switch, collected
// before the refactor. Pure refactor: every type keeps a handler, none are
// added, and unknown types behave as before (a warning, no throw, no effect).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extractFunctions');

const OLD_ACTION_TYPES = [
  'CASE_STATUS_CHANGE',
  'MEDL_SEND',
  'MEDL_SET',
  'MEDL_RETURN',
  'MEDLESER_ADD',
  'MEDLESER_TOGGLE',
  'MEDLESER_DELETE',
  'ACTIVE_CASE_TOGGLE',
  'CASE_UNASSIGNED_SET',
  'NAV_GO',
  'CASE_CREATE',
  'CASE_EDIT',
  'CASE_DELETE',
  'CASE_UNDO',
  'CASE_COMPLETE',
  'OP_UPDATE',
  'CASE_COMPLETE_OPPDRAG',
  'CASE_FIELD_UPDATE',
  'SAK_DURATION_CHANGE',
  'SAK_CLAIM_COUNT_CHANGE',
  'CLAIM_MAPPING_CHANGE',
  'OBJECTION_STATE_SET',
  'OBJECTION_ADD',
  'OBJECTION_DELETE',
  'ROUND_BACKFILL',
  'SAK_FILING_DATE_CHANGE',
  'CLAIM_TOGGLE',
  'CLAIM_FORMAL_TYPE_TOGGLE',
  'CLAIM_SKIP_TOGGLE', // 4.142.0: ikke vurdert pga. formelle feil
  'DOC_ADD',
  'DOC_ADD_FROM_CHART',
  'DOC_REMOVE',
  'DOC_RESTORE',
  'DOC_FIELD_CHANGE',
  'CLAIM_DOC_TOGGLE',
  'CLAIM_DOC_COPY',
  'CLAIM_NOTE_CHANGE',
  'CLAIM_SET',
  'CLAIM_DEP_CHANGE',
  'CLAIM_DEP_RESET',
  'CLAIM_DEP_TOGGLE',
  'CLAIM_LABEL_CHANGE',
  'CHECKLIST_TOGGLE',
  'CPC_ADD',
  'CPC_REMOVE',
  'CPC_INUSE_TOGGLE',
  'VACATION_ADD',
  'VACATION_EDIT',
  'VACATION_DELETE',
  'FILE_ADD',
  'FILES_SYNC',
  'FILE_RENAME',
  'FILE_DELETE',
  'SAK_NOTES_CHANGE',
  'NOTE_MOVE_TO_INTERNAL',
  'STATS_LOG_DATE_EDIT',
  'CHECKLIST_TEMPLATE_RESET',
  'STATS_RESET',
  'SETTINGS_GOAL_CHANGE',
  'SETTINGS_UNASSIGNED_REMINDER_CHANGE',
  'SETTINGS_BELEGG_CHANGE',
  'SETTINGS_TYPE_BUFFER_CHANGE',
  'SETTINGS_WORK_WINDOW_CHANGE',
  'SETTINGS_PLAN_RULES_CHANGE',
  'CASES_PLAN_APPLY',
  'CASES_SANT_APPLY',
  'SETTINGS_DEADLINE_CHANGE',
  'SETTINGS_OP_PLAN_CHANGE',
  'RESPONSE_CHECK_TOGGLE',
  'HOME_DEADLINE_FILTER_SET',
  'SETTINGS_CASE_SOURCE_CHANGE',
  'DOC_LAYOUT_SET',
  'SETTINGS_DOC_ROOT_CHANGE',
  'CHECKLIST_TEMPLATE_SAVE',
  'CONCLUSION_TEMPLATE_SAVE',
  'MEDLESING_CREATE',
  'MEDLESING_COMPLETE_TOGGLE',
  'MEDLESING_ITEM_TOGGLE',
  'MEDLESING_TYPE_CHANGE',
  'MEDLESING_NOTAT_CHANGE',
  'MEDLESING_DELETE',
  'TAG_FILTER_SET',
  'DEV_TODOS_SET',
  'DATA_IMPORT',
  'HIST_DATE_EDIT',
  'DATA_DELETE_ALL',
  // Added after the refactor (4.106.0): «Hva teller i belegget»
  'SETTINGS_BELEGG_COUNTS_CHANGE',
  // Added after the refactor (4.111.0): rette en medlesing du gjør for andre
  'MEDLESING_EDIT',
  // Added after the refactor (4.117.0): sortere og flytte CPC-klasser
  'CPC_SORT',
  'CPC_MOVE',
  // Added after the refactor (4.118.0): I/A-merke og notat per CPC-klasse
  'CPC_ROLE_SET',
  'CPC_NOTE_SET',
  // Added after the refactor (4.127.0): endre rekkefølgen på mothold
  'DOC_MOVE',
  // Added after the refactor (4.138.0): «Samme nummer for resten»
  'CLAIM_MAPPING_SAME_REST',
  // Added after the refactor (4.153.0): P/E fra datoene etter et OPS-oppslag
  'DOC_AUTO_FLAGS'
];

const handlerName = (t) => 'act_' + (t === 'CLAIM_DEP_RESET' ? 'CLAIM_DEP_TOGGLE' : t);
const real = loadFunctions(OLD_ACTION_TYPES.map(handlerName), { vars: ['ACTION_HANDLERS'] });
const MAP = real.ACTION_HANDLERS;

test('the map has 84 old action types plus 11 added later', () => {
  assert.equal(new Set(OLD_ACTION_TYPES).size, OLD_ACTION_TYPES.length);
  assert.equal(OLD_ACTION_TYPES.length, 95);
});

test('every old action type has a handler function in the map', () => {
  for (const t of OLD_ACTION_TYPES) {
    assert.equal(typeof MAP[t], 'function', t + ' has no handler');
    // The right handler, not just any: a swapped entry would break the action
    assert.strictEqual(MAP[t], real[handlerName(t)], t + ' points to the wrong handler');
  }
});

test('the map has no extra action types', () => {
  assert.deepEqual(Object.keys(MAP).sort(), OLD_ACTION_TYPES.slice().sort());
});

test('fall-through labels share one handler function', () => {
  assert.strictEqual(MAP.CLAIM_DEP_RESET, MAP.CLAIM_DEP_TOGGLE);
});

function loadDispatch(handlers, warn) {
  return loadFunctions(['_dispatch'], {
    globals: { ACTION_HANDLERS: handlers, console: { warn: (m) => warn.push(m) } }
  });
}

test('_dispatch calls the handler with payload and action type', () => {
  const calls = [];
  const f = loadDispatch({ FOO: function() { calls.push([].slice.call(arguments)); } }, []);
  const payload = { id: 'x' };
  f._dispatch('FOO', payload);
  assert.equal(calls.length, 1);
  assert.strictEqual(calls[0][0], payload);
  assert.equal(calls[0][1], 'FOO');
});

test('unknown action types only warn, with the old message, and call nothing', () => {
  const warns = [];
  const called = [];
  const f = loadDispatch({ FOO: () => called.push(1) }, warns);
  f._dispatch('NOPE', {});
  f._dispatch(undefined, undefined);
  assert.equal(called.length, 0);
  assert.equal(warns[0], 'PatentDesk dispatch: ukjent handling «NOPE»');
  assert.equal(warns[1], 'PatentDesk dispatch: ukjent handling «undefined»');
});

test('names inherited from Object.prototype are unknown actions, not handlers', () => {
  const warns = [];
  const f = loadDispatch({}, warns);
  for (const t of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) f._dispatch(t, {});
  assert.equal(warns.length, 4);
});
