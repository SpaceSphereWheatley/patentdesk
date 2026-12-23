'use strict';
// «Jeg medleser»: frist, flagg på Hjem, redigering, dubletter, sortering,
// angre og saksnummer i «Hos medleser». Se CHANGELOG 4.111.0.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions([
  'normalizeMedlesingRec', 'normalizeMedlesingList', 'pickMedlesingFields', '_medlCaseKey', 'medlesingDuplicate',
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

// ── Etter review (4.111.0) ─────────────────────────────────────
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { extractFunctionSource } = require('./extractFunctions');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'PatentDesk.html'), 'utf8');

test('review 1/8: import keeps only known fields, clamps type, and never takes __proto__', () => {
  const evil = JSON.parse('{"id":"x","type":"\\"><img src=x>","__proto__":{"polluted":1},"caseNumber":"1","date":"2026-01-01","extra":"bort"}');
  const out = F.normalizeMedlesingList([evil])[0];
  assert.strictEqual(out.type, 'normal');
  assert.strictEqual(out.polluted, undefined);
  assert.strictEqual(Object.getPrototypeOf(out), Object.getPrototypeOf(F.normalizeMedlesingList([{ id: 'y' }])[0]));
  assert.strictEqual('extra' in out, false);
  assert.strictEqual(F.normalizeMedlesingRec(rec({ type: 'medium_stor' })).type, 'medium_stor');
  assert.strictEqual(F.normalizeMedlesingRec(rec({ type: 'tull' })).type, 'normal');
});

