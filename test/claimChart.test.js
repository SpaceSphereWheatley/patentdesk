'use strict';
// Kravkart (src/js/04d-claimchart.js): leser trekkartet fra en søkeeksport
// (.xlsx) og foreslår D1 + D2.
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('zlib');
const { Duplex } = require('stream');
const { loadFunctions } = require('./extractFunctions');
const { bigSheets } = require('./xlsxFixture');

class SandboxTextDecoder {
  constructor(enc) { this.d = new TextDecoder(enc); }
  decode(b) { return this.d.decode(Buffer.from(b.buffer, b.byteOffset, b.length)); }
}
function NodeDecompressionStream(format) {
  try { return new DecompressionStream(format); } catch (e) {
    if (format !== 'deflate-raw') throw e;
    return Duplex.toWeb(zlib.createInflateRaw());
  }
}

const F = loadFunctions([
  'kkChartFileInfo', 'kkPickChartFile', 'kkTabAvailable', 'sakTabsVisible',
  'xlsxColIndex', '_xlsxRichText', '_xlsxTextOf', 'xlsxSharedStrings', 'xlsxSheetRows', 'xlsxSheetPaths', '_kkErr', 'xlsxReadSheets',
  '_kkCell', '_kkHeaderRow', '_kkCol', '_kkColIndex', '_kkFormatErr', 'kkClaimIsIndependent', '_kkStatus', '_kkPlain', 'kkParseChart',
  'kkIndependentClaims', 'kkApplyTarget',
  '_kkAllInd', 'kkGain', '_kkPair', '_kkCmpPair', '_kkOrder', 'kkRankPairs', 'kkBestD2For', 'kkNoveltyDocs', 'kkPairSummary', 'kkTableDocs',
  'kkHiddenInfo', 'kkUnion', 'kkReportText', '_kkCap', 'kkMothold', 'kkDocLabel',
  'citedDocIdFor', 'docMatchKey', 'opsPubNumber', 'normalizePubNumber',
  '_kkNegated', 'kkInferred', 'kkMarkInferred', 'kkSameTitle', 'kkTableLayout',
  'docxParseXml', '_docxXmlDecode', '_docxKids', '_docxKid', '_docxAttr', '_docxRels', '_docxResolve', '_docxRelTarget',
  'docxZipEntries', 'docxInflate', '_docxDecodeText'
], {
  vars: ['KK_MAX_BYTES', 'KK_MAX_UNPACKED', 'KK_MAX_DOCS', 'KK_MAX_FEATURES', 'KK_MAX_COLS', 'KK_MAX_CELLS', 'KK_COL', 'KK_PASSAGE_MAX', 'KK_TOP', 'KK_PER_D1', 'KK_ERR', 'KK_SHEETS', 'KK_INFER_RE', 'DOCX_ERR'],
  globals: { Response, DecompressionStream: NodeDecompressionStream, TextDecoder: SandboxTextDecoder }
});
const plain = (v) => JSON.parse(JSON.stringify(v));
const deq = (a, b, m) => assert.deepStrictEqual(plain(a), plain(b), m);

// ── Filen i saksmappen ──────────────────────────────

test('eksportfilen gjenkjennes på navn og tidsstempel', () => {
  const i = F.kkChartFileInfo('IPRally_Spar_Turbine_Anchoring_System_for_95-120m_Depths_feature_cha_2026-12-04_1307_GMT.xlsx');
  assert.strictEqual(i.stamp, '2026-12-04T13:07');
  assert.strictEqual(i.label, '04.12.2026 13:07 GMT');
  assert.strictEqual(F.kkChartFileInfo('iprally_x_2026-01-02_0905.XLSX').label, '02.01.2026 09:05');
  assert.ok(F.kkChartFileInfo('Søk/IPRally_x_2026-01-02_0905_GMT.xlsx'), 'i en undermappe');
  ['IPRally_x.xlsx', 'IPRally_x_2026-01-02.xlsx', 'Kopi av IPRally_x_2026-01-02_0905.xlsx',
    'IPRally_x_2026-01-02_0905.xls', 'IPRally_x_2026-13-02_0905.xlsx', 'IPRally_x_2026-01-02_2505.xlsx', '', null, 7]
    .forEach((n) => assert.strictEqual(F.kkChartFileInfo(n), null, String(n)));
});

test('den nyeste eksporten velges; likt tidspunkt gir samme valg hver gang', () => {
  const files = ['a.pdf', 'IPRally_a_2026-12-04_1307_GMT.xlsx', 'IPRally_b_2026-12-05_0800_GMT.xlsx', 'IPRally_c_2026-11-30_2359_GMT.xlsx'];
  assert.strictEqual(F.kkPickChartFile(files).name, 'IPRally_b_2026-12-05_0800_GMT.xlsx');
  const tie = ['IPRally_b_2026-12-04_1307.xlsx', 'IPRally_a_2026-12-04_1307.xlsx'];
  assert.strictEqual(F.kkPickChartFile(tie).name, F.kkPickChartFile(tie.slice().reverse()).name);
  assert.strictEqual(F.kkPickChartFile([]), null);
  assert.strictEqual(F.kkPickChartFile(null), null);
});

