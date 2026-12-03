'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const fns = loadFunctions(
  ['normalizeDevTodos', 'devTodoAdd', 'devTodoToggle', 'devTodoEdit', 'devTodoDelete',
   'devTodoMove', 'devTodoOpenCount', 'mergeDevTodos', 'readImportSettings', 'uid', '_devTodoText', '_devTodoIso',
   'isValidChecklistTemplate', 'normalizeHomeDeadlineFilter', 'defaultHomeDeadlineFilter'],
  { vars: ['DEV_TODO_MAX_LEN', 'HOME_DEADLINE_KINDS', 'HOME_DEADLINE_HORIZONS'] }
);
const { normalizeDevTodos, devTodoAdd, devTodoToggle, devTodoEdit, devTodoDelete,
  devTodoMove, devTodoOpenCount, mergeDevTodos, readImportSettings } = fns;

const plain = (v) => JSON.parse(JSON.stringify(v));
const T0 = '2026-12-03T10:00:00.000Z';
const T1 = '2026-12-04T09:00:00.000Z';
let n = 0;
const ids = () => 'id' + (++n);

function item(id, text, done) {
  return { id, text, done: !!done, created: T0, doneAt: done ? T1 : null };
}

// ── normalizeDevTodos (AC 1, 8) ─────────────────────

test('normalizeDevTodos: anything but an array gives an empty list', () => {
  [null, undefined, 'x', 5, {}, { a: 1 }].forEach((v) =>
    assert.deepStrictEqual(plain(normalizeDevTodos(v, ids)), [], String(v)));
});

test('normalizeDevTodos: drops entries without text, trims and caps text', () => {
  const long = 'a'.repeat(600);
  const r = normalizeDevTodos([
    null, 'x', { text: '' }, { text: '   ' }, { text: 3 },
    { id: 'a', text: '  Fiks zoom  ', done: false, created: T0 },
    { id: 'b', text: long, done: true, created: T0, doneAt: T1 }
  ], ids);
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].text, 'Fiks zoom');
  assert.strictEqual(r[1].text.length, 500);
  assert.strictEqual(r[1].done, true);
  assert.strictEqual(r[1].doneAt, T1);
});

test('normalizeDevTodos: regenerates missing, bad or duplicate ids', () => {
  const r = normalizeDevTodos([
    { text: 'uten id' }, { id: '<x>', text: 'dårlig id' },
    { id: 'a', text: 'første' }, { id: 'a', text: 'duplikat' }
  ], () => 'gen' + (++n));
  const seen = new Set(r.map((t) => t.id));
  assert.strictEqual(seen.size, 4);
  r.forEach((t) => assert.match(t.id, /^[A-Za-z0-9_-]{1,64}$/));
  assert.strictEqual(r[2].id, 'a');
});

test('normalizeDevTodos: open items have no doneAt; bad dates become null', () => {
  const r = normalizeDevTodos([
    { id: 'a', text: 'x', done: false, doneAt: T1, created: 'tull' }
  ], ids);
  assert.strictEqual(r[0].doneAt, null);
  assert.strictEqual(r[0].created, null);
});

// ── add (AC 2) ──────────────────────────────────────

test('devTodoAdd: empty or whitespace text is refused (same list back)', () => {
  const list = [item('a', 'x')];
  assert.strictEqual(devTodoAdd(list, '', T0, 'b'), list);
  assert.strictEqual(devTodoAdd(list, '   ', T0, 'b'), list);
  assert.strictEqual(devTodoAdd(list, null, T0, 'b'), list);
});

test('devTodoAdd: trims, appends after open items with id and created', () => {
  const list = [item('a', 'x'), item('d', 'ferdig', true)];
  const r = devTodoAdd(list, '  Ny ting ', T0, 'b');
  assert.deepStrictEqual(r.map((t) => t.id), ['a', 'b', 'd']);
  assert.deepStrictEqual(plain(r[1]), { id: 'b', text: 'Ny ting', done: false, created: T0, doneAt: null });
  assert.strictEqual(list.length, 2, 'input not mutated');
});

