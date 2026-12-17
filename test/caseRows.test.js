'use strict';
// «Én per linje» i stor visning: assignCaseRows gir én rad per sak, sortert
// etter planlagt ferdig (effDue), saksnummer og id.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { assignCaseRows } = loadFunctions(['assignCaseRows']);
const plain = (v) => JSON.parse(JSON.stringify(v));

const r = (id, cn, status, effDue, extra) => Object.assign(
  { id, caseNumber: cn, status, effDue, start: 0, end: 5, isHistory: false }, extra || {});
const rowsOf = (res) => Object.fromEntries(plain(res.ranges).map((x) => [x.id + (x.isHistory ? ':h' : x.isProvisional ? ':p' : ''), x.row]));

test('assignCaseRows: empty list gives no rows', () => {
  assert.deepStrictEqual(plain(assignCaseRows([])), { ranges: [], laneCount: 0, ids: [] });
  assert.strictEqual(assignCaseRows(undefined).laneCount, 0);
});

test('assignCaseRows: one row per case, ordered by planned finish', () => {
  const res = assignCaseRows([
    r('ny', '2026001', 'ny', '2027-02-10'),
    r('vb', '2026002', 'viderebehandling', '2027-01-05'),
    r('fa', '2026003', 'fristarkiv', '2027-03-01'),
    r('op', 'OPP-1', 'ny', '2027-01-20', { isOppdrag: true })
  ]);
  assert.strictEqual(res.laneCount, 4);
  assert.deepStrictEqual(plain(res.ids), ['vb', 'op', 'ny', 'fa']);
  assert.deepStrictEqual(rowsOf(res), { vb: 0, op: 1, ny: 2, fa: 3 });
});

test('assignCaseRows: overlapping bars never share a row (unlike packed lanes)', () => {
  const res = assignCaseRows([r('a', '1', 'ny', '2027-01-10'), r('b', '2', 'ny', '2027-01-10', { start: 1, end: 6 })]);
  assert.strictEqual(res.laneCount, 2);
});

test('assignCaseRows: equal planned dates are ordered by case number, then id (stable)', () => {
  const a = [r('x2', '20260010', 'ny', '2027-01-10'), r('x1', '20260002', 'ny', '2027-01-10'), r('x3', '20260002', 'ny', '2027-01-10')];
  const res = assignCaseRows(a);
  assert.deepStrictEqual(plain(res.ids), ['x1', 'x3', 'x2']); // numeric: 2 before 10; same number: by id
  // input order does not matter
  assert.deepStrictEqual(plain(assignCaseRows(a.slice().reverse()).ids), ['x1', 'x3', 'x2']);
});

test('assignCaseRows: an overdue case (earlier planned finish) comes first', () => {
  const res = assignCaseRows([r('later', '2', 'ny', '2027-01-10'), r('late', '9', 'ny', '2026-11-25', { isOverdue: true })]);
  assert.deepStrictEqual(plain(res.ids), ['late', 'later']);
});

test('assignCaseRows: OP case keeps its phase bar and the projected Avgjørelse bar on one row, ordered by the phase', () => {
  const res = assignCaseRows([
    r('op1', 'OP-7', 'fristarkiv', '2027-03-15', { isProvisional: true, isOpCase: true }),
    r('other', '2026005', 'ny', '2027-02-01'),
    r('op1', 'OP-7', 'ny', '2027-01-15', { isOpCase: true, opWork: true })
  ]);
  assert.strictEqual(res.laneCount, 2);
  assert.deepStrictEqual(plain(res.ids), ['op1', 'other']); // 2027-01-15 (phase), not the 2027-03-15 estimate
  assert.deepStrictEqual(plain(res.ranges).map((x) => x.row), [0, 1, 0]);
  assert.strictEqual(res.ranges.length, 3);
});

test('assignCaseRows: a case with only a projected bar still gets a row, ordered by it', () => {
  const res = assignCaseRows([r('p', 'OP-1', 'fristarkiv', '2027-03-15', { isProvisional: true }), r('n', '1', 'ny', '2027-04-01')]);
  assert.deepStrictEqual(plain(res.ids), ['p', 'n']);
});

test('assignCaseRows: history bars sit on their case row and do not affect the order', () => {
  const res = assignCaseRows([
    r('a', '1', 'ny', '2027-02-01'),
    r('a', '1', 'ny', '2026-10-01', { isHistory: true }),
    r('b', '2', 'ny', '2027-01-01'),
    r('b', '2', 'ny', '2026-09-01', { isHistory: true })
  ]);
  assert.deepStrictEqual(plain(res.ids), ['b', 'a']);
  assert.deepStrictEqual(plain(res.ranges).map((x) => [x.id, x.isHistory, x.row]), [['a', false, 1], ['a', true, 1], ['b', false, 0], ['b', true, 0]]);
});

test('assignCaseRows: Avsluttet cases are not shown, and neither is their history', () => {
  const res = assignCaseRows([
    r('open', '1', 'ny', '2027-01-01'),
    r('done', '2', 'avsluttet', '2026-12-01'),
    r('done', '2', 'avsluttet', '2026-12-01', { isHistory: true })
  ]);
  assert.strictEqual(res.laneCount, 1);
  assert.deepStrictEqual(plain(res.ranges).map((x) => x.id), ['open']);
});

test('assignCaseRows: does not change the input', () => {
  const input = [r('a', '1', 'ny', '2027-01-01')];
  assignCaseRows(input);
  assert.strictEqual(input[0].row, undefined);
});

test('assignCaseRows: a case with only history in view keeps its row (open bar past the horizon or filtered out)', () => {
  // Sent to Fristarkiv last week, applicant's deadline beyond the horizon: only the «utført» bar is in view
  const res = assignCaseRows([
    r('open', '1', 'ny', '2027-01-10'),
    r('fa', '2', 'fristarkiv', '2026-12-10', { isHistory: true }),
    r('fa', '2', 'fristarkiv', '2026-11-20', { isHistory: true })
  ]);
  assert.strictEqual(res.laneCount, 2);
  assert.deepStrictEqual(plain(res.ids), ['fa', 'open'], 'history-only row sorts by its latest history date');
  assert.deepStrictEqual(plain(res.ranges).map((x) => [x.id, x.row]), [['open', 1], ['fa', 0], ['fa', 0]]);
});

test('assignCaseRows: a history-only case does not change the order key of a case with an open bar', () => {
  const res = assignCaseRows([
    r('a', '1', 'ny', '2027-02-01'),
    r('a', '1', 'ny', '2026-12-01', { isHistory: true }),
    r('b', '2', 'ny', '2027-01-01')
  ]);
  assert.deepStrictEqual(plain(res.ids), ['b', 'a']);
});
