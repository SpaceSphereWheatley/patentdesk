// ── Fanen «Kravkart» ───────────────────────────────
// Viser trekkartet fra den nyeste søkeeksporten i saksmappen (04d-claimchart.js):
// forslag til D1 + D2, og alle dokumentene med ett merke per trekk. Bare et
// hjelpemiddel: ingenting lagres, valget av D1/D2 gjelder til saken lukkes.
// Filen hentes fra den lokale serveren eller, uten server, via mappevelgeren.
var _kk = _kkFresh();

function _kkFresh() {
  return { caseId: null, file: null, label: '', status: 'idle', err: '', chart: null, best: [], same: {},
    d1: null, d2: null, mode: 'best', hide: true, info: null, why: null, token: 0, ddOpen: false, active: 0 };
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
    _kk.d1 = _kk.best.length ? _kk.best[0].d1 : (chart.docs[0] || null);
    _kk.d2 = _kk.best.length ? _kk.best[0].d2 : (chart.docs[1] || null);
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
  var note = '<div class="kk-note"><b>Maskinforslag – ikke en vurdering.</b><span>Søkeeksport ' + esc(_kk.label) +
    (_kk.chart ? ' · ' + _kk.chart.docs.length + ' dokumenter · ' + _kk.chart.features.length + ' trekk' : '') +
    '</span><span>Publiseringsdatoer må kontrolleres manuelt.</span></div>';
  if (_kk.status === 'loading') { el.innerHTML = note + '<p class="kk-msg">Leser søkeeksporten …</p>'; return; }
  if (_kk.status === 'error') { el.innerHTML = note + '<p class="kk-msg kk-msg-err" role="alert">' + esc(_kk.err) + '</p>'; return; }
  var c = _kk.chart;
  var warn = '';
  if (c.unknown) warn += '<p class="kk-msg kk-msg-warn">' + c.unknown + ' celle' + (c.unknown === 1 ? '' : 'r') + ' uten kjent status regnes som «ikke funnet».</p>';
  if (c.truncated) warn += '<p class="kk-msg kk-msg-warn">Eksporten er større enn kravkartet viser (høyst ' + KK_MAX_DOCS + ' dokumenter og ' + KK_MAX_FEATURES + ' trekk).</p>';
  if (c.docs.length < 2) {
    el.innerHTML = note + warn + '<p class="kk-msg">Eksporten har ' + (c.docs.length ? 'bare ett dokument' : 'ingen dokumenter') + ', så det er ingen kombinasjoner å vise.</p>' +
      (c.docs.length ? '<section class="kk-card"><h3 class="kk-h">Alle dokumenter</h3>' + _kkTableCardHtml() + '</section>' : '');
    if (c.docs.length) _kkRenderTable();
    return;
  }
  el.innerHTML = note + warn +
    '<section class="kk-card" aria-label="Kombinasjon"><h3 class="kk-h">Kombinasjon</h3><div id="kk-banner"></div>' +
    '<div class="kk-pick"><div class="kk-ddw"><span class="kk-lbl" id="kk-dd-lbl"></span><div class="kk-dd">' +
    '<button type="button" class="kk-dd-btn" id="kk-dd-btn" aria-haspopup="listbox" aria-expanded="false" data-feature="kk-dropdown"></button>' +
    '<div class="kk-dd-pop" id="kk-dd-pop" hidden><div class="kk-dd-head" id="kk-dd-head"></div>' +
    '<ul class="kk-dd-list" id="kk-dd-list" role="listbox" tabindex="-1" aria-labelledby="kk-dd-lbl"></ul></div></div></div>' +
    '<div class="kk-manual"><label><span class="kk-lbl">D1 (velg selv)</span><select id="kk-d1" data-feature="kk-pick-d1"></select></label>' +
    '<label><span class="kk-lbl">D2</span><select id="kk-d2" data-feature="kk-pick-d2"></select></label></div></div>' +
    '<div class="kk-summary" id="kk-summary"></div></section>' +
    '<section class="kk-card" aria-label="Alle dokumenter"><h3 class="kk-h">Alle dokumenter</h3>' + _kkTableCardHtml() + '</section>';
  _kkRenderPick();
  _kkRenderTable();
}

