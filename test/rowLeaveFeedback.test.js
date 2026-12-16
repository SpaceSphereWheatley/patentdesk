'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { daysBadgeClass, rowsToGhost, dueChangedIds, rowSnapshotUsable, caseListKey, leaveBadgeClass } =
  loadFunctions(['daysBadgeClass', 'rowsToGhost', 'dueChangedIds', 'rowSnapshotUsable', 'caseListKey', 'leaveBadgeClass']);

// Radene forlater lista rolig og fristendring gir tilbakemelding. Alt som kan
// avgjøres uten DOM er rene funksjoner.

test('daysBadgeClass: frist-trinn for arbeidssaker', () => {
  const ny = { status: 'ny', dueDate: '2026-12-20' };
  assert.strictEqual(daysBadgeClass(ny, -1), 'overdue');
  assert.strictEqual(daysBadgeClass(ny, 0), 'urgent');
  assert.strictEqual(daysBadgeClass(ny, 3), 'urgent');
  assert.strictEqual(daysBadgeClass(ny, 4), 'soon');
  assert.strictEqual(daysBadgeClass(ny, 14), 'soon');
  assert.strictEqual(daysBadgeClass(ny, 15), 'ok');
  assert.strictEqual(daysBadgeClass({ status: 'viderebehandling', dueDate: 'x' }, -5), 'overdue');
});

test('daysBadgeClass: Fristarkiv er søkerens frist, alltid theirs (også forfalt)', () => {
  const f = { status: 'fristarkiv', dueDate: '2026-12-20' };
  [-10, 0, 2, 30].forEach((d) => assert.strictEqual(daysBadgeClass(f, d), 'theirs'));
});

test('daysBadgeClass: Oppdrag i Fristarkiv-status følger vanlig skala', () => {
  const o = { type: 'oppdrag', status: 'fristarkiv', dueDate: '2026-12-20' };
  assert.strictEqual(daysBadgeClass(o, 2), 'urgent');
  assert.strictEqual(daysBadgeClass({ type: 'oppdrag', status: 'ny', dueDate: 'x' }, -2), 'overdue');
});

test('daysBadgeClass: OP-ventefase er theirs, OP-arbeidsfase følger skalaen', () => {
  const wait = { type: 'op', status: 'op_svar', dueDate: '2026-12-20' };
  const work = { type: 'op', status: 'op_formalia', dueDate: '2026-12-20' };
  const f = daysBadgeClass;
  assert.strictEqual(f(wait, 3), 'theirs');
  assert.strictEqual(f(work, 3), 'urgent');
});

test('daysBadgeClass: uten frist er ok', () => {
  assert.strictEqual(daysBadgeClass({ status: 'ny', dueDate: '' }, -50), 'ok');
  assert.strictEqual(daysBadgeClass({ status: 'ny' }, 0), 'ok');
});

test('caseListKey: side og filter', () => {
  assert.strictEqual(caseListKey('ny', ''), 'ny|');
  assert.strictEqual(caseListKey('ny', null), 'ny|');
  assert.notStrictEqual(caseListKey('ny', 'a'), caseListKey('ny', 'b'));
  assert.notStrictEqual(caseListKey('ny', 'a'), caseListKey('fristarkiv', 'a'));
});

test('rowsToGhost: bare den merkede raden, når den er borte og saken finnes', () => {
  const prev = ['a', 'b', 'c'];
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, ['a', 'c'], ['a', 'b', 'c'], 'b')), ['b']);
  // andre rader som forsvant (annen fane, filter) ghostes ikke
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, ['c'], ['a', 'b', 'c'], 'b')), ['b']);
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, ['a', 'c'], ['a', 'b', 'c'], 'a')), []);
  // uten merke: aldri
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, ['a', 'c'], ['a', 'b', 'c'], null)), []);
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, ['a', 'c'], ['a', 'b', 'c'])), []);
  // slettet sak: ikke en statusendring
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, ['a', 'c'], ['a', 'c'], 'b')), []);
  // raden ble stående
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, prev, prev, 'b')), []);
  // ny rad er ikke en forlatende rad
  assert.deepStrictEqual(Array.from(rowsToGhost(['a'], ['a', 'z'], ['a', 'z'], 'z')), []);
});

test('rowsToGhost: tom liste før og etter, og siste rad forlater lista', () => {
  assert.deepStrictEqual(Array.from(rowsToGhost([], [], [], 'a')), []);
  assert.deepStrictEqual(Array.from(rowsToGhost(['a'], [], ['a'], 'a')), ['a']);
  assert.deepStrictEqual(Array.from(rowsToGhost(null, ['a'], ['a'], 'a')), []);
});

