// ── Kravkart: trekkart fra et søkeverktøy (.xlsx) ───
// Et nyhetssøk eksporteres som et regneark «IPRally_<tittel>_<dato>_<tid>_GMT.xlsx»
// som legges i saksmappen. Fanen «Kravkart» (20b-claimchart-tab.js) leser den
// nyeste slike filen og viser hvilke trekk hvert dokument har, og hvilke to
// dokumenter (D1 + D2) som sammen dekker flest trekk. Bare et maskinforslag:
// ingenting lagres, og søkeverktøyets navn vises aldri.
// Regnearket pakkes ut med de samme ZIP- og XML-funksjonene som .docx-leseren
// (04c-docx.js). Rene funksjoner — se test/claimChart.test.js.
var KK_MAX_BYTES = 20 * 1024 * 1024;
var KK_MAX_UNPACKED = 40 * 1024 * 1024;
var KK_MAX_DOCS = 1000;
var KK_MAX_FEATURES = 300;
// Glisne ark: kolonner lenger til høyre enn et trekkart bruker hoppes over, og
// et ark med flere celler enn dette (tomme medregnet) avvises.
var KK_MAX_COLS = KK_MAX_FEATURES + 50;
var KK_MAX_CELLS = 2000000;
var KK_TOP = 10;      // forslag i nedtrekkslisten
var KK_PER_D1 = 2;    // høyst så mange forslag med samme D1
var KK_ERR = {
  empty: 'Filen er tom.',
  invalid: 'Filen er ikke en gyldig .xlsx (skadet eller en annen filtype).',
  locked: 'Filen er passordbeskyttet og kan ikke leses her. Lagre den uten passord.',
  tooBig: 'Filen er for stor til å leses.',
  unsupported: 'Nettleseren kan ikke pakke ut .xlsx-filer.',
  format: 'Filen ser ikke ut som et trekkart (fant ikke arkene med trekk og analyse).'
};
// Arkene som leses; resten av arbeidsboken pakkes ikke ut.
var KK_SHEETS = { claims: 'Claims and Features', full: 'Feature Chart - Full Analysis', summary: 'Feature Chart - Summary' };

// ── Filen i saksmappen ──────────────────────────────
// «IPRally_…_2026-12-04_1307_GMT.xlsx» (også i én undermappe) → { name, stamp,
// label }, ellers null. stamp sorterer kronologisk; label vises i fanen.
function kkChartFileInfo(name) {
  if (typeof name !== 'string') return null;
  var base = name.replace(/^.*[\\/]/, '');
  var m = /^IPRally_.*_(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(?:_([A-Za-z]{1,5}))?\.xlsx$/i.exec(base);
  if (!m) return null;
  var mo = +m[2], d = +m[3], h = +m[4], mi = +m[5];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  var tz = m[6] ? ' ' + m[6].toUpperCase() : '';
  return {
    name: name,
    stamp: m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5],
    label: m[3] + '.' + m[2] + '.' + m[1] + ' ' + m[4] + ':' + m[5] + tz
  };
}

// Den nyeste eksporten blant filnavnene, eller null. Samme tidspunkt: det
// siste navnet alfabetisk, så valget er det samme hver gang.
function kkPickChartFile(files) {
  var best = null;
  (Array.isArray(files) ? files : []).forEach(function(n) {
    var info = kkChartFileInfo(n);
    if (!info) return;
    if (!best || info.stamp > best.stamp || (info.stamp === best.stamp && info.name > best.name)) best = info;
  });
  return best;
}

// Fanen finnes bare for patentsøknader med en eksport i saksmappen.
function kkTabAvailable(cas, listing) {
  return !!(isApplication(cas) && listing && listing.exists && kkPickChartFile(listing.files));
}

// Fanene som vises: Dokumenter krever den lokale serveren, Kravkart en eksport.
function sakTabsVisible(served, kk) {
  var out = ['overview'];
  if (kk) out.push('kk');
  if (served) out.push('docs');
  return out;
}

