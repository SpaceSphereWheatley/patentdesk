// ── Fanen «Kravkart» ───────────────────────────────
// Viser trekkartet fra den nyeste søkeeksporten i saksmappen (04d-claimchart.js):
// forslag til to dokumenter («Valg 1» og «Valg 2»), og alle dokumentene med ett merke per trekk. Bare et
// hjelpemiddel: ingenting lagres, valget gjelder til saken lukkes.
// Filen hentes fra den lokale serveren eller, uten server, via mappevelgeren.
var _kk = _kkFresh();

function _kkFresh() {
  return { caseId: null, file: null, label: '', status: 'idle', err: '', chart: null, best: [], same: {},
    d1: null, d2: null, mode: 'best', hide: true, showAll: false, featsOpen: true, info: null, why: null, token: 0, active: 0 };
}

// Saken er byttet eller alt data slettet: glem filen og valgene.
function kkResetCase() {
  var t = _kk.token + 1;
  _kk = _kkFresh();
  _kk.token = t;
  var el = document.getElementById('sak-kk');
  if (el) el.innerHTML = '';
}

// Eksporten for saken som er åpen, eller null.
function kkCurrentFile() {
  var cas = _dpActiveCase();
  var listing = cas ? dpFolderListing(cas) : null;
  return kkTabAvailable(cas, listing) ? kkPickChartFile(listing.files) : null;
}

// Henter filen: via serveren, eller via mappen du har valgt i nettleseren.
function _kkReadBytes(cas, name) {
  if (_docServedLocally(window.location)) {
    var url = _docFileUrl(loadDocRoot(), cas.caseNumber, name, window.location);
    return fetch(url, { cache: 'no-store' }).then(function(res) {
      if (!res.ok) throw new Error('Kunne ikke lese filen (' + res.status + ').');
      if ((Number(res.headers.get('Content-Length')) || 0) > KK_MAX_BYTES) throw new Error(KK_ERR.tooBig);
      return _kkReadLimited(res);
    }, function() { throw new Error('Kunne ikke lese filen (ingen kontakt med serveren).'); });
  }
  if (_folderHandle) {
    return readCaseFile(_folderHandle, cas.caseNumber, name, KK_MAX_BYTES).catch(function(e) {
      throw new Error(e && e.message === 'tooBig' ? KK_ERR.tooBig : 'Kunne ikke lese filen fra saksmappen.');
    });
  }
  return Promise.reject(new Error('Saksmappen kan ikke leses.'));
}

// Leser svaret bit for bit og stopper så snart det blir større enn KK_MAX_BYTES
// (også når serveren ikke oppgir størrelsen).
function _kkReadLimited(res) {
  if (!res.body || !res.body.getReader) {
    return res.arrayBuffer().then(function(buf) {
      if (buf.byteLength > KK_MAX_BYTES) throw new Error(KK_ERR.tooBig);
      return new Uint8Array(buf);
    });
  }
  var reader = res.body.getReader(), parts = [], total = 0;
  function pump() {
    return reader.read().then(function(r) {
      if (r.done) {
        var out = new Uint8Array(total), at = 0;
        parts.forEach(function(p) { out.set(p, at); at += p.length; });
        return out;
      }
      total += r.value.length;
      if (total > KK_MAX_BYTES) { reader.cancel(); throw new Error(KK_ERR.tooBig); }
      parts.push(r.value);
      return pump();
    });
  }
  return pump();
}

function _kkLoad(cas, info) {
  var token = ++_kk.token;
  _kk.caseId = cas.id;
  _kk.file = info.name;
  _kk.label = info.label;
  _kk.status = 'loading';
  _kk.chart = null;
  _kk.info = null;
  _kk.why = null;
  kkRender();
  _kkReadBytes(cas, info.name).then(function(bytes) {
    return xlsxReadSheets(bytes, [KK_SHEETS.claims, KK_SHEETS.full, KK_SHEETS.summary]);
  }).then(function(sheets) {
    if (token !== _kk.token) return;
    var chart = kkParseChart(sheets);
    _kk.chart = chart;
    _kk.best = kkRankPairs(chart);
    _kk.same = kkSameTitle(chart);
    _kk.mode = 'best';
    _kk.d1 = null;   // ingenting er valgt før du velger selv
    _kk.d2 = null;
    _kk.status = 'ok';
    kkRender();
  }).catch(function(e) {
    if (token !== _kk.token) return;
    _kk.status = 'error';
    _kk.err = (e && typeof e.message === 'string' && e.message) ? e.message : KK_ERR.invalid;
    kkRender();
  });
}

