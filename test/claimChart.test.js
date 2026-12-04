'use strict';
// Kravkart (src/js/04d-claimchart.js): leser trekkartet fra en søkeeksport
// (.xlsx) og foreslår D1 + D2.
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('zlib');
const { Duplex } = require('stream');
const { loadFunctions } = require('./extractFunctions');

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
  '_kkCell', '_kkHeaderRow', '_kkCol', 'kkClaimIsIndependent', '_kkStatus', '_kkPlain', 'kkParseChart',
  '_kkAllInd', 'kkGain', '_kkPair', '_kkCmpPair', '_kkOrder', 'kkRankPairs', 'kkBestD2For', 'kkNoveltyDocs', 'kkPairSummary', 'kkTableDocs',
  '_kkNegated', 'kkInferred', 'kkMarkInferred', 'kkSameTitle', 'kkTableLayout',
  'docxParseXml', '_docxXmlDecode', '_docxKids', '_docxKid', '_docxAttr', '_docxRels', '_docxResolve', '_docxRelTarget',
  'docxZipEntries', 'docxInflate', '_docxDecodeText'
], {
  vars: ['KK_MAX_BYTES', 'KK_MAX_UNPACKED', 'KK_MAX_DOCS', 'KK_MAX_FEATURES', 'KK_MAX_COLS', 'KK_MAX_CELLS', 'KK_COL', 'KK_TOP', 'KK_PER_D1', 'KK_ERR', 'KK_SHEETS', 'KK_INFER_RE', 'DOCX_ERR'],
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
  deq(plain(F.sakTabsVisible(true, true)), ['overview', 'docs', 'kk']);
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
  let rows = '';
  const n = Math.ceil(F.KK_MAX_CELLS / F.KK_MAX_COLS) + 1;
  for (let r = 1; r <= n; r++) rows += '<row r="' + r + '"><c r="' + last + r + '"><v>1</v></c></row>';
  const t0 = Date.now();
  assert.throws(() => F.xlsxSheetRows('<worksheet ' + NS + '><sheetData>' + rows + '</sheetData></worksheet>', []), { message: F.KK_ERR.tooBig });
  assert.ok(Date.now() - t0 < 300, 'avvises raskt');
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

test('mangler arket med krav eller analysen, er det ikke et trekkart', () => {
  assert.throws(() => F.kkParseChart({ 'Feature Chart - Full Analysis': analysis(DOCS) }), { message: F.KK_ERR.format });
  assert.throws(() => F.kkParseChart({ 'Claims and Features': CLAIMS }), { message: F.KK_ERR.format });
  assert.throws(() => F.kkParseChart({ 'Claims and Features': [['x']], 'Feature Chart - Full Analysis': analysis(DOCS) }), { message: F.KK_ERR.format });
  assert.throws(() => F.kkParseChart({ 'Claims and Features': CLAIMS, 'Feature Chart - Full Analysis': [['a'], ['b']] }), { message: F.KK_ERR.format });
  assert.throws(() => F.kkParseChart(null), { message: F.KK_ERR.format });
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
    { missing: [{ id: 'F1.3', inD2: true }], covered: ['K2'], coveredLabel: 'Avhengige krav' });
  deq(plain(F.kkPairSummary(c, d.C3, d.D4)).missing, [{ id: 'F1.3', inD2: false }]);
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
  assert.ok(few.pub >= 220 && few.pub === many.pub, 'samme faste bredde uansett antall trekk');
  assert.strictEqual(few.width, 44 + few.pub + 74 + 5 * few.fw + 52, 'tabellen er nøyaktig summen av kolonnene');
  assert.strictEqual(many.width, 44 + many.pub + 74 + 40 * many.fw + 52);
  assert.ok(few.fw >= 32);
  assert.ok(many.fw > few.fw, 'lengre trekk-id («F40.49») gir bredere kolonner');
  assert.ok(many.fw >= 6 * 6 + 8, 'plass til seks tegn («F40.49»)');
  const empty = F.kkTableLayout([]);
  assert.strictEqual(empty.width, 44 + empty.pub + 74 + 52);
});

test('samme tittel er bare et hint, og tomme titler grupperes ikke', () => {
  const c = chartOf([['A', 'Rov installed  suction piles', '10000'], ['B', 'ROV installed suction piles', '01000'], ['C', '', '0'], ['D', '', '0'], ['E', 'Other', '0']]);
  const s = F.kkSameTitle(c);
  deq(plain(s), { A: ['B'], B: ['A'] });
});
