'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// Felles kollegaliste for begge retninger: «Ny medlesing» (Jeg medleser) velger
// saksbehandler fra samme liste som «Send til medlesing».
const { medlNewReaderOptions, resolveMedlReaderPick, addMedleser } = loadFunctions([
  '_medlKey', 'sanitizeText', 'addMedleser', 'medlNewReaderOptions', 'resolveMedlReaderPick'
]);
const { MEDL_NEW_OPTION } = loadFunctions([], { vars: ['MEDL_NEW_OPTION'] });

const plain = (x) => JSON.parse(JSON.stringify(x));
const NEW = MEDL_NEW_OPTION;
const list = [
  { name: 'Kari', active: true },
  { name: 'Ola', active: false },
  { name: 'Per', active: true }
];

// ── medlNewReaderOptions ────────────────────────────

test('medlNewReaderOptions: only active names, in list order (AC 1, 2)', () => {
  assert.deepStrictEqual(plain(medlNewReaderOptions(list)), ['Kari', 'Per']);
});

test('medlNewReaderOptions: empty or missing list gives no names (AC 6)', () => {
  assert.deepStrictEqual(plain(medlNewReaderOptions([])), []);
  assert.deepStrictEqual(plain(medlNewReaderOptions(null)), []);
});

// ── resolveMedlReaderPick ───────────────────────────

test('resolveMedlReaderPick: nothing chosen is an error (AC 5)', () => {
  assert.deepStrictEqual(plain(resolveMedlReaderPick(list, '', '', NEW)), { error: 'Velg saksbehandler.' });
});

test('resolveMedlReaderPick: a name from the list is used as is, not added', () => {
  assert.deepStrictEqual(plain(resolveMedlReaderPick(list, 'Per', 'ignored', NEW)), { name: 'Per', addToList: false });
});

test('resolveMedlReaderPick: new option with empty name is an error (AC 5)', () => {
  assert.deepStrictEqual(plain(resolveMedlReaderPick(list, NEW, '   ', NEW)),
    { error: 'Skriv navnet på den nye saksbehandleren.' });
});

test('resolveMedlReaderPick: a new name is trimmed and added (AC 3)', () => {
  assert.deepStrictEqual(plain(resolveMedlReaderPick(list, NEW, '  Lise ', NEW)), { name: 'Lise', addToList: true });
});

test('resolveMedlReaderPick: a typed name already on the list uses its spelling, not added (AC 4)', () => {
  assert.deepStrictEqual(plain(resolveMedlReaderPick(list, NEW, 'kari', NEW)), { name: 'Kari', addToList: false });
  // Også en inaktiv person: ikke dobbelt, og ikke reaktivert.
  assert.deepStrictEqual(plain(resolveMedlReaderPick(list, NEW, 'OLA', NEW)), { name: 'Ola', addToList: false });
});

test('resolveMedlReaderPick: works with an empty list (AC 6)', () => {
  assert.deepStrictEqual(plain(resolveMedlReaderPick([], NEW, 'Lise', NEW)), { name: 'Lise', addToList: true });
});

test('a name added from «Ny medlesing» is on the shared list as active (AC 3, 7)', () => {
  const pick = resolveMedlReaderPick(list, NEW, 'Lise', NEW);
  const next = addMedleser(list, pick.name);
  assert.deepStrictEqual(plain(next[next.length - 1]), { name: 'Lise', active: true });
  assert.deepStrictEqual(plain(medlNewReaderOptions(next)), ['Kari', 'Per', 'Lise']);
});

test('resolveMedlReaderPick: a name of only control characters is an empty name (AC 5)', () => {
  assert.deepStrictEqual(plain(resolveMedlReaderPick(list, NEW, '\u0001\u0007 ', NEW)),
    { error: 'Skriv navnet på den nye saksbehandleren.' });
  assert.deepStrictEqual(plain(resolveMedlReaderPick(list, NEW, 'Li\u0001se', NEW)), { name: 'Lise', addToList: true });
});

test('the «+ Ny» marker can never equal a name on the list (names are trimmed)', () => {
  assert.notStrictEqual(NEW, NEW.trim());
});

// ── act_MEDLESING_CREATE ────────────────────────────

function runCreate(payload, startList) {
  const saved = { list: null, recs: null };
  const appState = {};
  const { act_MEDLESING_CREATE } = loadFunctions(['act_MEDLESING_CREATE'], { globals: {
    medleserList: startList, medlesing: [], AppState: appState,
    addMedleser, sanitizeText: (x) => String(x || ''), uid: () => 'id1', todayStr: () => '2026-12-10',
    saveMedleserList: (l) => { saved.list = l; },
    saveMedlesing: () => { saved.recs = appState.medlesing; },
    navigateTo: () => {}, _medlUndo: () => {}
  } });
  act_MEDLESING_CREATE(payload);
  return saved;
}

test('act_MEDLESING_CREATE: addToList puts the new name on the shared list as active (AC 3, 7)', () => {
  const saved = runCreate({ caseNumber: 'NO1', saksbehandler: 'Lise', addToList: true, type: 'normal', date: '2026-12-10' }, list);
  assert.deepStrictEqual(plain(saved.list), plain(list).concat([{ name: 'Lise', active: true }]));
  assert.strictEqual(saved.recs[0].saksbehandler, 'Lise');
});

test('act_MEDLESING_CREATE: without addToList the list is not touched (AC 8)', () => {
  const saved = runCreate({ caseNumber: 'NO1', saksbehandler: 'Kari', addToList: false, type: 'normal', date: '2026-12-10', due: '2026-12-15' }, list);
  assert.strictEqual(saved.list, null);
  assert.strictEqual(saved.recs[0].due, '2026-12-15');
  assert.strictEqual(saved.recs[0].saksbehandler, 'Kari');
});