// Tegner fanen; leser filen først hvis den er ny eller byttet.
function kkRender() {
  var el = document.getElementById('sak-kk');
  if (!el || _dpTab !== 'kk') return;
  var cas = _dpActiveCase();
  var info = kkCurrentFile();
  if (!cas || !info) { el.innerHTML = ''; return; }
  if (_kk.caseId !== cas.id || _kk.file !== info.name) { _kkLoad(cas, info); return; }
  var c = _kk.chart;
  var note = '<p class="kk-note"><b>Maskinforslag – ikke en vurdering.</b><span>Søkeeksport ' + esc(_kk.label) +
    (c ? ' · ' + c.docs.length + ' dokumenter · ' + c.features.length + ' trekk' : '') + '</span>' +
    (c && c.unknown ? '<span title="Vises som en ring med spørsmålstegn i tabellen">' + c.unknown + ' celle' + (c.unknown === 1 ? '' : 'r') + ' uten kjent status</span>' : '') + '</p>';
  if (_kk.status === 'loading') { el.innerHTML = note + '<p class="kk-msg">Leser søkeeksporten …</p>'; return; }
  if (_kk.status === 'error') { el.innerHTML = note + '<p class="kk-msg kk-msg-err" role="alert">' + esc(_kk.err) + '</p>'; return; }
  var warn = '';
  if (c.missingCols.length) warn += '<p class="kk-msg kk-msg-warn">Fant ikke kolonnen for ' + c.missingCols.map(esc).join(', ') + ' i analysearket; cellene vises som uten kjent status.</p>';
  if (c.truncated) warn += '<p class="kk-msg kk-msg-warn">Eksporten er større enn kravkartet viser (høyst ' + KK_MAX_DOCS + ' dokumenter og ' + KK_MAX_FEATURES + ' trekk).</p>';
  if (c.docs.length < 2) {
    el.innerHTML = note + warn + '<p class="kk-msg">Eksporten har ' + (c.docs.length ? 'bare ett dokument' : 'ingen dokumenter') + ', så det er ingen kombinasjoner å vise.</p>' +
      (c.docs.length ? '<section class="kk-card"><h3 class="kk-h">Alle dokumenter</h3>' + _kkTableCardHtml() + '</section>' : '');
    if (c.docs.length) _kkRenderTable();
    return;
  }
  el.innerHTML = note + warn +
    '<div id="kk-banner"></div>' +
    '<section class="kk-card" aria-label="Forslag">' +
    '<div class="kk-sug-head"><div><h3 class="kk-h" id="kk-sug-h"></h3><p class="kk-sub" id="kk-sug-sub"></p></div><span id="kk-target-w"></span></div>' +
    '<div id="kk-mode"></div>' +
    '<div class="kk-line kk-line-head" id="kk-dd-head"><span class="kk-lbl">Forslag</span><span id="kk-labels"></span></div>' +
    '<ul class="kk-dd-list" id="kk-dd-list" role="listbox" tabindex="0" aria-labelledby="kk-sug-h"></ul>' +
    '<button type="button" class="kk-link" id="kk-more" data-kk-more="1" data-feature="kk-show-all"></button>' +
    '<p class="kk-prompt" id="kk-prompt"></p><div class="kk-pair" id="kk-pair"></div></section>' +
    '<section class="kk-card" aria-label="Alle dokumenter"><h3 class="kk-h">Alle dokumenter</h3>' + _kkTableCardHtml() + '</section>';
  _kkRenderPick();
  _kkRenderTable();
}

function _kkTableCardHtml() {
  return '<div class="kk-tools"><span id="kk-count" aria-live="polite"></span>' +
    '<span class="kk-legend"><span><i class="kk-dot kk-y" aria-hidden="true"></i> finnes</span><span><i class="kk-dot kk-h" aria-hidden="true"></i> utledet</span><span><i class="kk-dot kk-n" aria-hidden="true"></i> ikke funnet</span></span></div>' +
    '<div class="kk-info" id="kk-info" aria-live="polite"></div><div class="kk-wrap" id="kk-wrap" tabindex="0" role="region" aria-label="Trekkart, rull for å se flere trekk"><table class="kk-table" id="kk-table"></table></div>';
}

// Kravnummeret rangeringen gjelder (K1 → «1»).
function _kkTno() { return _kk.chart.claims[_kk.chart.target].label.replace(/^K/, ''); }
// Tilstanden til en celle: kk-y (finnes), kk-h (utledet), kk-n (ikke funnet), kk-u (ukjent status).
function _kkCls(d, i) { return d.unk[i] ? 'kk-u' : (d.has[i] ? (d.inf[i] ? 'kk-h' : 'kk-y') : 'kk-n'); }
function _kkStateText(d, i) { return d.unk[i] ? 'ukjent status' : (d.has[i] ? (d.inf[i] ? 'finnes (utledet)' : 'finnes') : 'ikke funnet'); }

// ── Forslag, banner og valgt par ──
function _kkList() {
  if (_kk.mode === 'best') return _kk.best;
  return _kk.d1 ? kkBestD2For(_kk.chart, _kk.d1) : [];
}
function _kkCurIdx(list) {
  if (!_kk.d1 || !_kk.d2) return -1;
  for (var i = 0; i < list.length; i++) if (list[i].d1 === _kk.d1 && list[i].d2 === _kk.d2) return i;
  return -1;
}
function _kkGroups() {
  var c = _kk.chart, out = [];
  c.features.forEach(function(f, i) {
    if (!out.length || out[out.length - 1].claim !== f.claim) out.push({ claim: f.claim, idx: [] });
    out[out.length - 1].idx.push(i);
  });
  return out;
}
function _kkDots(d) {
  var h = '<span class="kk-row" aria-hidden="true">';
  _kkGroups().forEach(function(g, gi) {
    if (gi) h += '<span class="kk-gsep"></span>';
    g.idx.forEach(function(i) { h += '<i class="kk-mini ' + _kkCls(d, i) + '"></i>'; });
  });
  return h + '</span>';
}
function _kkLabels() {
  var c = _kk.chart, h = '<span class="kk-row" aria-hidden="true">';
  _kkGroups().forEach(function(g, gi) {
    if (gi) h += '<span class="kk-gsep"></span>';
    g.idx.forEach(function(i, k) { h += '<span class="kk-klab">' + (k === 0 ? esc(c.claims[g.claim].label) : '') + '</span>'; });
  });
  return h + '</span>';
}
// Motholdsmerket («D2», eller «D3 utgått»); tomt når dokumentet ikke er et mothold.
function _kkMot(d, docs, extra) {
  var m = kkMothold(docs, d.pn);
  if (!m) return '';
  var say = d.pn + ' er allerede i motholdslisten som ' + m.id + (m.withdrawn ? ' (ikke lenger relevant)' : '');
  return '<span class="kk-mot' + (m.withdrawn ? ' is-withdrawn' : '') + '"' + (extra || '') + ' title="Mothold i saken' + (m.withdrawn ? ', ikke lenger relevant' : '') +
    '" aria-label="' + esc(say) + '">' + esc(m.id) + (m.withdrawn ? ' utgått' : '') + '</span>';
}
// Valgmerket. n er 1 eller 2 (CSS-klassene heter fortsatt d1/d2 etter fargene).
function _kkRole(n) { return '<span class="kk-role kk-role-d' + n + '">Valg ' + n + '</span>'; }
// Dokumentlinjen i et forslag. Valgmerket vises først når paret er valgt.
function _kkDocLine(d, n, docs) {
  return '<span class="kk-line"><span class="kk-doc">' + (n ? _kkRole(n) : '') +
    '<span class="kk-pn">' + esc(d.pn) + '</span>' + _kkMot(d, docs) + '<span class="kk-t" title="' + esc(d.title) + '">' + esc(d.title) + '</span></span>' + _kkDots(d) + '</span>';
}
function _kkSpoken(p, docs) {
  var name = function(d) { var m = kkMothold(docs, d.pn); return d.pn + (m ? ' (mothold ' + m.id + (m.withdrawn ? ', ikke lenger relevant' : '') + ')' : ''); };
  return name(p.d1) + ' og ' + name(p.d2) + ': krav ' + _kkTno() + ' ' + p.u1 + ' av ' + _kk.chart.ind.length + ', alle trekk ' + p.ua + ' av ' + _kk.chart.features.length;
}
var KK_SHOWN = 3;   // forslag som vises før «Vis alle»