// ── Regnearket ──────────────────────────────────────
// «AB12» → 27 (kolonne, fra 0), eller -1.
function xlsxColIndex(ref) {
  var m = /^([A-Z]+)\d*$/i.exec(String(ref || ''));
  if (!m) return -1;
  var n = 0, s = m[1].toUpperCase();
  for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
  return n - 1;
}

// Teksten i et <si>/<is>-element: <t> direkte eller i rike tekstbiter (<r>),
// men ikke uttaleteksten (<rPh>).
function _xlsxRichText(el) {
  if (!el || !el.c) return '';
  var out = '';
  el.c.forEach(function(k) {
    if (k.n === 't') out += _xlsxTextOf(k);
    else if (k.n === 'r') { var t = _docxKid(k, 't'); if (t) out += _xlsxTextOf(t); }
  });
  return out;
}
function _xlsxTextOf(el) {
  return (el && el.c ? el.c : []).map(function(k) { return k.t != null ? k.t : ''; }).join('');
}

// sharedStrings.xml → liste med tekster.
function xlsxSharedStrings(xml) {
  var root = xml ? docxParseXml(xml) : null;
  return _docxKids(root, 'si').map(_xlsxRichText);
}

// Et ark som rader av tekst: rows[r][c], tomme celler som ''. Radnummer og
// kolonne følger r-attributtene; mangler de, brukes rekkefølgen.
function xlsxSheetRows(xml, shared) {
  var root = xml ? docxParseXml(xml) : null;
  var data = _docxKid(root, 'sheetData');
  var rows = [];
  var nextRow = 0, total = 0;
  _docxKids(data, 'row').forEach(function(row) {
    var rn = parseInt(_docxAttr(row, 'r'), 10);
    var ri = rn > 0 ? rn - 1 : nextRow;
    if (ri > 100000) return;
    nextRow = ri + 1;
    var cells = [], nextCol = 0;
    _docxKids(row, 'c').forEach(function(c) {
      var ci = xlsxColIndex(_docxAttr(c, 'r'));
      if (ci < 0) ci = nextCol;
      if (ci >= KK_MAX_COLS) return;
      nextCol = ci + 1;
      var t = _docxAttr(c, 't'), v = _docxKid(c, 'v'), val = '';
      if (t === 'inlineStr') val = _xlsxRichText(_docxKid(c, 'is'));
      else if (t === 's') { var k = parseInt(_xlsxTextOf(v), 10); val = (shared && k >= 0 && k < shared.length) ? shared[k] : ''; }
      else val = _xlsxTextOf(v);
      if (ci >= cells.length) {
        total += ci + 1 - cells.length;
        if (total > KK_MAX_CELLS) throw new Error(KK_ERR.tooBig);
      }
      while (cells.length < ci) cells.push('');
      cells[ci] = val;
    });
    total += Math.max(0, ri - rows.length) + 1;
    if (total > KK_MAX_CELLS) throw new Error(KK_ERR.tooBig);
    while (rows.length < ri) rows.push([]);
    rows[ri] = cells;
  });
  return rows;
}

// Arkene i arbeidsboken: { navn: sti i ZIP-filen }, via workbook.xml og dens relasjoner.
function xlsxSheetPaths(workbookXml, relsXml, dir) {
  var rels = _docxRels(relsXml ? docxParseXml(relsXml) : null);
  var root = workbookXml ? docxParseXml(workbookXml) : null;
  var out = Object.create(null);
  _docxKids(_docxKid(root, 'sheets'), 'sheet').forEach(function(s) {
    var name = _docxAttr(s, 'name'), r = rels[_docxAttr(s, 'id')];
    if (name && r && !r.external && r.target && !(name in out)) out[name] = _docxResolve(dir || '', r.target);
  });
  return out;
}