test('devTodoAdd: caps text at 500 characters', () => {
  assert.strictEqual(devTodoAdd([], 'b'.repeat(700), T0, 'x')[0].text.length, 500);
});

// ── open count (AC 3) ───────────────────────────────

test('devTodoOpenCount counts open items only', () => {
  assert.strictEqual(devTodoOpenCount([]), 0);
  assert.strictEqual(devTodoOpenCount([item('a', 'x'), item('b', 'y', true), item('c', 'z')]), 2);
});

// ── toggle (AC 4) ───────────────────────────────────

test('devTodoToggle: ticking sets doneAt', () => {
  const r = devTodoToggle([item('a', 'x'), item('b', 'y')], 'a', T1);
  assert.strictEqual(r.find((t) => t.id === 'a').done, true);
  assert.strictEqual(r.find((t) => t.id === 'a').doneAt, T1);
});

test('devTodoToggle: unticking clears doneAt and puts it last among open items', () => {
  const list = [item('a', 'x'), item('b', 'y'), item('c', 'z', true), item('d', 'w', true)];
  const r = devTodoToggle(list, 'd', T1);
  assert.deepStrictEqual(r.map((t) => t.id), ['a', 'b', 'd', 'c']);
  assert.strictEqual(r[2].done, false);
  assert.strictEqual(r[2].doneAt, null);
});

test('devTodoToggle: unknown id gives the same list back', () => {
  const list = [item('a', 'x')];
  assert.strictEqual(devTodoToggle(list, 'zz', T1), list);
});

// ── edit / delete ───────────────────────────────────

test('devTodoEdit: changes text, trims; empty text is refused', () => {
  const list = [item('a', 'x')];
  assert.strictEqual(devTodoEdit(list, 'a', '  ny  ')[0].text, 'ny');
  assert.strictEqual(devTodoEdit(list, 'a', '  '), list);
  assert.strictEqual(devTodoEdit(list, 'zz', 'ny'), list);
});

test('devTodoDelete removes the item', () => {
  assert.deepStrictEqual(devTodoDelete([item('a', 'x'), item('b', 'y')], 'a').map((t) => t.id), ['b']);
});

// ── move (AC 5) ─────────────────────────────────────

test('devTodoMove: moves among open items, skipping done ones', () => {
  const list = [item('a', '1'), item('x', 'ferdig', true), item('b', '2'), item('c', '3')];
  assert.deepStrictEqual(devTodoMove(list, 'b', -1).filter((t) => !t.done).map((t) => t.id), ['b', 'a', 'c']);
  assert.deepStrictEqual(devTodoMove(list, 'b', 1).filter((t) => !t.done).map((t) => t.id), ['a', 'c', 'b']);
});

test('devTodoMove: first cannot go up, last cannot go down, done items do not move', () => {
  const list = [item('a', '1'), item('b', '2'), item('x', 'ferdig', true)];
  assert.strictEqual(devTodoMove(list, 'a', -1), list);
  assert.strictEqual(devTodoMove(list, 'b', 1), list);
  assert.strictEqual(devTodoMove(list, 'x', -1), list);
});

// ── merge on import (AC 7) ──────────────────────────

test('mergeDevTodos: keeps local items, adds imported ones with new ids', () => {
  const local = [item('a', 'lokal'), item('b', 'begge (lokal)')];
  const imp = [item('b', 'begge (fil)', true), item('c', 'bare i fil')];
  const r = mergeDevTodos(local, imp);
  assert.deepStrictEqual(r.map((t) => t.id), ['a', 'b', 'c']);
  assert.strictEqual(r[1].text, 'begge (lokal)');
  assert.strictEqual(r[1].done, false);
});

test('mergeDevTodos: importing the same export twice adds nothing', () => {
  const local = [item('a', 'x'), item('b', 'y', true)];
  assert.deepStrictEqual(plain(mergeDevTodos(local, plain(local))), plain(local));
});

test('mergeDevTodos: into an empty list restores the export exactly', () => {
  const exp = [item('a', 'x'), item('b', 'y', true)];
  assert.deepStrictEqual(plain(mergeDevTodos([], exp)), plain(exp));
});

// ── readImportSettings (AC 7, 8) ────────────────────

