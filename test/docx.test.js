'use strict';
// .docx-leseren (src/js/04c-docx.js): pakker ut filen og lager trygg HTML.
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('zlib');
const { Duplex } = require('stream');
const { loadFunctions } = require('./extractFunctions');
// Node 18:s TextDecoder godtar ikke en Uint8Array laget inne i vm-sandkassen
// (en annen realm); i nettleseren finnes ingen slik grense.
class SandboxTextDecoder {
  constructor(enc) { this.d = new TextDecoder(enc); }
  decode(b) { return this.d.decode(Buffer.from(b.buffer, b.byteOffset, b.length)); }
}

// Node 18 kan ikke 'deflate-raw' i DecompressionStream (Edge/Chromium kan);
// da brukes zlib bak det samme grensesnittet, bare i testene.
function NodeDecompressionStream(format) {
  try { return new DecompressionStream(format); } catch (e) {
    if (format !== 'deflate-raw') throw e;
    return Duplex.toWeb(zlib.createInflateRaw());
  }
}

const DOCX_FNS = ['docxToHtml', 'docxParseXml', '_docxXmlDecode', '_docxKids', '_docxKid', '_docxAttr', '_docxOn',
  '_docxStyles', '_docxNumbering', '_docxRels', '_docxFmtNum', '_docxRoman', '_docxLetters',
  '_docxBlocks', '_docxPara', '_docxTable', '_docxInline', '_docxRun', '_docxNumText', '_docxHeading', '_docxStyleNum', '_docxFlatKids', '_docxHasTextBox',
  'docxZipEntries', 'docxInflate', 'docxBytesToHtml', '_docxResolve', '_docxRelTarget', '_docxDecodeText',
  'docxReadProblem', 'mdSafeUrl', 'esc'];
const {
  docxToHtml, docxParseXml, docxZipEntries, docxBytesToHtml, docxReadProblem, DOCX_MAX_BYTES, DOCX_MAX_UNPACKED
} = loadFunctions(DOCX_FNS, {
  vars: ['DOCX_MAX_BYTES', 'DOCX_MAX_UNPACKED', 'DOCX_MAX_DEPTH', 'DOCX_ERR', 'DOCX_DOC_CSS', 'DOCX_SYMBOL'],
  globals: { Response, DecompressionStream: NodeDecompressionStream, TextDecoder: SandboxTextDecoder }
});

// Hele utdataen kan bare inneholde tagger leseren selv lager.
const ALLOWED_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'strong', 'em', 'u', 's', 'sub', 'sup',
  'br', 'a', 'table', 'tbody', 'tr', 'td', 'span', 'div'];
