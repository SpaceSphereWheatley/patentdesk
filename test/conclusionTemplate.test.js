'use strict';
// Egen mal for konklusjonen (pt_conclusion_tpl, src/js/11a-conclusion-template.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { load } = require('./loadClosure');
const { extractFunctionSource } = require('./extractFunctions');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'PatentDesk.html'), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
function storage(init) {
  const m = new Map(Object.entries(init || {}));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, m };
}
function setup(init) {
  const ls = storage(init);
  const F = load(['CONCL_FIELDS', 'conclDefaults', 'conclNormalizeLang', 'conclInvalidFields', 'normalizeConclusionTpl',
    'getConclusionTemplate', 'saveConclusionTemplate', '_customConclusionTemplate', 'conclPreviewClaims', 'conclSummary',
    'claimConclusionNo', 'claimConclusionEn', 'readImportSettings', 'CONCL_TPL_KEY'],
  { globals: { localStorage: ls, isNonWorkday: () => false, showToast: () => {}, isReadOnlyTab: () => false,
    pdSetItem: (k, v) => { ls.setItem(k, v); return true; }, pdRemoveItem: (k) => { ls.removeItem(k); return true; } } });
  return { F, ls };
}
const claim = (num, over) => Object.assign({ num, novelty: null, inventive: null, formal: null, dep: null, independent: true, inventiveDocs: [] }, over);
const OLD = claim(1, { novelty: false, inventive: false });
const OLD2 = claim(2, { novelty: false, inventive: false });

function custom(F, over) { return Object.assign(plain(F.conclDefaults('no')), over); }

test('standardmalen er gyldig, og gir samme tekst som uten mal', () => {
  const { F } = setup();
  for (const lang of ['no', 'en']) {
    assert.deepStrictEqual(plain(F.conclInvalidFields(F.conclDefaults(lang))), []);
    const cs = F.conclPreviewClaims(true);
    const f = lang === 'no' ? F.claimConclusionNo : F.claimConclusionEn;
    assert.strictEqual(f(cs, F.conclDefaults(lang)), f(cs));
    assert.strictEqual(f(cs, F.getConclusionTemplate(lang)), f(cs));
  }
});

test('egen tekst brukes, med entall og flertall hver for seg', () => {
  const { F } = setup();
  const t = custom(F, { notNovel: ['{k} er kjent', '{k} er alle kjent (se {k})'], end: 'Slutt $& her' });
  assert.strictEqual(F.claimConclusionNo([OLD], t), 'Krav 1 er kjent. Slutt $& her');
  assert.strictEqual(F.claimConclusionNo([OLD, OLD2], t), 'Kravene 1-2 er alle kjent (se kravene 1-2). Slutt $& her');
});

test('tom avslutning gir ikke mellomrom til slutt', () => {
  const { F } = setup();
  assert.strictEqual(F.claimConclusionNo([OLD], custom(F, { end: '' })), 'Krav 1 mangler nyhet.');
});

test('teksten ryddes: punktum til slutt, linjeskift og {K} i setninger', () => {
  const { F } = setup();
  const t = F.conclNormalizeLang(custom(F, { notNovel: [' { K }  er\nkjent. ', '{k} er kjent.'], end: ' a\nb. ' }));
  assert.deepStrictEqual(plain(t.notNovel), ['{k} er kjent', '{k} er kjent']);
  assert.strictEqual(t.end, 'a\nb.');
});

test('en setning uten {k} eller en tom setning er ugyldig, og feltet nevnes', () => {
  const { F } = setup();
  assert.deepStrictEqual(plain(F.conclInvalidFields(custom(F, { noStep: ['{k} x', 'uten krav'], open: ['', '{k}'] }))),
    [{ field: 'noStep', i: 1 }, { field: 'open', i: 0 }]);
});

test('lagring: bare språket som er endret lagres; standard fjerner nøkkelen', () => {
  const { F, ls } = setup();
  const t = custom(F, { end: 'Min slutt' });
  F.saveConclusionTemplate({ no: t, en: F.conclDefaults('en') });
  assert.deepStrictEqual(Object.keys(JSON.parse(ls.getItem('pt_conclusion_tpl'))), ['no']);
  assert.strictEqual(F.getConclusionTemplate('no').end, 'Min slutt');
  assert.deepStrictEqual(plain(F.getConclusionTemplate('en')), plain(F.conclDefaults('en')));
  assert.strictEqual(F.conclSummary(F._customConclusionTemplate()), 'Egen tekst: norsk');
  F.saveConclusionTemplate({ no: F.conclDefaults('no'), en: F.conclDefaults('en') });
  assert.strictEqual(ls.getItem('pt_conclusion_tpl'), null);
  assert.strictEqual(F._customConclusionTemplate(), null);
  assert.strictEqual(F.conclSummary(null), 'Standardtekst');
});

test('ødelagt eller ugyldig lagret mal gir standardteksten', () => {
  for (const raw of ['{oops', '[]', '"x"', 'null', '{"no":{"end":"x"}}', '{"no":5}']) {
    const { F } = setup({ pt_conclusion_tpl: raw });
    assert.deepStrictEqual(plain(F.getConclusionTemplate('no')), plain(F.conclDefaults('no')), raw);
  }
});

test('import: gyldig mal tas med, null er standard, resten endrer ingenting', () => {
  const { F } = setup();
  const t = custom(F, { end: 'Min' });
  const got = plain(F.readImportSettings({ conclusionTemplate: { no: t, en: { end: 1 }, xx: t } })).conclusionTemplate;
  assert.deepStrictEqual(got, { no: t });
  assert.strictEqual(F.readImportSettings({ conclusionTemplate: null }).conclusionTemplate, null);
  for (const v of [undefined, {}, [], 'x', 5, { no: { notNovel: ['a', 'b'] } }, { en: custom(F, { open: ['uten', '{k}'] }) }]) {
    assert.ok(!('conclusionTemplate' in F.readImportSettings({ conclusionTemplate: v })), JSON.stringify(v));
  }
  assert.ok(!('conclusionTemplate' in F.readImportSettings({ conclusionTemplate: { no: custom(F, { end: 'x'.repeat(3000) }) } })), 'for lang');
});

test('eksporten har malen med', () => {
  assert.match(extractFunctionSource(HTML, 'makeExportPayload'), /conclusionTemplate:\s*_customConclusionTemplate\(\)/);
});

test('eksemplene viser hver setning, med ett krav og med flere', () => {
  const { F } = setup();
  const t = custom(F, {});
  F.CONCL_FIELDS.forEach((f) => { t[f.id] = ['<' + f.id + '1 {k}>', '<' + f.id + '2 {k}>']; });
  [false, true].forEach((many) => {
    const s = F.claimConclusionNo(F.conclPreviewClaims(many), t);
    F.CONCL_FIELDS.forEach((f) => assert.ok(s.includes('<' + f.id + (many ? '2 kravene' : '1 krav')), s + ' / ' + f.id));
  });
});
