'use strict';
// NPL-sitering etter WIPO ST.14 / Patentretningslinjene del B kap. IV pkt. 4.2
// (schema 14: publisher og passage, delvis publiseringsdato). Skrevet før koden.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions([
  'nplCitationText', 'citeSentence', 'formatCiteDate', 'partialDateFromInput', 'partialDateRange',
  'nplDateWarning', 'suggestDocFlags', 'docCountry', 'docMayBeE', 'capCiteText', 'migrateDocCiteFields',
  'isValidDate', 'parseDate', 'toDisplay', 'sanitizeText', 'filingDateFromInput'
], { vars: ['CITE_MAX_LEN'], globals: { isNonWorkday: () => false } });

const plain = (x) => JSON.parse(JSON.stringify(x));
const npl = (over) => Object.assign({ id: 'D1', ref: 'Hansen, K.', title: 'Trawler-crabber combo',
  publisher: 'Hook and Net Magazine', pubDate: '2022-09', retrieved: '2026-12-18',
  url: 'https://mag.hookandnet.com/x', passage: '', npl: true }, over || {});

// ── Sitatlinjen (AC1–5, 7, 9) ────────────────────────────────

test('AC1/4/7 D1: FORFATTER. Tittel. Utgiver, måned år [Hentet …]. (URL)', () => {
  assert.strictEqual(F.nplCitationText(npl()),
    'HANSEN, K. Trawler-crabber combo. Hook and Net Magazine, september 2022 [Hentet 2026.12.18 fra internett]. (https://mag.hookandnet.com/x)');
});