function onlyOwnTags(html) {
  (html.match(/<\/?([a-zA-Z0-9]+)/g) || []).map((t) => t.replace(/[</]/g, '').toLowerCase())
    .forEach((t) => assert.ok(ALLOWED_TAGS.includes(t), 'unexpected tag <' + t + '> in ' + html));
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" ' +
  'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"';
const doc = (body) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' +
  '<w:document ' + W + '><w:body>' + body + '<w:sectPr/></w:body></w:document>';
const run = (t, rPr) => '<w:r>' + (rPr ? '<w:rPr>' + rPr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + t + '</w:t></w:r>';
const para = (inner, pPr) => '<w:p>' + (pPr ? '<w:pPr>' + pPr + '</w:pPr>' : '') + inner + '</w:p>';
const html = (body, extra) => docxToHtml(Object.assign({ document: doc(body) }, extra || {}));

const STYLES = '<w:styles ' + W + '>' +
  '<w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Overskrift1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Overskrift3"><w:name w:val="heading 3"/></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Min"><w:name w:val="Min stil"/><w:basedOn w:val="Overskrift1"/></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Krav"><w:name w:val="Krav"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style>' +
  '</w:styles>';

function lvl(ilvl, fmt, text, start) {
  return '<w:lvl w:ilvl="' + ilvl + '"><w:start w:val="' + (start || 1) + '"/><w:numFmt w:val="' + fmt + '"/>' +
    '<w:lvlText w:val="' + text + '"/></w:lvl>';
}
const NUMBERING = '<w:numbering ' + W + '>' +
  '<w:abstractNum w:abstractNumId="0">' + lvl(0, 'decimal', '%1.') + lvl(1, 'decimal', '%1.%2') + lvl(2, 'lowerLetter', '%3)') + '</w:abstractNum>' +
  '<w:abstractNum w:abstractNumId="1">' + lvl(0, 'bullet', '\uF0B7') + lvl(1, 'bullet', 'o') + '</w:abstractNum>' +
  '<w:abstractNum w:abstractNumId="2">' + lvl(0, 'upperRoman', '%1.', 4) + '</w:abstractNum>' +
  '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
  '<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>' +
  '<w:num w:numId="3"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>' +
  '<w:num w:numId="4"><w:abstractNumId w:val="2"/></w:num>' +
  '<w:num w:numId="5"><w:abstractNumId w:val="0"/></w:num>' +
  '</w:numbering>';
const num = (id, l) => '<w:numPr><w:ilvl w:val="' + (l || 0) + '"/><w:numId w:val="' + id + '"/></w:numPr>';
const numbers = (h) => (h.match(/<span class="dx-num">([^<]*)<\/span>/g) || []).map((s) => s.replace(/<[^>]+>/g, ''));

// ── XML-parseren ─────────────────────────────────────

test('docxParseXml: elements, attributes, entities, CDATA, comments; prefixes dropped', () => {
  const root = docxParseXml('<?xml version="1.0"?><!-- c --><w:a w:x="1 &amp; 2" r:id=\'q\'><w:b/>t&lt;&#65;&#x42;<![CDATA[<c>]]></w:a>');
  assert.strictEqual(root.n, 'a');
  assert.strictEqual(root.a.x, '1 & 2');
  assert.strictEqual(root.a.id, 'q');
  assert.strictEqual(root.c[0].n, 'b');
  assert.strictEqual(root.c[1].t, 't<AB<c>');
});

test('docxParseXml: broken XML gives a tree, never throws', () => {
  ['', '<', '<a', '<a><b></a>', '</x>', '<a x="1></a>', '&bogus;', '<a>&#xFFFFFFFF;</a>'].forEach((s) => {
    assert.doesNotThrow(() => docxParseXml(s), s);
  });
});

test('docxParseXml: deeply nested XML does not overflow the stack', () => {
  const deep = '<a>'.repeat(200000) + '</a>'.repeat(200000);
  assert.doesNotThrow(() => docxParseXml(deep));
});

// ── Tekst og formatering ────────────────────────────

test('docxToHtml: paragraphs with text; empty paragraph keeps a blank line', () => {
  assert.strictEqual(html(para(run('Hei')) + para('')), '<p>Hei</p><p class="dx-empty"><br></p>');
});

test('docxToHtml: bold, italic, underline, strike, sub and superscript (AC 9)', () => {
  const h = html(para(
    run('B', '<w:b/>') + run('I', '<w:i w:val="1"/>') + run('U', '<w:u w:val="single"/>') +
    run('S', '<w:strike/>') + run('D', '<w:dstrike w:val="true"/>') +
    run('H') + run('2', '<w:vertAlign w:val="subscript"/>') + run('O') +
    run('10') + run('-3', '<w:vertAlign w:val="superscript"/>')));
  assert.strictEqual(h, '<p><strong>B</strong><em>I</em><u>U</u><s>S</s><s>D</s>H<sub>2</sub>O10<sup>-3</sup></p>');
});

test('docxToHtml: formatting switched off is not applied', () => {
  const h = html(para(run('a', '<w:b w:val="0"/><w:i w:val="false"/><w:u w:val="none"/><w:strike w:val="off"/>')));
  assert.strictEqual(h, '<p>a</p>');
});

test('docxToHtml: tabs, line breaks, page breaks, non-breaking hyphen', () => {
  const h = html(para('<w:r><w:t>a</w:t><w:tab/><w:t>b</w:t><w:br/><w:t>c</w:t><w:cr/><w:t>d</w:t>' +
    '<w:br w:type="page"/><w:t>e</w:t><w:noBreakHyphen/><w:softHyphen/><w:t>f</w:t></w:r>'));
  assert.strictEqual(h, '<p>a\tb<br>c<br>d<span class="dx-page"></span>e\u2011f</p>');
});

test('docxToHtml: page break before a paragraph is marked', () => {
  assert.strictEqual(html(para(run('x'), '<w:pageBreakBefore/>')), '<p class="dx-pb">x</p>');
});

test('docxToHtml: centre, right and justified alignment', () => {
  const h = html(para(run('c'), '<w:jc w:val="center"/>') + para(run('r'), '<w:jc w:val="right"/>') +
    para(run('e'), '<w:jc w:val="end"/>') + para(run('j'), '<w:jc w:val="both"/>') + para(run('l'), '<w:jc w:val="left"/>'));
  assert.strictEqual(h, '<p class="dx-c">c</p><p class="dx-r">r</p><p class="dx-r">e</p><p class="dx-j">j</p><p>l</p>');
});

test('docxToHtml: headings from built-in style names, localized ids, basedOn and outline level', () => {
  const h = html(
    para(run('A'), '<w:pStyle w:val="Overskrift1"/>') +
    para(run('B'), '<w:pStyle w:val="Overskrift3"/>') +
    para(run('C'), '<w:pStyle w:val="Min"/>') +
    para(run('D'), '<w:outlineLvl w:val="1"/>') +
    para(run('E'), '<w:pStyle w:val="Ukjent"/>') +
    para(run('F'), '<w:pStyle w:val="Heading2"/>'), { styles: STYLES });
  assert.strictEqual(h, '<h1>A</h1><h3>B</h3><h1>C</h1><h2>D</h2><p>E</p><h2>F</h2>');
});

test('docxToHtml: a style chain that loops does not hang', () => {
  const st = '<w:styles ' + W + '><w:style w:styleId="A"><w:basedOn w:val="B"/></w:style>' +
    '<w:style w:styleId="B"><w:basedOn w:val="A"/></w:style></w:styles>';
  assert.strictEqual(html(para(run('x'), '<w:pStyle w:val="A"/>'), { styles: st }), '<p>x</p>');
});

// ── Lister (AC 6) ───────────────────────────────────

test('docxToHtml: numbered claims 1., 2., 3. from Word numbering', () => {
  const h = html(para(run('Krav en'), num(1)) + para(run('Krav to'), num(1)) + para(run('Krav tre'), num(1)), { numbering: NUMBERING });
  assert.deepStrictEqual(numbers(h), ['1.', '2.', '3.']);
  assert.match(h, /^<p class="dx-li dx-l0"><span class="dx-num">1\.<\/span>Krav en<\/p>/);
});

test('docxToHtml: multi-level numbering 1, 1.1, a) and deeper levels restart', () => {
  const h = html(para(run('a'), num(1, 0)) + para(run('b'), num(1, 1)) + para(run('c'), num(1, 2)) +
    para(run('d'), num(1, 2)) + para(run('e'), num(1, 1)) + para(run('f'), num(1, 2)) + para(run('g'), num(1, 0)) +
    para(run('h'), num(1, 1)), { numbering: NUMBERING });
  assert.deepStrictEqual(numbers(h), ['1.', '1.1', 'a)', 'b)', '1.2', 'a)', '2.', '2.1']);
  assert.match(h, /class="dx-li dx-l2"/);
});

test('docxToHtml: a num on the same list continues it; a startOverride restarts', () => {
  const h = html(para(run('a'), num(1)) + para(run('b'), num(1)) + para(run('c'), num(5)) +
    para(run('d'), num(3)) + para(run('e'), num(3)), { numbering: NUMBERING });
  assert.deepStrictEqual(numbers(h), ['1.', '2.', '3.', '1.', '2.']);
});

test('docxToHtml: start values, roman numerals, bullets (Symbol-font bullet shown as •)', () => {
  const h = html(para(run('a'), num(4)) + para(run('b'), num(4)) + para(run('c'), num(2)) + para(run('d'), num(2, 1)), { numbering: NUMBERING });
  assert.deepStrictEqual(numbers(h), ['IV.', 'V.', '\u2022', 'o']);
});

test('docxToHtml: numbering from the paragraph style; numId 0 switches it off', () => {
  const h = html(para(run('a'), '<w:pStyle w:val="Krav"/>') + para(run('b'), '<w:pStyle w:val="Krav"/>') +
    para(run('c'), '<w:pStyle w:val="Krav"/><w:numPr><w:numId w:val="0"/></w:numPr>'), { styles: STYLES, numbering: NUMBERING });
  assert.deepStrictEqual(numbers(h), ['1.', '2.']);
  assert.match(h, /<p>c<\/p>$/);
});

test('docxToHtml: numbering without numbering.xml, or an unknown numId, shows no number', () => {
  assert.strictEqual(html(para(run('a'), num(1))), '<p>a</p>');
  assert.strictEqual(html(para(run('a'), num(99)), { numbering: NUMBERING }), '<p>a</p>');
});

test('_docxFmtNum: number formats', () => {
  const { _docxFmtNum } = loadFunctions(['_docxFmtNum', '_docxRoman', '_docxLetters']);
  assert.strictEqual(_docxFmtNum(3, 'decimal'), '3');
  assert.strictEqual(_docxFmtNum(3, 'decimalZero'), '03');
  assert.strictEqual(_docxFmtNum(28, 'lowerLetter'), 'bb');
  assert.strictEqual(_docxFmtNum(1, 'upperLetter'), 'A');
  assert.strictEqual(_docxFmtNum(14, 'lowerRoman'), 'xiv');
  assert.strictEqual(_docxFmtNum(1994, 'upperRoman'), 'MCMXCIV');
  assert.strictEqual(_docxFmtNum(5, 'none'), '');
  assert.strictEqual(_docxFmtNum(5, 'ordinal'), '5');
  assert.strictEqual(_docxFmtNum(0, 'lowerRoman'), '0');
});

// ── Tracked changes, felt, lenker, beholdere (AC 7) ─

test('docxToHtml: tracked changes show the final text', () => {
  const h = html(para(run('a ') + '<w:ins w:id="1"><w:r><w:t>ny </w:t></w:r></w:ins>' +
    '<w:del w:id="2"><w:r><w:delText>gammel </w:delText></w:r></w:del>' +
    '<w:moveFrom><w:r><w:t>flyttet </w:t></w:r></w:moveFrom><w:moveTo><w:r><w:t>hit</w:t></w:r></w:moveTo>'));
  assert.strictEqual(h, '<p>a ny hit</p>');
});

test('docxToHtml: deleted and inserted whole paragraphs', () => {
  const h = html('<w:p><w:pPr><w:rPr><w:del w:id="3"/></w:rPr></w:pPr><w:del w:id="4"><w:r><w:delText>borte</w:delText></w:r></w:del></w:p>' + para(run('igjen')));
  assert.strictEqual(h, '<p>igjen</p>');
});

test('docxToHtml: fields show their result, not the code', () => {
  const h = html(para('<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r>' +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>7</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>' +
    '<w:fldSimple w:instr=" DATE "><w:r><w:t>1.12.2026</w:t></w:r></w:fldSimple>'));
  assert.strictEqual(h, '<p>71.12.2026</p>');
});

test('docxToHtml: a field code run outside instrText is hidden until separate', () => {
  const h = html(para('<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:t>KODE</w:t></w:r>' +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>vist</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>'));
  assert.strictEqual(h, '<p>vist</p>');
});

const RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://x/hyperlink" Target="https://example.com/a?b=1&amp;c=&quot;2&quot;" TargetMode="External"/>' +
  '<Relationship Id="rId2" Type="http://x/hyperlink" Target="javascript:alert(1)" TargetMode="External"/>' +
  '<Relationship Id="rId3" Type="http://x/hyperlink" Target="file:///C:/x" TargetMode="External"/>' +
  '<Relationship Id="rId4" Type="http://x/hyperlink" Target="mailto:a@b.no" TargetMode="External"/>' +
  '</Relationships>';

test('docxToHtml: http(s) and mailto links are clickable; javascript: and file: are text (AC 5)', () => {
  const h = html(para('<w:hyperlink r:id="rId1">' + run('lenke') + '</w:hyperlink>' +
    '<w:hyperlink r:id="rId2">' + run('js') + '</w:hyperlink>' +
    '<w:hyperlink r:id="rId3">' + run('fil') + '</w:hyperlink>' +
    '<w:hyperlink r:id="rId4">' + run('post') + '</w:hyperlink>' +
    '<w:hyperlink w:anchor="_Toc1">' + run('anker') + '</w:hyperlink>' +
    '<w:hyperlink r:id="rId9">' + run('mangler') + '</w:hyperlink>'), { rels: RELS });
  assert.strictEqual(h, '<p><a href="https://example.com/a?b=1&amp;c=&quot;2&quot;" target="_blank" rel="noopener noreferrer">lenke</a>' +
    'jsfil<a href="mailto:a@b.no" target="_blank" rel="noopener noreferrer">post</a>ankermangler</p>');
  assert.doesNotMatch(h, /javascript:|file:/);
});

test('docxToHtml: content controls, smart tags and custom XML show their text', () => {
  const h = html('<w:sdt><w:sdtPr/><w:sdtContent>' + para('<w:smartTag><w:r><w:t>a</w:t></w:r></w:smartTag>' +
    '<w:sdt><w:sdtContent><w:customXml><w:r><w:t>b</w:t></w:r></w:customXml></w:sdtContent></w:sdt>') + '</w:sdtContent></w:sdt>' +
    '<w:customXml>' + para(run('c')) + '</w:customXml>');
  assert.strictEqual(h, '<p>ab</p><p>c</p>');
});

// ── Plassholdere (AC 10) ────────────────────────────

test('docxToHtml: equations become [formel], images [bilde], embedded objects [objekt]', () => {
  const h = html(para(run('x = ') + '<m:oMath><m:r><m:t>a+b</m:t></m:r></m:oMath>') +
    '<w:p><m:oMathPara><m:oMath><m:r><m:t>c</m:t></m:r></m:oMath></m:oMathPara></w:p>' +
    para('<w:r><w:drawing><wp:inline><a:graphic><a:p><a:r><a:t>skjult</a:t></a:r></a:p></a:graphic></wp:inline></w:drawing></w:r>') +
    para('<w:r><w:pict><v:shape/></w:pict></w:r><w:r><w:object><o:OLEObject/></w:object></w:r>'));
  assert.strictEqual(h, '<p>x = <span class="dx-ph">[formel]</span></p><p><span class="dx-ph">[formel]</span></p>' +
    '<p><span class="dx-ph">[bilde]</span></p><p><span class="dx-ph">[bilde]</span><span class="dx-ph">[objekt]</span></p>');
});

test('docxToHtml: AlternateContent is shown once (first choice)', () => {
  const h = html(para('<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing/></mc:Choice>' +
    '<mc:Fallback><w:pict/></mc:Fallback></mc:AlternateContent></w:r>'));
  assert.strictEqual(h, '<p><span class="dx-ph">[bilde]</span></p>');
});

test('docxToHtml: text boxes, footnote references and comments are left out', () => {
  const h = html(para(run('a') + '<w:r><w:footnoteReference w:id="1"/></w:r><w:commentRangeStart w:id="0"/>' +
    '<w:r><w:commentReference w:id="0"/></w:r><w:bookmarkStart w:id="0" w:name="x"/><w:proofErr/>' + run('b')));
  assert.strictEqual(h, '<p>ab</p>');
});

// ── Tabeller (AC 8) ─────────────────────────────────

const cell = (t, tcPr) => '<w:tc>' + (tcPr ? '<w:tcPr>' + tcPr + '</w:tcPr>' : '') + para(t ? run(t) : '') + '</w:tc>';
const row = (cells, trPr) => '<w:tr>' + (trPr ? '<w:trPr>' + trPr + '</w:trPr>' : '') + cells + '</w:tr>';
const tbl = (rows) => '<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/><w:gridCol/><w:gridCol/></w:tblGrid>' + rows + '</w:tbl>';

test('docxToHtml: a simple table keeps rows and columns', () => {
  const h = html(tbl(row(cell('a') + cell('b')) + row(cell('c') + cell('d'))));
  assert.strictEqual(h, '<div class="dx-table"><table><tbody><tr><td><p>a</p></td><td><p>b</p></td></tr>' +
    '<tr><td><p>c</p></td><td><p>d</p></td></tr></tbody></table></div>');
});

test('docxToHtml: horizontal (gridSpan) and vertical (vMerge) merges span correctly', () => {
  const h = html(tbl(
    row(cell('A', '<w:vMerge w:val="restart"/>') + cell('B', '<w:gridSpan w:val="2"/>')) +
    row(cell('', '<w:vMerge/>') + cell('C') + cell('D', '<w:vMerge w:val="restart"/>')) +
    row(cell('', '<w:vMerge w:val="continue"/>') + cell('E') + cell('', '<w:vMerge/>')) +
    row(cell('F') + cell('G') + cell('H'))));
  assert.strictEqual(h, '<div class="dx-table"><table><tbody>' +
    '<tr><td rowspan="3"><p>A</p></td><td colspan="2"><p>B</p></td></tr>' +
    '<tr><td><p>C</p></td><td rowspan="2"><p>D</p></td></tr>' +
    '<tr><td><p>E</p></td></tr>' +
    '<tr><td><p>F</p></td><td><p>G</p></td><td><p>H</p></td></tr></tbody></table></div>');
});

test('docxToHtml: gridBefore shifts cells so vertical merges still line up', () => {
  const h = html(tbl(row(cell('x') + cell('A', '<w:vMerge w:val="restart"/>')) +
    row(cell('', '<w:vMerge/>'), '<w:gridBefore w:val="1"/>')));
  assert.strictEqual(h, '<div class="dx-table"><table><tbody><tr><td><p>x</p></td><td rowspan="2"><p>A</p></td></tr>' +
    '<tr><td></td></tr></tbody></table></div>');
});

test('docxToHtml: silly gridSpan values are clamped', () => {
  const h = html(tbl(row(cell('a', '<w:gridSpan w:val="99999"/>')) + row(cell('b', '<w:gridSpan w:val="-3"/>'))));
  assert.match(h, /colspan="64"/);
  assert.doesNotMatch(h, /colspan="-/);
});

test('docxToHtml: nested tables render; nesting beyond the depth limit is cut off', () => {
  const nested = tbl(row('<w:tc>' + tbl(row(cell('inne'))) + '</w:tc>'));
  assert.strictEqual(html(nested), '<div class="dx-table"><table><tbody><tr><td><div class="dx-table"><table><tbody><tr><td><p>inne</p></td></tr></tbody></table></div></td></tr></tbody></table></div>');
  let deep = para(run('bunn'));
  for (let i = 0; i < 200; i++) deep = tbl(row('<w:tc>' + deep + '</w:tc>'));
  assert.doesNotThrow(() => html(deep));
});

// ── Sikkerhet (AC 5) ────────────────────────────────

test('docxToHtml: text from the file is escaped; only own tags in the output', () => {
  const h = html(para(run('&lt;script&gt;alert(1)&lt;/script&gt; &lt;img src=x onerror=alert(1)&gt; "q" &amp;amp;')) +
    '<w:p><w:pPr><w:pStyle w:val="&quot;&gt;&lt;b&gt;"/><w:jc w:val="&quot; onclick=&quot;x"/></w:pPr>' + run('y') + '</w:p>' +
    tbl(row(cell('z', '<w:gridSpan w:val="2&quot; onmouseover=&quot;x"/>'))) +
    '<script>alert(2)</script><w:p><w:r><w:t>ok</w:t><script>x</script></w:r></w:p>', { styles: STYLES, numbering: NUMBERING, rels: RELS });
  onlyOwnTags(h);
  assert.match(h, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(h, /&quot;q&quot; &amp;amp;/);
  assert.doesNotMatch(h, /onclick|onmouseover|onerror=alert\(1\)>/);
});

test('docxToHtml: numbering text from the file is escaped', () => {
  const n = '<w:numbering ' + W + '><w:abstractNum w:abstractNumId="0">' + lvl(0, 'bullet', '&lt;b&gt;') + lvl(1, 'decimal', '%1&lt;i&gt;%9') + '</w:abstractNum>' +
    '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>';
  const h = html(para(run('a'), num(1)) + para(run('b'), num(1, 1)), { numbering: n });
  onlyOwnTags(h);
  assert.deepStrictEqual(numbers(h), ['&lt;b&gt;', '1&lt;i&gt;']);
});

test('docxToHtml: a document without a body says so', () => {
  assert.throws(() => docxToHtml({ document: '<w:document ' + W + '/>' }), /ikke en gyldig/);
  assert.throws(() => docxToHtml({ document: 'tull' }), /ikke en gyldig/);
});

// ── ZIP og utpakking (AC 11, 12) ────────────────────

function zip(files, opts) {
  opts = opts || {};
  const locals = [], centrals = [];
  let offset = 0;
  Object.keys(files).forEach((name) => {
    const raw = Buffer.from(files[name]);
    const stored = opts.stored;
    const data = stored ? raw : zlib.deflateRawSync(raw);
    const nameBuf = Buffer.from(name);
    const flags = opts.encrypted ? 1 : 0;
    const method = stored ? 0 : 8;
    const usize = opts.lieSize ? 10 : raw.length;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(usize, 22); lh.writeUInt16LE(nameBuf.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flags, 8);
    ch.writeUInt16LE(method, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(usize, 24);
    ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, nameBuf, data);
    centrals.push(ch, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  });
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(centrals.length / 2, 8); eocd.writeUInt16LE(centrals.length / 2, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat(locals.concat([cd, eocd])));
}
const DOC_RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="/word/styles.xml"/>' +
  '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com" TargetMode="External"/>' +
  '</Relationships>';
const ROOT_RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';

function docxFile(body, extra) {
  return zip(Object.assign({
    '[Content_Types].xml': '<Types/>',
    '_rels/.rels': ROOT_RELS,
    'word/document.xml': doc(body),
    'word/_rels/document.xml.rels': DOC_RELS,
    'word/numbering.xml': NUMBERING,
    'word/styles.xml': STYLES
  }, extra || {}));
}
const errMsg = (p) => p.then(() => 'ok', (e) => e.message);

test('docxBytesToHtml: a whole .docx: styles, numbering and links via the relationships', async () => {
  const h = await docxBytesToHtml(docxFile(para(run('Tittel'), '<w:pStyle w:val="Overskrift1"/>') +
    para(run('Krav'), num(1)) + para('<w:hyperlink r:id="rId3">' + run('l') + '</w:hyperlink>')));
  assert.strictEqual(h, '<h1>Tittel</h1><p class="dx-li dx-l0"><span class="dx-num">1.</span>Krav</p>' +
    '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">l</a></p>');
});

test('docxBytesToHtml: the main document is found via _rels/.rels', async () => {
  const f = zip({
    '_rels/.rels': ROOT_RELS.replace('word/document.xml', 'word/document2.xml'),
    'word/document2.xml': doc(para(run('to')))
  });
  assert.strictEqual(await docxBytesToHtml(f), '<p>to</p>');
});

test('docxBytesToHtml: stored (uncompressed) entries and missing styles/numbering work', async () => {
  assert.strictEqual(await docxBytesToHtml(zip({ 'word/document.xml': doc(para(run('s'))) }, { stored: true })), '<p>s</p>');
});

test('docxBytesToHtml: UTF-8 text including Norwegian letters and a BOM', async () => {
  const f = zip({ 'word/document.xml': '\uFEFF' + doc(para(run('Ærlig ørret på å — ≤ 5 µm'))) });
  assert.strictEqual(await docxBytesToHtml(f), '<p>Ærlig ørret på å — ≤ 5 µm</p>');
});

test('docxBytesToHtml: empty, damaged, wrong type and password-protected files give clear messages (AC 11)', async () => {
  assert.match(await errMsg(docxBytesToHtml(new Uint8Array(0))), /tom/);
  assert.match(await errMsg(docxBytesToHtml(new Uint8Array(Buffer.from('%PDF-1.7 hello')))), /ikke en gyldig/);
  const full = docxFile(para(run('x')));
  assert.match(await errMsg(docxBytesToHtml(full.slice(0, full.length - 30))), /ikke en gyldig/);
  assert.match(await errMsg(docxBytesToHtml(full.slice(0, 200))), /ikke en gyldig/);
  const ole = new Uint8Array(600); ole.set([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);
  assert.match(await errMsg(docxBytesToHtml(ole)), /passordbeskyttet/);
  assert.match(await errMsg(docxBytesToHtml(zip({ 'word/document.xml': doc('') }, { encrypted: true }))), /passordbeskyttet/);
  assert.match(await errMsg(docxBytesToHtml(zip({ 'a.txt': 'x' }))), /ikke en gyldig/);
});

test('docxBytesToHtml: corrupt deflate data is reported, not thrown raw', async () => {
  const f = docxFile(para(run('x')));
  // Overskriv de komprimerte dataene til document.xml med søppel
  const entries = docxZipEntries(f);
  const e = entries['word/document.xml'];
  for (let i = 0; i < e.csize; i++) f[e.start + i] = 0xFF;
  assert.match(await errMsg(docxBytesToHtml(f)), /ikke en gyldig/);
});

test('docxBytesToHtml: a zip bomb is stopped at the unpack limit, whatever size it claims (AC 12)', async () => {
  const big = '<w:document><w:body><w:p><w:r><w:t>' + 'A'.repeat(DOCX_MAX_UNPACKED + 1000) + '</w:t></w:r></w:p></w:body></w:document>';
  const bomb = zip({ 'word/document.xml': big }, { lieSize: true });
  assert.ok(bomb.length < 200000, 'compressed bomb is small');
  assert.match(await errMsg(docxBytesToHtml(bomb)), /for stor/);
});

test('docxZipEntries: entries with offsets outside the file are rejected', () => {
  const f = docxFile(para(run('x')));
  const eocd = f.length - 22;
  const cdOff = f[eocd + 16] | (f[eocd + 17] << 8) | (f[eocd + 18] << 16);
  f[cdOff + 42] = 0xFF; f[cdOff + 43] = 0xFF; f[cdOff + 44] = 0xFF; // første oppføring peker langt ut
  assert.throws(() => docxZipEntries(f), /ikke en gyldig/);
});

test('docxReadProblem: status and size limits', () => {
  assert.match(docxReadProblem(0, 0), /ingen kontakt/);
  assert.match(docxReadProblem(404, 0), /404/);
  assert.match(docxReadProblem(200, DOCX_MAX_BYTES + 1), /for stor/);
  assert.strictEqual(docxReadProblem(200, DOCX_MAX_BYTES), null);
  assert.strictEqual(DOCX_MAX_BYTES, 20 * 1024 * 1024);
  assert.strictEqual(DOCX_MAX_UNPACKED, 20 * 1024 * 1024);
});

test('docxToHtml: Symbol-font characters (w:sym) become Unicode, e.g. 5 μm, ±, ≤', () => {
  const h = html(para('<w:r><w:t xml:space="preserve">5 </w:t><w:sym w:font="Symbol" w:char="F06D"/><w:t>m </w:t>' +
    '<w:sym w:font="Symbol" w:char="F0B1"/><w:sym w:font="Symbol" w:char="00A3"/><w:sym w:font="Wingdings" w:char="F0FC"/></w:r>'));
  assert.strictEqual(h, '<p>5 μm ±≤</p>');
});

// ── Kobling: hvilke filer vises formatert ───────────

test('_fileIsDocx / _fileIsFormatted / _fileIsPaneDoc: .docx opens in a pane; .doc and .odt do not', () => {
  const f = loadFunctions(['_fileIsDocx', '_fileIsFormatted', '_fileIsPaneDoc', '_fileIsMd', '_fileIsPdf', '_fileExt', '_fileResolvedName', '_fileHasExt']);
  assert.strictEqual(f._fileIsDocx('Beskrivelse.DOCX'), true);
  assert.strictEqual(f._fileIsDocx('a.doc'), false);
  assert.strictEqual(f._fileIsFormatted('a.docx'), true);
  assert.strictEqual(f._fileIsFormatted('a.md'), true);
  assert.strictEqual(f._fileIsFormatted('a.pdf'), false);
  assert.strictEqual(f._fileIsPaneDoc('a.docx'), true);
  ['a.doc', 'a.odt', 'a.xlsx', 'a.txt'].forEach((n) => assert.strictEqual(f._fileIsPaneDoc(n), false, n));
});

// ── Kostnad: små, fiendtlige dokumenter må ikke fryse appen (AC 11, 12) ──
// Inndataene er så store som utpakkingsgrensen tillater i praksis (MB-er);
// en lineær løsning bruker brøkdeler av et sekund, en kvadratisk minutter.
function timed(fn) { const t = Date.now(); fn(); return Date.now() - t; }
// Lineær tid uten fast tidsgrense, så en travel maskin ikke gir feil: samme
// kode kjøres på en fjerdedel og på hele størrelsen rett etter hverandre.
// Lineær kode tar ~4× så lang tid, den gamle kvadratiske ~16× (målt mot koden
// før rettingen: 12–60 s mot ~1 s). Med fire parallelle kjøringer ble lineær
// målt til opptil 8, kvadratisk til 14–16; grensen 11 ligger imellom.
// Beste av to for den lille, som er mest følsom for oppvarming og støy. Ligger
// forholdet over, måles den store én gang til (beste av to): kvadratisk kode
// feiler begge gangene. run(n) returnerer resultatet for kontroll.
const LINEAR_MAX_RATIO = 11;
function assertLinear(run, n) {
  const small = Math.max(1, Math.min(timed(() => run(n / 4)), timed(() => run(n / 4))));
  let out;
  let big = timed(() => { out = run(n); });
  if (big / small >= LINEAR_MAX_RATIO) big = Math.min(big, timed(() => run(n)));
  const ratio = big / small;
  assert.ok(ratio < LINEAR_MAX_RATIO, 'n/4: ' + small + ' ms, n: ' + big + ' ms, ratio ' + ratio.toFixed(1));
  return out;
}

test('docxParseXml: many unmatched closing tags parse in linear time', () => {
  // n = 600 000: ~4,8 MB (stor nok til at målingene ikke drukner i støy)
  assertLinear((n) => docxParseXml('<x>'.repeat(n) + '</y>'.repeat(n)), 600000);
});

test('docxParseXml: a close tag matching a deep ancestor still closes the right elements', () => {
  const root = docxParseXml('<a><b><c><d></b><e/></a>');
  assert.deepStrictEqual(Array.from(root.c, (x) => x.n), ['b', 'e']);
  assert.strictEqual(root.c[0].c[0].n, 'c');
});

test('docxToHtml: many table rows wrapped in content controls render in linear time', () => {
  const n = 100000; // ~5 MB
  const h = assertLinear((k) => html('<w:tbl>' +
    '<w:sdt><w:sdtContent><w:tr><w:tc><w:p/></w:tc></w:tr></w:sdtContent></w:sdt>'.repeat(k) + '</w:tbl>'), n);
  assert.strictEqual((h.match(/<tr>/g) || []).length, n);
});

test('docxToHtml: a wide table of vertically merged cells renders in linear time', () => {
  // Bred og lav: den gamle kostnaden vokste med kolonner × celler
  const cols = 20000, rows = 10; // 200 000 celler, ~9 MB
  const table = (c) => {
    const first = '<w:tr>' + '<w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p/></w:tc>'.repeat(c) + '</w:tr>';
    const rest = ('<w:tr>' + '<w:tc><w:tcPr><w:vMerge/></w:tcPr></w:tc>'.repeat(c) + '</w:tr>').repeat(rows - 1);
    return html('<w:tbl>' + first + rest + '</w:tbl>');
  };
  const h = assertLinear(table, cols);
  assert.match(h, /rowspan="10"/);
  assert.strictEqual((h.match(/rowspan="10"/g) || []).length, cols);
});

test('docxToHtml: many unclosed field codes do not slow text down', () => {
  // Mange åpne felt (forbi separate) og enda flere tekstbiter; prefiksene er
  // valgfrie for parseren, så filen holder seg under 12 MB. Den gamle
  // kostnaden var felt × tekstbiter, så begge skaleres.
  const n = 100000, m = 300000;
  const h = assertLinear((k) => html(para(
    '<r><fldChar fldCharType="begin"/><fldChar fldCharType="separate"/></r>'.repeat(k) +
    '<r><t>a</t></r>'.repeat(k * m / n))), n);
  assert.strictEqual((h.match(/a/g) || []).length, m);
});

test('docxToHtml: a text box is marked [tekstboks], not [bilde]', () => {
  const h = html(para('<w:r><w:drawing><wp:anchor><a:graphic><a:graphicData><wps:wsp><wps:txbx><w:txbxContent>' +
    para(run('inne')) + '</w:txbxContent></wps:txbx></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>' +
    '<w:r><w:pict><v:shape><v:textbox><w:txbxContent>' + para(run('gammel')) + '</w:txbxContent></v:textbox></v:shape></w:pict></w:r>'));
  assert.strictEqual(h, '<p><span class="dx-ph">[tekstboks]</span><span class="dx-ph">[tekstboks]</span></p>');
});