function _kkRenderPick() {
  var c = _kk.chart, list = _kkList(), idx = _kkCurIdx(list), no = _kkTno(), docs = _kkCaseDocs();
  var $ = function(id) { return document.getElementById(id); };
  // Nyhetsbanner: nøytral farge, og «mulig» fordi trekkartet ikke er en vurdering
  var nov = kkNoveltyDocs(c);
  $('kk-banner').innerHTML = nov.length ? '<div class="kk-x-banner"><b>Mulig nyhetsskadelig – kontroller mot dokumentet:</b>' +
    nov.map(function(d) {
      return '<button type="button" class="kk-x-btn" data-kk-x="' + c.docs.indexOf(d) + '" title="Velg som Valg 1" data-feature="kk-novelty-d1">' + esc(d.pn) + '</button>' + _kkMot(d, docs) +
        (d.c1inf ? '<span>(' + d.c1inf + ' utledet)</span>' : '');
    }).join('') + '<span>' + (nov.indexOf(_kk.d1) >= 0 ? '– ' + esc(_kk.d1.pn) + ' er valgt som Valg 1' : '– klikk for å velge som Valg 1') + '</span></div>' : '';
  // Overskrift og målkrav
  $('kk-sug-h').textContent = 'Størst dekning av krav ' + no;
  $('kk-sug-h').title = 'De ' + KK_TOP + ' beste parene der det andre dokumentet tilfører noe, høyst ' + KK_PER_D1 + ' per førstedokument. Rangert på flest trekk i krav ' + no + ' til sammen, så flest i førstedokumentet alene.';
  $('kk-sug-sub').textContent = 'Rangert på krav ' + no + ' · trekkene finnes i dokumentet; ikke en vurdering av nyhet';
  var inds = kkIndependentClaims(c);
  $('kk-target-w').innerHTML = inds.length > 1 ? '<label class="kk-target">Rangér på <select id="kk-target" data-feature="kk-target">' +
    inds.map(function(ci) { return '<option value="' + ci + '"' + (ci === c.target ? ' selected' : '') + '>' + esc(c.claims[ci].label) + '</option>'; }).join('') + '</select></label>' : '';
  $('kk-mode').innerHTML = _kk.mode === 'best' ? '' : '<div class="kk-mode"><b>Beste Valg 2 for ' + esc(_kk.d1.pn) + '</b>' +
    '<button type="button" class="kk-back" data-kk-back="1" data-feature="kk-back-best">Tilbake til beste kombinasjoner</button></div>';
  $('kk-labels').innerHTML = _kkLabels();
  // Forslagene: de første få, resten bak «Vis alle»
  var shown = (_kk.showAll || idx >= KK_SHOWN) ? list : list.slice(0, KK_SHOWN);
  $('kk-dd-list').innerHTML = shown.length ? shown.map(function(p, i) {
    var sel = i === idx;
    return '<li class="kk-opt" role="option" id="kk-opt-' + i + '" data-kk-opt="' + i + '" aria-selected="' + sel + '" aria-label="' +
      esc((i + 1) + '. ' + _kkSpoken(p, docs)) + '"><span class="kk-opt-n">' + (i + 1) + '</span><span>' + _kkDocLine(p.d1, sel ? 1 : 0, docs) + _kkDocLine(p.d2, sel ? 2 : 0, docs) + '</span></li>';
  }).join('') : '<li class="kk-empty" role="presentation">' + (_kk.d1 ? 'Ingen dokumenter tilfører noe til ' + esc(_kk.d1.pn) + '.' : 'Ingen forslag.') + '</li>';
  var more = $('kk-more');
  more.hidden = list.length <= KK_SHOWN || idx >= KK_SHOWN;
  more.textContent = _kk.showAll ? 'Vis færre' : 'Vis alle ' + list.length + ' forslag';
  _kkDdActive(Math.min(_kk.active, Math.max(0, shown.length - 1)), true);
  $('kk-prompt').textContent = !_kk.d1 ? 'Velg et forslag, eller trykk «1» på en rad i tabellen. Ingenting er valgt ennå.'
    : (!_kk.d2 ? 'Velg Valg 2 i listen, eller trykk «2» på en rad i tabellen.' : '');
  $('kk-prompt').hidden = !!(_kk.d1 && _kk.d2);
  _kkRenderPair();
}