test('AC7 full dato som ÅÅÅÅ.MM.DD, bare år som år', () => {
  assert.strictEqual(F.nplCitationText(npl({ ref: 'The Maritime Executive', publisher: 'The Maritime Executive', pubDate: '2019-06-07', title: 'Ninety Foot Crab Trawler Delivered' })),
    'THE MARITIME EXECUTIVE. Ninety Foot Crab Trawler Delivered. The Maritime Executive, 2019.06.07 [Hentet 2026.12.18 fra internett]. (https://mag.hookandnet.com/x)');
  assert.match(F.nplCitationText(npl({ pubDate: '2002' })), /Hook and Net Magazine, 2002 \[Hentet/);
});

test('AC2 forfatteren skrives med store bokstaver (også æøå) uten å endre dataene', () => {
  const d = npl({ ref: 'Østby, Åse' });
  assert.ok(F.nplCitationText(d).startsWith('ØSTBY, ÅSE. '));
  assert.strictEqual(d.ref, 'Østby, Åse');
});

test('AC3 punktum bare der leddet ikke allerede slutter på . ? eller !', () => {
  assert.ok(F.nplCitationText(npl()).startsWith('HANSEN, K. Trawler'), 'ikke «K..»');
  assert.ok(F.nplCitationText(npl({ title: 'Why crabs?' })).includes('Why crabs? Hook'));
  assert.ok(F.nplCitationText(npl({ title: 'Stop!' })).includes('Stop! Hook'));
  assert.ok(F.nplCitationText(npl({ ref: 'Hansen' })).startsWith('HANSEN. Trawler'));
  assert.strictEqual(F.citeSentence('  abc  '), 'abc.');
  assert.strictEqual(F.citeSentence(''), '');
});

test('AC5 tom hentedato gir plassholder', () => {
  assert.match(F.nplCitationText(npl({ retrieved: '' })), /\[Hentet ÅÅÅÅ\.MM\.DD fra internett\]\. \(https/);
});

test('AC1 tomme ledd utelates sammen med skilletegnene', () => {
  assert.strictEqual(F.nplCitationText(npl({ publisher: '', pubDate: '' })),
    'HANSEN, K. Trawler-crabber combo. [Hentet 2026.12.18 fra internett]. (https://mag.hookandnet.com/x)');
  assert.strictEqual(F.nplCitationText(npl({ publisher: '' })),
    'HANSEN, K. Trawler-crabber combo. september 2022 [Hentet 2026.12.18 fra internett]. (https://mag.hookandnet.com/x)');
  assert.strictEqual(F.nplCitationText(npl({ pubDate: '' })),
    'HANSEN, K. Trawler-crabber combo. Hook and Net Magazine [Hentet 2026.12.18 fra internett]. (https://mag.hookandnet.com/x)');
  assert.ok(!F.nplCitationText(npl({ url: '' })).includes('('), 'ingen tomme parenteser');
  assert.ok(F.nplCitationText(npl({ ref: '' })).startsWith('Trawler-crabber combo. '));
  assert.ok(F.nplCitationText(npl({ title: '' })).startsWith('HANSEN, K. Hook and Net'));
});

test('AC9 relevante deler står sist, tomt felt gir ingenting', () => {
  assert.ok(F.nplCitationText(npl({ passage: 'avsnittet «The crabbing side» (moonpool)' }))
    .endsWith('(https://mag.hookandnet.com/x) Relevante deler: avsnittet «The crabbing side» (moonpool)'));
  assert.ok(!F.nplCitationText(npl({ passage: '   ' })).includes('Relevante deler'));
});

test('AC13 helt tomt mothold og null gir tom linje', () => {
  assert.strictEqual(F.nplCitationText(npl({ ref: '', title: '', publisher: '', pubDate: '', retrieved: '', url: '', passage: '' })), '');
  assert.strictEqual(F.nplCitationText(null), '');
  assert.strictEqual(F.nplCitationText({ npl: true }), '');
});

// ── Delvis publiseringsdato (AC6, 8) ─────────────────────────

test('AC6 partialDateFromInput godtar åååå, åååå.mm og åååå.mm.dd', () => {
  assert.strictEqual(F.partialDateFromInput(''), '');
  assert.strictEqual(F.partialDateFromInput('  '), '');
  assert.strictEqual(F.partialDateFromInput('2022'), '2022');
  assert.strictEqual(F.partialDateFromInput('2022.09'), '2022-09');
  assert.strictEqual(F.partialDateFromInput(' 2022.09.05 '), '2022-09-05');
  assert.strictEqual(F.partialDateFromInput('2022-09'), '2022-09');
});

test('AC6 partialDateFromInput avviser ugyldige verdier', () => {
  ['22', '2022.13', '2022.00', '2026.02.31', '2022.0', '2022.09.5', 'abc', '2022.09.', '2022..09', '20220']
    .forEach((v) => assert.strictEqual(F.partialDateFromInput(v), null, v));
  assert.strictEqual(F.partialDateFromInput(null), '');
});

test('AC7 formatCiteDate følger presisjonen', () => {
  assert.strictEqual(F.formatCiteDate('2019-06-07'), '2019.06.07');
  assert.strictEqual(F.formatCiteDate('2022-09'), 'september 2022');
  assert.strictEqual(F.formatCiteDate('2022-01'), 'januar 2022');
  assert.strictEqual(F.formatCiteDate('2022-12'), 'desember 2022');
  assert.strictEqual(F.formatCiteDate('2002'), '2002');
  assert.strictEqual(F.formatCiteDate(''), '');
  assert.strictEqual(F.formatCiteDate('junk'), '');
  assert.strictEqual(F.formatCiteDate(undefined), '');
});

test('AC8 partialDateRange gir første og siste dag', () => {
  assert.deepStrictEqual(plain(F.partialDateRange('2022')), { start: '2022-01-01', end: '2022-12-31' });
  assert.deepStrictEqual(plain(F.partialDateRange('2022-02')), { start: '2022-02-01', end: '2022-02-28' });
  assert.deepStrictEqual(plain(F.partialDateRange('2024-02')), { start: '2024-02-01', end: '2024-02-29' });
  assert.deepStrictEqual(plain(F.partialDateRange('2022-09-05')), { start: '2022-09-05', end: '2022-09-05' });
  assert.strictEqual(F.partialDateRange(''), null);
  assert.strictEqual(F.partialDateRange('junk'), null);
  assert.strictEqual(F.partialDateRange(null), null);
});

test('AC8 nplDateWarning sammenligner mot første dag i perioden', () => {
  assert.strictEqual(F.nplDateWarning(npl({ pubDate: '2022-09', retrieved: '2022-09-15' })), '');
  assert.match(F.nplDateWarning(npl({ pubDate: '2022-09', retrieved: '2022-08-31' })), /Hentet er før publisert/);
  assert.strictEqual(F.nplDateWarning(npl({ pubDate: '2022', retrieved: '2022-01-01' })), '');
  assert.match(F.nplDateWarning(npl({ pubDate: '2022', retrieved: '2021-12-31' })), /Hentet er før publisert/);
  assert.match(F.nplDateWarning(npl({ pubDate: '2021-03-02', retrieved: '2020-01-15' })), /Hentet er før publisert/, 'full dato som før');
  assert.strictEqual(F.nplDateWarning(npl({ pubDate: '2021-03-02', retrieved: '2021-03-02' })), '');
});

test('AC8 P foreslås for delvis dato bare når hele perioden ligger i vinduet', () => {
  const app = { filingDate: '2020-01-10', priorityDate: '2019-06-01' };
  const p = (pub) => F.suggestDocFlags(npl({ pubDate: pub }), app).p;
  assert.strictEqual(p('2019-08'), true);
  assert.strictEqual(p('2019-06'), true, 'første dag = prioritetsdagen');
  assert.strictEqual(p('2019-12'), true);
  assert.strictEqual(p('2019'), false, 'året begynner før prioritet');
  assert.strictEqual(p('2020-01'), false, 'måneden slutter etter inngivelse');
  assert.strictEqual(p('2020'), false);
  assert.strictEqual(p('2019-08-01'), true, 'full dato som før');
  assert.strictEqual(p('2019-05-31'), false);
  assert.strictEqual(p(''), false);
});

// ── Nye felt (cap, migrering) ────────────────────────────────

test('capCiteText: tekst uten kontrolltegn, kappet; alt annet blir tom', () => {
  assert.strictEqual(F.capCiteText('  Hook and\u0000 Net  '), 'Hook and Net');
  assert.strictEqual(F.capCiteText('a\n  b'), 'a b');
  assert.strictEqual(F.capCiteText(42), '');
  assert.strictEqual(F.capCiteText(null), '');
  assert.strictEqual(F.capCiteText('x'.repeat(F.CITE_MAX_LEN + 50)).length, F.CITE_MAX_LEN);
});

test('migrateDocCiteFields gir publisher og passage der de mangler, idempotent', () => {
  const data = { docs: [{ id: 'D1', ref: 'x' }, { id: 'D2', publisher: 'P', passage: 'Q' }, null] };
  assert.strictEqual(F.migrateDocCiteFields(data), true);
  assert.strictEqual(data.docs[0].publisher, '');
  assert.strictEqual(data.docs[0].passage, '');
  assert.strictEqual(data.docs[1].publisher, 'P');
  assert.strictEqual(data.docs[1].passage, 'Q');
  assert.strictEqual(F.migrateDocCiteFields(data), false);
  assert.strictEqual(F.migrateDocCiteFields({}), false);
  assert.strictEqual(F.migrateDocCiteFields(null), false);
});
