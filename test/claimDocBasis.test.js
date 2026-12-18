'use strict';
// Mothold per krav, uavhengig av utfall: nyhetsmothold per selvstendig krav
// (uselvstendige følger), oppfinnelseshøyde starter med nyhetsmotholdet.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions(
  ['claimNoveltyDocId', 'claimDocsShown', 'canCopyClaimDocs', 'claimDocCopySource', 'copyClaimDocsFromAbove',
   'toggleClaimDoc', 'setClaimNoveltyDoc', 'fillEmptyNoveltyDocs', 'claimDocCategory', 'buildSearchReport', 'claimDocSelectable',
   'claimDocChipHtml', 'claimDocPopHtml', 'effectiveClaimValue', 'getClaimCascadeValue', 'esc'],
  { vars: ['MAX_INVENTIVE_DOCS'], globals: { _sakOpenDocPop: null } }
);

const DOCS = [
  { id: 'D1', ref: 'WO 1' },
  { id: 'D2', ref: 'EP 2' },
  { id: 'D3', ref: 'EP 3', e: true },
];
function claim(num, o) {
  return Object.assign({ num: num, novelty: null, inventive: null, dep: null, noveltyDoc: null, inventiveDocs: [] }, o);
}
const arr = (a) => Array.from(a);

// ── claimNoveltyDocId ────────────────────────────────
test('claimNoveltyDocId: selvstendig krav bruker sitt eget valg, også ved ✓', () => {
  const cs = [claim(1, { novelty: true, noveltyDoc: 'D1' })];
  assert.strictEqual(F.claimNoveltyDocId(cs, cs[0]), 'D1');
});

test('claimNoveltyDocId: uselvstendig følger kravet det avhenger av', () => {
  const cs = [claim(1, { noveltyDoc: 'D1' }), claim(2, { dep: 1, noveltyDoc: 'D2' })];
  assert.strictEqual(F.claimNoveltyDocId(cs, cs[1]), 'D1');
});

test('claimNoveltyDocId: uselvstendig følger selvstendig gjennom en kjede', () => {
  const cs = [claim(1, { noveltyDoc: 'D2' }), claim(2, { dep: 1 }), claim(3, { dep: 2 })];
  assert.strictEqual(F.claimNoveltyDocId(cs, cs[2]), 'D2');
});

test('claimNoveltyDocId: gamle data — uselvstendig uten selvstendig valg beholder eget lagret', () => {
  const cs = [claim(1), claim(2, { dep: 1, noveltyDoc: 'D2' })];
  assert.strictEqual(F.claimNoveltyDocId(cs, cs[1]), 'D2');
});

test('claimNoveltyDocId: ingenting valgt gir null; sirkulær dep henger ikke', () => {
  const cs = [claim(1, { dep: 2 }), claim(2, { dep: 1 })];
  assert.strictEqual(F.claimNoveltyDocId(cs, cs[0]), null);
  assert.strictEqual(F.claimNoveltyDocId([claim(1)], claim(1)), null);
});

// ── claimDocsShown ───────────────────────────────────
test('claimDocsShown: nyhet vises uansett ✓/✗/ikke vurdert', () => {
  [true, false, null].forEach((v) => {
    const cs = [claim(1, { novelty: v, noveltyDoc: 'D1' })];
    assert.deepStrictEqual(arr(F.claimDocsShown(cs, cs[0], 'novelty')), ['D1']);
  });
});

test('claimDocsShown: oppfinnelseshøyde vises uansett resultat', () => {
  [true, false, null].forEach((v) => {
    const cs = [claim(1, { novelty: true, inventive: v, inventiveDocs: ['D1', 'D2'] })];
    assert.deepStrictEqual(arr(F.claimDocsShown(cs, cs[0], 'inventive')), ['D1', 'D2']);
  });
});

test('claimDocsShown: krav uten nyhet arver nyhetsmotholdet under oppfinnelseshøyde', () => {
  const cs = [claim(1, { novelty: false, noveltyDoc: 'D1', inventiveDocs: ['D2'] })];
  assert.deepStrictEqual(arr(F.claimDocsShown(cs, cs[0], 'inventive')), ['D1']);
});

test('claimDocsShown: uselvstendig viser det selvstendige kravets nyhetsmothold', () => {
  const cs = [claim(1, { noveltyDoc: 'D1' }), claim(2, { dep: 1 })];
  assert.deepStrictEqual(arr(F.claimDocsShown(cs, cs[1], 'novelty')), ['D1']);
});

// ── toggleClaimDoc: nyhet sår oppfinnelseshøyde ──────
test('toggleClaimDoc: første nyhetsvalg gir samme dokument til oppfinnelseshøyde', () => {
  const c = claim(1);
  F.toggleClaimDoc(c, 'novelty', 'D1', DOCS);
  assert.strictEqual(c.noveltyDoc, 'D1');
  assert.deepStrictEqual(arr(c.inventiveDocs), ['D1']);
});

