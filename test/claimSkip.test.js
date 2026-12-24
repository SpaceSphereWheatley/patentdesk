'use strict';
// «Ikke vurdert pga. formelle feil» (schema 15). Skrevet før koden.
// claim.skipped: true = merket, false = vurderes likevel, mangler = følger
// kravet det avhenger av. true gjelder bare når formal === true.
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./loadClosure');

const F = load(['claimSkipSource', 'toggleClaimSkip', 'setClaimAssessment', 'claimResultGroups', 'claimAssessed',
  'claimOwnsNoveltyDoc', 'effectiveClaimValue', 'claimNoveltyDocId', 'claimDocsShown', 'canCopyClaimDocs',
  'claimDocCategory', 'buildSearchReport', 'normalizeClaim', 'makeRoundSnapshot', 'normalizeRounds',
  'normalizeImportSakDetails', 'applyClaimChange', 'claimPrevVerdictText', 'deriveObjections', 'refusalWarnings',
  'roundDrawerLines', 'roundIsUnassessed', 'claimKeyAction', 'claimTriButtons', 'claimDocChipHtml',
  'claimFormalPopHtml', 'setClaimFormal', 'toggleFormalType', 'fillEmptyNoveltyDocs', 'undoInvalidatedBy', 'claimRowClass', 'claimDotClass', 'SCHEMA_VERSION'],
  { globals: { isNonWorkday: () => false, _sakOpenDocPop: null } });
const eq = (a, e, m) => assert.deepStrictEqual(a === undefined ? undefined : JSON.parse(JSON.stringify(a)), e, m);

function claim(num, over) {
  return Object.assign({ num, novelty: null, inventive: null, formal: null, notes: '', independent: num === 1,
    dep: num === 1 ? null : 1, depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] }, over || {});
}
const marked = (num, over) => claim(num, Object.assign({ formal: true, formalTypes: ['klarhet'], skipped: true }, over || {}));
const eff = (cs, i) => [F.effectiveClaimValue(cs, cs[i], 'novelty'), F.effectiveClaimValue(cs, cs[i], 'inventive')];
const D = [{ id: 'D1', ref: 'EP1' }, { id: 'D2', ref: 'EP2' }];

test('AC1 merking setter formelle feil og skjuler nyhet/OH', () => {
  const cs = [claim(1, { novelty: true, inventive: true })];
  F.toggleClaimSkip(cs, cs[0]);
  assert.strictEqual(cs[0].skipped, true);
  assert.strictEqual(cs[0].formal, true);
  eq(cs[0].formalTypes, []);
  eq(eff(cs, 0), [null, null]);
});
test('AC1 merking beholder typene som alt er valgt', () => {
  const cs = [claim(1, { formal: true, formalTypes: ['klarhet'] })];
  F.toggleClaimSkip(cs, cs[0]);
  eq(cs[0].formalTypes, ['klarhet']);
});

test('AC2 uselvstendige følger på alle nivåer; deres formelle feil er urørt', () => {
  const cs = [marked(1), claim(2, { novelty: true, inventive: false }), claim(3, { dep: 2 }), claim(4, { dep: null, novelty: true })];
  assert.strictEqual(F.claimSkipSource(cs, cs[0]), 1);
  assert.strictEqual(F.claimSkipSource(cs, cs[1]), 1);
  assert.strictEqual(F.claimSkipSource(cs, cs[2]), 1);
  assert.strictEqual(F.claimSkipSource(cs, cs[3]), null);
  eq(eff(cs, 1), [null, null]);
  assert.strictEqual(cs[1].formal, null);
});
test('AC2 sirkulær avhengighet henger ikke', () => {
  const cs = [claim(1, { dep: 2 }), claim(2, { dep: 1 })];
  assert.strictEqual(F.claimSkipSource(cs, cs[0]), null);
});
test('AC2 ukjent forelder eller tomme data gir null', () => {
  assert.strictEqual(F.claimSkipSource([], claim(2, { dep: 9 })), null);
  assert.strictEqual(F.claimSkipSource(undefined, null), null);
});

