'use strict';
// En liten .xlsx bygget i testen, på samme form som søkeeksporten (Kravkart):
// brukes av test/claimChart.test.js og test/e2e/claimChart.e2e.js.
const zlib = require('zlib');
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';

// En liten .xlsx bygget i testen (samme oppsett som eksporten: innebygd tekst).
function zip(files, opts) {
  opts = opts || {};
  const locals = [], centrals = [];
  let offset = 0;
  Object.keys(files).forEach((name) => {
    const raw = Buffer.from(files[name]);
    const data = opts.stored ? raw : zlib.deflateRawSync(raw);
    const nameBuf = Buffer.from(name);
    const flags = opts.encrypted ? 1 : 0, method = opts.stored ? 0 : 8;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flags, 8);
    ch.writeUInt16LE(method, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, nameBuf, data); centrals.push(ch, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  });
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(centrals.length / 2, 8); eocd.writeUInt16LE(centrals.length / 2, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat(locals.concat([cd, eocd])));
}
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// Kolonnebokstav i regnearket: A–Z, så AA, AB … (eksporter med mange trekk går forbi Z).
const col = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
function sheetXml(rows, shared) {
  return '<worksheet ' + NS + '><sheetData>' + rows.map((r, ri) => '<row r="' + (ri + 1) + '">' +
    r.map((v, ci) => v === '' ? '' : (shared
      ? '<c r="' + col(ci) + (ri + 1) + '" t="s"><v>' + shared(v) + '</v></c>'
      : '<c r="' + col(ci) + (ri + 1) + '" t="inlineStr"><is><t>' + x(v) + '</t></is></c>')).join('') + '</row>').join('') +
    '</sheetData></worksheet>';
}
function xlsx(sheets, opts) {
  opts = opts || {};
  const names = Object.keys(sheets);
  const strings = [];
  const shared = opts.shared ? (v) => { let i = strings.indexOf(v); if (i < 0) { strings.push(v); i = strings.length - 1; } return i; } : null;
  const files = {
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + 'officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<workbook ' + NS + ' xmlns:r="' + REL.slice(0, -1) + '"><sheets>' +
      names.map((n, i) => '<sheet name="' + x(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 10) + '"/>').join('') + '</sheets></workbook>'
  };
  // Arkfilene i omvendt rekkefølge, så navnet (ikke plassen) må styre
  names.forEach((n, i) => { files['xl/worksheets/s' + (names.length - i) + '.xml'] = (opts.raw && opts.raw[n]) || sheetXml(sheets[n], shared); });
  let rels = names.map((n, i) => '<Relationship Id="rId' + (i + 10) + '" Type="' + REL + 'worksheet" Target="worksheets/s' + (names.length - i) + '.xml"/>').join('');
  if (shared) {
    files['xl/sharedStrings.xml'] = '<sst ' + NS + '>' + strings.map((s) => '<si><t>' + x(s) + '</t></si>').join('') + '</sst>';
    rels += '<Relationship Id="rId2" Type="' + REL + 'sharedStrings" Target="sharedStrings.xml"/>';
  }
  files['xl/_rels/workbook.xml.rels'] = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>';
  return zip(files, opts);
}

// Et lite trekkart: krav 1 med tre trekk, krav 2 og 3 med ett hver.
const CLAIMS = [
  ['Claim #', 'Claim Text', 'Feature #', 'Feature Description'],
  ['Claim 1', 'An anchoring system comprising a, b and c.', 'F1.1', 'Spar-buoy turbine'],
  ['', '', 'F1.2', 'Three catenary lines'],
  ['', '', 'F1.3', 'Suction anchor'],
  ['Claim 2', 'The system according to claim 1, wherein d.', 'F2.1', 'Chain sections'],
  ['Claim 3', 'The system of claim 1, wherein e.', 'F3.1', 'Ballast weights']
];
const P = (t) => '[Present] ' + t, A = (t) => '[Absent] ' + t;
function analysis(docs) {
  return [['', '', '', 'C1', '', '', 'C2', 'C3', ''], ['#', 'Publication Number', 'Title', 'F1.1', 'F1.2', 'F1.3', 'F2.1', 'F3.1', 'Relevance']]
    .concat(docs.map((d, i) => [String(i + 1) + '.0', d[0], d[1]].concat(d[2].split('').map((c, k) => c === '1' ? P('has ' + k) : A('lacks ' + k)), ['Low'])));
}
// rang: pn, tittel, trekk (F1.1 F1.2 F1.3 F2.1 F3.1)
const DOCS = [
  ['A1', 'Mooring of drilling units', '01110'],
  ['B2', 'Offshore wind turbine', '11100'],
  ['C3', 'Floating body wind power', '11000'],
  ['D4', 'Ballast weights', '00001'],
  ['E5', 'Suction piles', '01100'],
  ['F6', 'Chain and ballast', '00011']
];


// Et stort trekkart: nDocs dokumenter og nFeat trekk (krav 1 har de ti første, resten fordeles på uselvstendige krav).
// Cellene følger et fast mønster, så testene kan regne ut hva som skal komme ut.
function bigSheets(nDocs, nFeat) {
  const ids = [];
  const claims = [['Claim #', 'Claim Text', 'Feature #', 'Feature Description']];
  for (let i = 0; i < nFeat; i++) {
    const c = i < 10 ? 1 : 2 + Math.floor((i - 10) / 4);
    const id = 'F' + c + '.' + (i < 10 ? i + 1 : (i - 10) % 4 + 1);
    ids.push(id);
    const first = i === 0 || (i >= 10 && (i - 10) % 4 === 0);
    claims.push([first ? 'Claim ' + c : '', first ? (c === 1 ? 'A system comprising many parts.' : 'The system according to claim 1, wherein x.') : '', id, 'Feature wording number ' + (i + 1)]);
  }
  const rows = [['#', 'Publication Number', 'Title'].concat(ids)];
  for (let d = 0; d < nDocs; d++) {
    rows.push([String(d + 1) + '.0', 'EP' + (1000000 + d) + 'A1', 'Document number ' + d + ' with a rather long title about offshore anchoring of floating wind turbines']
      .concat(ids.map((_, k) => ((d * 31 + k * 17) % 5 < 2 ? P('has ' + k) : A('lacks ' + k)))));
  }
  return { 'Claims and Features': claims, 'Feature Chart - Full Analysis': rows };
}

module.exports = { zip, xlsx, CLAIMS, analysis, DOCS, NS, bigSheets, col };
