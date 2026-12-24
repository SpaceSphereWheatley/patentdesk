'use strict';
// Kravtreet: prikk, merke og tekst skal si det samme som kravtabellen.
const { test } = require('node:test');
const assert = require('node:assert');
const { load } = require('./loadClosure');

const treeEl = { innerHTML: '' };
const F = load(['claimDotClass', 'claimTreeFormalMark', 'claimTreeText', 'ktGroupClass', 'renderSakClaimsTree', 'formalTypesText'],
  { globals: { document: { getElementById: () => treeEl } } });

const claim = (num, over) => Object.assign({ num, dep: null, novelty: null, inventive: null, formal: null, formalTypes: [] }, over);
const look = (over) => {
  const cs = [claim(1, over)];
  return [F.claimDotClass(cs[0], cs), F.claimTreeFormalMark(cs[0], cs), F.claimTreeText(cs[0], cs)];
};
const ferdigFeil = { formal: true, formalTypes: ['klarhet'] };

test('ja/ja: grønn, og gul uten merke ved formelle feil', () => {
  const ok = { novelty: true, inventive: true };
  assert.deepStrictEqual(look(ok), ['kt-dot-ok', false, 'Krav 1: nyhet og oppfinnelseshøyde']);
  assert.deepStrictEqual(look({ ...ok, formal: false }), ['kt-dot-ok', false, 'Krav 1: nyhet og oppfinnelseshøyde']);
  assert.deepStrictEqual(look({ ...ok, ...ferdigFeil }), ['kt-dot-formal', false, 'Krav 1: nyhet og oppfinnelseshøyde, formelle feil (klarhet)']);
});

test('nei: rød, med merke ved formelle feil', () => {
  assert.deepStrictEqual(look({ novelty: false, inventive: false }), ['kt-dot-no', false, 'Krav 1: mangler nyhet']);
  assert.deepStrictEqual(look({ novelty: true, inventive: false }), ['kt-dot-no', false, 'Krav 1: mangler oppfinnelseshøyde']);
  assert.deepStrictEqual(look({ novelty: true, inventive: false, formal: true, formalTypes: ['klarhet', 'stotte'] }),
    ['kt-dot-no', true, 'Krav 1: mangler oppfinnelseshøyde, formelle feil (' + F.formalTypesText(['klarhet', 'stotte']) + ')']);
});

test('nei på oppfinnelseshøyde er rødt også før nyheten er satt', () => {
  assert.deepStrictEqual(look({ inventive: false }), ['kt-dot-no', false, 'Krav 1: mangler oppfinnelseshøyde']);
});

test('ikke ferdig: grå, med merke ved formelle feil', () => {
  for (const o of [{}, { novelty: true }, { inventive: true }]) {
    assert.deepStrictEqual(look(o), ['kt-dot-null', false, 'Krav 1: ikke ferdig vurdert']);
    assert.deepStrictEqual(look({ ...o, formal: true }), ['kt-dot-null', true, 'Krav 1: ikke ferdig vurdert, formelle feil']);
  }
});

test('i.v.: ring uten merke, likt for kravet selv og krav som følger det', () => {
  const cs = [claim(1, { ...ferdigFeil, skipped: true, novelty: false, inventive: false }), claim(2, { dep: 1 }),
    claim(3, { dep: 2, formal: true, formalTypes: [] }), claim(4, { dep: 1, skipped: false, novelty: true, inventive: true })];
  assert.deepStrictEqual(cs.map((c) => F.claimDotClass(c, cs)), ['kt-dot-skip', 'kt-dot-skip', 'kt-dot-skip', 'kt-dot-ok']);
  assert.ok(cs.every((c) => !F.claimTreeFormalMark(c, cs)));
  assert.strictEqual(F.claimTreeText(cs[0], cs), 'Krav 1: ikke vurdert pga. formelle feil (klarhet)');
  assert.strictEqual(F.claimTreeText(cs[1], cs), 'Krav 2: ikke vurdert pga. formelle feil');
  assert.strictEqual(F.ktGroupClass(cs[0], cs), 'kt-group kt-group-skip');
});

test('arvet ja fra tabellen vises som ja, uten egen tekst om arv', () => {
  const cs = [claim(1, { novelty: true, inventive: true }), claim(2, { dep: 1 })];
  assert.strictEqual(F.claimDotClass(cs[1], cs), 'kt-dot-ok');
  assert.strictEqual(F.claimTreeText(cs[1], cs), 'Krav 2: nyhet og oppfinnelseshøyde');
});

test('feiltyper i ro vises ikke', () => {
  assert.deepStrictEqual(look({ novelty: true, inventive: true, formal: false, formalTypes: ['klarhet'] }),
    ['kt-dot-ok', false, 'Krav 1: nyhet og oppfinnelseshøyde']);
});

test('gruppestreken følger det selvstendige kravet', () => {
  const group = (over) => { const cs = [claim(1, over), claim(2, { dep: 1, novelty: false, inventive: false })]; return F.ktGroupClass(cs[0], cs); };
  assert.strictEqual(group({ novelty: true, inventive: true }), 'kt-group kt-group-ok');
  assert.strictEqual(group({ novelty: true, inventive: true, ...ferdigFeil }), 'kt-group kt-group-formal');
  assert.strictEqual(group({ novelty: false, inventive: false }), 'kt-group kt-group-no');
  assert.strictEqual(group({}), 'kt-group kt-group-null');
});

test('uten krav viser treet «—»', () => {
  F.renderSakClaimsTree({ numClaims: 0, claims: [] }, null);
  assert.strictEqual(treeEl.innerHTML, '<div class="kt-empty">\u2014</div>');
});
