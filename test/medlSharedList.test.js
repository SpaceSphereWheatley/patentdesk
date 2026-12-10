'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// Felles kollegaliste for begge retninger: «Ny medlesing» (Jeg medleser) velger
// saksbehandler fra samme liste som «Send til medlesing».
const { medlNewReaderOptions, resolveMedlReaderPick, addMedleser } = loadFunctions([
  '_medlKey', 'addMedleser', 'medlNewReaderOptions', 'resolveMedlReaderPick'
]);

const plain = (x) => JSON.parse(JSON.stringify(x));
const NEW = '__ny__';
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
