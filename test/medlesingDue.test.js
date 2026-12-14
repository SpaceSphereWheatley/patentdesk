'use strict';
// «Jeg medleser»: frist, flagg på Hjem, redigering, dubletter, sortering,
// angre og saksnummer i «Hos medleser». Se CHANGELOG 4.111.0.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions([
  'normalizeMedlesingRec', 'normalizeMedlesingList', '_medlCaseKey', 'medlesingDuplicate',
  'checkMedlesingFields', 'sortMedlesingList', 'medlesingDueRows', 'medlesingDueBadge',
  'medlesingAfterUndo', 'medlLogSyncCaseNumbers'
], { vars: ['MEDL_DUE_WARN_WORKDAYS'] });

const TODAY = '2026-12-17'; // torsdag
// Arbeidsdager fra i morgen til og med fristen, som workDaysUntil; helg og
// ferie 2026-12-28..2026-12-31 er fri.
const OFF = new Set(['2026-12-19', '2026-12-20', '2026-12-26', '2026-12-27', '2026-12-24', '2026-12-25']);
function isoAdd(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function makeWd(off) {
  return (due) => {
    if (due <= TODAY) return 0;
    let n = 0;
    for (let cur = isoAdd(TODAY, 1); cur <= due; cur = isoAdd(cur, 1)) if (!off.has(cur)) n++;
    return n;
  };
}
const wd = makeWd(OFF);
const days = (due) => Math.round((Date.parse(due) - Date.parse(TODAY)) / 86400000);
const rec = (o) => Object.assign({ id: 'm' + Math.random(), caseNumber: '23/001', saksbehandler: 'Kari', type: 'normal',
  date: '2026-12-10', due: '2026-12-22', checklist: {}, notat: '', completed: false }, o);
const plain = (x) => JSON.parse(JSON.stringify(x));
const ids = (rows) => rows.map((r) => r.rec.id);

// ── Frist på gamle lesinger (migrering / import) ──────────────
test('AC8: a reading without due gets its own date as due; nothing else changes', () => {
  const old = { id: 'a', caseNumber: '1', saksbehandler: 'K', type: 'normal', date: '2026-01-05', checklist: { x: true }, notat: 'n', completed: true };
  const out = F.normalizeMedlesingRec(old);
  assert.strictEqual(out.due, '2026-01-05');
  assert.deepStrictEqual(Object.assign({}, out, { due: undefined }), Object.assign({}, old, { due: undefined }));
  assert.strictEqual(old.due, undefined, 'input is not mutated');
});

test('normalizeMedlesingRec keeps a valid due and returns the same object', () => {
  const r = rec({ due: '2026-12-30' });
  assert.strictEqual(F.normalizeMedlesingRec(r), r);
});

test('normalizeMedlesingRec replaces an invalid due with the date', () => {
  assert.strictEqual(F.normalizeMedlesingRec(rec({ due: 'tull' })).due, '2026-12-10');
});

test('normalizeMedlesingList drops entries without id and fills checklist/notat', () => {
  const out = F.normalizeMedlesingList([null, { id: '' }, { id: 'b', caseNumber: '2', date: '2026-02-01' }]);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].due, '2026-02-01');
  assert.deepStrictEqual(plain(out[0].checklist), {});
  assert.strictEqual(out[0].notat, '');
  assert.deepStrictEqual(plain(F.normalizeMedlesingList('x')), []);
});

// ── Flagg på Hjem ─────────────────────────────────────────────
test('AC1–3: flagged at 3 workdays or fewer, not at 4; weekend does not count', () => {
  const r18 = rec({ id: 'fre', due: '2026-12-18' });    // 1
  const r21 = rec({ id: 'man', due: '2026-12-21' });    // 2 (helg hoppes over)
  const r22 = rec({ id: 'tir', due: '2026-12-22' });    // 3
  const r23 = rec({ id: 'ons', due: '2026-12-23' });    // 4
  const rows = F.medlesingDueRows([r23, r22, r21, r18], wd, days);
  assert.deepStrictEqual(ids(rows), ['fre', 'man', 'tir']);
  assert.deepStrictEqual(plain(rows.map((r) => r.wd)), [1, 2, 3]);
});

