'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { citedDocIdFor, addCitedDoc } = loadFunctions([
  'normalizePubNumber', 'opsPubNumber', 'docMatchKey', 'nextDocId', 'citedDocIdFor', 'addCitedDoc',
]);

const plain = (x) => JSON.parse(JSON.stringify(x));
const doc = (id, ref, extra) => Object.assign({ id, ref, pubDate: '', effDate: '', title: '', p: false, e: false, d: false, withdrawn: false }, extra || {});

test('et nytt dokument legges sist med neste D-nummer og bare nummeret fylt ut', () => {
  const before = [doc('D1', 'EP1000023 A1', { pubDate: '2019-03-14', d: true })];
  const r = addCitedDoc(before, 'EP1000031B2');
  assert.strictEqual(r.status, 'added');
  assert.strictEqual(r.docId, 'D2');
  assert.strictEqual(r.docs.length, 2);
  assert.deepStrictEqual(plain(r.docs[0]), plain(before[0]), 'eksisterende dokumenter er uendret');
  const n = r.docs[1];
  assert.strictEqual(n.id, 'D2');
  assert.strictEqual(n.ref, 'EP1000031B2');
  assert.strictEqual(n.pubDate, ''); assert.strictEqual(n.effDate, ''); assert.strictEqual(n.title, '');
  assert.deepStrictEqual([n.p, n.e, n.d, n.withdrawn], [false, false, false, false], 'ingen kategori satt');
  assert.strictEqual(before.length, 1, 'inn-arrayen røres ikke');
});

test('tom liste og manglende liste gir D1', () => {
  assert.strictEqual(addCitedDoc([], 'EP1000023A1').docId, 'D1');
  assert.strictEqual(addCitedDoc(null, 'EP1000023A1').docId, 'D1');
  assert.strictEqual(addCitedDoc(undefined, 'EP1000023A1').docs.length, 1);
});

test('samme dokument skrevet på en annen måte legges ikke til igjen', () => {
  const before = [doc('D1', 'EP 1 000 023 A1'), doc('D2', 'WO 2020/123456 A1')];
  [['EP1000023A1', 'D1'], ['EP1000023B1', 'D1'], ['WO2020123456A3', 'D2']].forEach(([pn, id]) => {
    const r = addCitedDoc(before, pn);
    assert.strictEqual(r.status, 'exists', pn);
    assert.strictEqual(r.docId, id, pn);
    assert.deepStrictEqual(plain(r.docs), plain(before), 'ingenting endres: ' + pn);
  });
});

test('et dokument merket «ikke lenger relevant» regnes som allerede i listen', () => {
  const before = [doc('D1', 'EP1000023A1', { withdrawn: true })];
  const r = addCitedDoc(before, 'EP1000023A1');
  assert.strictEqual(r.status, 'exists');
  assert.strictEqual(r.docId, 'D1');
  assert.strictEqual(r.withdrawn, true);
  assert.strictEqual(r.docs.length, 1);
});

test('nummer som ikke kan leses som publikasjonsnummer legges ikke til', () => {
  ['', '   ', 'abc', 'EP', null, undefined, 42].forEach((pn) => {
    const r = addCitedDoc([doc('D1', 'EP1000023A1')], pn);
    assert.strictEqual(r.status, 'invalid', String(pn));
    assert.strictEqual(r.docs.length, 1);
    assert.strictEqual(r.docId, null);
  });
});

test('et mothold i listen uten gyldig nummer stopper ikke et nytt dokument', () => {
  const r = addCitedDoc([doc('D1', ''), doc('D2', 'notes')], 'EP1000023A1');
  assert.strictEqual(r.status, 'added');
  assert.strictEqual(r.docId, 'D3');
});

test('citedDocIdFor gir D-nummeret eller null', () => {
  const docs = [doc('D1', 'EP1000023A1'), doc('D2', 'US 2008/0264140 A1')];
  assert.strictEqual(citedDocIdFor(docs, 'EP1000023B1'), 'D1');
  assert.strictEqual(citedDocIdFor(docs, 'US20080264140A1'), 'D2');
  assert.strictEqual(citedDocIdFor(docs, 'EP999'), null);
  assert.strictEqual(citedDocIdFor(docs, ''), null);
  assert.strictEqual(citedDocIdFor(null, 'EP1000023A1'), null);
  assert.strictEqual(citedDocIdFor([null, undefined, doc('D3', 'EP1000023A1')], 'EP1000023A1'), 'D3');
});

test('to like numre etter hverandre: det andre er allerede i listen', () => {
  const a = addCitedDoc([], 'EP1000023A1');
  const b = addCitedDoc(a.docs, 'EP1000023A1');
  assert.strictEqual(b.status, 'exists');
  assert.strictEqual(b.docs.length, 1);
});