test('fanen Kravkart finnes bare for søknader med en eksport i mappen', () => {
  const listing = { exists: true, files: ['IPRally_a_2026-12-04_1307_GMT.xlsx'] };
  ['ny', 'fristarkiv', 'viderebehandling', 'avsluttet'].forEach((status) =>
    assert.strictEqual(F.kkTabAvailable({ type: 'patent', status }, listing), true, status));
  assert.strictEqual(F.kkTabAvailable({ type: 'oppdrag' }, listing), false);
  assert.strictEqual(F.kkTabAvailable({ type: 'op', status: 'op_formalia' }, listing), false);
  assert.strictEqual(F.kkTabAvailable({ type: 'patent' }, { exists: true, files: ['a.pdf'] }), false);
  assert.strictEqual(F.kkTabAvailable({ type: 'patent' }, { exists: false, files: [] }), false);
  assert.strictEqual(F.kkTabAvailable({ type: 'patent' }, null), false);
});

test('fanene: Dokumenter krever serveren, Kravkart en eksport', () => {
  deq(plain(F.sakTabsVisible(false, false)), ['overview']);
  deq(plain(F.sakTabsVisible(true, false)), ['overview', 'docs']);
  deq(plain(F.sakTabsVisible(false, true)), ['overview', 'kk']);
  deq(plain(F.sakTabsVisible(true, true)), ['overview', 'kk', 'docs']);
});

// ── Regnearket ──────────────────────────────────────

test('kolonnebokstaver blir tall', () => {
  assert.strictEqual(F.xlsxColIndex('A1'), 0);
  assert.strictEqual(F.xlsxColIndex('R116'), 17);
  assert.strictEqual(F.xlsxColIndex('AB2'), 27);
  assert.strictEqual(F.xlsxColIndex(''), -1);
  assert.strictEqual(F.xlsxColIndex('1A'), -1);
});

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
test('celler: innebygd tekst, delte tekster, rik tekst, formeltekst og tall', () => {
  const shared = F.xlsxSharedStrings('<sst ' + NS + '><si><t>Delt</t></si><si><r><t>Ri</t></r><r><rPr/><t>k</t></r><rPh><t>X</t></rPh></si></sst>');
  deq(plain(shared), ['Delt', 'Rik']);
  const rows = F.xlsxSheetRows('<worksheet ' + NS + '><sheetData>' +
    '<row r="1"><c r="A1" t="inlineStr"><is><t>a &amp; b</t></is></c><c r="C1" t="s"><v>1</v></c></row>' +
    '<row r="3"><c r="B3" t="str"><v>f</v></c><c r="D3"><v>2.5</v></c><c r="E3" t="s"><v>9</v></c></row>' +
    '<row><c><v>x</v></c><c t="inlineStr"><is><r><t>y</t></r><r><t>z</t></r></is></c></row>' +
    '</sheetData></worksheet>', shared);
  deq(plain(rows), [['a & b', '', 'Rik'], [], ['', 'f', '', '2.5', ''], ['x', 'yz']]);
  deq(plain(F.xlsxSheetRows('', [])), []);
});

const { zip, xlsx, CLAIMS, analysis, DOCS } = require('./xlsxFixture');