// Valgt par: oppsummering, trekkene med ordlyd, og «Kopier som tekst».
function _kkRenderPair() {
  var el = document.getElementById('kk-pair');
  if (!el) return;
  if (!_kk.d1) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  var c = _kk.chart, d1 = _kk.d1, d2 = _kk.d2, no = _kkTno();
  var s = kkPairSummary(c, d1, d2), docs = _kkCaseDocs();
  var fb = function(id) { return '<button type="button" class="kk-fbtn" data-kk-hf="' + esc(id) + '" data-feature="kk-summary-feature">' + esc(id) + '</button>'; };
  var h = '<div class="kk-pair-head"><b>Valgt: ' + _kkRole(1) + ' ' + esc(d1.pn) + ' ' + _kkMot(d1, docs) + (d2 ? ' + ' + _kkRole(2) + ' ' + esc(d2.pn) + ' ' + _kkMot(d2, docs) : '') + '</b>' +
    '<button type="button" class="kk-copy-btn" id="kk-copy-btn" data-kk-copy="1" data-feature="kk-copy">Kopier som tekst</button></div>' +
    '<div class="kk-summary"><span><b>Trekk Valg 1 ikke har (krav ' + esc(no) + '):</b> ' + (s.missing.length ? s.missing.map(function(m) {
      return '<span class="kk-miss">' + fb(m.id) + ' ' + esc(m.text) + (d2 ? ' → ' + (m.inD2 ? '<span class="kk-ok">finnes i Valg 2</span>' : '<span class="kk-no">ikke funnet i Valg 2</span>') : '') + '</span>';
    }).join('') : 'ingen – Valg 1 har alle trekk i krav ' + esc(no)) + '</span>' +
    (c.claims.length > 1 ? '<span><b>' + esc(s.coveredLabel) + ':</b> trekkene finnes i ' + (d2 ? 'Valg 1 eller Valg 2' : 'Valg 1') + ': ' + (s.covered.length ? s.covered.map(function(l) {
      var ci = c.claims.findIndex(function(k) { return k.label === l; });
      return '<button type="button" class="kk-fbtn" data-kk-hc="' + ci + '" data-feature="kk-summary-claim">' + esc(l) + '</button>';
    }).join(', ') : 'ingen') + '</span>' : '') + '</div>' +
    '<details class="kk-feats"' + (_kk.featsOpen ? ' open' : '') + '><summary data-feature="kk-feats-toggle">Trekk i krav ' + esc(no) + '</summary>' +
    c.ind.map(function(i) {
      var f = c.features[i];
      var dot = function(d, n) { return _kkRole(n) + '<i class="kk-dot ' + _kkCls(d, i) + '" role="img" aria-label="Valg ' + n + ': ' + _kkStateText(d, i) + '"></i>'; };
      return '<div class="kk-feat"><span class="kk-fid">' + esc(f.id) + '</span><span class="kk-ft">' + esc(f.text) + '</span><span class="kk-fd">' + dot(d1, 1) + (d2 ? dot(d2, 2) : '') + '</span></div>';
    }).join('') + '</details>' +
    '<div class="kk-copy" id="kk-copy" hidden><textarea id="kk-copy-text" readonly rows="8" aria-label="Teksten som kopieres"></textarea><p class="kk-msg" id="kk-copy-msg" role="status"></p></div>';
  el.innerHTML = h;
}

// Hvilket element har fokus nå? (så det kan få det igjen etter at fanen er tegnet på nytt)
function _kkFocusKey() {
  var a = document.activeElement;
  if (!a || !a.closest || !a.closest('#sak-kk')) return null;
  if (a.id) return '#' + a.id;
  var d = a.dataset || {};
  if (d.kkSet) return '#kk-table [data-kk-set="' + d.kkSet + '"][data-kk-doc="' + d.kkDoc + '"]';
  if (d.kkX != null) return '[data-kk-x="' + d.kkX + '"]';
  if (d.kkBack) return '[data-kk-back]';
  if (a.closest('#kk-pair')) {
    if (a.tagName === 'SUMMARY') return '#kk-pair summary';
    if (d.kkHf != null) return '#kk-pair [data-kk-hf="' + CSS.escape(d.kkHf) + '"]';
    if (d.kkHc != null) return '#kk-pair [data-kk-hc="' + d.kkHc + '"]';
  }
  if (d.kkHide != null) return '[data-kk-hide]';
  return null;
}
function _kkRefocus(key, doc) {
  if (!key) return;
  var el = document.querySelector('#sak-kk ' + key);
  if (el && !el.disabled) { el.focus(); return; }
  var cell = doc != null ? document.querySelector('#kk-table .kk-cell[data-kk-doc="' + doc + '"]') : null;
  if (cell) cell.focus();
}

function _kkSetD1(d) {
  if (!d) return;
  var fk = _kkFocusKey();
  _kk.mode = 'd1';
  _kk.d1 = d;
  _kk.d2 = null;   // et nytt Valg 1 starter et nytt par
  _kk.active = 0;
  _kkAfterPick(fk, _kk.chart.docs.indexOf(d));
}
function _kkSetD2(d) {
  if (!d || !_kk.d1 || d === _kk.d1) return;
  var fk = _kkFocusKey();
  _kk.d2 = d;
  _kk.active = 0;
  _kkAfterPick(fk, _kk.chart.docs.indexOf(d));
}
function _kkAfterPick(fk, doc) {
  _kk.why = null;
  _kkRenderPick();
  _kkRenderTable();
  _kkRefocus(fk, doc);
}
function _kkBackToBest() {
  var fk = _kkFocusKey();
  _kk.mode = 'best'; _kk.d1 = null; _kk.d2 = null; _kk.active = 0;
  _kkAfterPick(fk && fk.indexOf('kk-back') >= 0 ? '#kk-dd-list' : fk);
}

