'use strict';
// Eksport av motholdene til AbS (.xft, «crossfile»): nummer i AbS-form og
// kategoriene på de gule lappene.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (x) => JSON.parse(JSON.stringify(x));

const F = loadFunctions([
  'absPubNumber', 'absStickerText', 'absExportableDocs', 'absExportFileName', 'buildAbsCrossfile',
  'docCategoryLabel', 'claimDocCategory', 'claimNoveltyDocId', 'buildSearchReport', 'effectiveClaimValue',
  'getClaimCascadeValue', 'formatClaimRanges', 'docMatchKey', 'opsPubNumber',
  'normalizePubNumber', 'esc', 'docIsNpl',
]);

function doc(id, over) {
  return Object.assign({ id, ref: '', p: false, e: false, d: false, withdrawn: false }, over);
}
function claim(num, over) {
  return Object.assign({ num, novelty: true, inventive: true, formal: null, dep: null,
    noveltyDoc: null, inventiveDocs: [] }, over);
}

// ── Nummeret slik AbS skriver det ───────
test('absPubNumber: landkode og nummer uten mellomrom, skråstrek og kind-kode', () => {
  assert.strictEqual(F.absPubNumber('WO 2013/171333 A1'), 'WO2013171333');
  assert.strictEqual(F.absPubNumber('CN 1994814 A'), 'CN1994814');
  assert.strictEqual(F.absPubNumber('cn87105068'), 'CN87105068');
  assert.strictEqual(F.absPubNumber('US 2008/0264140 A1'), 'US2008264140');
});

test('absPubNumber: et nummer som ikke kan tolkes, skrives normalisert med kind-kode', () => {
  assert.strictEqual(F.absPubNumber('JP H05-123456 A'), 'JPH05123456A');
  assert.strictEqual(F.absPubNumber('  '), '');
});

// ── Den gule lappen ───────
test('absStickerText: kategorier med semikolon, bindestrek i stedet for tankestrek, uten D-nummer', () => {
  const d = doc('D1');
  assert.strictEqual(F.absStickerText(d, { X: [1, 2, 3, 4], Y: [5, 6], A: [] }), 'X 1-4; Y 5-6');
  assert.strictEqual(F.absStickerText(d, { X: [1, 2, 3, 5], Y: [], A: [6] }), 'X 1-3, 5; A 6');
});

test('absStickerText: P, E og D tas med i kategorien', () => {
  const d = doc('D1', { p: true, d: true });
  assert.strictEqual(F.absStickerText(d, { X: [1, 2, 3], Y: [], A: [4] }), 'X,P,D 1-3; A,P,D 4');
});

test('absStickerText: E-merket tas med', () => {
  assert.strictEqual(F.absStickerText(doc('D1', { e: true }), { X: [1], Y: [], A: [2] }), 'X,E 1; A,E 2');
});

test('absPubNumber: kontrolltegn (ugyldige i XML) fjernes', () => {
  assert.strictEqual(F.absPubNumber('JP H05\u0001-123456\u001fA'), 'JPH05123456A');
});

test('absStickerText: ingen vurderte krav gir tom lapp', () => {
  assert.strictEqual(F.absStickerText(doc('D1'), { X: [], Y: [], A: [] }), '');
  assert.strictEqual(F.absStickerText(doc('D1'), undefined), '');
});

// ── Relevante deler (4.151.0): ny linje under kategoriene ───────
test('absStickerText: relevante deler på ny linje under kategoriene, uten ledetekst', () => {
  const d = doc('D1', { passage: 'avsnitt [0012]–[0018], fig. 3' });
  assert.strictEqual(F.absStickerText(d, { X: [1, 2], Y: [5], A: [] }), 'X 1-2; Y 5\navsnitt [0012]–[0018], fig. 3');
});

test('absStickerText: uten vurderte krav står bare relevante deler; tomt felt gir lappen som før', () => {
  assert.strictEqual(F.absStickerText(doc('D1', { passage: ' fig. 3 ' }), undefined), 'fig. 3');
  assert.strictEqual(F.absStickerText(doc('D1', { passage: '  ' }), { X: [1], Y: [], A: [] }), 'X 1');
  assert.strictEqual(F.absStickerText(doc('D1', { passage: '' }), undefined), '');
});

test('buildAbsCrossfile: relevante deler tas med og XML-escapes', () => {
  const out = F.buildAbsCrossfile([doc('D1', { ref: 'EP 1000023 A1', passage: 's. 2 <b> & fig. 3' })],
    [claim(1, { novelty: false, noveltyDoc: 'D1' })], '1');
  assert.ok(out.xml.includes('<yellow-sticker-content>X 1\ns. 2 &lt;b&gt; &amp; fig. 3</yellow-sticker-content>'), out.xml);
});

