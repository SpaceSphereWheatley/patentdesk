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
  'normalizePubNumber', 'esc', 'absDocValue', 'docIsNpl', 'nplCitationText', 'citeSentence',
  'formatCiteDate', 'partialDateFromInput', 'partialDateRange',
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

// ── NPL (4.134.0): sitatlinjen står i stedet for publikasjonsnummeret ───────
test('absDocValue: patent gir AbS-nummer, NPL gir sitatlinjen på én linje', () => {
  assert.strictEqual(F.absDocValue(doc('D1', { ref: 'WO 2013/171333 A1' })), 'WO2013171333');
  const n = doc('D2', { npl: true, ref: 'Smith J', title: 'A study', publisher: 'Nature',
    pubDate: '2019-06-07', retrieved: '2024-01-02', url: 'https://x.org/a', passage: 'avsnitt 3' });
  assert.strictEqual(F.absDocValue(n), F.nplCitationText(n));
  assert.ok(F.absDocValue(n).startsWith('SMITH J. A study.'));
  assert.ok(!/[\r\n]/.test(F.absDocValue(doc('D3', { npl: true, ref: 'A\nB', title: 'T\r\nU' }))));
});

test('absExportableDocs: NPL med innhold tas med, tom NPL og trukket NPL ikke', () => {
  const docs = [doc('D1', { ref: 'EP 1234567 B1' }), doc('D2', { npl: true, ref: 'Smith J', title: 'T' }),
    doc('D3', { npl: true }), doc('D4', { npl: true, ref: 'X', withdrawn: true })];
  assert.deepStrictEqual(plain(F.absExportableDocs(docs).map((x) => x.doc.id)), ['D1', 'D2']);
});

test('buildAbsCrossfile: NPL står med sitatlinjen (escapet) og gul lapp', () => {
  const docs = [doc('D1', { npl: true, ref: 'Smith & Co', title: 'A <b> study', noveltyDoc: null })];
  const claims = [claim(1, { novelty: false, noveltyDoc: 'D1' })];
  const out = F.buildAbsCrossfile(docs, claims, '2025');
  assert.ok(out.xml.includes('<value>SMITH &amp; CO. A &lt;b&gt; study.'));
  assert.ok(out.xml.includes('<yellow-sticker-content>X 1</yellow-sticker-content>'));
});