function _kkDdActive(i, quiet) {
  var ul = document.getElementById('kk-dd-list');
  var items = ul ? ul.querySelectorAll('.kk-opt') : [];
  if (!items.length) { if (ul) ul.removeAttribute('aria-activedescendant'); return; }
  i = Math.max(0, Math.min(items.length - 1, i));
  _kk.active = i;
  for (var k = 0; k < items.length; k++) items[k].classList.toggle('is-active', k === i && document.activeElement === ul);
  ul.setAttribute('aria-activedescendant', 'kk-opt-' + i);
  if (!quiet && items[i].scrollIntoView) items[i].scrollIntoView({ block: 'nearest' });
}
function _kkDdPick(i) {
  var p = _kkList()[i];
  if (!p) return;
  var fk = _kkFocusKey();
  _kk.d1 = p.d1;
  _kk.d2 = p.d2;
  _kk.active = i;
  _kkAfterPick(fk && fk.indexOf('kk-dd-list') >= 0 ? fk : '#kk-dd-list');
}

// Kopier som tekst: teksten vises alltid i et felt (så Ctrl+C virker uansett), og kopieres hvis nettleseren tillater det.
function _kkCopy() {
  if (!_kk.chart || !_kk.d1) return;
  var text = kkReportText(_kk.chart, _kk.d1, _kk.d2, _kkCaseDocs());
  var box = document.getElementById('kk-copy'), ta = document.getElementById('kk-copy-text'), msg = document.getElementById('kk-copy-msg');
  if (!box || !ta || !msg) return;
  box.hidden = false;
  ta.value = text;
  ta.focus();
  ta.select();
  var done = function(ok) {
    msg.textContent = ok ? 'Kopiert til utklippstavlen.' : 'Teksten er markert. Kopier med Ctrl+C.';
  };
  var legacy = function() {
    var ok = false;
    try { ok = !!document.execCommand('copy'); } catch (e) { ok = false; }
    done(ok);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function() { done(true); }, legacy);
  else legacy();
}

// ── Motholdslisten: «+ Legg til» ──
// Dokumentene i saken (motholdslisten); [] når saken ikke har noen.
function _kkCaseDocs() {
  var data = _kk.caseId ? loadSakData(_kk.caseId) : null;
  return data && Array.isArray(data.docs) ? data.docs : [];
}
// Innholdet i cellen: knapp, motholdsmerket når dokumentet allerede er i listen,
// eller «–» når nummeret ikke kan leses som publikasjonsnummer.
function _kkCitedCell(d, di, docs) {
  var mot = _kkMot(d, docs, ' tabindex="-1" data-kk-cited="' + di + '"');
  if (mot) return mot;
  if (!docMatchKey(d.pn)) return '<span class="kk-cit-no" title="Nummeret kan ikke leses som publikasjonsnummer">–</span>';
  return '<button type="button" class="kk-btn" data-kk-cite="' + di + '" data-feature="kk-cite" aria-label="Legg ' + esc(d.pn) + ' til i motholdslisten">+ Legg til</button>';
}
// Tegner motholdsnumrene på nytt overalt (etter «Angre», eller når listen er endret). Tabellen
// tegnes bare på nytt når andre rader skal vises; ellers byttes bare cellene.
function kkRefreshCited() {
  var c = _kk.chart;
  if (!c || !document.getElementById('kk-table')) return;
  var docs = _kkCaseDocs();
  if (document.getElementById('kk-banner')) {
    var fk = _kkFocusKey();
    // Et åpent kopifelt skal bli stående, med teksten oppdatert
    var box = document.getElementById('kk-copy'), old = document.getElementById('kk-copy-text');
    var open = !!box && !box.hidden, before = open ? old.value : '', msg = open ? document.getElementById('kk-copy-msg').textContent : '';
    _kkRenderPick();
    if (open && _kk.d1) {
      var text = kkReportText(c, _kk.d1, _kk.d2, docs);
      document.getElementById('kk-copy').hidden = false;
      document.getElementById('kk-copy-text').value = text;
      document.getElementById('kk-copy-msg').textContent = text === before ? msg : 'Teksten er oppdatert. Kopier på nytt.';
    }
    _kkRefocus(fk);
  }
  var shown = Array.prototype.map.call(document.querySelectorAll('#kk-table td[data-kk-citcell]'), function(td) { return +td.getAttribute('data-kk-citcell'); });
  var want = kkTableDocs(c, _kk.d1, _kk.d2, _kk.hide, docs).map(function(d) { return c.docs.indexOf(d); });
  if (shown.join() !== want.join()) { _kkRenderTable(); return; }
  Array.prototype.forEach.call(document.querySelectorAll('#kk-table td[data-kk-citcell]'), function(td) {
    var di = +td.getAttribute('data-kk-citcell');
    if (c.docs[di]) td.innerHTML = _kkCitedCell(c.docs[di], di, docs);
  });
}
function _kkCite(d, di) {
  if (!d || !_kk.caseId) return;
  // Er listen endret siden tabellen ble tegnet? Da er det ikke noe å legge til: tegn cellene på nytt,
  // uten lagringsvarsel og uten å kaste et Angre som står fra før.
  if (citedDocIdFor(_kkCaseDocs(), d.pn) || !docMatchKey(d.pn)) { kkRefreshCited(); _kkFocusCited(di); return; }
  dispatch('DOC_ADD_FROM_CHART', { id: _kk.caseId, ref: d.pn });
  kkRefreshCited();
  _kkFocusCited(di);
}
function _kkFocusCited(di) {
  var el = document.querySelector('#kk-table [data-kk-cited="' + di + '"]');
  if (el) el.focus();
}

