'use strict';
// Konklusjonen til brevet, laget av kravvurderingen (claimConclusionEn).
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./loadClosure');

const F = load(['claimConclusionEn', 'claimConclusionNo', 'claimNumList', 'claimConclusionReady', 'claimConclusionToast'], { globals: { isNonWorkday: () => false } });

function claim(num, over) {
  return Object.assign({ num, novelty: null, inventive: null, formal: null, notes: '', independent: true,
    dep: null, depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] }, over || {});
}
const OK = { novelty: true, inventive: true };
const NOT_NEW = { novelty: false, inventive: false };
const NO_STEP = { novelty: true, inventive: false };
const DEF = { formal: true, formalTypes: ['klarhet'] };
const SKIP = Object.assign({ skipped: true }, DEF);
const END = ' [Additional info here]';

test('eierens eksempel gir teksten i den godkjente spesifikasjonen', () => {
  const cs = [];
  for (let n = 1; n <= 15; n++) {
    const base = [1, 2, 3, 4, 8].includes(n) ? NOT_NEW : [9, 12, 13].includes(n) ? NO_STEP : [7, 15].includes(n) ? SKIP : OK;
    cs.push(claim(n, Object.assign({}, base, [1, 8, 9, 14].includes(n) ? DEF : {})));
  }
  assert.strictEqual(F.claimConclusionNo(cs),
    'Kravene 1-4 og 8 mangler nyhet, og kravene 9 og 12-13 mangler oppfinnelseshøyde. ' +
    'Kravene 5-6, 10-11 og 14 er nye, og anses å inneha oppfinnelseshøyde. ' +
    'Kravene 1, 7-9 og 14-15 har formelle mangler som må rettes, og kravene 7 og 15 er ikke vurdert med hensyn til nyhet og oppfinnelseshøyde, på grunn av [XXX]. [Tilleggsinformasjon her]');
  assert.strictEqual(F.claimConclusionEn(cs),
    'The subject matter of claims 1-4 and 8 is not novel, and the subject matter of claims 9 and 12-13 does not involve an inventive step. ' +
    'Claims 5-6, 10-11 and 14 are novel, and appear to involve an inventive step. ' +
    'Claims 1, 7-9 and 14-15 have formal deficiencies that need to be remedied, and claims 7 and 15 are not assessed with respect to novelty and inventive step, due to [XXX].' + END);
});

test('kravnumre: i nummerrekkefølge, etterfølgende krav som område', () => {
  assert.strictEqual(F.claimNumList([1]), 'claim 1');
  assert.strictEqual(F.claimNumList([2, 1]), 'claims 1-2');
  assert.strictEqual(F.claimNumList([10, 2, 3, 1]), 'claims 1-3 and 10');
  assert.strictEqual(F.claimNumList([1, 3]), 'claims 1 and 3');
  assert.strictEqual(F.claimNumList([1, 3, 5, 6, 7]), 'claims 1, 3 and 5-7');
});

test('tomme grupper utelates, og entall bøyes riktig', () => {
  assert.strictEqual(F.claimConclusionEn([claim(1, NOT_NEW)]), 'The subject matter of claim 1 is not novel.' + END);
  assert.strictEqual(F.claimConclusionEn([claim(1, NO_STEP)]), 'The subject matter of claim 1 does not involve an inventive step.' + END);
  assert.strictEqual(F.claimConclusionEn([claim(1, OK)]), 'Claim 1 is novel, and appears to involve an inventive step.' + END);
  assert.strictEqual(F.claimConclusionEn([claim(1, SKIP)]),
    'Claim 1 has formal deficiencies that need to be remedied, and claim 1 is not assessed with respect to novelty and inventive step, due to [XXX].' + END);
});

test('formelle feil er samme setning uansett type', () => {
  for (const formalTypes of [[], ['stotte'], ['enhet'], ['annet'], ['klarhet', 'stotte']]) {
    assert.match(F.claimConclusionEn([claim(1, Object.assign({}, OK, { formal: true, formalTypes }))]),
      /step\. Claim 1 has formal deficiencies that need to be remedied\. \[Additional/);
  }
});

test('hvilende feiltyper (formal = nei) nevnes ikke', () => {
  assert.doesNotMatch(F.claimConclusionEn([claim(1, Object.assign({}, OK, { formal: false, formalTypes: ['klarhet'] }))]), /deficien/);
});

test('uselvstendige: arvede verdier regnes med, og «i.v.» følger overordnet krav', () => {
  assert.match(F.claimConclusionEn([claim(1, OK), claim(2, { dep: 1 })]), /^Claims 1-2 are novel, and appear /);
  const t = F.claimConclusionEn([claim(1, SKIP), claim(2, { dep: 1, novelty: false, inventive: false })]);
  assert.match(t, /^Claim 1 has formal .*, and claims 1-2 are not assessed /);
  assert.doesNotMatch(t, /not novel/);
});

test('uferdige krav nevnes i klammer, også når bare oppfinnelseshøyden mangler', () => {
  assert.strictEqual(F.claimConclusionEn([claim(1, NOT_NEW), claim(2), claim(3, { novelty: true })]),
    'The subject matter of claim 1 is not novel. [Claims 2-3: assessment not completed]' + END);
});

test('vises først når minst ett krav er vurdert', () => {
  assert.strictEqual(F.claimConclusionReady([]), false);
  assert.strictEqual(F.claimConclusionReady(undefined), false);
  assert.strictEqual(F.claimConclusionReady([claim(1), claim(2, { novelty: true })]), false);
  assert.strictEqual(F.claimConclusionReady([claim(1), claim(2, NOT_NEW)]), true);
  assert.strictEqual(F.claimConclusionReady([claim(1, SKIP)]), true);
});

test('meldingen etter kopiering nevner uferdige krav', () => {
  assert.strictEqual(F.claimConclusionToast([claim(1, OK)], 'no'), '✓ Norsk konklusjon kopiert');
  assert.strictEqual(F.claimConclusionToast([claim(1, OK)], 'en'), '✓ Engelsk konklusjon kopiert');
  assert.strictEqual(F.claimConclusionToast([claim(1, OK), claim(2, { novelty: true }), claim(3)], 'en'),
    '✓ Engelsk konklusjon kopiert. Ikke ferdig vurdert: krav 2–3');
});

test('norsk: entall, tomme grupper og uferdige krav', () => {
  const NO_END = ' [Tilleggsinformasjon her]';
  assert.strictEqual(F.claimConclusionNo([claim(1, NOT_NEW)]), 'Krav 1 mangler nyhet.' + NO_END);
  assert.strictEqual(F.claimConclusionNo([claim(1, NO_STEP)]), 'Krav 1 mangler oppfinnelseshøyde.' + NO_END);
  assert.strictEqual(F.claimConclusionNo([claim(1, OK), claim(2)]),
    'Krav 1 er nytt, og anses å inneha oppfinnelseshøyde. [Krav 2: vurderingen er ikke fullført]' + NO_END);
  assert.strictEqual(F.claimConclusionNo([claim(1, OK), claim(2), claim(3)]),
    'Krav 1 er nytt, og anses å inneha oppfinnelseshøyde. [Kravene 2-3: vurderingen er ikke fullført]' + NO_END);
  assert.strictEqual(F.claimConclusionNo([claim(1, SKIP)]),
    'Krav 1 har formelle mangler som må rettes, og krav 1 er ikke vurdert med hensyn til nyhet og oppfinnelseshøyde, på grunn av [XXX].' + NO_END);
});