test('AC3 nyhet på et uselvstendig krav gjør at det vurderes; dets egne uselvstendige følger det', () => {
  const cs = [marked(1), claim(2), claim(3, { dep: 2 })];
  assert.strictEqual(F.setClaimAssessment(cs, cs[1], 'novelty', true), true);
  assert.strictEqual(cs[1].skipped, false);
  F.setClaimAssessment(cs, cs[1], 'inventive', true);
  eq(eff(cs, 1), [true, true]);
  assert.strictEqual(F.claimSkipSource(cs, cs[2]), null);
  eq(eff(cs, 2), [true, true]);
});
test('AC3 ? på overstyrt krav følger forelderen igjen; bare OH tømt er ikke nok', () => {
  const cs = [marked(1), claim(2, { skipped: false, novelty: true, inventive: true })];
  F.setClaimAssessment(cs, cs[1], 'inventive', null);
  assert.strictEqual(F.claimSkipSource(cs, cs[1]), null);
  F.setClaimAssessment(cs, cs[1], 'novelty', null);
  assert.strictEqual('skipped' in cs[1], false);
  assert.strictEqual(F.claimSkipSource(cs, cs[1]), 1);
});
test('AC3 ? på et krav som er i.v. endrer ingenting', () => {
  const cs = [marked(1), claim(2, { novelty: true })];
  const before = JSON.stringify(cs);
  assert.strictEqual(F.setClaimAssessment(cs, cs[1], 'novelty', null), false);
  assert.strictEqual(JSON.stringify(cs), before);
});
test('AC3 nyhet på det merkede kravet selv fjerner merket', () => {
  const cs = [marked(1)];
  F.setClaimAssessment(cs, cs[0], 'novelty', false);
  assert.strictEqual('skipped' in cs[0], false);
  eq(eff(cs, 0), [false, false]);
  assert.strictEqual(cs[0].formal, true);
});
test('AC3 OH på et skjult krav uten nyhet gir ikke et krav som mangler nyhet', () => {
  const cs = [marked(1), claim(2, { novelty: false, inventive: false })];
  F.setClaimAssessment(cs, cs[1], 'inventive', true);
  eq(eff(cs, 1), [null, true]);
});
test('AC3 vanlige krav: OH låst uten nyhet, og nyhet nuller OH, som før', () => {
  const cs = [claim(1, { novelty: false, inventive: false })];
  assert.strictEqual(F.setClaimAssessment(cs, cs[0], 'inventive', true), false);
  F.setClaimAssessment(cs, cs[0], 'novelty', true);
  eq([cs[0].novelty, cs[0].inventive], [true, null]);
});
test('AC3 tasten 8 på uselvstendige: av fra arv, og tilbake til arv uten egen formell feil', () => {
  const cs = [marked(1), claim(2, { novelty: true, inventive: true })];
  F.toggleClaimSkip(cs, cs[1]);
  assert.strictEqual(cs[1].skipped, false);
  eq(eff(cs, 1), [true, true]);
  F.toggleClaimSkip(cs, cs[1]);
  assert.strictEqual('skipped' in cs[1], false);
  assert.strictEqual(cs[1].formal, null);
  assert.strictEqual(F.claimSkipSource(cs, cs[1]), 1);
});
test('AC3 et eget merke under en merket forelder kan slås av', () => {
  const cs = [marked(1), marked(2)];
  F.toggleClaimSkip(cs, cs[1]);
  assert.strictEqual(F.claimSkipSource(cs, cs[1]), null);
});
test('AC3 overstyrt uselvstendig krav har eget nyhetsmothold', () => {
  const cs = [marked(1, { noveltyDoc: 'D1' }), claim(2, { skipped: false, novelty: false, inventive: false, noveltyDoc: 'D2' }), claim(3, { dep: 2 })];
  assert.strictEqual(F.claimOwnsNoveltyDoc(cs, cs[1]), true);
  assert.strictEqual(F.claimOwnsNoveltyDoc(cs, cs[2]), false);
  assert.strictEqual(F.claimNoveltyDocId(cs, cs[1]), 'D2');
  assert.strictEqual(F.claimNoveltyDocId(cs, cs[2]), 'D2');
  assert.strictEqual(F.canCopyClaimDocs(cs, cs[1], 'novelty'), true);
  assert.match(F.claimDocChipHtml({ claims: cs, docs: D }, cs[1], 'novelty', false), /data-doc-pop="2"/);
});