// ── Tabellen ──
function _kkRenderTable() {
  var c = _kk.chart, t = document.getElementById('kk-table');
  if (!t) return;
  var no = _kkTno();
  var citedDocs = _kkCaseDocs();
  var rows = kkTableDocs(c, _kk.d1, _kk.d2, _kk.hide, citedDocs);
  var blockEnd = (_kk.d1 ? 1 : 0) + (_kk.d2 ? 1 : 0);   // valgene øverst; «Valg 1 + 2 sammen» rett etter dem
  var groups = _kkGroups(), first = {};
  groups.forEach(function(g) { first[g.idx[0]] = true; });
  var L = kkTableLayout(c.features);
  t.style.width = L.width + 'px';
  t.style.setProperty('--kk-tw', L.width + 'px');
  var h = '<colgroup><col style="width:' + KK_COL.sc + 'px"><col style="width:' + L.pub + 'px"><col style="width:' + KK_COL.cit + 'px"><col style="width:' + KK_COL.set + 'px">' +
    c.features.map(function() { return '<col style="width:' + L.fw + 'px">'; }).join('') +
    '</colgroup><thead><tr class="kk-hr1"><th class="kk-s1" scope="col"></th><th class="kk-s2"></th><th class="kk-sh"></th><th class="kk-sh"></th>' +
    groups.map(function(g) {
      return '<th class="kk-g kk-c" colspan="' + g.idx.length + '" scope="colgroup"><button type="button" class="kk-hbtn" data-kk-hc="' + g.claim + '" title="Vis kravteksten" data-feature="kk-head-claim">' + esc(c.claims[g.claim].label) + '</button></th>';
    }).join('') + '</tr><tr class="kk-hr2"><th class="kk-s1" scope="col" title="Trekk i krav ' + esc(no) + ' i dokumentet">Krav ' + esc(no) + '</th><th class="kk-s2" scope="col">Publikasjon</th><th class="kk-sh" scope="col" title="Motholdslisten i saken">Mothold</th><th class="kk-sh" scope="col">Valg</th>' +
    c.features.map(function(f, i) {
      return '<th class="kk-c' + (first[i] ? ' kk-g' : '') + '" scope="col" data-kk-col="' + i + '"><button type="button" class="kk-hbtn" data-kk-hf="' + esc(f.id) + '" title="' + esc(f.text) + '" data-feature="kk-head-feature">' + esc(f.id) + '</button></th>';
    }).join('') + '</tr></thead><tbody>';
  if (!rows.length) {
    h += '<tr><td colspan="' + (c.features.length + 4) + '" class="kk-none">Ingen dokumenter har treff i krav ' + esc(no) + '. <button type="button" class="kk-link" data-kk-hide="0" data-feature="kk-hide-nohits">Vis alle dokumentene</button></td></tr>';
  }
  rows.forEach(function(d, ri) {
    var di = c.docs.indexOf(d), role = d === _kk.d1 ? 1 : (d === _kk.d2 ? 2 : 0);
    var same = _kk.same[d.pn];
    var url = espacenetUrl(d.pn);
    h += '<tr class="' + (role ? 'kk-is-d' + role : '') + '"><td class="kk-s1 kk-sc"' + (d.c1inf ? ' title="' + d.c1inf + ' utledet"' : '') + '>' + d.c1 + '/' + c.ind.length + '</td>' +
      '<td class="kk-s2"><div class="kk-pub"><span class="kk-pub-l1">' + (role ? _kkRole(role) : '') +
      (url ? '<a class="kk-pn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" title="Åpne i Espacenet" data-feature="kk-espacenet">' + esc(d.pn) + '</a>' : '<span class="kk-pn">' + esc(d.pn) + '</span>') +
      '</span><span class="kk-pub-t" title="' + esc(d.title) + '">' + esc(d.title) + '</span>' +
      (same ? '<span class="kk-fam">samme tittel som ' + esc(same.join(', ')) + '</span>' : '') + '</div></td>' +
      '<td class="kk-cit" data-kk-citcell="' + di + '">' + _kkCitedCell(d, di, citedDocs) + '</td>' +
      '<td class="kk-set"><button type="button" class="kk-btn" data-kk-set="d1" data-kk-doc="' + di + '" data-feature="kk-set-d1"' + (role === 1 ? ' disabled' : '') + ' aria-label="Velg ' + esc(d.pn) + ' som Valg 1">1</button> ' +
      '<button type="button" class="kk-btn" data-kk-set="d2" data-kk-doc="' + di + '" data-feature="kk-set-d2"' + (role || !_kk.d1 ? ' disabled' : '') + (!_kk.d1 ? ' title="Velg Valg 1 først"' : '') + ' aria-label="Velg ' + esc(d.pn) + ' som Valg 2">2</button></td>' +
      c.features.map(function(f, i) {
        return '<td class="kk-c' + (first[i] ? ' kk-g' : '') + '"><button type="button" class="kk-cell" data-feature="kk-reasoning" tabindex="' + (ri === 0 && i === 0 ? 0 : -1) + '" data-r="' + ri + '" data-c="' + i +
          '" data-kk-doc="' + di + '" aria-pressed="false" aria-label="' + esc(d.pn + ', ' + f.id + ': ' + _kkStateText(d, i)) + '"><i class="kk-dot ' + _kkCls(d, i) + '"></i></button></td>';
      }).join('') + '</tr>';
    if (_kk.d1 && ri === blockEnd - 1) {
      var u = kkUnion(c, _kk.d1, _kk.d2);
      h += '<tr class="kk-union"><td class="kk-s1 kk-sc">' + u.c1 + '/' + c.ind.length + '</td><td class="kk-s2"><div class="kk-pub"><b>' + (_kk.d2 ? 'Valg 1 + 2 sammen' : 'Bare Valg 1') + '</b></div></td><td class="kk-cit"></td><td class="kk-set"></td>' +
        c.features.map(function(f, i) {
          var cls = u.has[i] ? (u.inf[i] ? 'kk-h' : 'kk-y') : 'kk-n';
          return '<td class="kk-c' + (first[i] ? ' kk-g' : '') + '"><i class="kk-dot ' + cls + '" role="img" aria-label="' + esc(f.id + ': ' + (u.has[i] ? (u.inf[i] ? 'finnes (utledet)' : 'finnes') : 'ikke funnet') + ' i Valg 1 eller Valg 2') + '"></i></td>';
        }).join('') + '</tr>';
    }
  });
  t.innerHTML = h + '</tbody>';
  // Skjulte dokumenter: alltid synlig hvor mange, med én vei tilbake
  var cnt = document.getElementById('kk-count');
  if (cnt) {
    var hi = kkHiddenInfo(c, _kk.d1, _kk.d2, citedDocs);
    if (_kk.hide && hi.hidden) {
      cnt.innerHTML = 'Skjuler <b>' + hi.hidden + '</b> dokument' + (hi.hidden === 1 ? '' : 'er') + ' uten treff i krav ' + esc(no) + ' · <button type="button" class="kk-link" data-kk-hide="0" data-feature="kk-hide-nohits">Vis alle</button>' +
        (hi.otherClaims ? ' · ' + hi.otherClaims + ' av dem har treff i andre krav' : '');
    } else if (!_kk.hide && hi.hidden) {
      cnt.innerHTML = 'Viser alle <b>' + c.docs.length + '</b> dokumenter · <button type="button" class="kk-link" data-kk-hide="1" data-feature="kk-hide-nohits">Skjul dokumenter uten treff i krav ' + esc(no) + '</button>';
    } else {
      cnt.textContent = 'Viser alle ' + c.docs.length + ' dokumenter';
    }
  }
  // Er tabellen smalere enn kortet, slutter rammen ved tabellen (ellers står høyre kant åpen).
  // Rammen er to streker bredere enn tabellen, pluss en eventuell rullefelt-søyle.
  var fr = t.parentNode;
  if (fr && fr.id === 'kk-wrap') {
    fr.style.maxWidth = '';
    fr.style.maxWidth = (L.width + 2 + Math.max(0, fr.offsetWidth - fr.clientWidth - 2)) + 'px';
  }
  _kk.why = null;
  _kkRenderInfo();
}

