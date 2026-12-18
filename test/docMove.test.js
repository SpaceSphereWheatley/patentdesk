'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const {
  moveDocTo, docMoveToast, mhEditingAfterMove, docMoveAllowed, buildSearchReport, docIndexAfterMove,
} = loadFunctions([
  'moveDocTo', 'docMoveToast', 'mhEditingAfterMove', 'docIndexAfterMove', 'docMoveAllowed', 'docRemoveWithdraws', 'lettersSent',
  'buildSearchReport', 'claimDocCategory', 'claimNoveltyDocId', 'effectiveClaimValue', 'getClaimCascadeValue',
], { vars: [] });

const plain = (v) => JSON.parse(JSON.stringify(v));
const doc = (id, ref) => ({ id: id, ref: ref, p: false, e: false, d: false, withdrawn: false });
const claim = (num, o) => Object.assign({ num: num, novelty: null, inventive: null, formal: null,
  dep: null, noveltyDoc: null, inventiveDocs: [] }, o);

const docs3 = () => [doc('D1', 'A'), doc('D2', 'B'), doc('D3', 'C')];

test('moveDocTo: D3 til toppen renummererer alle', () => {
  const out = moveDocTo(docs3(), [], 2, 0);
  assert.deepStrictEqual(plain(out.docs).map(d => d.id + d.ref), ['D1C', 'D2A', 'D3B']);
});

test('moveDocTo: kravene peker fortsatt på samme dokument', () => {
  const claims = [
    claim(1, { novelty: false, noveltyDoc: 'D3' }),
    claim(2, { novelty: true, inventive: false, inventiveDocs: ['D1', 'D3'] }),
    claim(3, { novelty: true, inventive: true }),
  ];
  const out = moveDocTo(docs3(), claims, 2, 0);
  assert.strictEqual(out.claims[0].noveltyDoc, 'D1');
  assert.deepStrictEqual(plain(out.claims[1].inventiveDocs), ['D2', 'D1']);
  assert.strictEqual(out.claims[2].noveltyDoc, null);
  // vurderingene er uendret
  assert.deepStrictEqual(plain(out.claims).map(c => [c.novelty, c.inventive]),
    [[false, null], [true, false], [true, true]]);
});

test('moveDocTo: kategoriene følger dokumentet', () => {
  const docs = docs3();
  const claims = [
    claim(1, { novelty: false, inventive: false, noveltyDoc: 'D3' }),
    claim(2, { novelty: true, inventive: false, inventiveDocs: ['D2'] }),
  ];
  const cats = (rows) => plain(rows).map(r => ({ X: r.X, Y: r.Y, A: r.A }));
  const before = cats(buildSearchReport(claims, docs));
  const out = moveDocTo(docs, claims, 2, 0);
  const after = cats(buildSearchReport(out.claims, out.docs));
  // C var D3 (indeks 2), er nå D1 (indeks 0); A og B rykker ned ett hakk
  assert.deepStrictEqual(after[0], before[2]);
  assert.deepStrictEqual(after[1], before[0]);
  assert.deepStrictEqual(after[2], before[1]);
});

test('moveDocTo: ned ett hakk', () => {
  const out = moveDocTo(docs3(), [claim(1, { noveltyDoc: 'D1' })], 0, 1);
  assert.deepStrictEqual(plain(out.docs).map(d => d.ref), ['B', 'A', 'C']);
  assert.strictEqual(out.claims[0].noveltyDoc, 'D2');
});

test('moveDocTo: ugyldig flytting gir null, inn-data urørt', () => {
  const docs = docs3(), claims = [claim(1, { noveltyDoc: 'D2' })];
  assert.strictEqual(moveDocTo(docs, claims, 1, 1), null);
  assert.strictEqual(moveDocTo(docs, claims, -1, 0), null);
  assert.strictEqual(moveDocTo(docs, claims, 0, 3), null);
  assert.strictEqual(moveDocTo([doc('D1', 'A')], [], 0, 0), null);
  assert.strictEqual(moveDocTo([], [], 0, 0), null);
  moveDocTo(docs, claims, 1, 0);
  assert.deepStrictEqual(docs.map(d => d.id + d.ref), ['D1A', 'D2B', 'D3C']);
  assert.strictEqual(claims[0].noveltyDoc, 'D2');
});

test('docMoveToast: sier hva motholdet heter nå', () => {
  assert.strictEqual(docMoveToast(docs3(), 2, 0), 'D3 er nå D1');
  assert.strictEqual(docMoveToast(docs3(), 0, 1), 'D1 er nå D2');
});

test('mhEditingAfterMove: redigeringstilstanden følger radene', () => {
  const out = mhEditingAfterMove({ 0: true, 2: 'pinned' }, 2, 0);
  assert.deepStrictEqual(plain(out), { 0: 'pinned', 1: true });
});

test('docMoveAllowed: låst når et brev er sendt', () => {
  assert.strictEqual(docMoveAllowed({ status: 'ny', history: [] }), true);
  assert.strictEqual(docMoveAllowed(null), false);
  const sent = { status: 'fristarkiv', history: [{ type: 'status', from: 'ny', to: 'fristarkiv', date: '2026-01-01' }] };
  assert.strictEqual(docMoveAllowed(sent), false);
});

test('docIndexAfterMove: hvor en rad havner', () => {
  assert.deepStrictEqual([0, 1, 2, 3].map(i => docIndexAfterMove(i, 2, 0)), [1, 2, 0, 3]);
  assert.deepStrictEqual([0, 1, 2, 3].map(i => docIndexAfterMove(i, 0, 2)), [2, 0, 1, 3]);
});
