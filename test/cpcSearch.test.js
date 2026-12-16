'use strict';
// CPC-søk uten skråstrek, og hva Enter i CPC-feltet lagrer.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));

const F = loadFunctions(['cpcFlat', 'cpcBuildIndex', 'cpcMatches', 'cpcResolveInput', 'cpcInputMessage']);

// Liten database i CPC-rekkefølge, med et par som blir like uten skråstrek.
const KEYS = ['A44B1/126', 'A44B11/26', 'B63B35/00', 'B63B35/14', 'B63B35/145', 'B63B35/16', 'H04L9/32'];
const DB = {};
KEYS.forEach((k) => { DB[k] = { t: 'title ' + k, l: 1 }; });
const IDX = F.cpcBuildIndex(KEYS);
const match = (q, limit) => plain(F.cpcMatches(q, KEYS, IDX, limit || 10));

test('cpcFlat removes spaces and slashes and upper-cases', () => {
  assert.strictEqual(F.cpcFlat(' b63b 35/14 '), 'B63B3514');
  assert.strictEqual(F.cpcFlat(''), '');
  assert.strictEqual(F.cpcFlat(null), '');
});

// AC1
test('AC1: the code is found with or without slash and spaces', () => {
  ['b63b3514', 'B63B35/14', 'b63b 35/14', 'B63B 3514'].forEach((q) => {
    assert.ok(match(q).includes('B63B35/14'), q);
  });
});

// AC2
test('AC2: the exact match comes first, then prefix matches in CPC order', () => {
  assert.deepStrictEqual(match('B63B3514'), ['B63B35/14', 'B63B35/145']);
  assert.deepStrictEqual(match('b63b35'), ['B63B35/00', 'B63B35/14', 'B63B35/145', 'B63B35/16']);
});

test('AC2: at most the limit is returned, exact match included', () => {
  assert.deepStrictEqual(match('B63B35', 2), ['B63B35/00', 'B63B35/14']);
  assert.deepStrictEqual(match('B63B3514', 1), ['B63B35/14']);
});

// AC3
test('AC3: a slashless code that fits two codes lists both', () => {
  assert.deepStrictEqual(match('a44b1126'), ['A44B1/126', 'A44B11/26']);
});

test('empty query gives no suggestions', () => {
  assert.deepStrictEqual(match(''), []);
  assert.deepStrictEqual(match('   '), []);
});

// AC4a
test('AC4a: Enter saves the database code when exactly one fits', () => {
  assert.deepStrictEqual(plain(F.cpcResolveInput('b63b3514', DB, IDX)), { status: 'exact', code: 'B63B35/14' });
  assert.deepStrictEqual(plain(F.cpcResolveInput(' h04l 9/32 ', DB, IDX)), { status: 'exact', code: 'H04L9/32' });
});

test('AC4a: a code typed with its slash is exact even when the slashless form is ambiguous', () => {
  assert.deepStrictEqual(plain(F.cpcResolveInput('a44b 1/126', DB, IDX)), { status: 'exact', code: 'A44B1/126' });
});

// AC4b
test('AC4b: an ambiguous slashless code is not resolved', () => {
  assert.deepStrictEqual(plain(F.cpcResolveInput('A44B1126', DB, IDX)),
    { status: 'ambiguous', code: 'A44B1126', codes: ['A44B1/126', 'A44B11/26'] });
});

// AC4c
test('AC4c: an unknown code is reported, spaces removed', () => {
  assert.deepStrictEqual(plain(F.cpcResolveInput('h04l 99/99', DB, IDX)), { status: 'unknown', code: 'H04L99/99' });
  assert.deepStrictEqual(plain(F.cpcResolveInput('H04L', DB, IDX)), { status: 'unknown', code: 'H04L' });
});

// AC5
test('AC5: without the database the text is saved, spaces removed', () => {
  assert.deepStrictEqual(plain(F.cpcResolveInput('h04l 9/32', null, null)), { status: 'nodb', code: 'H04L9/32' });
});

test('empty input resolves to nothing', () => {
  assert.deepStrictEqual(plain(F.cpcResolveInput('  ', DB, IDX)), { status: 'empty', code: '' });
});

test('cpcInputMessage names the codes for ambiguous and unknown input', () => {
  const amb = F.cpcInputMessage({ status: 'ambiguous', code: 'A44B1126', codes: ['A44B1/126', 'A44B11/26'] });
  assert.match(amb, /A44B1126/);
  assert.match(amb, /A44B1\/126 eller A44B11\/26/);
  const unk = F.cpcInputMessage({ status: 'unknown', code: 'H04L99/99' });
  assert.match(unk, /H04L99\/99/);
  assert.match(unk, /Enter igjen/);
  assert.strictEqual(F.cpcInputMessage({ status: 'exact', code: 'H04L9/32' }), '');
});