test('review 1: the list escapes id and type in attributes', () => {
  const src = extractFunctionSource(HTML, 'renderMedlesingList');
  assert.match(src, /data-id="' \+ esc\(rec\.id\)/);
  assert.match(src, /medl-type-' \+ esc\(rec\.type\)/);
});

test('review 5: a deadline on a non-workday with no workday before it reads «I dag», never «0 arb.dager»', () => {
  assert.deepStrictEqual(plain(F.medlesingDueBadge(1, 0)), { cls: 'urgent', text: 'I dag' });
});

test('review 6: in edit mode only the changed fields give warnings', () => {
  const list = [rec({ id: 'f', caseNumber: '23/009', completed: true })];
  const fields = Object.assign({}, base, { date: '2026-12-18', due: '2026-12-22' });
  assert.strictEqual(F.checkMedlesingFields(fields, list, TODAY, 'self', ['due']).warnings.length, 0);
  assert.strictEqual(F.checkMedlesingFields(fields, list, TODAY, 'self', ['date']).warnings.length, 1);
  assert.strictEqual(F.checkMedlesingFields(fields, list, TODAY, 'self', ['caseNumber']).warnings.length, 1);
  assert.strictEqual(F.checkMedlesingFields(fields, list, TODAY, 'self').warnings.length, 2);
});

// Actions i en egen kontekst, så tilstanden kan leses mellom kallene
function actionSandbox(start, extra) {
  const ctx = vm.createContext(Object.assign({
    console, medlesing: start, medleserList: [{ name: 'Kari', active: true }], undoSnapshot: null,
    sanitizeText: (x) => String(x == null ? '' : x), uid: () => 'new1', todayStr: () => TODAY,
    saveMedlesing: () => {}, saveMedleserList: () => {}, navigateTo: () => {}, renderMedlesingDetail: () => {},
    showUndoToast: (m) => { ctx.toasts.push(m); }, showToast: (m) => { ctx.toasts.push(m); }, toasts: []
  }, extra || {}));
  ctx.AppState = {
    get medlesing() { return ctx.medlesing; }, set medlesing(v) { ctx.medlesing = v; },
    set undoSnapshot(v) { ctx.undoSnapshot = v; }, get undoSnapshot() { return ctx.undoSnapshot; }
  };
  const names = ['_medlUndo', '_medlReplace', 'applyMedlesingEdit', 'toDisplay', 'act_MEDLESING_CREATE', 'act_MEDLESING_EDIT',
    'act_MEDLESING_COMPLETE_TOGGLE', 'act_MEDLESING_ITEM_TOGGLE', 'act_MEDLESING_TYPE_CHANGE', 'act_MEDLESING_DELETE',
    'addMedleser', '_medlKey', 'checkMedlesingFields', 'medlesingDuplicate', '_medlCaseKey', 'medlesingAfterUndo', 'medlesingDuplicate'];
  vm.runInContext(names.map((n) => extractFunctionSource(HTML, n)).join('\n') +
    '\nvar MEDL_DUE_WARN_WORKDAYS = 3;', ctx);
  return ctx;
}
const undo = (ctx) => { ctx.medlesing = ctx.medlesingAfterUndo(ctx.medlesing, ctx.undoSnapshot); };

test('AC10: create, item toggle, type change and complete/reopen each undo in one step', () => {
  const a = rec({ id: 'a', due: '2026-12-30' }), b = rec({ id: 'b', caseNumber: '2', due: '2026-12-30' });
  const ctx = actionSandbox([a, b]);
  ctx.act_MEDLESING_CREATE({ caseNumber: '9', saksbehandler: 'Kari', type: 'normal', date: TODAY, due: '2026-12-22' });
  assert.strictEqual(ctx.medlesing.length, 3);
  undo(ctx);
  assert.deepStrictEqual(ctx.medlesing.map((m) => m.id), ['a', 'b']);

  ctx.act_MEDLESING_ITEM_TOGGLE({ id: 'a', itemId: 'x', checked: true });
  assert.strictEqual(ctx.medlesing[0].checklist.x, true);
  assert.strictEqual(a.checklist.x, undefined, 'the stored record is not mutated');
  undo(ctx);
  assert.strictEqual(ctx.medlesing[0].checklist.x, undefined);

  ctx.act_MEDLESING_TYPE_CHANGE({ id: 'a', type: 'medium_stor' });
  undo(ctx);
  assert.strictEqual(ctx.medlesing[0].type, 'normal');

  ctx.act_MEDLESING_COMPLETE_TOGGLE({ id: 'b' });
  assert.strictEqual(ctx.medlesing[1].completed, true);
  undo(ctx);
  assert.strictEqual(ctx.medlesing[1].completed, false);
});

test('review 7: the undo index is where the record stood before the action', () => {
  const ctx = actionSandbox([rec({ id: 'a' }), rec({ id: 'b', caseNumber: '2' }), rec({ id: 'c', caseNumber: '3' })]);
  ctx.act_MEDLESING_TYPE_CHANGE({ id: 'b', type: 'medium_stor' });
  assert.strictEqual(ctx.undoSnapshot.index, 1);
  ctx.act_MEDLESING_EDIT({ id: 'c', changes: { caseNumber: '33' } });
  assert.strictEqual(ctx.undoSnapshot.index, 2);
});

test('AC7: editing to a new saksbehandler adds the name to the colleague list, and stats follow', () => {
  const ctx = actionSandbox([rec({ id: 'a', due: '2026-12-30' })]);
  ctx.act_MEDLESING_EDIT({ id: 'a', changes: { saksbehandler: 'Lise', addToList: true } });
  assert.strictEqual(ctx.medlesing[0].saksbehandler, 'Lise');
  assert.deepStrictEqual(plain(ctx.medleserList), [{ name: 'Kari', active: true }, { name: 'Lise', active: true }]);
  const S = loadFunctions(['medleserStatsBoth', 'medlCutoff12m', '_medlKey']);
  const rows = plain(S.medleserStatsBoth([], ctx.medlesing, TODAY, ctx.medleserList));
  assert.strictEqual(rows.find((r) => r.name === 'Lise').byMeTotal, 1);
  assert.strictEqual(rows.find((r) => r.name === 'Kari').byMeTotal, 0);
});

test('AC7: an edit that fails the check changes nothing', () => {
  const ctx = actionSandbox([rec({ id: 'a', due: '2026-12-30' }), rec({ id: 'b', caseNumber: '2' })]);
  const before = ctx.medlesing;
  ctx.act_MEDLESING_EDIT({ id: 'a', changes: { caseNumber: '2' } });   // pågående dublett
  ctx.act_MEDLESING_EDIT({ id: 'a', changes: { saksbehandler: '' } });
  ctx.act_MEDLESING_EDIT({ id: 'a', changes: { due: '' } });
  assert.strictEqual(ctx.medlesing, before);
  assert.strictEqual(ctx.undoSnapshot, null);
});

test('review 4: moving the date of a migrated reading (due = date) moves due along', () => {
  const r = rec({ date: '2026-11-02', due: '2026-11-02' });
  assert.strictEqual(F2().applyMedlesingEdit(r, { date: '2026-11-05' }).due, '2026-11-05');
  // a real deadline later than the new date stays
  assert.strictEqual(F2().applyMedlesingEdit(rec({ date: '2026-11-02', due: '2026-11-20' }), { date: '2026-11-05' }).due, '2026-11-20');
  // due given in the same edit wins
  assert.strictEqual(F2().applyMedlesingEdit(r, { date: '2026-11-05', due: '2026-11-09' }).due, '2026-11-09');
  const ctx = actionSandbox([rec({ id: 'm', date: '2026-11-02', due: '2026-11-02' })]);
  ctx.act_MEDLESING_EDIT({ id: 'm', changes: { date: '2026-11-05' } });
  assert.strictEqual(ctx.medlesing[0].date, '2026-11-05');
  assert.strictEqual(ctx.medlesing[0].due, '2026-11-05');
});
function F2() { return loadFunctions(['applyMedlesingEdit'], { globals: { sanitizeText: (x) => String(x == null ? '' : x) } }); }

test('AC9: no medlesing action, and no undo, is allowed in a read-only tab', () => {
  const R = loadFunctions(['readOnlyAllowsAction'], { vars: ['READ_ONLY_VIEW_ACTIONS'] });
  ['MEDLESING_CREATE', 'MEDLESING_EDIT', 'MEDLESING_NOTAT_CHANGE', 'MEDLESING_ITEM_TOGGLE', 'MEDLESING_TYPE_CHANGE',
    'MEDLESING_COMPLETE_TOGGLE', 'MEDLESING_DELETE', 'CASE_UNDO'].forEach((a) => {
    assert.strictEqual(R.readOnlyAllowsAction(a), false, a);
  });
  // The note is saved through dispatch only, so the read-only guard covers typing and pagehide
  const ev = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', '20-events-settings.js'), 'utf8');
  assert.match(ev, /dispatch\('MEDLESING_NOTAT_CHANGE'/);
  assert.doesNotMatch(ev, /saveMedlesing\(/);
});

// ── Migrering 10 → 11 ─────────────────────────────────────────
function fakeStorage(init) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); },
    writes: 0, dump: () => Object.fromEntries(m) };
}
// Steg 10 i SCHEMA_MIGRATIONS, hentet ut med klammetelling
function migrationStep10Source() {
  const start = HTML.indexOf('  10: function() {');
  assert.ok(start > 0, 'SCHEMA_MIGRATIONS[10] finnes');
  let i = HTML.indexOf('{', start), depth = 0;
  for (; i < HTML.length; i++) { if (HTML[i] === '{') depth++; else if (HTML[i] === '}' && --depth === 0) break; }
  return HTML.slice(HTML.indexOf('function', start), i + 1);
}
function migration(ls) {
  let writes = 0;
  const ctx = vm.createContext({ console, localStorage: ls, MEDLESING_KEY: 'pt_medlesing',
    pdSetItem: (k, v) => { writes++; ls.setItem(k, v); } });
  vm.runInContext(['fillMedlesingDue', 'normalizeMedlesingRec'].map((n) => extractFunctionSource(HTML, n)).join('\n') +
    '\nvar step10 = ' + migrationStep10Source() + ';', ctx);
  return { run: () => ctx.step10(), writes: () => writes };
}

