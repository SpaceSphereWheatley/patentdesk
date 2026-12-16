'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { daysBadgeClass, rowsToGhost, dueChangedIds, rowSnapshotUsable, caseListKey, leaveBadgeClass } =
  loadFunctions(['daysBadgeClass', 'rowsToGhost', 'dueChangedIds', 'rowSnapshotUsable', 'caseListKey', 'leaveBadgeClass'],
    { vars: ['ROW_SNAPSHOT_MAX_AGE'] });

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
  const wait = { type: 'op', status: 'op-vent', dueDate: '2026-12-20' };
  const work = { type: 'op', status: 'op-arbeid', dueDate: '2026-12-20' };
  const g = { isOpWaitPhase: (c) => c.status === 'op-vent' };
  const f = loadFunctions(['daysBadgeClass'], { globals: g }).daysBadgeClass;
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

test('rowsToGhost: bare rader som finnes fra før, er borte nå og saken finnes fortsatt', () => {
  const prev = ['a', 'b', 'c'];
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, ['a', 'c'], ['a', 'b', 'c'])), ['b']);
  // slettet sak: ikke en statusendring, ingen glid
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, ['a', 'c'], ['a', 'c'])), []);
  // ingenting endret
  assert.deepStrictEqual(Array.from(rowsToGhost(prev, prev, prev)), []);
  // ny rad på lista er ikke en forlatende rad
  assert.deepStrictEqual(Array.from(rowsToGhost(['a'], ['a', 'z'], ['a', 'z'])), []);
});

test('rowsToGhost: tom liste før og etter, og siste rad forlater lista', () => {
  assert.deepStrictEqual(Array.from(rowsToGhost([], [], [])), []);
  assert.deepStrictEqual(Array.from(rowsToGhost(['a'], [], ['a'])), ['a']);
  assert.deepStrictEqual(Array.from(rowsToGhost(null, ['a'], ['a'])), []);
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

test('dueChangedIds: bare når frist-datoen er endret på en rad som var der', () => {
  const prev = { a: { due: '2026-12-20' }, b: { due: '2026-12-21' }, c: { due: '' } };
  const next = { a: { due: '2026-12-22' }, b: { due: '2026-12-21' }, c: { due: '2026-12-30' }, d: { due: '2026-12-01' } };
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, next).sort()), ['a', 'c']);
  assert.deepStrictEqual(Array.from(dueChangedIds({}, next)), []);
  assert.deepStrictEqual(Array.from(dueChangedIds(null, next)), []);
  assert.deepStrictEqual(Array.from(dueChangedIds(prev, {})), []);
});

test('rowSnapshotUsable: samme liste, samme nøkkel, ferskt bilde', () => {
  const el = {};
  const snap = { el: el, key: 'ny|', at: 1000 };
  assert.strictEqual(rowSnapshotUsable(snap, el, 'ny|', 1500), true);
  assert.strictEqual(rowSnapshotUsable(snap, {}, 'ny|', 1500), false);
  assert.strictEqual(rowSnapshotUsable(snap, el, 'fristarkiv|', 1500), false);
  assert.strictEqual(rowSnapshotUsable(snap, el, 'ny|', 1000 + 60000), false);
  assert.strictEqual(rowSnapshotUsable(null, el, 'ny|', 1), false);
});
