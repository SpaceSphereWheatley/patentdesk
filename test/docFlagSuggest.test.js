'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { suggestDocFlags, applicationDatesError, ensureSakDocs, autoDocFlags, docDateWarning, docsLosingInventive } = loadFunctions(
  ['suggestDocFlags', 'applicationDatesError', 'ensureSakDocs', 'autoDocFlags', 'docDateWarning', 'docsLosingInventive', 'docCountry', 'docMayBeE', 'docIsNpl', 'partialDateRange', 'capPartyText', 'capCpcText', 'sanitizeText', 'claimDocSelectable', 'toDisplay'],
  { vars: ['MAX_INVENTIVE_DOCS', 'PARTY_MAX_LEN', 'CPC_MAX_LEN', 'CPC_MAX_CLASSES'] }
);

// Søknad med prioritet 2022-06-01, innlevert 2023-05-12
const APP = { filingDate: '2023-05-12', priorityDate: '2022-06-01' };
const doc = (pubDate, effDate) => ({ pubDate: pubDate || '', effDate: effDate || '' });

// ── P: publisert på/etter prioritet, før inngivelse ──

test('P is suggested for a document published between priority and filing', () => {
  const s = suggestDocFlags(doc('2022-11-03'), APP);
  assert.strictEqual(s.p, true);
  assert.strictEqual(s.e, false);
  assert.match(s.pReason, /2022\.11\.03/);
});

test('P boundaries: on the priority date counts, on the filing date does not', () => {
  assert.strictEqual(suggestDocFlags(doc('2022-05-31'), APP).p, false);
  assert.strictEqual(suggestDocFlags(doc('2022-06-01'), APP).p, true);
  assert.strictEqual(suggestDocFlags(doc('2023-05-11'), APP).p, true);
  assert.strictEqual(suggestDocFlags(doc('2023-05-12'), APP).p, false);
});

test('P is never suggested without a priority date', () => {
  const s = suggestDocFlags(doc('2023-01-01'), { filingDate: '2023-05-12', priorityDate: '' });
  assert.strictEqual(s.p, false);
});

// ── E: eldre dato, publisert på/etter inngivelsesdagen ──

test('E is suggested for an older document published on or after filing', () => {
  const s = suggestDocFlags(doc('2023-05-12', '2022-01-10'), APP);
  assert.strictEqual(s.e, true);
  assert.strictEqual(s.p, false);
  assert.match(s.eReason, /2022\.01\.10/);
});

test('E compares the document date against the priority date when there is one', () => {
  // Eldre enn inngivelsen, men ikke eldre enn prioriteten
  assert.strictEqual(suggestDocFlags(doc('2023-08-01', '2022-09-01'), APP).e, false);
  assert.strictEqual(suggestDocFlags(doc('2023-08-01', '2022-06-01'), APP).e, false);
  assert.strictEqual(suggestDocFlags(doc('2023-08-01', '2022-05-31'), APP).e, true);
});

test('E falls back to the filing date when there is no priority', () => {
  const app = { filingDate: '2023-05-12', priorityDate: '' };
  assert.strictEqual(suggestDocFlags(doc('2023-08-01', '2023-05-11'), app).e, true);
  assert.strictEqual(suggestDocFlags(doc('2023-08-01', '2023-05-12'), app).e, false);
});

test('E boundaries on publication: the day before filing is not E', () => {
  assert.strictEqual(suggestDocFlags(doc('2023-05-11', '2022-01-10'), APP).e, false);
  assert.strictEqual(suggestDocFlags(doc('2023-05-12', '2022-01-10'), APP).e, true);
});

// ── Ufullstendige data gir ingen forslag ──

test('no suggestions when dates are missing', () => {
  const none = (d, a) => { const s = suggestDocFlags(d, a); return !s.p && !s.e; };
  assert.ok(none(doc('', ''), APP));
  assert.ok(none(doc('', '2022-01-10'), APP));      // E trenger publiseringsdato
  assert.ok(none(doc('2022-11-03'), {}));            // søknaden mangler datoer
  assert.ok(none(doc('2023-08-01', '2022-01-10'), { filingDate: '', priorityDate: '2022-06-01' }));
  assert.ok(none(null, APP));
});

