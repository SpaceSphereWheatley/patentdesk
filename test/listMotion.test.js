'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

// Bevegelse når krav arver og rader flytter seg (v4.155.0).
const m = loadFunctions(['claimShownValues', 'claimCascadeChanges', 'claimDotClass', 'effectiveClaimValue', 'getClaimCascadeValue',
  'claimSkipSource', 'setClaimAssessment', 'toggleClaimSkip', 'setClaimFormal', 'normalizeClaimFormal', 'normalizeFormalTypes', 'slideDelta', 'rowFullyInView',
  'docTopsAfterMove', 'docIndexAfterMove', 'caseMoveText'], { vars: ['FORMAL_TYPES'] });
const plain = (x) => JSON.parse(JSON.stringify(x));
const claim = (num, dep, over) => Object.assign({ num, dep, novelty: null, inventive: null, formal: null, formalTypes: [] }, over);
// 1 ← 2 ← 3, 1 ← 4 (satt for hånd), 5 selvstendig
const set = () => [claim(1, null), claim(2, 1), claim(3, 2), claim(4, 1, { novelty: false, inventive: false }), claim(5, null)];
function change(claims, num, fn) {
  const before = m.claimShownValues(claims);
  fn(claims.find((c) => c.num === num));
  return plain(m.claimCascadeChanges(before, m.claimShownValues(claims), num));
}

test('ja arves på alle nivåer; overstyrte og andre selvstendige krav står stille', () => {
  const c = set();
  assert.deepStrictEqual(change(c, 1, (x) => m.setClaimAssessment(c, x, 'novelty', true)),
    [{ num: 2, fields: ['novelty'], dot: false }, { num: 3, fields: ['novelty'], dot: false }]);
  assert.deepStrictEqual(change(c, 1, (x) => m.setClaimAssessment(c, x, 'inventive', true)),
    [{ num: 2, fields: ['inventive'], dot: true }, { num: 3, fields: ['inventive'], dot: true }]);
});

test('ja → nei tømmer det som var arvet', () => {
  const c = set();
  c[0].novelty = true; c[0].inventive = true;
  assert.deepStrictEqual(change(c, 1, (x) => m.setClaimAssessment(c, x, 'novelty', false)),
    [{ num: 2, fields: ['novelty', 'inventive'], dot: true }, { num: 3, fields: ['novelty', 'inventive'], dot: true }]);
  assert.strictEqual(m.claimShownValues(c)[2].novelty, null);
});

test('nei på et uvurdert krav endrer ingen andre', () => {
  const c = set();
  assert.deepStrictEqual(change(c, 1, (x) => m.setClaimAssessment(c, x, 'novelty', false)), []);
});

test('«i.v.» følges også av krav med egen vurdering', () => {
  const c = set();
  assert.deepStrictEqual(change(c, 1, (x) => m.toggleClaimSkip(c, x)).map((x) => x.num), [2, 3, 4]);
});

test('ingen krav og nye krav gir ingenting', () => {
  assert.deepStrictEqual(plain(m.claimShownValues(null)), {});
  assert.deepStrictEqual(plain(m.claimCascadeChanges({}, m.claimShownValues(set()), 1)), []);
});

test('slideDelta: avstand, i ro, utenfor synsfeltet og høyst ett synsfelt', () => {
  assert.strictEqual(m.slideDelta(100, 150, 50, 0, 600), -50);
  assert.strictEqual(m.slideDelta(100, 100.4, 50, 0, 600), 0);
  assert.strictEqual(m.slideDelta(2000, 2050, 50, 0, 600), 0);
  assert.strictEqual(m.slideDelta(-200, -100, 50, 0, 600), 0);
  assert.strictEqual(m.slideDelta(5000, 100, 50, 0, 600), 600);
});

test('rowFullyInView: delvis bak Arbeidsplan regnes som skjult', () => {
  assert.strictEqual(m.rowFullyInView(550, 50, 0, 600), true);
  assert.strictEqual(m.rowFullyInView(551, 50, 0, 600), false);
  assert.strictEqual(m.rowFullyInView(-1, 50, 0, 600), false);
});

test('docTopsAfterMove: hver ny plass får toppen motholdet hadde', () => {
  assert.deepStrictEqual(plain(m.docTopsAfterMove([0, 10, 20, 30], 2, 0)), [20, 0, 10, 30]);
  assert.deepStrictEqual(plain(m.docTopsAfterMove([0, 10, 20], 0, 2)), [10, 20, 0]);
});

test('caseMoveText', () => {
  assert.strictEqual(m.caseMoveText('20261002', true), '20261002 er flyttet ned i lista');
  assert.strictEqual(m.caseMoveText('20261002', false), '20261002 er flyttet opp i lista');
});