// Tekstfeltet over tabellen: kravteksten eller trekkteksten.
function _kkRenderInfo() {
  var el = document.getElementById('kk-info');
  if (!el) return;
  var c = _kk.chart, i = c ? _kk.info : null;
  if (!i) { el.className = 'kk-info'; el.textContent = 'Klikk en krav- eller trekkoverskrift for teksten, eller en sirkel for begrunnelsen.'; }
  else {
    var h = '<button type="button" class="kk-close" data-kk-iclose="1" data-feature="kk-info-close">Lukk</button>';
    var cl = i.k === 'c' ? c.claims[i.v] : null;
    var f = i.k === 'c' ? null : c.features.filter(function(x) { return x.id === i.v; })[0];
    if (!cl && !f) { _kk.info = null; _kkRenderInfo(); return; }
    if (cl) {
      h += '<b>' + esc(cl.name.replace(/^claim/i, 'Krav')) + '</b> · ' + (cl.indep ? 'selvstendig' : 'uselvstendig') + '<div class="kk-info-text">' + esc(cl.text) + '</div>';
    } else {
      h += '<b>' + esc(f.id) + '</b> · ' + esc(c.claims[f.claim].label) + '<div class="kk-info-text">' + esc(f.text) + '</div>';
    }
    el.className = 'kk-info kk-info-has';
    el.innerHTML = h;
  }
  var t = document.getElementById('kk-table');
  if (!t) return;
  [].forEach.call(t.querySelectorAll('.kk-hbtn'), function(b) {
    var on = !!i && ((i.k === 'c' && b.dataset.kkHc === String(i.v)) || (i.k === 'f' && b.dataset.kkHf === i.v));
    b.classList.toggle('is-on', on);
  });
}
// Lukker tekstboksen. Hadde fokus vært i boksen (knappen forsvinner), går det til overskriften som åpnet den.
function _kkCloseInfo() {
  var hb = document.querySelector('#kk-table .kk-hbtn.is-on');
  var box = document.getElementById('kk-info');
  var inside = !!box && box.contains(document.activeElement);
  _kk.info = null;
  _kkRenderInfo();
  if (inside && hb) hb.focus();
}
function _kkShowInfo(i) {
  _kk.info = (_kk.info && i && _kk.info.k === i.k && _kk.info.v === i.v) ? null : i;
  _kkRenderInfo();
}

// Begrunnelsen: en rad rett under raden du klikket, uten å tegne tabellen på nytt.
function _kkCloseWhy() {
  var t = document.getElementById('kk-table');
  if (!t) return;
  var old = t.querySelector('tr.kk-why');
  if (old) old.remove();
  [].forEach.call(t.querySelectorAll('.kk-hl'), function(x) { x.classList.remove('kk-hl'); });
  var s = t.querySelector('.kk-cell.is-sel');
  if (s) { s.classList.remove('is-sel'); s.setAttribute('aria-pressed', 'false'); }
  _kk.why = null;
}
function _kkOpenWhy(btn) {
  var key = btn.dataset.kkDoc + '|' + btn.dataset.c;
  var was = _kk.why;
  _kkCloseWhy();
  if (was === key) return;
  _kk.why = key;
  var c = _kk.chart, d = c.docs[+btn.dataset.kkDoc], fi = +btn.dataset.c, f = c.features[fi], y = d.has[fi];
  var tr = btn.closest('tr');
  btn.classList.add('is-sel');
  btn.setAttribute('aria-pressed', 'true');
  tr.classList.add('kk-hl');
  var th = document.querySelector('#kk-table th[data-kk-col="' + fi + '"]');
  if (th) th.classList.add('kk-hl');
  var why = d.why[fi];
  var row = document.createElement('tr');
  row.className = 'kk-why';
  row.innerHTML = '<td colspan="' + (c.features.length + 4) + '"><div class="kk-why-box" role="region" aria-label="Begrunnelse for ' + esc(d.pn + ', ' + f.id) + '">' +
    '<button type="button" class="kk-close" data-kk-wclose="1" data-feature="kk-reasoning-close">Lukk</button>' +
    '<span class="kk-why-st ' + (y ? 'kk-ok' : 'kk-neutral') + '">' + (d.unk[fi] ? 'Ukjent status' : (y ? 'Til stede' : 'Ikke funnet')) + '</span>' +
    (d.inf[fi] ? '<span class="kk-tag" title="Maskinen slutter seg til trekket – det er ikke beskrevet direkte">utledet</span>' : '') +
    '<b>' + esc(d.pn) + ' · ' + esc(f.id) + '</b> <span class="kk-muted">' + esc(d.title) + '</span>' +
    '<div class="kk-muted kk-why-f">' + esc(f.text) + '</div>' +
    '<div class="kk-why-text">' + (d.unk[fi] ? '<span class="kk-muted">Statusen i eksporten kunne ikke leses.</span> ' + esc(why) : (why ? (y ? kkMarkInferred(esc(why)) : esc(why)) : '<span class="kk-muted">Ingen begrunnelse i eksporten.</span>')) + '</div></div></td>';
  tr.after(row);
}