test('AC4 skjulte verdier og mothold kommer tilbake', () => {
  const orig = claim(1, { novelty: true, inventive: false, noveltyDoc: 'D1', inventiveDocs: ['D1', 'D2'] });
  const cs = [JSON.parse(JSON.stringify(orig))];
  F.toggleClaimSkip(cs, cs[0]);
  F.toggleClaimSkip(cs, cs[0]);
  eq(eff(cs, 0), [true, false]);
  eq(cs[0].inventiveDocs, ['D1', 'D2']);
  F.toggleClaimSkip(cs, cs[0]);
  [false, null].forEach((v) => { F.setClaimFormal(cs[0], v); eq(eff(cs, 0), [true, false]); });
});
test('AC4 et hvilende merke skjuler ikke en senere vurdering', () => {
  const cs = [marked(1)];
  F.setClaimFormal(cs[0], false);
  F.setClaimAssessment(cs, cs[0], 'novelty', true);
  F.setClaimFormal(cs[0], true);
  eq(eff(cs, 0), [true, null]);
});

test('AC5 i.v. teller som ferdig', () => {
  const cs = [marked(1), claim(2), claim(3, { dep: null })];
  eq(cs.map((c) => F.claimAssessed(cs, c)), [true, true, false]);
});

test('AC6 sammendraget: egen gruppe, og formelle feil teller alle krav med ✗', () => {
  const cs = [marked(1), claim(2), claim(3, { dep: null, novelty: true, inventive: true, formal: true }),
    claim(4, { dep: null, formal: true }), claim(5, { dep: null, novelty: true, inventive: true })];
  const g = F.claimResultGroups(cs);
  eq(g.skipped, [1, 2]);
  eq(g.notAssessed, [4]);
  eq(g.formalYes, [1, 3, 4]);
  eq(g.formalNo, [5]);
  eq(g.patentableFormal, [3]);
  eq(g.patentable, [5]);
  eq(g.noveltyNull, [1, 2, 4]);
  eq(g.inventiveNull, [1, 2]);
  eq(F.claimResultGroups([]).skipped, []);
});

test('AC7 skjulte verdier gir ingen motholdskategori', () => {
  const cs = [marked(1, { novelty: false, inventive: false, noveltyDoc: 'D1' }), claim(2, { novelty: true, inventive: false, inventiveDocs: ['D2'] })];
  F.buildSearchReport(cs, D).forEach((r) => eq([r.X, r.Y, r.A], [[], [], []]));
  eq(F.claimDocsShown(cs, cs[0], 'novelty'), []);
  eq(F.claimDocsShown(cs, cs[1], 'inventive'), []);
  assert.strictEqual(F.canCopyClaimDocs(cs, cs[1], 'inventive'), false);
  assert.doesNotMatch(F.claimDocChipHtml({ claims: cs, docs: D }, cs[1], 'inventive', null), /data-doc-pop|D2/);
});
test('AC7 bare den formelle innvendingen fra en frossen runde', () => {
  const cs = [marked(1, { novelty: false, inventive: false, noveltyDoc: 'D1' }), claim(2, { inventive: false, novelty: true })];
  const r = F.makeRoundSnapshot(1, { docs: D, claims: cs }, '2026-06-01', '2026-09-01');
  eq(F.deriveObjections(r, [r]).map((o) => o.id), ['r1-k1-formelt']);
});
test('AC7 Avslag: skjult nyhet varsles ikke', () => {
  const hist = [{ status: 'ny', date: '2026-01-01' }, { status: 'fristarkiv', date: '2026-06-01' }, { status: 'viderebehandling', date: '2026-08-20' }];
  const c = { id: 'a', type: 'sak', status: 'viderebehandling', history: hist };
  const r = F.makeRoundSnapshot(1, { docs: D, claims: [marked(1)] }, '2026-06-01', '2026-09-01');
  r.response = { date: '2026-08-20', changes: [] };
  const w = F.refusalWarnings(c, { claims: [marked(1, { novelty: false, inventive: false })], docs: D, rounds: [r] }, [r]);
  assert.ok(!w.some((x) => /nyhet|oppfinnelseshøyde|mangler grunnlag/.test(x)), w.join('|'));
});