test('AC4: due today and overdue are flagged, overdue first', () => {
  const rows = F.medlesingDueRows([rec({ id: 'idag', due: TODAY }), rec({ id: 'over', due: '2026-12-15' })], wd, days);
  assert.deepStrictEqual(ids(rows), ['over', 'idag']);
  assert.deepStrictEqual(plain(F.medlesingDueBadge(rows[0].d, rows[0].wd)), { cls: 'overdue', text: '2d forfalt' });
  assert.deepStrictEqual(plain(F.medlesingDueBadge(rows[1].d, rows[1].wd)), { cls: 'urgent', text: 'I dag' });
  assert.deepStrictEqual(plain(F.medlesingDueBadge(4, 2)), { cls: 'urgent', text: '2 arb.dager' });
  assert.deepStrictEqual(plain(F.medlesingDueBadge(1, 1)), { cls: 'urgent', text: '1 arb.dag' });
});

test('AC5: vacation and holidays do not count, so the flag comes earlier', () => {
  const vac = new Set([...OFF, '2026-12-18', '2026-12-21', '2026-12-22']);
  const rows = F.medlesingDueRows([rec({ id: 'x', due: '2026-12-29' })], makeWd(vac), days);
  // 23., 28., 29. = 3 arbeidsdager (24.–27. er helligdager/helg)
  assert.deepStrictEqual(ids(rows), ['x']);
  assert.strictEqual(F.medlesingDueRows([rec({ due: '2026-12-29' })], wd, days).length, 0);
});

test('AC6: completed readings, readings without due and an empty list give no flag', () => {
  assert.strictEqual(F.medlesingDueRows([rec({ due: '2026-12-15', completed: true })], wd, days).length, 0);
  assert.strictEqual(F.medlesingDueRows([rec({ due: '' })], wd, days).length, 0);
  assert.deepStrictEqual(plain(F.medlesingDueRows([], wd, days)), []);
  assert.deepStrictEqual(plain(F.medlesingDueRows(undefined, wd, days)), []);
});

test('the warning limit is 3 workdays', () => {
  assert.strictEqual(F.MEDL_DUE_WARN_WORKDAYS, 3);
});

// ── Feltsjekk (ny og redigering) ──────────────────────────────
const base = { caseNumber: '23/009', date: '2026-12-10', due: '2026-12-22' };

test('checkMedlesingFields: required fields and due before date are errors', () => {
  assert.match(F.checkMedlesingFields(Object.assign({}, base, { caseNumber: ' ' }), [], TODAY).error, /Saksnummer/);
  assert.match(F.checkMedlesingFields(Object.assign({}, base, { date: '' }), [], TODAY).error, /dato/i);
  assert.match(F.checkMedlesingFields(Object.assign({}, base, { due: '' }), [], TODAY).error, /Frist/);
  assert.match(F.checkMedlesingFields(Object.assign({}, base, { due: '2026-12-09' }), [], TODAY).error, /Frist/);
  const ok = F.checkMedlesingFields(base, [], TODAY);
  assert.strictEqual(ok.error, null);
  assert.deepStrictEqual(plain(ok.warnings), []);
});

test('checkMedlesingFields: due equal to the date is allowed', () => {
  assert.strictEqual(F.checkMedlesingFields(Object.assign({}, base, { due: base.date }), [], TODAY).error, null);
});

test('checkMedlesingFields: a date in the future is a warning, not an error', () => {
  const r = F.checkMedlesingFields(Object.assign({}, base, { date: '2026-12-18', due: '2026-12-22' }), [], TODAY);
  assert.strictEqual(r.error, null);
  assert.strictEqual(r.warnings.length, 1);
  assert.match(r.warnings[0], /frem i tid/);
});

test('duplicate: an ongoing reading of the same case number blocks (case and spaces ignored)', () => {
  const list = [rec({ id: 'p', caseNumber: 'NO 23/009 ' })];
  const r = F.checkMedlesingFields(Object.assign({}, base, { caseNumber: 'no  23/009' }), list, TODAY);
  assert.match(r.error, /pågående/);
});

test('duplicate: a completed reading only warns (new round)', () => {
  const list = [rec({ id: 'f', caseNumber: '23/009', completed: true })];
  const r = F.checkMedlesingFields(base, list, TODAY);
  assert.strictEqual(r.error, null);
  assert.match(r.warnings[0], /fullført/);
});