test('readImportSettings: a file without devTodos changes nothing', () => {
  assert.strictEqual('devTodos' in readImportSettings({ cases: [] }), false);
});

test('readImportSettings: a non-array devTodos is ignored', () => {
  assert.strictEqual('devTodos' in readImportSettings({ devTodos: { a: 1 } }), false);
  assert.strictEqual('devTodos' in readImportSettings({ devTodos: 'x' }), false);
});

test('readImportSettings: devTodos are read and validated', () => {
  const r = readImportSettings({ devTodos: [item('a', ' x '), { text: '' }, null] });
  assert.strictEqual(r.devTodos.length, 1);
  assert.strictEqual(r.devTodos[0].text, 'x');
});

// ── Gjennomgang: escaping, lagring, eksport, import i reduceren ─────
const fs = require('fs');
const path = require('path');
const { extractFunctionSource } = require('./extractFunctions');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'PatentDesk.html'), 'utf8');

function rowFns(editing) {
  return loadFunctions(['_devTodoRow', 'esc'], { vars: ['DEV_TODO_MAX_LEN'], globals: { _devTodoEditing: editing } });
}
const EVIL = '<script>alert(1)</script> & "x"';

test('_devTodoRow escapes the text in the read view (AC 9)', () => {
  const h = rowFns(null)._devTodoRow(item('a', EVIL), true, true);
  assert.ok(!h.includes('<script>'), h);
  assert.ok(h.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;'), h);
});

test('_devTodoRow escapes the text in the edit field value (AC 9)', () => {
  const h = rowFns('a')._devTodoRow(item('a', EVIL), true, true);
  assert.ok(!h.includes('<script>'), h);
  assert.ok(h.includes('value="&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;"'), h);
});

function storageFns(raw) {
  const store = { pt_dev_todos: raw };
  const f = loadFunctions(['loadDevTodos', 'saveDevTodos', 'normalizeDevTodos', '_devTodoText', '_devTodoIso', 'uid'], {
    vars: ['DEV_TODO_KEY', 'DEV_TODO_MAX_LEN'],
    globals: {
      localStorage: { getItem: (k) => (k in store ? store[k] : null) },
      lsSetSafe: (k, v) => { store[k] = v; }
    }
  });
  return { f, store };
}

test('loadDevTodos: missing or corrupt storage gives an empty list (AC 1)', () => {
  assert.deepStrictEqual(plain(storageFns(undefined).f.loadDevTodos()), []);
  assert.deepStrictEqual(plain(storageFns('{ikke json').f.loadDevTodos()), []);
  assert.deepStrictEqual(plain(storageFns('"tekst"').f.loadDevTodos()), []);
});

test('saveDevTodos → loadDevTodos round-trips (AC 6)', () => {
  const { f } = storageFns(undefined);
  const list = [item('a', 'x'), item('b', 'y', true)];
  f.saveDevTodos(list);
  assert.deepStrictEqual(plain(f.loadDevTodos()), plain(list));
});

test('makeExportPayload includes devTodos (AC 7)', () => {
  assert.match(extractFunctionSource(HTML, 'makeExportPayload'), /devTodos:\s*devTodos/);
});

test('DATA_IMPORT applies devTodosAfterImport in every import mode (AC 7)', () => {
  const src = extractFunctionSource(HTML, '_dispatch');
  const block = src.slice(src.indexOf("case 'DATA_IMPORT'"), src.indexOf("case 'HIST_DATE_EDIT'"));
  assert.match(block, /devTodosAfterImport\(devTodos, d, /);
  // utenfor if (mergeMode) {...} else {...}: står etter else-grenen
  assert.ok(block.indexOf('devTodosAfterImport') > block.indexOf("'caseSource' in s"));
});

test('devTodosAfterImport: merges when the file has devTodos, same list otherwise', () => {
  const f = loadFunctions(['devTodosAfterImport', 'mergeDevTodos', 'readImportSettings', 'normalizeDevTodos', '_devTodoText', '_devTodoIso', 'uid',
    'isValidChecklistTemplate', 'normalizeHomeDeadlineFilter', 'defaultHomeDeadlineFilter'],
  { vars: ['DEV_TODO_MAX_LEN', 'HOME_DEADLINE_KINDS', 'HOME_DEADLINE_HORIZONS'] });
  const local = [item('a', 'x')];
  assert.strictEqual(f.devTodosAfterImport(local, { cases: [] }), local);
  assert.deepStrictEqual(plain(f.devTodosAfterImport(local, { devTodos: [item('a', 'fil'), item('b', 'ny')] }).map((t) => t.text)), ['x', 'ny']);
});

test('normalizeDevTodos/mergeDevTodos: ids named like Object.prototype keys are kept (no duplicates on re-import)', () => {
  const r = normalizeDevTodos([{ id: 'constructor', text: 'a' }, { id: 'toString', text: 'b' }], ids);
  assert.deepStrictEqual(plain(r.map((t) => t.id)), ['constructor', 'toString']);
  assert.strictEqual(mergeDevTodos(r, plain(r)).length, 2);
});

// ── Fokus etter ny tegning ──────────────────────────
const { devTodoFocusKey, devTodoFocusFallback } = loadFunctions(['devTodoFocusKey', 'devTodoFocusFallback']);

test('devTodoFocusKey: selector for the same control after re-render', () => {
  assert.strictEqual(devTodoFocusKey({ dataset: { dtToggle: 'a' } }), '[data-dt-toggle="a"]');
  assert.strictEqual(devTodoFocusKey({ dataset: { dtDel: 'a' } }), '[data-dt-del="a"]');
  assert.strictEqual(devTodoFocusKey({ dataset: { dtMove: '-1', dtId: 'a' } }), '[data-dt-move="-1"][data-dt-id="a"]');
  assert.strictEqual(devTodoFocusKey({ dataset: { dtEditbtn: 'a' } }), '[data-dt-editbtn="a"]');
  assert.strictEqual(devTodoFocusKey({ dataset: { dtEdit: 'a' } }), '[data-dt-editbtn="a"]');
  assert.strictEqual(devTodoFocusKey(null), '');
  assert.strictEqual(devTodoFocusKey({ dataset: {} }), '');
});

test('devTodoFocusFallback: the same item\'s checkbox, or nothing', () => {
  assert.strictEqual(devTodoFocusFallback('[data-dt-move="-1"][data-dt-id="a"]'), '[data-dt-toggle="a"]');
  assert.strictEqual(devTodoFocusFallback('[data-dt-del="b"]'), '[data-dt-toggle="b"]');
  assert.strictEqual(devTodoFocusFallback(''), '');
});

// ── Arbeidsfilen erstatter lista (eierens valg) ─────
test('devTodosAfterImport with replace: the work file\'s list replaces the local one', () => {
  const f = loadFunctions(['devTodosAfterImport', 'mergeDevTodos', 'readImportSettings', 'normalizeDevTodos', '_devTodoText', '_devTodoIso', 'uid',
    'isValidChecklistTemplate', 'normalizeHomeDeadlineFilter', 'defaultHomeDeadlineFilter'],
  { vars: ['DEV_TODO_MAX_LEN', 'HOME_DEADLINE_KINDS', 'HOME_DEADLINE_HORIZONS'] });
  const local = [item('a', 'lokal'), item('b', 'slettet i fila')];
  assert.deepStrictEqual(plain(f.devTodosAfterImport(local, { devTodos: [item('a', 'fil', true)] }, true)), plain([item('a', 'fil', true)]));
  assert.deepStrictEqual(plain(f.devTodosAfterImport(local, { devTodos: [] }, true)), []);
  // eldre arbeidsfil uten feltet: lista står
  assert.strictEqual(f.devTodosAfterImport(local, { cases: [] }, true), local);
});

test('the work file load asks DATA_IMPORT to replace the list; the reducer passes it on', () => {
  assert.match(extractFunctionSource(HTML, '_wfLoad'), /devTodosReplace:\s*true/);
  const src = extractFunctionSource(HTML, '_dispatch');
  assert.match(src, /devTodosAfterImport\(devTodos, d, payload\.devTodosReplace === true\)/);
});