test('AC8 runden lagrer merket, rydder skjulte verdier og er stabil', () => {
  const cs = [marked(1, { novelty: true, noveltyDoc: 'D1' }), claim(2, { novelty: false, inventive: false }), claim(3, { skipped: false, novelty: true })];
  const r = F.makeRoundSnapshot(1, { docs: D, claims: cs }, '2026-06-01', '2026-09-01');
  eq(r.claims.map((c) => [c.novelty, c.inventive, 'skipped' in c ? c.skipped : 'x', c.noveltyDoc]),
    [[null, null, true, null], [null, null, 'x', null], [true, null, false, null]]);
  eq(F.normalizeRounds([r]), JSON.parse(JSON.stringify([r])));
  assert.strictEqual(cs[0].novelty, true, 'de levende kravene er urørt');
  eq(F.roundDrawerLines(r).map((l) => l.novelty), ['i.v.', 'i.v.', 'N✓']);
  assert.strictEqual(F.roundIsUnassessed({ claims: [marked(1)] }), false);
  assert.strictEqual(F.roundIsUnassessed({ claims: [claim(1)] }), true);
});
test('AC8 krav uten merket har samme form som før; ugyldige verdier faller bort', () => {
  assert.strictEqual('skipped' in F.normalizeClaim(claim(1), 0), false);
  assert.strictEqual('skipped' in F.normalizeClaim(claim(1, { skipped: 'ja' }), 0), false);
  assert.strictEqual('skipped' in F.normalizeClaim(claim(1, { skipped: true, formal: false }), 0), false);
  const out = F.normalizeImportSakDetails({ claims: [marked(1), claim(2, { skipped: 1 }), claim(3, { skipped: false })], rounds: [] });
  eq(out.claims.map((c) => ('skipped' in c ? c.skipped : 'x')), [true, 'x', false]);
});
test('AC8 kravkobling: uendret kopierer, endret og ny tømmer', () => {
  const r = { n: 1, letter: {}, response: { changes: ['claims'] }, docIds: [], claims: [marked(1)] };
  const u = F.applyClaimChange(claim(1), { origin: [1], change: 'uendret', round: 1 }, r, []);
  assert.strictEqual(u.claim.skipped, true);
  assert.strictEqual(u.lost, false);
  ['endret', 'ny'].forEach((ch) => {
    const e = F.applyClaimChange(u.claim, { origin: ch === 'ny' ? [] : [1], change: ch, round: 1 }, r, []);
    assert.strictEqual('skipped' in e.claim, false);
    assert.strictEqual(e.lost, true);
  });
  assert.strictEqual('skipped' in F.applyClaimChange(claim(1), { origin: [1], change: 'uendret', round: 1 },
    Object.assign({}, r, { claims: [claim(1, { novelty: true })] }), []).claim, false);
  assert.match(F.claimPrevVerdictText({ origin: [1] }, r, []), /R1 i\.v\./);
});

