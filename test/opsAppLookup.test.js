'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { opsAppNumber, parseOpsAppHits, opsOffersAppLookup, opsErrorMessage } = loadFunctions([
  'normalizePubNumber', 'opsAppNumber', 'opsAsArray', 'opsDate', 'opsDocIdDate', 'opsTitle',
  'parseOpsAppHits', 'opsOffersAppLookup', 'docIsNpl', 'opsErrorMessage',
]);

// ── opsAppNumber ──

test('opsAppNumber reads a US serial number with series code', () => {
  assert.deepStrictEqual({ ...opsAppNumber('US14647780A') }, { cc: 'US', num: '14647780' });
  assert.deepStrictEqual({ ...opsAppNumber('US 14/647,780') }, { cc: 'US', num: '14647780' });
});

test('opsAppNumber reads an 8-digit EP application number', () => {
  assert.deepStrictEqual({ ...opsAppNumber('EP 99203729') }, { cc: 'EP', num: '99203729' });
});

test('opsAppNumber returns null when the ref cannot be an application number', () => {
  assert.strictEqual(opsAppNumber(''), null);
  assert.strictEqual(opsAppNumber('se vedlegg'), null);
  assert.strictEqual(opsAppNumber('US9876543B2'), null);        // 7 sifre: patentnummer
  assert.strictEqual(opsAppNumber('US2015/0123456 A1'), null);  // 11 sifre: søknadspublikasjon
  assert.strictEqual(opsAppNumber('EP1000000B1'), null);        // 7 sifre
  assert.strictEqual(opsAppNumber('WO2016169730A1'), null);     // WO støttes ikke
  assert.strictEqual(opsAppNumber(null), null);
});

// ── parseOpsAppHits ──

function did(date) { return [{ '@document-id-type': 'epodoc', date: { $: date } }]; }
function hit(cc, num, kind, pub, title) {
  return { '@country': cc, '@doc-number': num, '@kind': kind,
    'bibliographic-data': {
      'publication-reference': { 'document-id': did(pub) },
      'invention-title': { '@lang': 'en', $: title } } };
}
function search(list) {
  return { 'ops:world-patent-data': { 'ops:biblio-search': { 'ops:search-result': {
    'exchange-documents': list.map((d) => ({ 'exchange-document': d })) } } } };
}

test('parseOpsAppHits lists publications earliest first', () => {
  const hits = parseOpsAppHits(search([
    hit('US', '9123456', 'B2', '20150901', 'Widget'),
    hit('US', '2015012345', 'A1', '20150101', 'Widget'),
  ]));
  assert.deepStrictEqual([...hits.map((h) => h.ref)], ['US2015012345 A1', 'US9123456 B2']);
  assert.strictEqual(hits[0].pubDate, '2015-01-01');
  assert.strictEqual(hits[0].title, 'Widget');
});

test('parseOpsAppHits accepts a single object instead of a list', () => {
  const json = { 'ops:world-patent-data': { 'ops:biblio-search': { 'ops:search-result': {
    'exchange-documents': { 'exchange-document': hit('EP', '2000001', 'A1', '20010105', 'T') } } } } };
  assert.deepStrictEqual([...parseOpsAppHits(json).map((h) => h.ref)], ['EP2000001 A1']);
});

test('parseOpsAppHits drops duplicates, entries without number and bad input', () => {
  const dup = hit('US', '9123456', 'B2', '20150901', 'W');
  assert.strictEqual(parseOpsAppHits(search([dup, dup])).length, 1);
  assert.strictEqual(parseOpsAppHits(search([{ '@country': 'US', '@kind': 'A1' }])).length, 0);
  assert.deepStrictEqual([...parseOpsAppHits(null)], []);
  assert.deepStrictEqual([...parseOpsAppHits({})], []);
  assert.deepStrictEqual([...parseOpsAppHits("x")], []);
});

// ── opsOffersAppLookup ──

test('opsOffersAppLookup only offers after notfound, for a patent that looks like an application number', () => {
  const pat = { npl: false };
  assert.strictEqual(opsOffersAppLookup('notfound', 'US14647780A', pat), true);
  assert.strictEqual(opsOffersAppLookup('quota', 'US14647780A', pat), false);
  assert.strictEqual(opsOffersAppLookup('network', 'US14647780A', pat), false);
  assert.strictEqual(opsOffersAppLookup('notfound', 'US9876543B2', pat), false);
  assert.strictEqual(opsOffersAppLookup('notfound', 'US14647780A', { npl: true }), false);
  assert.strictEqual(opsOffersAppLookup('notfound', 'US14647780A', null), false);
});

test('opsErrorMessage explains an application number lookup without hits', () => {
  assert.match(opsErrorMessage('appnone'), /søknadsnummer/i);
});