test('leaveBadgeClass: målfargen følger saken etter statusendringen', () => {
  // Ny -> Fristarkiv: søkerens frist, ikke arbeid
  assert.strictEqual(leaveBadgeClass({ status: 'fristarkiv', dueDate: 'x' }, 30), 'theirs');
  // Ny -> Avsluttet
  assert.strictEqual(leaveBadgeClass({ status: 'avsluttet', dueDate: 'x' }, -9), 'days-badge-closed');
  // Fristarkiv -> Viderebehandling: arbeid igjen
  assert.strictEqual(leaveBadgeClass({ status: 'viderebehandling', dueDate: 'x' }, 2), 'urgent');
  // saken er borte (null): bare tone ut uten ny farge
  assert.strictEqual(leaveBadgeClass(null, 0), '');
});

test('dueChangedIds: bare den merkede raden, og bare når datoen er endret', () => {
  const prev = { a: { due: '2026-12-20' }, b: { due: '2026-12-21' }, c: { due: '' } };
  const next = { a: { due: '2026-12-22' }, b: { due: '2026-12-21' }, c: { due: '2026-12-30' }, d: { due: '2026-12-01' } };
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, next, 'a')), ['a']);
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, next, 'c')), ['c']);
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, next, 'b')), []);
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, next, 'd')), []);
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, next, null)), []);
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, next)), []);
  assert.deepStrictEqual(Array.from(dueChangedIds({}, next, 'a')), []);
  assert.deepStrictEqual(Array.from(dueChangedIds(null, next, 'a')), []);
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, {}, 'a')), []);
});

test('rowSnapshotUsable: samme liste og samme nøkkel, uansett alder', () => {
  const el = {};
  const snap = { el: el, key: 'ny|' };
  assert.strictEqual(rowSnapshotUsable(snap, el, 'ny|'), true);
  assert.strictEqual(rowSnapshotUsable(snap, {}, 'ny|'), false);
  assert.strictEqual(rowSnapshotUsable(snap, el, 'fristarkiv|'), false);
  assert.strictEqual(rowSnapshotUsable(null, el, 'ny|'), false);
});

test('markRow/takeRowMark: engangs', () => {
  const m = loadFunctions(['markRow', 'takeRowMark'], { vars: ['_rowMark'] });
  // _rowMark er en var i sandkassen; funksjonene deler den
  m.markRow('x1');
  assert.strictEqual(m.takeRowMark(), 'x1');
  assert.strictEqual(m.takeRowMark(), null);
  m.markRow(null);
  assert.strictEqual(m.takeRowMark(), null);
});

// Pinner daysBadgeClass mot den gamle innebygde logikken i renderCaseList.
function oldCls(c, days, isOpWait) {
  const isOppdrag = c.type === 'oppdrag';
  let cls = days < 0 ? 'overdue' : days <= 3 ? 'urgent' : days <= 14 ? 'soon' : 'ok';
  if (!isOppdrag && c.status === 'fristarkiv') cls = 'theirs';
  if (isOpWait) cls = 'theirs';
  if (!c.dueDate) cls = 'ok';
  return cls;
}
test('daysBadgeClass: lik den gamle innebygde logikken i alle kombinasjoner', () => {
  const { daysBadgeClass: f, isOpWaitPhase } = loadFunctions(['daysBadgeClass', 'isOpWaitPhase']);
  const types = [undefined, 'oppdrag', 'op'];
  const statuses = ['ny', 'fristarkiv', 'viderebehandling', 'avsluttet', 'op_svar', 'op_formalia', 'op_skrift', 'op_avgjorelse'];
  const dues = ['', '2026-12-20'];
  [-20, -1, 0, 1, 3, 4, 14, 15, 90].forEach((days) => types.forEach((type) => statuses.forEach((status) => dues.forEach((dueDate) => {
    // OP-saker har bare OP-faser; Fristarkiv/Ny på type op finnes ikke (og regel 6 skiller dem ut)
    if ((type === 'op') !== /^op_/.test(status) && type === 'op') return;
    if (type !== 'op' && /^op_/.test(status)) return;
    const c = { type, status, dueDate };
    assert.strictEqual(f(c, days), oldCls(c, days, isOpWaitPhase(c)), JSON.stringify([c, days]));
  }))));
});

test('dispatch: en handler som kaster, etterlater ikke radmerke', () => {
  const m = loadFunctions(['markRow', 'takeRowMark', 'dispatch'], {
    vars: ['_rowMark', 'ROW_MARK_ACTIONS'],
    globals: {
      isReadOnlyTab: () => false, undoInvalidatedBy: () => false, _planPreview: null, planEnd() {},
      undoSnapshot: null, dropUndo() {}, readOnlyAllowsAction: () => true, onReadOnlyWriteBlocked() {},
      _dispatch() { throw new Error('handler feilet'); },
      _wfStampSaved() {}, scheduleAutoBackup() {}, scheduleWorkFileWrite() {}, noteSaved() {}, pdStorageCheck() {}
    }
  });
  assert.throws(() => m.dispatch('CASE_STATUS_CHANGE', { id: 'x1' }), /handler feilet/);
  // en senere, urelatert omtegning bruker ikke et gammelt merke
  assert.strictEqual(m.takeRowMark(), null);
});