test('Migrering: schema 15 endrer ingen lagrede saker', () => {
  assert.strictEqual(F.SCHEMA_VERSION, 15);
  const m = new Map([['pt_schema_version', '14'], ['pt_sak_a', JSON.stringify({ claims: [claim(1, { formal: true, formalTypes: ['klarhet'] })], rounds: [] })]]);
  const before = m.get('pt_sak_a');
  const ls = { get length() { return m.size; }, key: (i) => Array.from(m.keys())[i], getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const S = load(['migrateAll'], { globals: { localStorage: ls, showToast() {}, console: { log() {}, warn() {} } } });
  S.migrateAll();
  assert.strictEqual(m.get('pt_schema_version'), '15');
  assert.strictEqual(m.get('pt_sak_a'), before);
});

test('UI: tast 8, knappene, menyen og «Angre»', () => {
  eq(F.claimKeyAction('8'), { type: 'skip' });
  const cs = [marked(1), claim(2)];
  const own = F.claimTriButtons(cs, cs[0]), inh = F.claimTriButtons(cs, cs[1]);
  assert.match(own.novelty, /i\.v\./);
  assert.match(inh.inventive, /sak-tri-btn-skip-inherit/);
  assert.match(inh.novelty, /Følger krav 1/);
  assert.doesNotMatch(inh.novelty, /disabled/);
  assert.match(F.claimFormalPopHtml(cs[0], ['klarhet']), /data-claim-skip="1"[^>]*/);
  assert.match(F.claimFormalPopHtml(cs[0], []), /aria-checked="true"[^>]*data-claim-skip|data-claim-skip[^>]*aria-checked="true"/);
  assert.strictEqual(F.undoInvalidatedBy({ mode: 'claims', caseId: 'a' }, 'CLAIM_SKIP_TOGGLE', { id: 'a' }), true);
  assert.strictEqual(F.claimDotClass(cs[0], cs), 'kt-dot-skip');
  assert.strictEqual(F.claimDotClass(cs[1], cs), 'kt-dot-skip');
});

// ── Fra gjennomgangen ──────────────────────────────
test('menyen viser det som gjelder også når kravet følger et merket krav', () => {
  const cs = [marked(1), claim(2, { formal: true, formalTypes: [] })];
  const checked = () => /aria-checked="true"[^>]*data-claim-skip/.test(F.claimFormalPopHtml(cs[1], [], cs));
  assert.strictEqual(checked(), true);
  F.toggleClaimSkip(cs, cs[1]);
  assert.strictEqual(checked(), false);
});
test('AC4 første motholdsvalg fylles ikke inn i krav som ikke er vurdert', () => {
  const cs = [marked(1), claim(2, { dep: null, noveltyDoc: 'D2' }), claim(3, { dep: null })];
  F.fillEmptyNoveltyDocs(cs, cs[1], D);
  assert.strictEqual(cs[0].noveltyDoc, null);
  eq(cs[0].inventiveDocs, []);
  assert.strictEqual(cs[2].noveltyDoc, 'D2');
});
test('AC4 valget på et overstyrt uselvstendig krav fyller ikke ut andre krav', () => {
  const cs = [marked(1), claim(2, { skipped: false, noveltyDoc: 'D2' }), claim(3, { dep: null })];
  assert.strictEqual(F.fillEmptyNoveltyDocs(cs, cs[1], D), false);
  assert.strictEqual(cs[2].noveltyDoc, null);
});
test('en typetast på et krav med hvilende merke tar ikke merket tilbake; ja gjør det', () => {
  const cs = [marked(1, { novelty: true, inventive: true })];
  F.setClaimFormal(cs[0], false);
  F.setClaimFormal(cs[0], true);
  eq(eff(cs, 0), [null, null]);
  F.setClaimFormal(cs[0], false);
  F.toggleFormalType(cs[0], 'enhet');
  eq(eff(cs, 0), [true, true]);
  const on = [marked(1)];
  F.toggleFormalType(on[0], 'enhet');
  assert.strictEqual(on[0].skipped, true, 'et merke som gjelder står');
});