test('SCHEMA_MIGRATIONS[10]: gives old readings due = date, idempotent, writes only on change', () => {
  const ls = fakeStorage({ pt_medlesing: JSON.stringify([{ id: 'a', caseNumber: '1', date: '2026-03-03', checklist: {}, notat: '' }, { caseNumber: 'uten id' }]) });
  const m = migration(ls);
  m.run();
  const after = JSON.parse(ls.dump().pt_medlesing);
  assert.strictEqual(after[0].due, '2026-03-03');
  assert.deepStrictEqual(after[1], { caseNumber: 'uten id' }, 'nothing is lost');
  assert.strictEqual(m.writes(), 1);
  m.run();
  assert.strictEqual(m.writes(), 1, 'second run writes nothing');
});

test('SCHEMA_MIGRATIONS[10]: invalid JSON and a missing key are left alone', () => {
  const bad = fakeStorage({ pt_medlesing: '{oops' });
  const m = migration(bad);
  m.run();
  assert.strictEqual(bad.dump().pt_medlesing, '{oops');
  assert.strictEqual(m.writes(), 0);
  const none = migration(fakeStorage({}));
  none.run();
  assert.strictEqual(none.writes(), 0);
});

test('SCHEMA_VERSION is 15 (4.142.0: claims not assessed)', () => {
  assert.strictEqual(loadFunctions([], { vars: ['SCHEMA_VERSION'] }).SCHEMA_VERSION, 15);
});