test('ordinary prior art published before the priority date gets no flag', () => {
  const s = suggestDocFlags(doc('2020-01-01', '2019-01-01'), APP);
  assert.strictEqual(s.p, false);
  assert.strictEqual(s.e, false);
});

// ── Søknadsdatoene i modalen ──

test('applicationDatesError rejects a priority date after the filing date', () => {
  assert.ok(applicationDatesError('2023-05-12', '2023-05-13'));
  assert.strictEqual(applicationDatesError('2023-05-12', '2023-05-12'), '');
  assert.strictEqual(applicationDatesError('2023-05-12', '2022-06-01'), '');
  assert.strictEqual(applicationDatesError('', '2022-06-01'), '');
  assert.strictEqual(applicationDatesError('2023-05-12', ''), '');
});

// ── ensureSakDocs beholder datoene ──

test('ensureSakDocs keeps the document dates and defaults them to empty', () => {
  const data = { docs: [{ ref: 'WO 1', pubDate: '2022-11-03', effDate: '2021-10-20' }, { ref: 'EP 2' }], claims: [] };
  ensureSakDocs(data);
  assert.strictEqual(data.docs[0].pubDate, '2022-11-03');
  assert.strictEqual(data.docs[0].effDate, '2021-10-20');
  assert.strictEqual(data.docs[1].pubDate, '');
  assert.strictEqual(data.docs[1].effDate, '');
});

test('ensureSakDocs keeps the document title and defaults it to empty', () => {
  const data = { docs: [{ ref: 'WO 1', title: 'DEVICE' }, { ref: 'EP 2' }], claims: [] };
  ensureSakDocs(data);
  assert.strictEqual(data.docs[0].title, 'DEVICE');
  assert.strictEqual(data.docs[1].title, '');
});

// ── E og land (§ 2 tredje ledd) ─────────────────────

const ed = (ref, pubDate, effDate, more) => Object.assign({ ref, pubDate, effDate }, more);
const LATE = ['2023-06-01', '2022-01-10']; // eldre dato, publisert etter inngivelsen

test('E is suggested for NO, EP, WO and unknown numbers, but not other countries', () => {
  ['NO 345678 B1', 'EP1234567A1', 'WO 2020/123456 A1', ''].forEach(ref =>
    assert.strictEqual(suggestDocFlags(ed(ref, ...LATE), APP).e, true, ref));
  ['US 2025/0123456 A1', 'CN112345A', 'GB2500000A'].forEach(ref =>
    assert.strictEqual(suggestDocFlags(ed(ref, ...LATE), APP).e, false, ref));
});

test('only NO documents get E automatically', () => {
  assert.strictEqual(suggestDocFlags(ed('NO 345678 B1', ...LATE), APP).eAuto, true);
  ['EP1234567A1', 'WO 2020/123456 A1', 'US1234567B2', ''].forEach(ref =>
    assert.strictEqual(suggestDocFlags(ed(ref, ...LATE), APP).eAuto, false, ref));
});

// ── Automatikk ──────────────────────────────────────

const D = (o) => Object.assign({ ref: 'NO 345678 B1', pubDate: '', effDate: '', p: false, e: false }, o);

test('auto P is set when a date makes it apply', () => {
  assert.deepStrictEqual({ ...autoDocFlags(D(), D({ pubDate: '2022-11-03' }), APP, APP) }, { p: true });
});

test('auto E is set for a NO document when both dates are there', () => {
  const after = D({ pubDate: '2023-06-01', effDate: '2022-01-10' });
  assert.deepStrictEqual({ ...autoDocFlags(D({ pubDate: '2023-06-01' }), after, APP, APP) }, { e: true });
});

test('auto clears a flag when the date no longer supports it', () => {
  const before = D({ pubDate: '2022-11-03', p: true });
  assert.deepStrictEqual({ ...autoDocFlags(before, D({ pubDate: '2021-11-03', p: true }), APP, APP) }, { p: false });
});

test('a manual choice stays while the conclusion from the dates is unchanged', () => {
  // slått av for hånd, datoen rettet innenfor samme vindu
  assert.deepStrictEqual({ ...autoDocFlags(D({ pubDate: '2022-11-03' }), D({ pubDate: '2022-11-04' }), APP, APP) }, {});
  // satt for hånd uten forslag
  assert.deepStrictEqual({ ...autoDocFlags(D({ pubDate: '2020-01-01', e: true }), D({ pubDate: '2020-01-02', e: true }), APP, APP) }, {});
});