test('regnearket leses via arknavn og relasjoner, med innebygde og delte tekster', async () => {
  for (const shared of [false, true]) {
    const sheets = await F.xlsxReadSheets(xlsx({ Project: [['x']], 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': analysis(DOCS) }, { shared }),
      ['Claims and Features', 'Feature Chart - Full Analysis', 'Feature Chart - Summary']);
    deq(Object.keys(sheets).sort(), ['Claims and Features', 'Feature Chart - Full Analysis']);
    assert.strictEqual(sheets['Claims and Features'][4][2], 'F2.1');
    assert.ok(!('Project' in sheets), 'ark som ikke trengs, leses ikke');
  }
});

test('ødelagte filer gir regnearkmeldinger, ikke .docx-meldinger', async () => {
  await assert.rejects(F.xlsxReadSheets(new Uint8Array(0), []), { message: F.KK_ERR.empty });
  await assert.rejects(F.xlsxReadSheets(new Uint8Array([1, 2, 3, 4, 5]), []), { message: F.KK_ERR.invalid });
  const ole = new Uint8Array(64); ole.set([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);
  await assert.rejects(F.xlsxReadSheets(ole, []), { message: F.KK_ERR.locked });
  await assert.rejects(F.xlsxReadSheets(xlsx({ 'Claims and Features': CLAIMS }, { encrypted: true }), ['Claims and Features']), { message: F.KK_ERR.locked });
  await assert.rejects(F.xlsxReadSheets(zip({ 'a.txt': 'x' }), []), { message: F.KK_ERR.invalid });
  Object.values(F.KK_ERR).forEach((m) => assert.ok(!/docx/i.test(m), m));
});

test('for store filer gir en melding: filstørrelse, utpakket størrelse og glisne ark', async () => {
  const big = new Uint8Array(F.KK_MAX_BYTES + 1);
  await assert.rejects(F.xlsxReadSheets(big, []), { message: F.KK_ERR.tooBig });
  // Et ark som pakkes ut til mer enn grensen
  const huge = '<worksheet ' + NS + '><sheetData>' + '<row><c><v>1</v></c></row>'.repeat(Math.ceil((F.KK_MAX_UNPACKED + 1) / 26)) + '</sheetData></worksheet>';
  await assert.rejects(F.xlsxReadSheets(xlsx({ 'Claims and Features': CLAIMS }, { raw: { 'Claims and Features': huge } }), ['Claims and Features']), { message: F.KK_ERR.tooBig });
  // Mange rader med én celle helt til høyre: lite XML, men milliarder av tomme celler
  const colName = (n) => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const last = colName(F.KK_MAX_COLS - 1);
  assert.strictEqual(F.xlsxColIndex(last), F.KK_MAX_COLS - 1);
  let rows = '', narrow = '';
  const n = Math.ceil(F.KK_MAX_CELLS / F.KK_MAX_COLS) + 1;
  for (let r = 1; r <= n; r++) {
    rows += '<row r="' + r + '"><c r="' + last + r + '"><v>1</v></c></row>';
    narrow += '<row r="' + r + '"><c r="A' + r + '"><v>1</v></c></row>';
  }
  // «Avvises raskt» måles mot samme antall rader med cellen i kolonne A, rett
  // før, så en travel maskin rammer begge likt (ingen fast tidsgrense). Å fylle
  // ut de tomme cellene ville kostet ~KK_MAX_COLS ganger så mye.
  const timed = (fn) => { const t = Date.now(); fn(); return Date.now() - t; };
  const base = Math.max(30, Math.min(timed(() => F.xlsxSheetRows('<worksheet ' + NS + '><sheetData>' + narrow + '</sheetData></worksheet>', [])),
    timed(() => F.xlsxSheetRows('<worksheet ' + NS + '><sheetData>' + narrow + '</sheetData></worksheet>', []))));
  const ms = timed(() => assert.throws(() => F.xlsxSheetRows('<worksheet ' + NS + '><sheetData>' + rows + '</sheetData></worksheet>', []), { message: F.KK_ERR.tooBig }));
  assert.ok(ms < 10 * base, 'avvises raskt: ' + ms + ' ms, mot ' + base + ' ms for smale rader');
  // Kolonner langt til høyre for det et trekkart bruker, hoppes over
  const one = F.xlsxSheetRows('<worksheet ' + NS + '><sheetData><row r="1"><c r="A1"><v>a</v></c><c r="XFD1"><v>z</v></c></row></sheetData></worksheet>', []);
  deq(one, [['a']]);
  assert.ok(F.KK_MAX_COLS > F.KK_MAX_FEATURES + 10);
});

// ── Trekkartet ──────────────────────────────────────

const chartOf = (docs, extra) => F.kkParseChart(Object.assign({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': analysis(docs || DOCS) }, extra || {}));
const byPn = (chart) => Object.fromEntries(chart.docs.map((d) => [d.pn, d]));

test('krav, trekk og selvstendige krav leses fra arket med krav og trekk', () => {
  const c = chartOf();
  deq(plain(c.claims.map((k) => [k.label, k.indep, k.ids])),
    [['K1', true, ['F1.1', 'F1.2', 'F1.3']], ['K2', false, ['F2.1']], ['K3', false, ['F3.1']]]);
  deq(plain(c.ind), [0, 1, 2]);
  assert.strictEqual(c.features[3].text, 'Chain sections');
  assert.strictEqual(c.claims[0].text, 'An anchoring system comprising a, b and c.');
  assert.ok(F.kkClaimIsIndependent('Fremgangsmåte for å …'));
  assert.ok(!F.kkClaimIsIndependent('Anordning ifølge krav 1, der …'));
});

test('status og begrunnelse per celle; [Present]/[Absent] fjernes fra teksten', () => {
  const c = chartOf();
  const b = byPn(c).B2;
  deq(plain(b.has), [true, true, true, false, false]);
  assert.strictEqual(b.why[0], 'has 0');
  assert.strictEqual(b.why[3], 'lacks 3');
  assert.strictEqual(b.c1, 3);
  assert.strictEqual(b.rank, 2);
  assert.strictEqual(b.title, 'Offshore wind turbine');
  assert.strictEqual(c.unknown, 0);
});

test('kolonnene finnes på overskrift, ikke plass', () => {
  const swapped = analysis(DOCS).map((r) => [r[1], r[0], r[2], r[7], r[4], r[5], r[6], r[3], r[8]]);
  const c = F.kkParseChart({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': swapped });
  deq(plain(byPn(c).B2.has), [true, true, true, false, false]);
});

test('ukjent status regnes som «ikke funnet» og telles; sammendraget brukes som reserve', () => {
  const full = analysis(DOCS);
  full[2][3] = 'Something else';   // A1 F1.1: ukjent, ikke i sammendraget
  full[3][3] = 'no marker';        // B2 F1.1: ukjent her, Present i sammendraget
  const summary = [['', '', '', 'C1'], ['#', 'Publication Number', 'Title', 'F1.1'], ['2.0', 'B2', 't', 'Present']];
  const c = F.kkParseChart({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': full, 'Feature Chart - Summary': summary });
  assert.strictEqual(byPn(c).A1.has[0], false);
  assert.strictEqual(byPn(c).B2.has[0], true);
  assert.strictEqual(c.unknown, 1);
});

test('bare sammendraget (uten begrunnelser) holder også', () => {
  const summary = analysis(DOCS).map((r) => r.map((v) => v.replace(/^\[(Present|Absent)\].*$/, '$1')));
  const c = F.kkParseChart({ 'Claims and Features': CLAIMS, 'Feature Chart - Summary': summary });
  deq(plain(byPn(c).B2.has), [true, true, true, false, false]);
  assert.strictEqual(byPn(c).B2.why[0], '');
});

test('samme publikasjonsnummer to ganger telles én gang; tomme rader hoppes over', () => {
  const c = chartOf(DOCS.concat([['B2', 'dup', '00000']]));
  assert.strictEqual(c.docs.length, 6);
  assert.strictEqual(byPn(c).B2.title, 'Offshore wind turbine');
  assert.strictEqual(chartOf([]).docs.length, 0);
});

test('mangler arket med krav eller analysen, er det ikke et trekkart, og meldingen sier hva som mangler', () => {
  const starts = (e) => e.message.startsWith(F.KK_ERR.format);
  assert.throws(() => F.kkParseChart({ 'Feature Chart - Full Analysis': analysis(DOCS) }), (e) => starts(e) && /«Claims and Features»/.test(e.message));
  assert.throws(() => F.kkParseChart({ 'Claims and Features': CLAIMS }), (e) => starts(e) && /«Feature Chart - Full Analysis»/.test(e.message));
  assert.throws(() => F.kkParseChart({ 'Claims and Features': [['x']], 'Feature Chart - Full Analysis': analysis(DOCS) }), (e) => starts(e) && /kolonnen «Feature #»/.test(e.message));
  assert.throws(() => F.kkParseChart({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': [['a'], ['b']] }), (e) => starts(e) && /kolonnen «Publication Number»/.test(e.message));
  assert.throws(() => F.kkParseChart(null), (e) => starts(e));
});

// ── Rangering ───────────────────────────────────────
const pairs = (list) => list.map((p) => p.d1.pn + '+' + p.d2.pn);

test('beste par: bare der D2 tilfører noe, høyst to per D1, nyhetshinder først', () => {
  const c = chartOf();
  // B2 har hele krav 1: D2 vurderes på de øvrige trekkene (F6 gir to, A1 og D4 ett).
  // A1+C3: like mange krav 1-trekk (2) → D1 er den som står først i eksporten.
  // A1+E5, C3+D4 m.fl. tilfører ingenting og er borte.
  deq(pairs(F.kkRankPairs(c)), ['B2+F6', 'B2+A1', 'A1+C3', 'C3+E5']);
});

test('høyst ti forslag', () => {
  const many = [];
  for (let i = 0; i < 30; i++) many.push(['P' + i, 't', i % 2 ? '11000' : '00111']);
  const list = F.kkRankPairs(chartOf(many));
  assert.strictEqual(list.length, 10);
  const per = {};
  list.forEach((p) => { per[p.d1.pn] = (per[p.d1.pn] || 0) + 1; });
  assert.ok(Object.values(per).every((n) => n <= 2));
  assert.ok(list.every((p) => p.d1 !== p.d2));
});

test('beste D2 for en D1 du velger selv', () => {
  const c = chartOf(), d = byPn(c);
  deq(pairs(F.kkBestD2For(c, d.C3)), ['C3+A1', 'C3+B2', 'C3+E5']);
  deq(pairs(F.kkBestD2For(c, d.B2)), ['B2+F6', 'B2+A1', 'B2+D4']);
  deq(pairs(F.kkBestD2For(c, d.D4)).slice(0, 1), ['D4+B2']);
  assert.ok(F.kkBestD2For(c, d.C3).every((p) => p.d2 !== d.C3));
});

test('mulig nyhetshinder: dokumenter med alle trekk i krav 1', () => {
  deq(F.kkNoveltyDocs(chartOf()).map((d) => d.pn), ['B2']);
  deq(F.kkNoveltyDocs(chartOf([['X', 't', '01100']])).map((d) => d.pn), []);
});

test('oppsummeringen: krav 1-trekk D1 mangler, og øvrige krav dekket av D1+D2', () => {
  const c = chartOf(), d = byPn(c);
  deq(plain(F.kkPairSummary(c, d.C3, d.A1)),
    { missing: [{ id: 'F1.3', text: 'Suction anchor', inD2: true }], covered: ['K2'], coveredLabel: 'Avhengige krav' });
  deq(plain(F.kkPairSummary(c, d.C3, d.D4)).missing, [{ id: 'F1.3', text: 'Suction anchor', inD2: false }]);
  deq(plain(F.kkPairSummary(c, d.B2, d.F6)), { missing: [], covered: ['K2', 'K3'], coveredLabel: 'Avhengige krav' });
});

test('tabellen: D1 og D2 øverst, så flest krav 1-trekk; dokumenter uten treff kan skjules', () => {
  const c = chartOf(), d = byPn(c);
  deq(F.kkTableDocs(c, d.D4, d.F6, true).map((x) => x.pn), ['D4', 'F6', 'B2', 'A1', 'C3', 'E5']);
  deq(F.kkTableDocs(c, d.B2, d.A1, false).map((x) => x.pn), ['B2', 'A1', 'C3', 'E5', 'D4', 'F6']);
});

test('rangeringen tåler 500 dokumenter', () => {
  const many = [];
  for (let i = 0; i < 500; i++) many.push(['P' + i, 't', (i * 7919 % 32).toString(2).padStart(5, '0')]);
  const c = chartOf(many);
  const t0 = Date.now();
  F.kkRankPairs(c);
  assert.ok(Date.now() - t0 < 3000, 'tok ' + (Date.now() - t0) + ' ms');
});

// ── Hint ────────────────────────────────────────────

test('«utledet»: maskinen slutter seg til trekket, men ikke når det nektes', () => {
  assert.ok(F.kkInferred("these lines as 'freely suspended wires,' which inherently form a catenary"));
  assert.ok(F.kkInferred('This corresponds to the claimed anchor.'));
  assert.ok(F.kkInferred('It is implicitly disclosed.'));
  assert.ok(!F.kkInferred('The document does not inherently disclose this.'));
  assert.ok(!F.kkInferred('not implicitly'));
  assert.ok(!F.kkInferred('The document discloses a suction anchor.'));
  assert.ok(!F.kkInferred(''));
  assert.ok(F.kkInferred('a') === false && F.kkInferred('inherently') === true, 'samme svar hver gang (lastIndex nullstilles)');
});

test('uthevingen legges på escapet tekst og lager bare <mark>', () => {
  assert.strictEqual(F.kkMarkInferred('a &amp; inherently &lt;b&gt;'), 'a &amp; <mark>inherently</mark> &lt;b&gt;');
  assert.strictEqual(F.kkMarkInferred(''), '');
});

test("også «cannot», «isn't» og «not explicitly or inherently» nekter", () => {
  ['It cannot inherently form a catenary.', "It isn't inherently disclosed.", 'Not explicitly or inherently disclosed.', 'does not necessarily imply this']
    .forEach((t) => { assert.ok(!F.kkInferred(t), t); assert.ok(!/<mark>/.test(F.kkMarkInferred(t)), t); });
  assert.ok(F.kkInferred('Nothing is said, but it inherently forms a catenary.'), 'et «not» langt unna teller ikke');
});

test('et nektet ord («not inherently») utheves ikke', () => {
  assert.strictEqual(F.kkMarkInferred('does not inherently disclose'), 'does not inherently disclose');
  assert.strictEqual(F.kkMarkInferred('not implicitly, but inherently'), 'not implicitly, but <mark>inherently</mark>');
});

// ── Tabellbredden ───────────────────────────────────

test('tabellbredden: Publikasjon har alltid fast plass, trekk-kolonnene får plass til overskriften', () => {
  const feats = (n, id) => Array.from({ length: n }, (_, i) => ({ id: id ? id(i) : 'F1.' + (i + 1) }));
  const few = F.kkTableLayout(feats(5));
  const many = F.kkTableLayout(feats(40, (i) => 'F' + (i + 1) + '.' + (i + 10)));
  assert.ok(few.pub >= 280 && few.pub === many.pub, 'samme faste bredde uansett antall trekk');
  assert.strictEqual(few.width, F.KK_COL.sc + few.pub + F.KK_COL.cit + F.KK_COL.set + 5 * few.fw, 'tabellen er nøyaktig summen av kolonnene');
  assert.strictEqual(many.width, F.KK_COL.sc + many.pub + F.KK_COL.cit + F.KK_COL.set + 40 * many.fw);
  assert.ok(few.fw >= 32);
  assert.ok(many.fw > few.fw, 'lengre trekk-id («F40.49») gir bredere kolonner');
  assert.ok(many.fw >= 6 * 6 + 8, 'plass til seks tegn («F40.49»)');
  const empty = F.kkTableLayout([]);
  assert.strictEqual(empty.width, F.KK_COL.sc + empty.pub + F.KK_COL.cit + F.KK_COL.set);
  assert.strictEqual(F.KK_COL.rank, undefined, 'kolonnen «Rang» er borte');
});

test('samme tittel er bare et hint, og tomme titler grupperes ikke', () => {
  const c = chartOf([['A', 'Rov installed  suction piles', '10000'], ['B', 'ROV installed suction piles', '01000'], ['C', '', '0'], ['D', '', '0'], ['E', 'Other', '0']]);
  const s = F.kkSameTitle(c);
  deq(plain(s), { A: ['B'], B: ['A'] });
});


// ═══ v4.87.0 ═══════════════════════════════════════════════════════════

// Kravet som rangeringen gjelder: kravet med nummer 1, ellers det første i arket.
const claimsFrom = (names) => {
  const rows = [['Claim #', 'Claim Text', 'Feature #', 'Feature Description']];
  names.forEach((n, i) => rows.push([n, i ? 'The system according to claim 1, wherein x.' : 'A system comprising a.', 'F' + (i + 1) + '.1', 'Wording ' + (i + 1)]));
  return rows;
};
const sheetsOf = (claimRows, docRows) => ({ 'Claims and Features': claimRows, 'Feature Chart - Full Analysis': docRows });

test('målkravet er kravet med nummer 1, også når arket starter et annet sted', () => {
  const rows = (ids) => [['#', 'Publication Number', 'Title'].concat(ids), ['1.0', 'X1', 't'].concat(ids.map(() => '[Present] a'))];
  const a = F.kkParseChart(sheetsOf(claimsFrom(['Claim 3', 'Claim 1', 'Claim 2']), rows(['F1.1', 'F2.1', 'F3.1'])));
  assert.strictEqual(a.target, 1, 'K1 står som nummer to i arket');
  assert.strictEqual(a.claims[a.target].label, 'K1');
  deq(plain(a.ind), [1]);
  const b = F.kkParseChart(sheetsOf(claimsFrom(['Claim 2', 'Claim 4']), rows(['F1.1', 'F2.1'])));
  assert.strictEqual(b.target, 0, 'uten krav 1 brukes det første kravet');
  assert.strictEqual(b.claims[0].label, 'K2');
  assert.strictEqual(chartOf().target, 0);
});

// To selvstendige krav: K1 (F1.1, F1.2), K2 uselvstendig, K3 selvstendig (F3.1, F3.2).
const TWO = [
  ['Claim #', 'Claim Text', 'Feature #', 'Feature Description'],
  ['Claim 1', 'An apparatus comprising a and b.', 'F1.1', 'a'], ['', '', 'F1.2', 'b'],
  ['Claim 2', 'The apparatus of claim 1, wherein c.', 'F2.1', 'c'],
  ['Claim 3', 'A method of using an apparatus, comprising d and e.', 'F3.1', 'd'], ['', '', 'F3.2', 'e']
];
const twoDocs = [['#', 'Publication Number', 'Title', 'F1.1', 'F1.2', 'F2.1', 'F3.1', 'F3.2'],
  ['1.0', 'P1', 'one', '[Present] x', '[Present] x', '[Absent] x', '[Absent] x', '[Absent] x'],
  ['2.0', 'P2', 'two', '[Absent] x', '[Absent] x', '[Absent] x', '[Present] x', '[Present] x'],
  ['3.0', 'P3', 'three', '[Present] x', '[Absent] x', '[Present] x', '[Present] x', '[Absent] x']];
const twoChart = () => F.kkParseChart(sheetsOf(TWO, twoDocs));

test('selvstendige krav listes, og rangeringen kan byttes til et annet selvstendig krav', () => {
  const c = twoChart();
  deq(plain(F.kkIndependentClaims(c)), [0, 2]);
  deq(plain(F.kkIndependentClaims(chartOf())), [0]);
  assert.strictEqual(F.kkNoveltyDocs(c).map((d) => d.pn).join(), 'P1');
  deq(pairs(F.kkRankPairs(c)).slice(0, 1), ['P1+P2']);
  F.kkApplyTarget(c, 2);
  assert.strictEqual(c.target, 2);
  deq(plain(c.ind), [3, 4]);
  assert.strictEqual(byPn(c).P2.c1, 2);
  assert.strictEqual(byPn(c).P1.c1, 0);
  assert.strictEqual(F.kkNoveltyDocs(c).map((d) => d.pn).join(), 'P2', 'nyhetshinder følger målkravet');
  assert.strictEqual(F.kkGain(c, byPn(c).P2, byPn(c).P1), 2, 'P2 har alt i K3, så D2 vurderes på de øvrige trekkene (F1.1, F1.2)');
  assert.strictEqual(F.kkGain(c, byPn(c).P1, byPn(c).P2), 2);
  const sum = F.kkPairSummary(c, byPn(c).P1, byPn(c).P2);
  deq(plain(sum.missing.map((m) => m.id)), ['F3.1', 'F3.2']);
  F.kkApplyTarget(c, 99);
  assert.strictEqual(c.target, 2, 'ugyldig plass endrer ingenting');
  F.kkApplyTarget(c, 0);
  assert.strictEqual(byPn(c).P1.c1, 2);
});

test('overskriftene matches uten hensyn til mellomrom og store/små bokstaver; manglende kolonne blir «ukjent»', () => {
  assert.strictEqual(F._kkColIndex(['a', ' F1.1 ', 'f1.2'], 'F1.1'), 1);
  assert.strictEqual(F._kkColIndex(['a', ' F1.1 ', 'f1.2'], 'F1.2'), 2);
  assert.strictEqual(F._kkColIndex(['a'], 'F1.1'), -1);
  const docs = analysis(DOCS);
  docs[1][3] = 'F1.1 ';   // avsluttende mellomrom
  docs[1][4] = 'f1.2';    // små bokstaver
  docs[1][5] = 'Annet';   // F1.3 finnes ikke som kolonne
  const c = F.kkParseChart(sheetsOf(CLAIMS, docs));
  deq(plain(byPn(c).B2.has.slice(0, 2)), [true, true], 'til stede-trekk blir ikke «ikke funnet»');
  deq(plain(c.missingCols), ['F1.3']);
  assert.strictEqual(byPn(c).B2.unk[2], true);
  assert.strictEqual(byPn(c).B2.has[2], false);
  assert.strictEqual(c.unknown, DOCS.length, 'én ukjent celle per dokument');
  deq(plain(chartOf().missingCols), []);
});

test('utledet: flagget settes ved lesing, og cellen teller fortsatt som til stede', () => {
  const docs = analysis(DOCS);
  docs[2][3] = '[Present] The lines inherently form a catenary.';   // A1 F1.1
  docs[2][4] = '[Present] Shown in fig. 2.';                         // A1 F1.2
  docs[2][5] = '[Absent] This is not inherently disclosed.';          // A1 F1.3: ikke til stede, ikke utledet
  const c = F.kkParseChart(sheetsOf(CLAIMS, docs));
  const a = byPn(c).A1;
  deq(plain(a.inf.slice(0, 3)), [true, false, false]);
  assert.strictEqual(a.has[0], true);
  assert.strictEqual(a.inf[2], false);
  assert.strictEqual(a.c1, 2, 'rangeringen er uendret: utledet teller som til stede');
  assert.strictEqual(a.c1inf, 1, 'antall utledede blant krav 1-trekkene');
  assert.strictEqual(byPn(c).B2.c1inf, 0);
});

test('celler uten kjent status flagges per celle og telles i målkravet', () => {
  const docs = analysis(DOCS);
  docs[2][3] = 'weird';    // A1 F1.1 (krav 1)
  docs[3][6] = 'weird';    // B2 F2.1 (ikke krav 1)
  const c = F.kkParseChart(sheetsOf(CLAIMS, docs));
  assert.strictEqual(byPn(c).A1.unk[0], true);
  assert.strictEqual(byPn(c).A1.unkInd, 1);
  assert.strictEqual(byPn(c).B2.unk[3], true);
  assert.strictEqual(byPn(c).B2.unkInd, 0);
  assert.strictEqual(byPn(c).C3.unkInd, 0);
});

test('skjulte dokumenter: et dokument med ukjente celler i målkravet skjules aldri', () => {
  const docs = analysis([['H1', 'hit', '10000'], ['N1', 'none', '00000'], ['N2', 'none but unknown', '00000'], ['O1', 'other claim only', '00011']]);
  docs[4][3] = '???';   // N2 F1.1 ukjent
  const c = F.kkParseChart(sheetsOf(CLAIMS, docs));
  const d = byPn(c);
  deq(F.kkTableDocs(c, null, null, true).map((x) => x.pn), ['H1', 'N2']);
  deq(F.kkTableDocs(c, null, null, false).map((x) => x.pn), ['H1', 'N1', 'N2', 'O1']);
  deq(plain(F.kkHiddenInfo(c, null, null)), { hidden: 2, otherClaims: 1 });
  deq(plain(F.kkHiddenInfo(c, d.N1, null)), { hidden: 1, otherClaims: 1 }, 'D1 og D2 vises alltid, så de er ikke skjult');
  deq(plain(F.kkHiddenInfo(chartOf([]), null, null)), { hidden: 0, otherClaims: 0 });
});

test('D1 + D2 sammen: en rad som forener de to, og utledet bare når ingen av dem har trekket direkte', () => {
  const docs = analysis([['A', 'a', '10000'], ['B', 'b', '01000']]);
  docs[2][3] = '[Present] it inherently has this';   // A F1.1 utledet
  docs[3][3] = '[Present] explicit';                 // B F1.1 direkte
  docs[3][5] = '[Present] it implicitly has this';   // B F1.3 utledet
  const c = F.kkParseChart(sheetsOf(CLAIMS, docs));
  const u = F.kkUnion(c, byPn(c).A, byPn(c).B);
  assert.strictEqual(u.has[0], true);
  assert.strictEqual(u.inf[0], false, 'B har F1.1 direkte');
  assert.strictEqual(u.has[2], true);
  assert.strictEqual(u.inf[2], true, 'bare B har F1.3, og det er utledet');
  assert.strictEqual(u.has[3], false);
  assert.strictEqual(u.c1, 3);
  const one = F.kkUnion(c, byPn(c).A, null);
  assert.strictEqual(one.c1, byPn(c).A.c1);
});

test('oppsummeringen virker uten D2, og trekkene har ordlyd', () => {
  const c = chartOf(), d = byPn(c);
  const s = F.kkPairSummary(c, d.C3, null);
  deq(plain(s.missing), [{ id: 'F1.3', text: 'Suction anchor', inD2: false }]);
  deq(plain(s.covered), []);
});

// ── Kopier som tekst ────────────────────────────────

test('kopitekst: maskinutkast, bare fakta, tomme linjer for effekt og problem', () => {
  const docs = analysis([['EP1A1', 'First & <b>title</b>', '11000'], ['EP2B1', 'Second', '00111']]);
  docs[2][4] = '[Present] The lines inherently form a catenary.';
  docs[3][3] = '[Absent] Not mentioned.';
  docs[3][5] = 'no marker';
  const c = F.kkParseChart(sheetsOf(CLAIMS, docs));
  const t = F.kkReportText(c, byPn(c).EP1A1, byPn(c).EP2B1);
  assert.ok(t.startsWith('Maskinutkast – ikke en vurdering.'), t);
  assert.match(t, /Valg 1: EP1A1, First & <b>title<\/b>/, 'ren tekst, ikke escapet');
  assert.match(t, /Valg 2: EP2B1, Second/);
  assert.match(t, /Trekk i krav 1:/);
  assert.match(t, /F1\.1 Spar-buoy turbine:\n\s+Valg 1: finnes – has 0\n\s+Valg 2: ikke funnet – Not mentioned\./);
  assert.match(t, /F1\.2 Three catenary lines:\n\s+Valg 1: finnes \(utledet\) – The lines inherently form a catenary\./);
  assert.match(t, /F1\.3 Suction anchor:[\s\S]*Valg 2: ukjent status/);
  assert.match(t, /Trekk Valg 1 ikke har: .*F1\.3 Suction anchor/);
  assert.match(t, /\nTeknisk effekt:\n/);
  assert.match(t, /\nObjektivt teknisk problem:\n?/);
  ['nærmeste teknikk', 'mangler nyhet', 'nyhet mangler', 'åpenbart', 'iprally'].forEach((w) => assert.ok(!t.toLowerCase().includes(w), 'skal ikke inneholde «' + w + '»'));
});

test('kopitekst uten D2, med D1 som har alle trekk, og kuttede passasjer', () => {
  const docs = analysis([['EP1A1', 'First', '11100']]);
  docs[2][3] = '[Present] ' + 'x'.repeat(500);
  const c = F.kkParseChart(sheetsOf(CLAIMS, docs));
  const t = F.kkReportText(c, byPn(c).EP1A1, null);
  assert.ok(!/Valg 2:/.test(t));
  assert.match(t, /Trekk Valg 1 ikke har: ingen/);
  const line = t.split('\n').find((l) => /Valg 1: finnes – x/.test(l));
  assert.ok(line.length < 400 && line.endsWith('…'), 'passasjen er kuttet på 300 tegn: ' + line.length);
  assert.strictEqual(F._kkCap('a  b\n c', 300), 'a b c', 'linjeskift og doble mellomrom blir ett mellomrom');
  assert.strictEqual(F._kkCap('x'.repeat(301), 300), 'x'.repeat(300) + '…');
  assert.strictEqual(F._kkCap('', 300), '');
});

test('kopitekst bruker navnet på målkravet', () => {
  const c = twoChart();
  F.kkApplyTarget(c, 2);
  const t = F.kkReportText(c, byPn(c).P1, byPn(c).P2);
  assert.match(t, /Trekk i krav 3:/);
  assert.match(t, /F3\.1 d:/);
  assert.ok(!/F1\.1/.test(t));
});

// ── Stort kart ──────────────────────────────────────

test('et kart med 150 dokumenter og 30 trekk (kolonner forbi Z) leses og rangeres raskt', () => {
  const sheets = bigSheets(150, 30);
  const t0 = Date.now();
  const c = F.kkParseChart(sheets);
  assert.strictEqual(c.docs.length, 150);
  assert.strictEqual(c.features.length, 30);
  assert.strictEqual(c.unknown, 0);
  assert.strictEqual(F.kkRankPairs(c).length, 10);
  assert.ok(Date.now() - t0 < 3000, 'tok ' + (Date.now() - t0) + ' ms');
});

test('xlsx-fixturen skriver kolonnebokstaver forbi Z, og leseren finner dem igjen', async () => {
  const { xlsx, col } = require('./xlsxFixture');
  assert.deepStrictEqual([0, 25, 26, 27, 51, 52, 701, 702].map(col), ['A', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
  const bytes = xlsx(bigSheets(3, 30));
  const sheets = await F.xlsxReadSheets(bytes, [F.KK_SHEETS.claims, F.KK_SHEETS.full]);
  const c = F.kkParseChart(sheets);
  assert.strictEqual(c.features.length, 30);
  assert.strictEqual(c.docs[2].has.length, 30);
  assert.strictEqual(c.unknown, 0);
});

// ── Mothold i kravkartet ────────────────────────────

test('motholdet finnes på nummeret, uansett kind-kode; et som er i bruk går foran et utgått', () => {
  const docs = [{ id: 'D1', ref: 'EP 1 000 022 A1', withdrawn: true }, { id: 'D2', ref: 'EP1000022B1' },
    { id: 'D3', ref: 'WO2020/123456', withdrawn: true }];
  deq(F.kkMothold(docs, 'EP1000022A1'), { id: 'D2', withdrawn: false });
  deq(F.kkMothold(docs, 'WO2020123456A3'), { id: 'D3', withdrawn: true });
  assert.strictEqual(F.kkMothold(docs, 'US9999999B2'), null);
  assert.strictEqual(F.kkMothold([], 'EP1000022A1'), null);
  assert.strictEqual(F.kkMothold(undefined, 'ikke et nummer'), null);
});

test('navnet på et valgt dokument: motholdsnummeret, ellers «Valg 1»/«Valg 2»', () => {
  const docs = [{ id: 'D3', ref: 'EP1000022A1' }, { id: 'D4', ref: 'EP1000023A1', withdrawn: true }];
  assert.strictEqual(F.kkDocLabel(docs, 'EP1000022A1', 1), 'D3');
  assert.strictEqual(F.kkDocLabel(docs, 'EP1000023A1', 2), 'D4 (ikke lenger relevant)');
  assert.strictEqual(F.kkDocLabel(docs, 'EP1000024A1', 2), 'Valg 2');
});

test('kopiteksten bruker motholdsnummeret', () => {
  const c = F.kkParseChart(sheetsOf(CLAIMS, analysis([['EP1000021A1', 'First', '11000'], ['EP1000022A1', 'Second', '00111']])));
  const d = byPn(c);
  const t = F.kkReportText(c, d.EP1000021A1, d.EP1000022A1, [{ id: 'D2', ref: 'EP1000021A1' }]);
  assert.match(t, /\nD2: EP1000021A1, First\nValg 2: EP1000022A1, Second\n/);
  assert.match(t, /Trekk D2 ikke har:/);
});

test('et mothold skjules aldri, selv uten treff i kravet', () => {
  const c = F.kkParseChart(sheetsOf(CLAIMS, analysis([['EP1000021A1', 'Hit', '11100'], ['EP1000022A1', 'No hit', '00011'], ['EP1000023A1', 'No hit', '00000']])));
  const docs = [{ id: 'D1', ref: 'EP1000022A1' }];
  deq(F.kkTableDocs(c, null, null, true, docs).map((d) => d.pn), ['EP1000021A1', 'EP1000022A1']);
  deq(F.kkHiddenInfo(c, null, null, docs), { hidden: 1, otherClaims: 0 });
});

test('to publikasjoner av samme mothold får ulike navn i kopiteksten', () => {
  const c = F.kkParseChart(sheetsOf(CLAIMS, analysis([['EP1000022A1', 'Part a', '11000'], ['EP1000022B1', 'Part b', '00111']])));
  const d = byPn(c);
  const t = F.kkReportText(c, d.EP1000022A1, d.EP1000022B1, [{ id: 'D2', ref: 'EP1000022A1' }]);
  assert.match(t, /\nD2 \(Valg 1\): EP1000022A1, Part a\nD2 \(Valg 2\): EP1000022B1, Part b\n/);
  assert.match(t, /Trekk D2 \(Valg 1\) ikke har:/);
});