function _kkTableCardHtml() {
  return '<div class="kk-tools"><label><input type="checkbox" id="kk-hide"' + (_kk.hide ? ' checked' : '') +
    ' data-feature="kk-hide-nohits"> Skjul dokumenter uten treff i krav 1</label><span id="kk-count"></span>' +
    '<span class="kk-legend"><span><i class="kk-dot kk-y" aria-hidden="true"></i> til stede</span><span><i class="kk-dot kk-n" aria-hidden="true"></i> ikke funnet</span></span></div>' +
    '<div class="kk-info" id="kk-info" aria-live="polite"></div><div class="kk-wrap" id="kk-wrap"><table class="kk-table" id="kk-table"></table></div>';
}

// ── Kombinasjon: banner, nedtrekksliste, manuelle valg, oppsummering ──
function _kkList() {
  return _kk.mode === 'best' ? _kk.best : kkBestD2For(_kk.chart, _kk.d1);
}
function _kkCurIdx(list) {
  for (var i = 0; i < list.length; i++) if (list[i].d1 === _kk.d1 && list[i].d2 === _kk.d2) return i;
  return -1;
}
function _kkX1(d) {
  return kkNoveltyDocs(_kk.chart).indexOf(d) >= 0 ? '<span class="kk-x1">alle trekk i krav 1</span>' : '';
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
    g.idx.forEach(function(i) { h += '<i class="kk-mini ' + (d.has[i] ? 'kk-y' : 'kk-n') + '"></i>'; });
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
function _kkDocLine(d, role) {
  return '<span class="kk-line"><span class="kk-doc"><span class="kk-role kk-role-' + role.toLowerCase() + '">' + role + '</span>' +
    '<span class="kk-pn">' + esc(d.pn) + '</span>' + _kkX1(d) + '<span class="kk-t" title="' + esc(d.title) + '">' + esc(d.title) + '</span></span>' + _kkDots(d) + '</span>';
}
function _kkSpoken(p) {
  return p.d1.pn + ' og ' + p.d2.pn + ': krav 1 ' + p.u1 + ' av ' + _kk.chart.ind.length + ', alle trekk ' + p.ua + ' av ' + _kk.chart.features.length;
}
function _kkPairOf(d1, d2) {
  var p = { d1: d1, d2: d2, u1: 0, ua: 0 };
  _kk.chart.features.forEach(function(f, i) { if (d1.has[i] || d2.has[i]) { p.ua++; if (f.claim === 0) p.u1++; } });
  return p;
}

function _kkRenderPick() {
  var c = _kk.chart, list = _kkList(), idx = _kkCurIdx(list);
  // Nyhetsbanner
  var nov = kkNoveltyDocs(c);
  document.getElementById('kk-banner').innerHTML = nov.length ? '<div class="kk-x-banner"><b>Mulig nyhetshinder for krav 1:</b>' +
    nov.map(function(d) { return '<button type="button" class="kk-x-btn" data-kk-x="' + c.docs.indexOf(d) + '" title="Sett som D1" data-feature="kk-novelty-d1">' + esc(d.pn) + '</button>'; }).join('') +
    '<span>– klikk for å sette som D1</span></div>' : '';
  // Nedtrekkslisten
  document.getElementById('kk-dd-lbl').textContent = _kk.mode === 'best' ? 'Beste kombinasjon' : 'Beste D2 for valgt D1';
  document.getElementById('kk-dd-head').innerHTML = '<span class="kk-dd-mode">' + (_kk.mode === 'best'
    ? '<span>Topp ' + KK_TOP + ' · høyst ' + KK_PER_D1 + ' per D1 · bare par der D2 tilfører noe</span>'
    : '<span>Beste D2 for ' + esc(_kk.d1.pn) + '</span><button type="button" class="kk-back" data-kk-back="1" data-feature="kk-back-best">Tilbake til beste kombinasjoner</button>') +
    '</span><span class="kk-line kk-line-head"><span></span>' + _kkLabels() + '</span>';
  document.getElementById('kk-dd-list').innerHTML = list.length ? list.map(function(p, i) {
    return '<li class="kk-opt" role="option" id="kk-opt-' + i + '" data-kk-opt="' + i + '" aria-selected="' + (i === idx) + '" aria-label="' +
      esc((i + 1) + '. ' + _kkSpoken(p)) + '"><span class="kk-opt-n">' + (i + 1) + '.</span><span>' + _kkDocLine(p.d1, 'D1') + _kkDocLine(p.d2, 'D2') + '</span></li>';
  }).join('') : '<li class="kk-empty" role="presentation">Ingen dokumenter tilfører noe til ' + esc(_kk.d1.pn) + '.</li>';
  var btn = document.getElementById('kk-dd-btn');
  var cur = _kkPairOf(_kk.d1, _kk.d2);
  btn.innerHTML = (idx < 0 ? '<span class="kk-opt-n">–</span><span><span class="kk-own">Eget valg</span>' : '<span class="kk-opt-n">' + (idx + 1) + '.</span><span>') +
    _kkDocLine(_kk.d1, 'D1') + _kkDocLine(_kk.d2, 'D2') + '</span>';
  btn.setAttribute('aria-label', (_kk.mode === 'best' ? 'Beste kombinasjon' : 'Beste D2 for valgt D1') + ', ' + (idx < 0 ? 'eget valg: ' : (idx + 1) + '. ') + _kkSpoken(cur));
  // Manuelle valg: D2 kan aldri være D1
  var sorted = c.docs.slice().sort(function(a, b) { return b.c1 - a.c1 || a.rank - b.rank; });
  var opt = function(d, sel) {
    var t = d.pn + ' (' + d.c1 + '/' + c.ind.length + (d.c1 === c.ind.length && c.ind.length ? ' · alle trekk i krav 1' : '') + ') – ' + d.title;
    return '<option value="' + c.docs.indexOf(d) + '"' + (sel ? ' selected' : '') + '>' + esc(t.length > 90 ? t.slice(0, 89) + '…' : t) + '</option>';
  };
  document.getElementById('kk-d1').innerHTML = sorted.map(function(d) { return opt(d, d === _kk.d1); }).join('');
  document.getElementById('kk-d2').innerHTML = sorted.filter(function(d) { return d !== _kk.d1; }).map(function(d) { return opt(d, d === _kk.d2); }).join('');
  // Oppsummering
  var s = kkPairSummary(c, _kk.d1, _kk.d2);
  var fb = function(id) { return '<button type="button" class="kk-fbtn" data-kk-hf="' + esc(id) + '" data-feature="kk-summary-feature">' + esc(id) + '</button>'; };
  document.getElementById('kk-summary').innerHTML =
    '<span><b>Mangler i D1 (krav 1):</b> ' + (s.missing.length ? s.missing.map(function(m) {
      return fb(m.id) + ' → ' + (m.inD2 ? '<span class="kk-ok">i D2 ✓</span>' : '<span class="kk-no">ikke i D2 ✗</span>');
    }).join(', ') : 'ingen – D1 har alle trekk i krav 1') + '</span>' +
    (c.claims.length > 1 ? '<span><b>' + esc(s.coveredLabel) + ' dekket av D1+D2:</b> ' + (s.covered.length ? s.covered.map(function(l) {
      var ci = c.claims.findIndex(function(k) { return k.label === l; });
      return '<button type="button" class="kk-fbtn" data-kk-hc="' + ci + '" data-feature="kk-summary-claim">' + esc(l) + '</button>';
    }).join(', ') : 'ingen') + '</span>' : '');
}

function _kkSetD1(d) {
  if (!d) return;
  _kk.mode = 'd1';
  _kk.d1 = d;
  var l = kkBestD2For(_kk.chart, d);
  if (l.length) _kk.d2 = l[0].d2;
  else if (_kk.d2 === d) _kk.d2 = _kk.chart.docs.filter(function(x) { return x !== d; })[0];
  _kkAfterPick();
}
function _kkSetD2(d) {
  if (!d || d === _kk.d1) return;
  _kk.d2 = d;
  _kkAfterPick();
}
function _kkAfterPick() {
  _kk.why = null;
  _kkRenderPick();
  _kkRenderTable();
}

function _kkDdOpen(open) {
  var pop = document.getElementById('kk-dd-pop'), btn = document.getElementById('kk-dd-btn');
  if (!pop || !btn) return;
  _kk.ddOpen = open;
  pop.hidden = !open;
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    var list = _kkList();
    _kkDdActive(Math.max(0, _kkCurIdx(list)));
    document.getElementById('kk-dd-list').focus();
  }
}
function _kkDdActive(i) {
  var ul = document.getElementById('kk-dd-list');
  var items = ul ? ul.querySelectorAll('.kk-opt') : [];
  if (!items.length) { if (ul) ul.removeAttribute('aria-activedescendant'); return; }
  i = Math.max(0, Math.min(items.length - 1, i));
  _kk.active = i;
  for (var k = 0; k < items.length; k++) items[k].classList.toggle('is-active', k === i);
  ul.setAttribute('aria-activedescendant', 'kk-opt-' + i);
  if (items[i].scrollIntoView) items[i].scrollIntoView({ block: 'nearest' });
}
function _kkDdPick(i) {
  var p = _kkList()[i];
  if (!p) return;
  _kk.d1 = p.d1;
  _kk.d2 = p.d2;
  _kkDdOpen(false);
  _kkAfterPick();
  var btn = document.getElementById('kk-dd-btn');
  if (btn) btn.focus();
}

