'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { filterCountLabel } = loadFunctions(['filterCountLabel']);

test('filterCountLabel: no filter → empty line', () => {
  assert.strictEqual(filterCountLabel(5, 5, ''), '');
  assert.strictEqual(filterCountLabel(5, 5, null), '');
  assert.strictEqual(filterCountLabel(5, 5, '   '), '');
});

test('filterCountLabel: some matches', () => {
  assert.strictEqual(filterCountLabel(3, 12, 'kobber'), '3 av 12 saker matcher');
});

test('filterCountLabel: all match', () => {
  assert.strictEqual(filterCountLabel(4, 4, 'a'), '4 av 4 saker matcher');
});

test('filterCountLabel: zero matches', () => {
  assert.strictEqual(filterCountLabel(0, 7, 'zzz'), '0 av 7 saker matcher');
});

test('filterCountLabel: empty case list → empty line (emptyStateMessage owns that case)', () => {
  assert.strictEqual(filterCountLabel(0, 0, 'abc'), '');
  assert.strictEqual(filterCountLabel(0, 0, ''), '');
});

test('filterCountLabel: bad numbers are treated as zero', () => {
  assert.strictEqual(filterCountLabel(undefined, 3, 'x'), '0 av 3 saker matcher');
  assert.strictEqual(filterCountLabel(1, undefined, 'x'), '');
});