// ── Hendelser (én gang, på panelet) ──
(function() {
  var panel = document.getElementById('sak-kk');
  if (!panel) return;
  panel.addEventListener('click', function(e) {
    if (!_kk.chart) return;
    var b = e.target.closest('button, .kk-opt');
    if (!b) return;
    var ds = b.dataset, c = _kk.chart;
    if (ds.kkOpt != null) { _kkDdPick(+ds.kkOpt); return; }
    if (ds.kkMore) { _kk.showAll = !_kk.showAll; _kkRenderPick(); var mb = document.getElementById('kk-more'); if (mb && !mb.hidden) mb.focus(); return; }
    if (ds.kkBack) { _kkBackToBest(); return; }
    if (ds.kkCopy) { _kkCopy(); return; }
    if (ds.kkHide != null) {
      var fk = _kkFocusKey();
      _kk.hide = ds.kkHide === '1';
      _kkRenderTable();
      _kkRefocus(fk === null ? null : '[data-kk-hide]');
      return;
    }
    if (ds.kkCite != null) { _kkCite(c.docs[+ds.kkCite], +ds.kkCite); return; }
    if (ds.kkX != null) { _kkSetD1(c.docs[+ds.kkX]); return; }
    if (ds.kkHc != null) { _kkShowInfo({ k: 'c', v: +ds.kkHc }); return; }
    if (ds.kkHf != null) { _kkShowInfo({ k: 'f', v: ds.kkHf }); return; }
    if (ds.kkIclose) { _kkCloseInfo(); return; }
    if (ds.kkWclose) { _kkCloseWhy(); return; }
    if (b.classList.contains('kk-cell')) { _kkOpenWhy(b); return; }
    if (ds.kkSet === 'd1') { _kkSetD1(c.docs[+ds.kkDoc]); return; }
    if (ds.kkSet === 'd2') _kkSetD2(c.docs[+ds.kkDoc]);
  });
  panel.addEventListener('change', function(e) {
    if (!_kk.chart) return;
    if (e.target.id === 'kk-target') {
      kkApplyTarget(_kk.chart, +e.target.value);
      _kk.best = kkRankPairs(_kk.chart);
      _kk.info = null; _kk.showAll = false; _kk.active = 0;
      _kkRenderPick();
      _kkRenderTable();
      var sel = document.getElementById('kk-target');
      if (sel) sel.focus();
    }
  });
  // «Trekk i krav N» åpen eller lukket huskes til neste tegning
  panel.addEventListener('toggle', function(e) {
    if (e.target && e.target.classList && e.target.classList.contains('kk-feats')) _kk.featsOpen = e.target.open;
  }, true);
  panel.addEventListener('focusin', function(e) { if (e.target.id === 'kk-dd-list') _kkDdActive(_kk.active, true); });
  panel.addEventListener('focusout', function(e) { if (e.target.id === 'kk-dd-list') { var a = e.target.querySelector('.is-active'); if (a) a.classList.remove('is-active'); } });
  panel.addEventListener('keydown', function(e) {
    var t = e.target;
    if (t.id === 'kk-dd-list') {
      var n = t.querySelectorAll('.kk-opt').length, k = e.key;
      if (k === 'ArrowDown') _kkDdActive(_kk.active + 1);
      else if (k === 'ArrowUp') _kkDdActive(_kk.active - 1);
      else if (k === 'Home') _kkDdActive(0);
      else if (k === 'End') _kkDdActive(n - 1);
      else if (k === 'Enter' || k === ' ') _kkDdPick(_kk.active);
      else return;
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && (_kk.why || _kk.info)) {
      var cell = _kk.why ? document.querySelector('#kk-table .kk-cell.is-sel') : null;
      if (_kk.why) _kkCloseWhy(); else _kkCloseInfo();
      if (cell) cell.focus();
      e.preventDefault();
      return;
    }
    if (!t.classList || !t.classList.contains('kk-cell')) return;
    var r = +t.dataset.r, col = +t.dataset.c, nr = r, nc = col;
    if (e.key === 'ArrowRight') nc++;
    else if (e.key === 'ArrowLeft') nc--;
    else if (e.key === 'ArrowDown') nr++;
    else if (e.key === 'ArrowUp') nr--;
    else if (e.key === 'Home') nc = 0;
    else if (e.key === 'End') nc = _kk.chart.features.length - 1;
    else return;
    var next = document.querySelector('#kk-table .kk-cell[data-r="' + nr + '"][data-c="' + nc + '"]');
    if (next) { t.tabIndex = -1; next.tabIndex = 0; next.focus(); }
    e.preventDefault();
  });
})();
