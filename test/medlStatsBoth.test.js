'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// Statistikk › Medlesere: begge retninger per kollega. log = dine saker sendt
// til medlesing (reader, sent); readings = «Jeg medleser» (saksbehandler, date).
const { medleserStatsBoth } = loadFunctions([
  '_medlKey', 'medlCutoff12m', 'medleserStatsBoth'
]);

const plain = (x) => JSON.parse(JSON.stringify(x));
const TODAY = '2026-12-10'; // grense: 2025-12-10 (ikke med)
const sent = (reader, d) => ({ id: reader + d, caseId: 'c', caseNumber: 'NO1', reader, sent: d, returned: null });
const read = (saksbehandler, d, completed) => ({ id: 'r' + d, caseNumber: 'NO2', saksbehandler, date: d, completed: !!completed });
const row = (name, forMe12, forMeTotal, byMe12, byMeTotal, last) => ({ name, forMe12, forMeTotal, byMe12, byMeTotal, last });

test('both directions are counted per colleague, last 12 months and total (AC 1, 2, 6)', () => {
  const log = [sent('Kari', '2026-11-01'), sent('Kari', '2025-12-10'), sent('Kari', '2025-12-11')];
  const readings = [read('Kari', '2026-06-01'), read('Kari', '2024-01-01', true)];
  assert.deepStrictEqual(plain(medleserStatsBoth(log, readings, TODAY, [{ name: 'Kari', active: true }])),
    [row('Kari', 2, 3, 1, 2, '2026-11-01')]);
});

test('ongoing and completed readings both count (AC 2)', () => {
  const readings = [read('Per', '2026-05-01', false), read('Per', '2026-05-02', true)];
  assert.deepStrictEqual(plain(medleserStatsBoth([], readings, TODAY, [])), [row('Per', 0, 0, 2, 2, '2026-05-02')]);
});

test('names match across directions ignoring case and spaces; the list spelling wins (AC 3)', () => {
  const log = [sent('kari ', '2026-01-01')];
  const readings = [read(' KARI', '2026-02-01')];
  const out = plain(medleserStatsBoth(log, readings, TODAY, [{ name: 'Kari', active: true }]));
  assert.strictEqual(out.length, 1);
  assert.deepStrictEqual(out[0], row('Kari', 1, 1, 1, 1, '2026-02-01'));
});

test('free-text names not on the list get their own row (AC 4)', () => {
  const out = plain(medleserStatsBoth([], [read('Ola Gammel', '2026-03-02')], TODAY, [{ name: 'Kari', active: true }]));
  assert.deepStrictEqual(out.map((r) => r.name), ['Ola Gammel', 'Kari']);
});

test('colleagues on the list with nothing show with 0 and no date (AC 5, 7)', () => {
  assert.deepStrictEqual(plain(medleserStatsBoth([], [], TODAY, [{ name: 'Lise', active: false }])),
    [row('Lise', 0, 0, 0, 0, null)]);
});

test('sorted by sum last 12 months, then total, then name (AC 8)', () => {
  const log = [sent('B', '2026-01-01'), sent('C', '2020-01-01'), sent('C', '2020-01-02')];
  const readings = [read('A', '2026-01-01'), read('B', '2026-01-02'), read('D', '2026-01-03')];
  // B: 2 siste 12 mnd; A og D: 1 (likt totalt → navn); C: 0 siste 12, 2 totalt.
  assert.deepStrictEqual(plain(medleserStatsBoth(log, readings, TODAY, [])).map((r) => r.name), ['B', 'A', 'D', 'C']);
});

test('blank names and missing arrays are ignored', () => {
  assert.deepStrictEqual(plain(medleserStatsBoth(null, [read('  ', '2026-01-01'), read(null, '2026-01-01')], TODAY, null)), []);
});