test('toggleClaimDoc: E-dokument som nyhetsmothold sås ikke inn i oppfinnelseshøyde', () => {
  const c = claim(1);
  F.toggleClaimDoc(c, 'novelty', 'D3', DOCS);
  assert.strictEqual(c.noveltyDoc, 'D3');
  assert.deepStrictEqual(arr(c.inventiveDocs), []);
});

test('toggleClaimDoc: eget oppfinnelsesvalg overskrives ikke av nyhetsvalget', () => {
  const c = claim(1, { inventiveDocs: ['D2'] });
  F.toggleClaimDoc(c, 'novelty', 'D1', DOCS);
  assert.deepStrictEqual(arr(c.inventiveDocs), ['D2']);
});

test('toggleClaimDoc: byttes nyhetsmotholdet følger et usett utgangspunkt med', () => {
  const c = claim(1);
  F.toggleClaimDoc(c, 'novelty', 'D1', DOCS);
  F.toggleClaimDoc(c, 'novelty', 'D2', DOCS);
  assert.strictEqual(c.noveltyDoc, 'D2');
  assert.deepStrictEqual(arr(c.inventiveDocs), ['D2']);
});

test('toggleClaimDoc: fjernes nyhetsmotholdet, fjernes det usette utgangspunktet', () => {
  const c = claim(1);
  F.toggleClaimDoc(c, 'novelty', 'D1', DOCS);
  F.toggleClaimDoc(c, 'novelty', 'D1', DOCS);
  assert.strictEqual(c.noveltyDoc, null);
  assert.deepStrictEqual(arr(c.inventiveDocs), []);
});

test('toggleClaimDoc: kan legge til et annet dokument i oppfinnelseshøyde etter utgangspunktet', () => {
  const c = claim(1);
  F.toggleClaimDoc(c, 'novelty', 'D1', DOCS);
  F.toggleClaimDoc(c, 'inventive', 'D2', DOCS);
  assert.deepStrictEqual(arr(c.inventiveDocs), ['D1', 'D2']);
});

// ── fillEmptyNoveltyDocs ─────────────────────────────
test('fillEmptyNoveltyDocs: kopierer til andre selvstendige krav uten valg', () => {
  const cs = [claim(1, { noveltyDoc: 'D1' }), claim(2, { dep: 1 }), claim(3), claim(4, { noveltyDoc: 'D2' })];
  F.fillEmptyNoveltyDocs(cs, cs[0], DOCS);
  assert.strictEqual(cs[2].noveltyDoc, 'D1');
  assert.deepStrictEqual(arr(cs[2].inventiveDocs), ['D1']);
  assert.strictEqual(cs[3].noveltyDoc, 'D2', 'manuelt valg overskrives aldri');
  assert.strictEqual(cs[1].noveltyDoc, null, 'uselvstendige får ikke eget valg');
});

test('fillEmptyNoveltyDocs: ingenting å kopiere når kravet ikke har valg', () => {
  const cs = [claim(1), claim(2)];
  F.fillEmptyNoveltyDocs(cs, cs[0], DOCS);
  assert.strictEqual(cs[1].noveltyDoc, null);
});

// ── kategorier (X/Y/A) endres ikke av valg ved ✓ ─────
test('claimDocCategory: mothold satt på krav med nyhet og oppfinnelseshøyde gir A, aldri X', () => {
  const c = claim(1, { novelty: true, inventive: true, noveltyDoc: 'D1', inventiveDocs: ['D1'] });
  assert.strictEqual(F.claimDocCategory([c], c, DOCS[0]), 'A');
});

test('claimDocCategory: nyhet ✓ og oppfinnelseshøyde ✗ med ett dokument gir X; to gir Y', () => {
  const one = claim(1, { novelty: true, inventive: false, inventiveDocs: ['D1'] });
  assert.strictEqual(F.claimDocCategory([one], one, DOCS[0]), 'X');
  const two = claim(1, { novelty: true, inventive: false, inventiveDocs: ['D1', 'D2'] });
  assert.strictEqual(F.claimDocCategory([two], two, DOCS[1]), 'Y');
});

test('claimDocCategory: uselvstendig uten nyhet bruker det selvstendige kravets mothold', () => {
  const cs = [claim(1, { novelty: true, noveltyDoc: 'D1' }),
              claim(2, { dep: 1, novelty: false, inventive: false, noveltyDoc: 'D2' })];
  assert.strictEqual(F.claimDocCategory(cs, cs[1], DOCS[0]), 'X');
  assert.strictEqual(F.claimDocCategory(cs, cs[1], DOCS[1]), 'A');
});