test('duplicate: the reading being edited does not count against itself', () => {
  const list = [rec({ id: 'self', caseNumber: '23/009' })];
  assert.strictEqual(F.checkMedlesingFields(base, list, TODAY, 'self').error, null);
  assert.strictEqual(F.medlesingDuplicate(list, '23/009', 'self'), null);
  assert.strictEqual(F.medlesingDuplicate(list, '23/009').open, true);
});

// ── Sortering ─────────────────────────────────────────────────
test('sortMedlesingList: ongoing first by due, then completed newest first; input untouched', () => {
  const list = [
    rec({ id: 'f-old', completed: true, date: '2026-01-01' }),
    rec({ id: 'p-late', due: '2026-12-30' }),
    rec({ id: 'f-new', completed: true, date: '2026-11-01' }),
    rec({ id: 'p-soon', due: '2026-12-18' }),
    rec({ id: 'p-nodue', due: '' })
  ];
  const before = list.map((r) => r.id);
  assert.deepStrictEqual(F.sortMedlesingList(list).map((r) => r.id), ['p-soon', 'p-late', 'p-nodue', 'f-new', 'f-old']);
  assert.deepStrictEqual(list.map((r) => r.id), before);
});

// ── Angre ─────────────────────────────────────────────────────
test('medlesingAfterUndo: an edit gets its old record back, but keeps the current note', () => {
  const before = rec({ id: 'u', caseNumber: 'gammel', notat: 'gammelt notat' });
  const now = [rec({ id: 'other' }), Object.assign({}, before, { caseNumber: 'ny', notat: 'nytt notat' })];
  const out = F.medlesingAfterUndo(now, { mode: 'medlesing', medlId: 'u', before: before, index: 1 });
  assert.strictEqual(out[1].caseNumber, 'gammel');
  assert.strictEqual(out[1].notat, 'nytt notat');
  assert.strictEqual(out[0], now[0]);
});

test('medlesingAfterUndo: a deleted reading is put back where it stood', () => {
  const del = rec({ id: 'd' });
  const out = F.medlesingAfterUndo([rec({ id: 'a' }), rec({ id: 'b' })], { mode: 'medlesing', medlId: 'd', before: del, index: 1 });
  assert.deepStrictEqual(out.map((r) => r.id), ['a', 'd', 'b']);
});

test('medlesingAfterUndo: a created reading is removed', () => {
  const out = F.medlesingAfterUndo([rec({ id: 'a' }), rec({ id: 'new' })], { mode: 'medlesing', medlId: 'new', before: null, index: 1 });
  assert.deepStrictEqual(out.map((r) => r.id), ['a']);
});

test('medlesingAfterUndo: other snapshot modes leave the list alone', () => {
  const list = [rec({ id: 'a' })];
  assert.strictEqual(F.medlesingAfterUndo(list, { mode: 'patch' }), list);
  assert.strictEqual(F.medlesingAfterUndo(list, null), list);
});

// ── «Hos medleser»: saksnummeret følger saken ─────────────────
test('medlLogSyncCaseNumbers: a renamed case updates its log entries; same array when nothing changes', () => {
  const log = [
    { id: '1', caseId: 'c1', caseNumber: 'gammel', reader: 'K', sent: '2026-12-01', returned: null },
    { id: '2', caseId: 'gone', caseNumber: 'slettet', reader: 'K', sent: '2026-11-01', returned: '2026-11-03' }
  ];
  const out = F.medlLogSyncCaseNumbers(log, [{ id: 'c1', caseNumber: 'ny' }]);
  assert.strictEqual(out[0].caseNumber, 'ny');
  assert.strictEqual(out[1], log[1], 'a deleted case keeps its stored number');
  assert.strictEqual(log[0].caseNumber, 'gammel', 'input is not mutated');
  assert.strictEqual(F.medlLogSyncCaseNumbers(out, [{ id: 'c1', caseNumber: 'ny' }]), out);
});

test('fillMedlesingDue fills due on stored readings and keeps entries without id', () => {
  const G = loadFunctions(['fillMedlesingDue', 'normalizeMedlesingRec']);
  const bad = { caseNumber: 'uten id' };
  const out = G.fillMedlesingDue([bad, { id: 'a', date: '2026-03-03' }]);
  assert.strictEqual(out[0], bad);
  assert.strictEqual(out[1].due, '2026-03-03');
  assert.deepStrictEqual(plain(G.fillMedlesingDue(null)), []);
});