// ── Tabellen ──
function _kkRenderTable() {
  var c = _kk.chart, t = document.getElementById('kk-table');
  if (!t) return;
  var rows = kkTableDocs(c, _kk.d1, _kk.d2, _kk.hide);
  var groups = _kkGroups(), first = {};
  groups.forEach(function(g) { first[g.idx[0]] = true; });
  var L = kkTableLayout(c.features);
  t.style.width = L.width + 'px';
  t.style.setProperty('--kk-tw', L.width + 'px');
  var h = '<colgroup><col style="width:' + KK_COL.rank + 'px"><col style="width:' + L.pub + 'px"><col style="width:' + KK_COL.set + 'px">' +
    c.features.map(function() { return '<col style="width:' + L.fw + 'px">'; }).join('') +
    '<col style="width:' + KK_COL.sum + 'px"></colgroup><thead><tr><th class="kk-s1" scope="col"></th><th class="kk-s2"></th><th></th>' +
    groups.map(function(g) {
      return '<th class="kk-g kk-c" colspan="' + g.idx.length + '" scope="colgroup"><button type="button" class="kk-hbtn" data-kk-hc="' + g.claim + '" title="Vis kravteksten" data-feature="kk-head-claim">' + esc(c.claims[g.claim].label) + '</button></th>';
    }).join('') + '<th class="kk-g"></th></tr><tr><th class="kk-s1" scope="col">Rang</th><th class="kk-s2" scope="col">Publikasjon</th><th scope="col">Sett som</th>' +
    c.features.map(function(f, i) {
      return '<th class="kk-c' + (first[i] ? ' kk-g' : '') + '" scope="col" data-kk-col="' + i + '"><button type="button" class="kk-hbtn" data-kk-hf="' + esc(f.id) + '" title="' + esc(f.text) + '" data-feature="kk-head-feature">' + esc(f.id) + '</button></th>';
    }).join('') + '<th class="kk-g kk-c" scope="col">Krav 1</th></tr></thead><tbody>';
  rows.forEach(function(d, ri) {
    var di = c.docs.indexOf(d), role = d === _kk.d1 ? 'D1' : (d === _kk.d2 ? 'D2' : '');
    var same = _kk.same[d.pn];
    var url = espacenetUrl(d.pn);
    h += '<tr class="' + (role === 'D1' ? 'kk-is-d1' : role === 'D2' ? 'kk-is-d2' : '') + '"><td class="kk-s1">' + esc(String(d.rank)) + '</td>' +
      '<td class="kk-s2"><span class="kk-doc">' + (role ? '<span class="kk-role kk-role-' + role.toLowerCase() + '">' + role + '</span>' : '') +
      (url ? '<a class="kk-pn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" title="Åpne i Espacenet" data-feature="kk-espacenet">' + esc(d.pn) + '</a>' : '<span class="kk-pn">' + esc(d.pn) + '</span>') +
      _kkX1(d) + '<span class="kk-t" title="' + esc(d.title) + '">' + esc(d.title) + '</span></span>' +
      (same ? '<span class="kk-fam">samme tittel som ' + esc(same.join(', ')) + '</span>' : '') + '</td>' +
      '<td class="kk-set"><button type="button" class="kk-btn" data-kk-set="d1" data-kk-doc="' + di + '" data-feature="kk-set-d1"' + (role === 'D1' ? ' disabled' : '') + ' aria-label="Sett ' + esc(d.pn) + ' som D1">D1</button> ' +
      '<button type="button" class="kk-btn" data-kk-set="d2" data-kk-doc="' + di + '" data-feature="kk-set-d2"' + (role ? ' disabled' : '') + ' aria-label="Sett ' + esc(d.pn) + ' som D2">D2</button></td>' +
      c.features.map(function(f, i) {
        var y = d.has[i];
        return '<td class="kk-c' + (first[i] ? ' kk-g' : '') + '"><button type="button" class="kk-cell" data-feature="kk-reasoning" tabindex="' + (ri === 0 && i === 0 ? 0 : -1) + '" data-r="' + ri + '" data-c="' + i +
          '" data-kk-doc="' + di + '" aria-pressed="false" aria-label="' + esc(d.pn + ', ' + f.id + ': ' + (y ? 'til stede' : 'ikke funnet')) + '"><i class="kk-dot ' + (y ? 'kk-y' : 'kk-n') + '"></i></button></td>';
      }).join('') + '<td class="kk-c kk-g">' + d.c1 + '/' + c.ind.length + '</td></tr>';
  });
  t.innerHTML = h + '</tbody>';
  var cnt = document.getElementById('kk-count');
  if (cnt) cnt.textContent = 'Viser ' + rows.length + ' av ' + c.docs.length;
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
    '<span class="kk-why-st ' + (y ? 'kk-ok' : 'kk-no') + '">' + (y ? 'Til stede' : 'Ikke funnet') + '</span>' +
    (y && kkInferred(why) ? '<span class="kk-tag" title="Maskinen slutter seg til trekket – det er ikke beskrevet direkte">utledet</span>' : '') +
    '<b>' + esc(d.pn) + ' · ' + esc(f.id) + '</b> <span class="kk-muted">' + esc(d.title) + '</span>' +
    '<div class="kk-muted kk-why-f">' + esc(f.text) + '</div>' +
    '<div class="kk-why-text">' + (why ? (y ? kkMarkInferred(esc(why)) : esc(why)) : '<span class="kk-muted">Ingen begrunnelse i eksporten.</span>') + '</div></div></td>';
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
    if (b.id === 'kk-dd-btn') { _kkDdOpen(!_kk.ddOpen); return; }
    if (ds.kkOpt != null) { _kkDdPick(+ds.kkOpt); return; }
    if (ds.kkBack) { _kk.mode = 'best'; if (_kk.best.length) { _kk.d1 = _kk.best[0].d1; _kk.d2 = _kk.best[0].d2; } _kkDdOpen(false); _kkAfterPick(); return; }
    if (ds.kkX != null) { _kkSetD1(c.docs[+ds.kkX]); return; }
    if (ds.kkHc != null) { _kkShowInfo({ k: 'c', v: +ds.kkHc }); return; }
    if (ds.kkHf != null) { _kkShowInfo({ k: 'f', v: ds.kkHf }); return; }
    if (ds.kkIclose) { _kk.info = null; _kkRenderInfo(); return; }
    if (ds.kkWclose) { _kkCloseWhy(); return; }
    if (b.classList.contains('kk-cell')) { _kkOpenWhy(b); return; }
    if (ds.kkSet === 'd1') { _kkSetD1(c.docs[+ds.kkDoc]); return; }
    if (ds.kkSet === 'd2') _kkSetD2(c.docs[+ds.kkDoc]);
  });
  panel.addEventListener('change', function(e) {
    if (!_kk.chart) return;
    if (e.target.id === 'kk-d1') _kkSetD1(_kk.chart.docs[+e.target.value]);
    else if (e.target.id === 'kk-d2') _kkSetD2(_kk.chart.docs[+e.target.value]);
    else if (e.target.id === 'kk-hide') { _kk.hide = e.target.checked; _kkRenderTable(); }
  });
  panel.addEventListener('keydown', function(e) {
    var t = e.target;
    if (t.id === 'kk-dd-list') {
      var n = _kkList().length, k = e.key;
      if (k === 'ArrowDown') _kkDdActive(_kk.active + 1);
      else if (k === 'ArrowUp') _kkDdActive(_kk.active - 1);
      else if (k === 'Home') _kkDdActive(0);
      else if (k === 'End') _kkDdActive(n - 1);
      else if (k === 'Enter' || k === ' ') _kkDdPick(_kk.active);
      else if (k === 'Escape') { _kkDdOpen(false); document.getElementById('kk-dd-btn').focus(); }
      else if (k === 'Tab') { _kkDdOpen(false); return; }
      else return;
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
  document.addEventListener('click', function(e) {
    if (_kk.ddOpen && !e.target.closest('.kk-dd')) _kkDdOpen(false);
  });
})();