// docx-leserens feilmeldinger nevner .docx; her gjelder de et regneark.
function _kkErr(e) {
  var m = e && e.message;
  for (var k in KK_ERR) if (KK_ERR[k] === m) return e;
  for (var j in DOCX_ERR) if (DOCX_ERR[j] === m && KK_ERR[j]) return new Error(KK_ERR[j]);
  return new Error(KK_ERR.invalid);
}

// Hele regnearket (Uint8Array) → { arknavn: rader } for arkene i wanted som
// finnes. Avviser med en KK_ERR-melding.
function xlsxReadSheets(bytes, wanted) {
  return Promise.resolve().then(function() {
    if (bytes && bytes.length > KK_MAX_BYTES) throw new Error(KK_ERR.tooBig);
    var entries = docxZipEntries(bytes);
    var budget = KK_MAX_UNPACKED;
    var read = function(name) {
      var e = name ? entries[name] : null;
      if (!e) return Promise.resolve(null);
      if (e.encrypted) return Promise.reject(new Error(KK_ERR.locked));
      return docxInflate(bytes.subarray(e.start, e.start + e.csize), e.method, budget).then(function(b) {
        budget -= b.length;
        return _docxDecodeText(b);
      });
    };
    var ctx = {};
    return read('_rels/.rels').then(function(rootRels) {
      var main = _docxRelTarget(rootRels, '', 'officeDocument') || 'xl/workbook.xml';
      if (!entries[main]) throw new Error(KK_ERR.invalid);
      ctx.dir = main.replace(/[^\/]*$/, '');
      ctx.main = main;
      return read(ctx.dir + '_rels/' + main.slice(ctx.dir.length) + '.rels');
    }).then(function(rels) {
      ctx.rels = rels;
      return read(ctx.main);
    }).then(function(wb) {
      ctx.paths = xlsxSheetPaths(wb, ctx.rels, ctx.dir);
      return read(_docxRelTarget(ctx.rels, ctx.dir, 'sharedStrings'));
    }).then(function(sst) {
      var shared = sst ? xlsxSharedStrings(sst) : [];
      var out = {};
      return (wanted || []).reduce(function(chain, name) {
        return chain.then(function() {
          if (!ctx.paths[name]) return null;
          return read(ctx.paths[name]).then(function(x) { if (x != null) out[name] = xlsxSheetRows(x, shared); });
        });
      }, Promise.resolve()).then(function() { return out; });
    });
  }).catch(function(e) { throw _kkErr(e); });
}

// ── Trekkartet ──────────────────────────────────────
function _kkCell(row, i) {
  return (row && i >= 0 && row[i] != null) ? String(row[i]).trim() : '';
}
// Overskriftsraden: den første av de fem første radene der test godtar en celle.
function _kkHeaderRow(rows, test) {
  for (var r = 0; r < Math.min(5, rows.length); r++) {
    if ((rows[r] || []).some(function(v) { return test(String(v || '').trim()); })) return r;
  }
  return -1;
}
// Kolonnen for et trekk: overskriften matches uten hensyn til mellomrom og store/små bokstaver.
function _kkColIndex(row, id) {
  var want = String(id || '').trim().toLowerCase();
  for (var i = 0; i < (row || []).length; i++) if (String(row[i] == null ? '' : row[i]).trim().toLowerCase() === want) return i;
  return -1;
}
// Samme melding som før, med en tilføyelse om hva som mangler.
function _kkFormatErr(detail) {
  return new Error(KK_ERR.format + (detail ? ' ' + detail : ''));
}
function _kkCol(row, re) {
  for (var i = 0; i < (row || []).length; i++) if (re.test(String(row[i] || '').trim())) return i;
  return -1;
}
// Et krav som viser til et annet krav, er uselvstendig.
function kkClaimIsIndependent(text) {
  return !/\bclaims?\s+\d+/i.test(text) && !/\bkrav(?:ene)?\s+\d+/i.test(text);
}
// «[Present] Dokumentet …» → { has: true, why: 'Dokumentet …' }; uten merke: has null.
function _kkStatus(text) {
  var m = /^\s*\[\s*(present|absent)\s*\]\s*/i.exec(text);
  if (!m) return { has: null, why: text };
  return { has: m[1].toLowerCase() === 'present', why: text.slice(m[0].length) };
}
function _kkPlain(text) {
  var t = String(text || '').trim().toLowerCase();
  return t === 'present' ? true : (t === 'absent' ? false : null);
}