// ── kopiér fra kravet over ───────────────────────────
test('canCopyClaimDocs: nyhet bare for selvstendige; oppfinnelseshøyde ikke når nyhet mangler', () => {
  const cs = [claim(1, { noveltyDoc: 'D1' }), claim(2, { dep: 1 }), claim(3, { novelty: false })];
  assert.strictEqual(F.canCopyClaimDocs(cs, cs[2], 'novelty'), true);
  assert.strictEqual(F.canCopyClaimDocs(cs, cs[1], 'novelty'), false);
  assert.strictEqual(F.canCopyClaimDocs(cs, cs[1], 'inventive'), true);
  assert.strictEqual(F.canCopyClaimDocs(cs, cs[2], 'inventive'), false);
});

test('copyClaimDocsFromAbove: kopierer også ved ✓ på kravet over', () => {
  const cs = [claim(1, { novelty: true, noveltyDoc: 'D1' }), claim(2)];
  assert.strictEqual(F.copyClaimDocsFromAbove(cs, 2, 'novelty', DOCS), true);
  assert.strictEqual(cs[1].noveltyDoc, 'D1');
});

// ── chip ─────────────────────────────────────────────
test('claimDocChipHtml: selvstendig krav har klikkbar chip også ved ✓ og tom vurdering', () => {
  [true, null].forEach((v) => {
    const c = claim(1, { novelty: v, noveltyDoc: 'D1' });
    const html = F.claimDocChipHtml({ claims: [c], docs: DOCS }, c, 'novelty', v);
    assert.match(html, /data-doc-pop="1"/);
    assert.match(html, />D1</);
    assert.doesNotMatch(html, /placeholder/);
  });
});

test('claimDocChipHtml: uselvstendig krav viser arvet nyhetsmothold uten knapp', () => {
  const cs = [claim(1, { noveltyDoc: 'D1' }), claim(2, { dep: 1, novelty: true })];
  const html = F.claimDocChipHtml({ claims: cs, docs: DOCS }, cs[1], 'novelty', true);
  assert.match(html, /claim-doc-chip-inherit/);
  assert.match(html, />D1</);
  assert.doesNotMatch(html, /data-doc-pop/);
});

test('claimDocChipHtml: oppfinnelseshøyde har klikkbar chip også ved ✓', () => {
  const c = claim(1, { novelty: true, inventive: true, inventiveDocs: ['D1', 'D2'] });
  const html = F.claimDocChipHtml({ claims: [c], docs: DOCS }, c, 'inventive', true);
  assert.match(html, /data-doc-pop="1"/);
  assert.match(html, />D1\+D2</);
});

test('claimDocChipHtml: oppfinnelseshøyde arver fortsatt nyhetsmotholdet når nyhet mangler', () => {
  const c = claim(1, { novelty: false, inventive: false, noveltyDoc: 'D1' });
  const html = F.claimDocChipHtml({ claims: [c], docs: DOCS }, c, 'inventive', false);
  assert.match(html, /claim-doc-chip-inherit/);
  assert.doesNotMatch(html, /data-doc-pop/);
});

// ── review: kopiering sår OH, første valg, runder ────
test('copyClaimDocsFromAbove: nyhetskopi sår oppfinnelseshøyden på et selvstendig krav', () => {
  const cs = [claim(1, { novelty: true, noveltyDoc: 'D1' }), claim(2)];
  assert.strictEqual(F.copyClaimDocsFromAbove(cs, 2, 'novelty', DOCS), true);
  assert.strictEqual(cs[1].noveltyDoc, 'D1');
  assert.deepStrictEqual(arr(cs[1].inventiveDocs), ['D1']);
});

test('copyClaimDocsFromAbove: urørt utgangspunkt følger med ved kopiering; eget OH-valg står', () => {
  const a = [claim(1, { noveltyDoc: 'D1' }), claim(2, { noveltyDoc: 'D2', inventiveDocs: ['D2'] })];
  F.copyClaimDocsFromAbove(a, 2, 'novelty', DOCS);
  assert.deepStrictEqual(arr(a[1].inventiveDocs), ['D1']);
  const b = [claim(1, { noveltyDoc: 'D1' }), claim(2, { noveltyDoc: 'D2', inventiveDocs: ['D2', 'D3'] })];
  F.copyClaimDocsFromAbove(b, 2, 'novelty', DOCS);
  assert.deepStrictEqual(arr(b[1].inventiveDocs), ['D2', 'D3']);
});

// ── første valg, runder, låst OH ─────────────────────
test('anyIndependentNoveltyDoc: bare selvstendige krav teller', () => {
  const { anyIndependentNoveltyDoc } = loadFunctions(['anyIndependentNoveltyDoc'], {});
  assert.strictEqual(anyIndependentNoveltyDoc([claim(1), claim(2, { dep: 1, noveltyDoc: 'D1' })]), false);
  assert.strictEqual(anyIndependentNoveltyDoc([claim(1, { noveltyDoc: 'D1' })]), true);
  assert.strictEqual(anyIndependentNoveltyDoc([]), false);
});