test('buildAbsCrossfile: relevante deler på trukket mothold og NPL tas ikke med', () => {
  const out = F.buildAbsCrossfile([doc('D1', { ref: 'EP 1000023 A1' }),
    doc('D2', { ref: 'EP 1234567 B1', withdrawn: true, passage: 'TRUKKET' }),
    doc('D3', { ref: 'Smith J', npl: true, passage: 'NPLTEKST' })], [], '1');
  assert.doesNotMatch(out.xml, /TRUKKET|NPLTEKST/);
});

// ── Hvilke mothold som tas med ───────
test('absExportableDocs: trukne mothold og mothold uten nummer tas ikke med', () => {
  const docs = [doc('D1', { ref: 'WO 2013/171333 A1' }), doc('D2', { ref: '' }),
    doc('D3', { ref: 'CN 1994814 A', withdrawn: true }), doc('D4', { ref: 'EP 1234567 B1' })];
  assert.deepStrictEqual(plain(F.absExportableDocs(docs).map((x) => x.doc.id)), ['D1', 'D4']);
  assert.deepStrictEqual(plain(F.absExportableDocs(docs).map((x) => x.idx)), [0, 3]);
  assert.deepStrictEqual(plain(F.absExportableDocs([])), []);
  assert.deepStrictEqual(plain(F.absExportableDocs(undefined)), []);
});

// ── Filnavn ───────
test('absExportFileName: saksnummeret først, ellers bare «mothold.xft»', () => {
  assert.strictEqual(F.absExportFileName('20251234'), '20251234 mothold.xft');
  assert.strictEqual(F.absExportFileName(''), 'mothold.xft');
  assert.strictEqual(F.absExportFileName(null), 'mothold.xft');
  assert.strictEqual(F.absExportFileName('2025/12:34'), '2025-12-34 mothold.xft');
});

// ── Hele filen ───────
test('buildAbsCrossfile: samme format som AbS, kategorier fra kravsvurderingen', () => {
  const docs = [doc('D1', { ref: 'CN 87105068 A' }), doc('D2', { ref: 'CN 1994814 A' }),
    doc('D3', { ref: 'WO 2013/171333 A1', withdrawn: true })];
  const claims = [
    claim(1, { novelty: false, noveltyDoc: 'D1' }),
    claim(2, { dep: 1, novelty: true, inventive: false, inventiveDocs: ['D1'] }),
  ];
  const out = F.buildAbsCrossfile(docs, claims, '20251234');
  assert.strictEqual(out.fileName, '20251234 mothold.xft');
  assert.strictEqual(out.xml,
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<crossfile>\n' +
    '<set name="" target="20251234 mothold.xft">\n' +
    '<ids>\n' +
    '<id hi-ref-id=""><value>CN87105068</value><yellow-sticker-content>X 1-2</yellow-sticker-content></id>\n' +
    '<id hi-ref-id=""><value>CN1994814</value><yellow-sticker-content>A 1-2</yellow-sticker-content></id>\n' +
    '</ids>\n' +
    '</set>\n' +
    '</crossfile>\n');
});

test('buildAbsCrossfile: uvurderte krav gir ingen gul lapp', () => {
  const out = F.buildAbsCrossfile([doc('D1', { ref: 'WO 2013/171333 A1' })],
    [claim(1, { novelty: null, inventive: null })], '');
  assert.match(out.xml, /<id hi-ref-id=""><value>WO2013171333<\/value><\/id>/);
  assert.doesNotMatch(out.xml, /yellow-sticker-content/);
  assert.match(out.xml, /target="mothold\.xft"/);
});

test('buildAbsCrossfile: tekst XML-escapes', () => {
  const out = F.buildAbsCrossfile([doc('D1', { ref: 'XX <a&b>' })], [], 'A&B "1"');
  assert.match(out.xml, /<value>XX&lt;A&amp;B&gt;<\/value>/);
  // Filnavnet tåler ikke anførselstegn; & blir stående og escapes i target
  assert.strictEqual(out.fileName, 'A&B -1- mothold.xft');
  assert.match(out.xml, /target="A&amp;B -1- mothold\.xft"/);
  assert.doesNotMatch(out.xml, /<a&b>/);
});

test('buildAbsCrossfile: ingenting å eksportere gir null', () => {
  assert.strictEqual(F.buildAbsCrossfile([], [], '1'), null);
  assert.strictEqual(F.buildAbsCrossfile([doc('D1', { withdrawn: true, ref: 'EP 1 B1' })], [], '1'), null);
  assert.strictEqual(F.buildAbsCrossfile(undefined, undefined, '1'), null);
});

// ── NPL tas ikke med: AbS og SANT godtar ikke sitatlinjen (4.134.2) ───────
test('absExportableDocs: NPL tas ikke med', () => {
  const docs = [doc('D1', { ref: 'EP 1234567 B1' }), doc('D2', { npl: true, ref: 'Smith J', title: 'T' })];
  assert.deepStrictEqual(plain(F.absExportableDocs(docs).map((x) => x.doc.id)), ['D1']);
});