// Arkene → { claims, features, target, ind, docs, unknown, missingCols, truncated }. Kaster
// KK_ERR.format (med en tilføyelse om hva som mangler) når trekkene eller analysen ikke finnes.
//   claims:   [{ label: 'K1', name, text, indep, ids: ['F1.1', …] }]
//   features: [{ id, claim (plass i claims), text }]
//   target:   plassen i claims for kravet rangeringen gjelder: kravet med nummer 1, ellers det første
//   ind:      plassene i features for målkravet
//   docs:     [{ rank, pn, title, has, why, unk, inf: [per trekk], c1, c1inf, unkInd }]
//             unk: statusen kunne ikke leses (har da has = false); inf: «utledet» (har da has = true)
//   unknown:  celler uten gjenkjent status; missingCols: trekk uten kolonne i analysen
function kkParseChart(sheets) {
  sheets = sheets || {};
  var cr = sheets[KK_SHEETS.claims];
  var src = sheets[KK_SHEETS.full] || sheets[KK_SHEETS.summary];
  if (!cr) throw _kkFormatErr('Fant ikke arket «' + KK_SHEETS.claims + '».');
  if (!src) throw _kkFormatErr('Fant ikke arket «' + KK_SHEETS.full + '».');
  // Krav og trekk
  var h = _kkHeaderRow(cr, function(v) { return /^feature\s*#?$/i.test(v); });
  if (h < 0) throw _kkFormatErr('Fant ikke kolonnen «Feature #» i arket «' + KK_SHEETS.claims + '».');
  var cClaim = _kkCol(cr[h], /^claim\s*#?$/i), cText = _kkCol(cr[h], /^claim\s*text$/i);
  var cFeat = _kkCol(cr[h], /^feature\s*#?$/i), cDesc = _kkCol(cr[h], /^feature\s*desc/i);
  var claims = [], features = [], seen = Object.create(null), cur = null, truncated = false;
  for (var r = h + 1; r < cr.length; r++) {
    var row = cr[r] || [];
    var cname = _kkCell(row, cClaim);
    if (cname && (!cur || cur.name !== cname)) {
      var num = /(\d+)/.exec(cname);
      var ctext = _kkCell(row, cText);
      cur = { label: 'K' + (num ? num[1] : claims.length + 1), name: cname, text: ctext, indep: kkClaimIsIndependent(ctext), ids: [] };
      claims.push(cur);
    }
    var fid = _kkCell(row, cFeat);
    if (!fid || !cur || seen[fid]) continue;
    if (features.length >= KK_MAX_FEATURES) { truncated = true; break; }
    seen[fid] = true;
    cur.ids.push(fid);
    features.push({ id: fid, claim: claims.length - 1, text: _kkCell(row, cDesc) });
  }
  claims = claims.filter(function(c) { return c.ids.length; });
  features.forEach(function(f) { f.claim = claims.findIndex(function(c) { return c.ids.indexOf(f.id) >= 0; }); });
  if (!features.length) throw _kkFormatErr('Fant ingen trekk i arket «' + KK_SHEETS.claims + '».');
  var target = claims.findIndex(function(c) { return c.label === 'K1'; });
  if (target < 0) target = 0;
  // Dokumentene: analysen (med begrunnelse), og sammendraget som reserve for status
  var isPn = function(v) { return /^publication\s*number$/i.test(v); };
  var sh = _kkHeaderRow(src, isPn);
  if (sh < 0) throw _kkFormatErr('Fant ikke kolonnen «Publication Number» i analysearket.');
  var head = src[sh];
  var cPn = _kkCol(head, /^publication\s*number$/i), cTitle = _kkCol(head, /^title$/i), cRank = _kkCol(head, /^#$/);
  var fcol = features.map(function(f) { return _kkColIndex(head, f.id); });
  var sum = sheets[KK_SHEETS.summary], sumRows = Object.create(null), sumCols = null;
  if (sum && sum !== src) {
    var s2 = _kkHeaderRow(sum, isPn);
    if (s2 >= 0) {
      var sPn = _kkCol(sum[s2], /^publication\s*number$/i);
      sumCols = features.map(function(f) { return _kkColIndex(sum[s2], f.id); });
      for (var q = s2 + 1; q < sum.length; q++) { var p = _kkCell(sum[q], sPn); if (p && !sumRows[p]) sumRows[p] = sum[q]; }
    }
  }
  var missingCols = [];
  features.forEach(function(f, i) { if (fcol[i] < 0 && !(sumCols && sumCols[i] >= 0)) missingCols.push(f.id); });
  var docs = [], pnSeen = Object.create(null), unknown = 0;
  for (var k = sh + 1; k < src.length; k++) {
    var drow = src[k] || [];
    var pn = _kkCell(drow, cPn);
    if (!pn || pnSeen[pn]) continue;
    if (docs.length >= KK_MAX_DOCS) { truncated = true; break; }
    pnSeen[pn] = true;
    var rank = parseFloat(_kkCell(drow, cRank));
    var d = { rank: isFinite(rank) ? rank : docs.length + 1, pn: pn, title: _kkCell(drow, cTitle), has: [], why: [], unk: [], inf: [], c1: 0, c1inf: 0, unkInd: 0 };
    features.forEach(function(f, i) {
      var st = _kkStatus(_kkCell(drow, fcol[i]));
      var has = st.has;
      if (has === null && sumCols && sumCols[i] >= 0 && sumRows[pn]) has = _kkPlain(_kkCell(sumRows[pn], sumCols[i]));
      if (has === null) has = _kkPlain(st.why);
      var unk = has === null;
      if (unk) { unknown++; has = false; }
      var why = /^(present|absent)$/i.test(st.why) ? '' : st.why;
      d.has.push(has);
      d.why.push(why);
      d.unk.push(unk);
      d.inf.push(has && kkInferred(why));
    });
    docs.push(d);
  }
  var chart = { claims: claims, features: features, target: 0, ind: [], docs: docs, unknown: unknown, missingCols: missingCols, truncated: truncated };
  kkApplyTarget(chart, target);
  return chart;
}

// Plassene i claims for de selvstendige kravene.
function kkIndependentClaims(chart) {
  var out = [];
  chart.claims.forEach(function(c, i) { if (c.indep) out.push(i); });
  return out;
}
// Velger kravet rangeringen gjelder og regner om det som hører til det (ind, c1, c1inf, unkInd).
function kkApplyTarget(chart, ti) {
  if (!Number.isInteger(ti) || ti < 0 || ti >= chart.claims.length) return;
  chart.target = ti;
  chart.ind = [];
  chart.features.forEach(function(f, i) { if (f.claim === ti) chart.ind.push(i); });
  chart.docs.forEach(function(d) {
    d.c1 = 0; d.c1inf = 0; d.unkInd = 0;
    chart.ind.forEach(function(i) {
      if (d.has[i]) { d.c1++; if (d.inf[i]) d.c1inf++; }
      if (d.unk[i]) d.unkInd++;
    });
  });
}

// ── Rangering ───────────────────────────────────────
function _kkAllInd(chart, d) { return chart.ind.length > 0 && d.c1 === chart.ind.length; }
// Det D2 tilfører D1: krav 1-trekk D1 mangler; har D1 hele krav 1, de øvrige trekkene D1 mangler.
function kkGain(chart, d1, d2) {
  var all = _kkAllInd(chart, d1), n = 0;
  for (var i = 0; i < chart.features.length; i++) {
    var inInd = chart.features[i].claim === chart.target;
    if ((all ? !inInd : inInd) && !d1.has[i] && d2.has[i]) n++;
  }
  return n;
}
function _kkPair(chart, d1, d2) {
  var u1 = 0, ua = 0;
  for (var i = 0; i < chart.features.length; i++) {
    if (d1.has[i] || d2.has[i]) { ua++; if (chart.features[i].claim === chart.target) u1++; }
  }
  return { d1: d1, d2: d2, u1: u1, ua: ua };
}
// Flest krav 1-trekk samlet, så flest i D1 alene, så flest trekk i alt, så eksportens rekkefølge.
function _kkCmpPair(x, y) {
  return y.u1 - x.u1 || y.d1.c1 - x.d1.c1 || y.ua - x.ua || x.d1.rank - y.d1.rank || x.d2.rank - y.d2.rank;
}
// D1 i et par: dokumentet med flest krav 1-trekk; likt: det som står først i eksporten.
function _kkOrder(a, b) {
  return (a.c1 > b.c1 || (a.c1 === b.c1 && a.rank <= b.rank)) ? [a, b] : [b, a];
}

// De beste parene: bare par der D2 tilfører noe, høyst KK_PER_D1 per D1, KK_TOP i alt.
function kkRankPairs(chart) {
  var docs = chart.docs, pairs = [];
  for (var i = 0; i < docs.length; i++) {
    for (var j = i + 1; j < docs.length; j++) {
      var o = _kkOrder(docs[i], docs[j]);
      if (kkGain(chart, o[0], o[1]) > 0) pairs.push(_kkPair(chart, o[0], o[1]));
    }
  }
  pairs.sort(_kkCmpPair);
  var per = new Map(), out = [];
  for (var k = 0; k < pairs.length && out.length < KK_TOP; k++) {
    var n = per.get(pairs[k].d1) || 0;
    if (n >= KK_PER_D1) continue;
    per.set(pairs[k].d1, n + 1);
    out.push(pairs[k]);
  }
  return out;
}

// De beste D2-ene for en D1 du har valgt selv.
function kkBestD2For(chart, d1) {
  return chart.docs.filter(function(d) { return d !== d1 && kkGain(chart, d1, d) > 0; })
    .map(function(d) { return _kkPair(chart, d1, d); }).sort(_kkCmpPair).slice(0, KK_TOP);
}

// Dokumenter med alle trekkene i krav 1 alene: mulig nyhetshinder.
function kkNoveltyDocs(chart) {
  return chart.docs.filter(function(d) { return _kkAllInd(chart, d); });
}

// Linjen under det valgte paret: målkravets trekk D1 mangler (med ordlyd, og om D2 har
// dem), og de øvrige kravene der D1 + D2 har alle trekkene. D2 kan mangle.
function kkPairSummary(chart, d1, d2) {
  var missing = [];
  chart.ind.forEach(function(i) {
    if (!d1.has[i]) missing.push({ id: chart.features[i].id, text: chart.features[i].text, inD2: !!(d2 && d2.has[i]) });
  });
  var covered = [];
  chart.claims.forEach(function(c, ci) {
    if (ci === chart.target) return;
    var ok = c.ids.every(function(id) {
      var i = chart.features.findIndex(function(f) { return f.id === id; });
      return i >= 0 && (d1.has[i] || (d2 && d2.has[i]));
    });
    if (ok) covered.push(c.label);
  });
  var allDep = chart.claims.every(function(c, ci) { return ci === chart.target || !c.indep; });
  return { missing: missing, covered: covered, coveredLabel: allDep ? 'Avhengige krav' : 'Øvrige krav' };
}

// D1 og D2 samlet, én rad: til stede i et av dem. «Utledet» bare når ingen av dem har trekket direkte.
function kkUnion(chart, d1, d2) {
  var u = { has: [], inf: [], c1: 0 };
  chart.features.forEach(function(f, i) {
    var h1 = !!d1.has[i], h2 = !!(d2 && d2.has[i]);
    var has = h1 || h2;
    u.has.push(has);
    u.inf.push(has && !((h1 && !d1.inf[i]) || (h2 && !d2.inf[i])));
  });
  chart.ind.forEach(function(i) { if (u.has[i]) u.c1++; });
  return u;
}

// ── Mothold ─────────────────────────────────────────
// Motholdet i saken med samme publikasjonsnummer: { id, withdrawn } eller null.
// Står nummeret der to ganger, går et som er i bruk foran et utgått.
function kkMothold(caseDocs, pn) {
  var list = Array.isArray(caseDocs) ? caseDocs : [];
  var live = citedDocIdFor(list.map(function(x) { return x && !x.withdrawn ? x : null; }), pn);
  if (live) return { id: live, withdrawn: false };
  var any = citedDocIdFor(list, pn);
  return any ? { id: any, withdrawn: true } : null;
}
// Navnet på et valgt dokument: motholdsnummeret, ellers «Valg 1»/«Valg 2».
// «D1»/«D2» brukes bare om motholdene i saken, aldri om valget i kravkartet.
function kkDocLabel(caseDocs, pn, n) {
  var m = kkMothold(caseDocs, pn);
  return m ? m.id + (m.withdrawn ? ' (ikke lenger relevant)' : '') : 'Valg ' + n;
}

// Dokumentene i tabellen: valgene øverst, så flest treff i målkravet, så eksportens rekkefølge.
// Et dokument uten treff skjules bare når alle cellene i målkravet er lest (ukjente celler skjules aldri).
function kkTableDocs(chart, d1, d2, hideNoHits, caseDocs) {
  var rest = chart.docs.filter(function(d) { return d !== d1 && d !== d2 && (!hideNoHits || d.c1 > 0 || d.unkInd > 0 || !!kkMothold(caseDocs, d.pn)); });
  rest.sort(function(a, b) { return b.c1 - a.c1 || a.rank - b.rank; });
  return [d1, d2].filter(Boolean).concat(rest);
}
// Hvor mange dokumenter filteret skjuler, og hvor mange av dem som har treff i andre krav.
function kkHiddenInfo(chart, d1, d2, caseDocs) {
  var hidden = 0, other = 0;
  chart.docs.forEach(function(d) {
    if (d === d1 || d === d2 || d.c1 > 0 || d.unkInd > 0 || kkMothold(caseDocs, d.pn)) return;
    hidden++;
    if (chart.features.some(function(f, i) { return f.claim !== chart.target && d.has[i]; })) other++;
  });
  return { hidden: hidden, otherClaims: other };
}

// ── Kopier som tekst ────────────────────────────────
// Linjeskift og dobbelt mellomrom blir ett mellomrom; lengre tekst kuttes med «…».
function _kkCap(text, n) {
  var t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n) + '…' : t;
}
// Ren tekst til rapporten: bare fakta fra eksporten, ingen konklusjon. D2 kan mangle.
var KK_PASSAGE_MAX = 300;
function kkReportText(chart, d1, d2, caseDocs) {
  var n1 = kkDocLabel(caseDocs, d1.pn, 1), n2 = d2 ? kkDocLabel(caseDocs, d2.pn, 2) : '';
  // To publikasjoner av samme mothold (A1 og B1) må kunne skilles i teksten.
  if (n1 === n2) { n1 += ' (Valg 1)'; n2 += ' (Valg 2)'; }
  var cl = chart.claims[chart.target];
  var st = function(d, i) {
    if (d.unk[i]) return 'ukjent status';
    var s = d.has[i] ? (d.inf[i] ? 'finnes (utledet)' : 'finnes') : 'ikke funnet';
    var why = _kkCap(d.why[i], KK_PASSAGE_MAX);
    return why ? s + ' – ' + why : s;
  };
  var L = ['Maskinutkast – ikke en vurdering. Ikke kontrollert mot dokumentene.', '', 'Dokumenter:',
    n1 + ': ' + d1.pn + ', ' + d1.title];
  if (d2) L.push(n2 + ': ' + d2.pn + ', ' + d2.title);
  L.push('', 'Trekk i krav ' + cl.label.replace(/^K/, '') + ':');
  chart.ind.forEach(function(i) {
    L.push(chart.features[i].id + ' ' + chart.features[i].text + ':');
    L.push('  ' + n1 + ': ' + st(d1, i));
    if (d2) L.push('  ' + n2 + ': ' + st(d2, i));
  });
  var miss = chart.ind.filter(function(i) { return !d1.has[i]; }).map(function(i) { return chart.features[i].id + ' ' + chart.features[i].text; });
  L.push('', 'Trekk ' + n1 + ' ikke har: ' + (miss.length ? miss.join('; ') : 'ingen'), '', 'Teknisk effekt:', '', 'Objektivt teknisk problem:', '');
  return L.join('\n');
}

// ── Hint ────────────────────────────────────────────
// Maskinen slutter seg til trekket («inherently», «implicitly» …) i stedet for å
// finne det beskrevet. Et nektende «not» rett foran teller ikke.
var KK_INFER_RE = /\b(inherent(?:ly)?|implicit(?:ly)?|implie[sd]|corresponds? to|necessarily)\b/gi;
// Står det en nekting (not, cannot, isn't, never) høyst tre ord før posisjonen?
// Teksten kan være escapet («isn&#39;t»).
function _kkNegated(text, at) {
  return /(?:\bnot|\bcannot|\bnever|n(?:'|’|&#39;|&#x27;)t)\s+(?:\w+\s+){0,3}$/i.test(text.slice(Math.max(0, at - 48), at));
}
function kkInferred(text) {
  var t = String(text || ''), m;
  KK_INFER_RE.lastIndex = 0;
  while ((m = KK_INFER_RE.exec(t))) {
    if (!_kkNegated(t, m.index)) { KK_INFER_RE.lastIndex = 0; return true; }
  }
  KK_INFER_RE.lastIndex = 0;
  return false;
}
// Uthever ordene i tekst som allerede er escapet (esc), aldri omvendt; et
// nektet ord («not inherently») utheves ikke.
function kkMarkInferred(escaped) {
  var t = String(escaped || '');
  var out = t.replace(KK_INFER_RE, function(w, g, i) {
    return _kkNegated(t, i) ? w : '<mark>' + w + '</mark>';
  });
  KK_INFER_RE.lastIndex = 0;
  return out;
}

// Kolonnebreddene i tabellen (px). Treff-tallet og Publikasjon ligger fast til venstre; tabellen
// er nøyaktig summen av kolonnene, så ingen kolonne presses til null når det er mange trekk.
var KK_COL = { sc: 56, pub: 300, cit: 84, set: 84 };
function kkTableLayout(features) {
  var len = (features || []).reduce(function(m, f) { return Math.max(m, String(f.id || '').length); }, 0);
  var fw = Math.max(32, len * 6 + 10);
  return { fw: fw, pub: KK_COL.pub, width: KK_COL.sc + KK_COL.pub + KK_COL.cit + KK_COL.set + (features || []).length * fw };
}

// Dokumenter med samme tittel (store/små bokstaver og mellomrom likt): mulig
// samme familie. { pn: [andre pn] }; bare et hint, ingenting slås sammen.
function kkSameTitle(chart) {
  var by = Object.create(null), out = Object.create(null);
  chart.docs.forEach(function(d) {
    var t = d.title.toLowerCase().replace(/\s+/g, ' ').trim();
    if (t) (by[t] = by[t] || []).push(d.pn);
  });
  Object.keys(by).forEach(function(t) {
    var l = by[t];
    if (l.length > 1) l.forEach(function(pn) { out[pn] = l.filter(function(x) { return x !== pn; }); });
  });
  return out;
}