test('auto follows a changed application date', () => {
  const doc = D({ pubDate: '2022-11-03' });
  const before = { filingDate: '2023-05-12', priorityDate: '' };
  assert.deepStrictEqual({ ...autoDocFlags(doc, doc, before, APP) }, { p: true });
});

test('a replaced document takes the flags of its own dates', () => {
  const doc = D({ ref: 'US1234567B2', pubDate: '2020-01-01', e: true, p: true });
  assert.deepStrictEqual({ ...autoDocFlags(doc, doc, APP, APP, true) }, { p: false, e: false });
});

test('no automatic flags without dates or a filing date', () => {
  assert.deepStrictEqual({ ...autoDocFlags(D(), D({ pubDate: '2022-11-03' }), {}, {}) }, {});
});

// ── Varsel om for sent publisert ────────────────────

test('warns when the document is published on or after filing and is no E candidate', () => {
  const w = docDateWarning(ed('US1234567B2', ...LATE), APP);
  assert.match(w, /2023\.06\.01/);
  assert.match(w, /Ikke kjent teknikk/);
  assert.match(docDateWarning(ed('NO1', '2023-05-12', '2023-01-01'), APP), /Ikke kjent teknikk/);
});

test('no warning before filing, for E candidates, marked E, missing dates or withdrawn', () => {
  assert.strictEqual(docDateWarning(ed('US1', '2023-05-11', ''), APP), '');
  assert.strictEqual(docDateWarning(ed('NO1', ...LATE), APP), '');
  assert.strictEqual(docDateWarning(ed('EP1234567', ...LATE), APP), '');
  assert.strictEqual(docDateWarning(ed('US1', ...LATE, { e: true }), APP), '');
  assert.strictEqual(docDateWarning(ed('US1', '', ''), APP), '');
  assert.strictEqual(docDateWarning(ed('US1', ...LATE), {}), '');
  assert.strictEqual(docDateWarning(ed('US1', ...LATE, { withdrawn: true }), APP), '');
});

test('without the document date a NO/EP/WO patent may be E: nothing is said', () => {
  assert.strictEqual(docDateWarning(ed('EP1234567', '2023-06-01', ''), APP), '');
});

test('NPL is warned about, and a partial date that may be too late asks for a check', () => {
  assert.match(docDateWarning(ed('Smith', '2023-06', '', { npl: true }), APP), /Ikke kjent teknikk/);
  assert.match(docDateWarning(ed('Smith', '2023', '', { npl: true }), APP), /Kontroller/);
});

// ── Hva E tar fra oppfinnelseshøyden ────────────────

test('docsLosingInventive lists the claims that cite a doc that becomes E', () => {
  const claims = [{ num: 1, inventiveDocs: ['D1'] }, { num: 2, inventiveDocs: ['D2'] }, { num: 3, inventiveDocs: ['D1', 'D2'] }];
  assert.deepStrictEqual([...docsLosingInventive(claims, 'D1')], [1, 3]);
});

// ── E som ikke lenger passer ────────────────────────

const flags = (a, b) => ({ ...autoDocFlags(a, b, APP, APP) });

test('E on an EP/WO document is cleared when the dates no longer support it', () => {
  ['EP1234567A1', 'WO 2020/123456 A1'].forEach(ref => {
    const was = ed(ref, '2025-06-01', '2022-01-01', { e: true, p: false });
    assert.deepStrictEqual(flags(was, { ...was, effDate: '2023-01-01' }), { e: false }, ref);
    assert.strictEqual(flags(was, { ...was, pubDate: '2020-01-01' }).e, false, ref);
  });
});

test('E follows the document number: cleared for another country, set for NO', () => {
  const no = ed('NO 345678 B1', '2023-06-01', '2022-01-10', { e: true, p: false });
  assert.deepStrictEqual(flags(no, { ...no, ref: 'US 1234567 B2' }), { e: false });
  const blank = ed('', '2023-06-01', '2022-01-10', { e: false, p: false });
  assert.deepStrictEqual(flags(blank, { ...blank, ref: 'NO 345678 B1' }), { e: true });
});
