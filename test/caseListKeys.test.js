'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { caseRowLabel, caseRowDaysWords, clampRowIndex, nextRowIndex, rovingRowIndex } =
  loadFunctions(['caseRowLabel', 'caseRowDaysWords', 'clampRowIndex', 'nextRowIndex', 'rovingRowIndex']);

// Saksradene er ett tabulatorstopp (roving tabindex). Navigasjon og etiketter
// er rene funksjoner; lytteren og gjenopprettingen etter render gjør bare oppslag.

test('caseRowDaysWords: forfalt, i dag, i morgen, om N dager', () => {
  assert.strictEqual(caseRowDaysWords(-3), 'forfalt for 3 dager siden');
  assert.strictEqual(caseRowDaysWords(-1), 'forfalt for 1 dag siden');
  assert.strictEqual(caseRowDaysWords(0), 'i dag');
  assert.strictEqual(caseRowDaysWords(1), 'i morgen');
  assert.strictEqual(caseRowDaysWords(12), 'om 12 dager');
});

test('caseRowLabel: Ny er din egen frist', () => {
  const c = { caseNumber: '2026-1', status: 'ny', dueDate: '2026-12-20' };
  assert.strictEqual(caseRowLabel(c, 4, 'Batteri'), '2026-1, Batteri, frist om 4 dager');
});

test('caseRowLabel: Viderebehandling og forfalt', () => {
  const c = { caseNumber: '2026-2', status: 'viderebehandling', dueDate: '2026-12-10' };
  assert.strictEqual(caseRowLabel(c, -6, 'Sensor'), '2026-2, Sensor, frist forfalt for 6 dager siden');
});

test('caseRowLabel: Fristarkiv er søkerens svarfrist, ikke din', () => {
  const c = { caseNumber: '2026-3', status: 'fristarkiv', dueDate: '2026-12-30' };
  assert.strictEqual(caseRowLabel(c, 14, 'Ventil'), '2026-3, Ventil, søkerens svarfrist om 14 dager');
});

test('caseRowLabel: Avsluttet har ingen frist', () => {
  const c = { caseNumber: '2026-4', status: 'avsluttet', dueDate: '2026-11-01' };
  assert.strictEqual(caseRowLabel(c, -45, 'Ferdig'), '2026-4, Ferdig, avsluttet');
});

test('caseRowLabel: sak uten dato', () => {
  const c = { caseNumber: '2026-5', status: 'ny' };
  assert.strictEqual(caseRowLabel(c, 0, 'Uten'), '2026-5, Uten, ingen frist');
});

test('caseRowLabel: Oppdrag er en vanlig arbeidsfrist, også i Fristarkiv', () => {
  const c = { caseNumber: 'O-1', type: 'oppdrag', status: 'fristarkiv', dueDate: '2026-12-17' };
  assert.strictEqual(caseRowLabel(c, 1, 'Utredning'), 'O-1, Utredning, Oppdrag, frist i morgen');
});

test('caseRowLabel: OP i arbeidsfase er din frist, i ventefase partenes', () => {
  const work = { caseNumber: 'OP 2026/1', type: 'op', status: 'op_formalia', dueDate: '2026-12-17' };
  assert.strictEqual(caseRowLabel(work, 0, 'Innsigelse'), 'OP 2026/1, Innsigelse, OP-sak, frist i dag');
  const wait = { caseNumber: 'OP 2026/1', type: 'op', status: 'op_skrift', dueDate: '2026-12-30' };
  const out = caseRowLabel(wait, 14, 'Innsigelse');
  assert.strictEqual(out, 'OP 2026/1, Innsigelse, OP-sak, partenes frist om 14 dager');
});

test('clampRowIndex: holder seg innenfor lista, -1 når den er tom', () => {
  assert.strictEqual(clampRowIndex(-2, 5), 0);
  assert.strictEqual(clampRowIndex(9, 5), 4);
  assert.strictEqual(clampRowIndex(2, 5), 2);
  assert.strictEqual(clampRowIndex(0, 0), -1);
});

test('nextRowIndex: piler, Home og End', () => {
  assert.strictEqual(nextRowIndex(1, 5, 'ArrowDown'), 2);
  assert.strictEqual(nextRowIndex(1, 5, 'ArrowUp'), 0);
  assert.strictEqual(nextRowIndex(4, 5, 'ArrowDown'), 4);
  assert.strictEqual(nextRowIndex(0, 5, 'ArrowUp'), 0);
  assert.strictEqual(nextRowIndex(2, 5, 'Home'), 0);
  assert.strictEqual(nextRowIndex(2, 5, 'End'), 4);
  assert.strictEqual(nextRowIndex(2, 5, 'a'), 2);
  assert.strictEqual(nextRowIndex(0, 0, 'ArrowDown'), -1);
});

test('rovingRowIndex: samme sak beholdes, ellers nærmeste rad', () => {
  assert.strictEqual(rovingRowIndex(['a', 'b', 'c'], 'b', 0), 1);
  assert.strictEqual(rovingRowIndex(['a', 'c'], 'b', 1), 1);
  assert.strictEqual(rovingRowIndex(['a', 'b'], 'c', 5), 1);
  assert.strictEqual(rovingRowIndex(['a', 'b'], null, 0), 0);
  assert.strictEqual(rovingRowIndex([], 'a', 0), -1);
});

test('caseRowLabel: manglende saksnummer eller tittel gir ingen tomme ledd', () => {
  assert.strictEqual(caseRowLabel({ status: 'ny', dueDate: '2026-12-20' }, 4, ''), 'frist om 4 dager');
  assert.strictEqual(caseRowLabel({ caseNumber: '2026-9', status: 'ny', dueDate: '2026-12-20' }, 4, undefined), '2026-9, frist om 4 dager');
});
