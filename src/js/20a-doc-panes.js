// ── Dokumentpaneler: fanen «Dokumenter» ─────────────
// Tegner kravpanelet og 1–5 PDF-paneler på saksiden. Hvilke filer som havner
// hvor, avgjøres av de rene funksjonene docSlotAssign og docPaneUrl
// (test/docPanes.test.js); her er bare DOM og hendelser. Oppsettet (antall,
// kravpanelets side og bredde, plassregler, panelbredder) ligger i docLayout.
var _dpTab    = 'overview';        // 'overview' | 'docs' | 'kk'
var _dpCaseId = null;
var _dpManual = _dpNoPicks(); // filnavn valgt for hånd, per panel; gjelder bare denne saken (navn, ikke plass i listen, så slette/legge til filer ikke flytter valget)
var _dpBuilt  = false;
var _dpDrag   = null;

function _dpActiveCase() {
  return activeSakId && cases.find(function(c) { return c.id === activeSakId; }) || null;
}

// Saksiden ble tegnet. Bytter vi sak, starter vi på Oversikt med tomme filvalg.
function dpOnSakRendered(id) {
  var syncKey = _dpFolderKey(cases.find(function(c) { return c.id === id; }));
  if (syncKey && _folderSyncKey !== syncKey) { _folderSyncKey = syncKey; dpSyncFolder(id); }
  if (id !== _dpCaseId) {
    _dpCaseId = id;
    _dpManual = _dpNoPicks();
    _dpTab = 'overview';
    _dpResetFrames();
    kkResetCase();
    _dpFolderNote(false);
  }
  dpApplyTab();
  dpUpdateFolderButton();
  if (_dpTab === 'docs') renderDocPanes();
}

// Alt data er slettet: tilbake til start, så ingen PDF fra de slettede sakene
// blir stående lastet og innstillingsfeltene viser reglene som faktisk gjelder.
function dpReset() {
  _folderListing = {};
  _folderSyncKey = null;
  _dpCaseId = null;
  _dpManual = _dpNoPicks();
  _dpTab = 'overview';
  _dpResetFrames();
  kkResetCase();
  dpApplyTab();
  _dpFillRuleInputs();
}

function _dpNoPicks() {
  var a = [];
  for (var i = 0; i < DOC_PANE_MAX; i++) a.push(null);
  return a;
}

function _dpResetFrames() {
  for (var i = 0; i < DOC_PANE_MAX; i++) {
    var f = document.getElementById('dp-frame-' + i);
    if (f) { f.removeAttribute('src'); f.hidden = true; f.dataset.url = ''; }
  }
}

// Sidemenyen trekkes inn i fokus, og kommer tilbake når du avslutter fokus eller
// forlater saken — bare hvis det var vi som trakk den inn. Valget i menyen
// (pt_drawer_collapsed) røres ikke.
var _dpDrawerAuto = false;
var _dpWasFocus = false;
function _dpDrawerSet(collapse) {
  var drawer = document.getElementById('main-drawer');
  var btn = document.getElementById('drawer-toggle-btn');
  if (!drawer) return;
  if (collapse && !drawer.classList.contains('collapsed')) {
    drawer.classList.add('collapsed');
    _dpDrawerAuto = true;
  } else if (!collapse && _dpDrawerAuto) {
    drawer.classList.remove('collapsed');
    _dpDrawerAuto = false;
  } else {
    return;
  }
  if (btn) {
    var c = drawer.classList.contains('collapsed');
    btn.innerHTML = c ? '&#8250;' : '&#8249;';
    btn.title = c ? 'Vis navigasjon' : 'Skjul navigasjon';
  }
  // Festeregelen til rundeskuffen avhenger av sidemenyens bredde: sjekk på nytt
  // når overgangen er ferdig, som ved et vanlig trykk på menyknappen.
  setTimeout(function() {
    if (typeof _roundDrawer !== 'undefined' && _roundDrawer.open) renderRoundDrawer();
  }, 450);
}

// Dokumentflaten får resten av vinduet under toppfeltet.
function _dpFitHeight() {
  var body = document.getElementById('dp-body');
  if (!body || body.hidden || _dpTab !== 'docs') return;
  var top = body.getBoundingClientRect().top;
  body.style.height = Math.max(360, Math.floor(window.innerHeight - top - 16)) + 'px';
}
window.addEventListener('resize', _dpFitHeight);
// Toppfeltet kan bytte linjer uten at vinduet endrer størrelse (sidemenyen
// glir inn, tittelen blir lengre), og da flytter dokumentflaten seg. Mål på nytt
// hver gang toppfeltet endrer høyde.
if (typeof ResizeObserver === 'function') {
  var _dpBarObserver = new ResizeObserver(function() { _dpFitHeight(); });
  ['.dp-bar', '#view-sak .top-bar'].forEach(function(sel) {
    var el = document.querySelector(sel);
    if (el) _dpBarObserver.observe(el);
  });
}
// Velger brukeren selv å åpne eller trekke inn menyen, er det hennes valg, ikke vårt.
document.getElementById('drawer-toggle-btn').addEventListener('click', function() { _dpDrawerAuto = false; });

// Forlot du saksiden (annen side)? Da er fanen Dokumenter ikke lenger åpen.
function dpOnPageChange(page) {
  if (page === 'sak') return;
  _folderSyncKey = null; // åpnes en sak igjen, leses mappen på nytt
  _dpFolderNote(false);
  document.body.classList.remove('dp-docs-mode');
  document.body.classList.remove('dp-focus-mode');
  _dpDrawerSet(false);
  _dpWasFocus = false;
}

// Uten den lokale serveren finnes ikke fanen Dokumenter (panelene kan ikke
// vise filer fra disk), og heller ikke innstillingene for den. Fanen Kravkart
// finnes når saksmappen har en søkeeksport (sakTabsVisible). Kjøres også ved
// oppstart, så innstillingene er skjult før noen sak er åpnet.
function dpApplyServerChrome() {
  var served = _docServedLocally(window.location);
  var kk = !!kkCurrentFile();
  if (!served && _dpTab === 'docs') _dpTab = 'overview';
  if (!kk && _dpTab === 'kk') _dpTab = 'overview';
  var tabs = sakTabsVisible(served, kk);
  var strip = document.getElementById('sak-tabs');
  if (strip) strip.hidden = tabs.length < 2; // linjen selv står alltid (Fokus)
  var docsTab = document.getElementById('sak-tab-docs');
  if (docsTab) docsTab.hidden = !served;
  var kkTab = document.getElementById('sak-tab-kk');
  if (kkTab) kkTab.hidden = !kk;
  var rulesRow = document.getElementById('settings-dp-rules');
  if (rulesRow) rulesRow.hidden = !served;
  return served;
}

// Fokus gjelder hele saksiden, på alle fanene og i neste sak du åpner: sakshodet
// og sidemenyen er borte. Knappen står i fanelinjen, så veien ut finnes alltid.
function _dpApplyFocus() {
  var on = activePage === 'sak' && !!docLayout.focus;
  var view = document.getElementById('view-sak');
  if (view) view.classList.toggle('is-focus', on);
  document.body.classList.toggle('dp-focus-mode', on);
  // Bare idet fokus slås på eller av (ikke ved hver omtegning), så en meny du
  // selv åpner blir stående.
  if (on !== _dpWasFocus) { _dpDrawerSet(on); _sakHeadObserve(); }
  _dpWasFocus = on;
  var b = document.getElementById('dp-focus-toggle');
  if (b) {
    b.textContent = docLayout.focus ? 'Avslutt fokus' : 'Fokus';
    b.title = docLayout.focus ? 'Vis hele toppfeltet og sidemenyen igjen' : 'Skjul toppfeltet og sidemenyen, så innholdet får mest mulig plass';
  }
}

function dpApplyTab() {
  var served = dpApplyServerChrome();
  var docs = _dpTab === 'docs';
  var view = document.getElementById('view-sak');
  if (view) view.classList.toggle('is-docs-tab', docs);
  _dpApplyFocus();
  document.body.classList.toggle('dp-docs-mode', docs);
  var tb = document.getElementById('dp-toolbar');
  if (tb) tb.hidden = !docs || !served;
  var viewer = document.getElementById('sak-viewer');
  if (viewer) viewer.hidden = !docs;
  var kk = _dpTab === 'kk';
  if (view) view.classList.toggle('is-kk-tab', kk);
  var kkPanel = document.getElementById('sak-kk');
  if (kkPanel) kkPanel.hidden = !kk;
  [['overview', 'sak-tab-overview'], ['docs', 'sak-tab-docs'], ['kk', 'sak-tab-kk']].forEach(function(t) {
    var b = document.getElementById(t[1]);
    if (!b) return;
    var on = _dpTab === t[0];
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
  });
}

function setSakTab(tab) {
  _dpTab = (tab === 'docs' || tab === 'kk') ? tab : 'overview';
  dpApplyTab();
  window.scrollTo(0, 0); // før panelene måler høyden sin
  if (_dpTab === 'docs') renderDocPanes();
  if (_dpTab === 'kk') kkRender();
}

// Byggeklossene (fem paneler, fire skillelinjer) lages én gang og vises/skjules
// etterpå, så en iframe ikke lastes på nytt av at kravpanelet bytter side.
function _dpBuild() {
  if (_dpBuilt) return;
  var host = document.getElementById('dp-panes');
  if (!host) return;
  var html = '';
  for (var i = 0; i < DOC_PANE_MAX; i++) {
    if (i > 0) html += '<div class="dp-split" role="separator" aria-orientation="vertical" tabindex="0" data-dp-split="' + (i - 1) + '" aria-label="Bredde på panel ' + i + ' og ' + (i + 1) + '"></div>';
    html += '<section class="dp-pane" data-dp-pane="' + i + '" aria-label="Panel ' + (i + 1) + '">' +
      '<div class="dp-phead"><span class="dp-slot">' + (i + 1) + '</span>' +
      '<select class="dp-pick" data-dp-pick="' + i + '" aria-label="Fil i panel ' + (i + 1) + '" data-feature="docpane-file-pick"></select>' +
      '<span class="dp-pin" id="dp-pin-' + i + '"></span></div>' +
      '<iframe class="dp-frame" id="dp-frame-' + i + '" title="Dokument i panel ' + (i + 1) + '" hidden></iframe>' +
      '<div class="dp-empty" id="dp-empty-' + i + '"></div>' +
      '</section>';
  }
  host.innerHTML = html;
  _dpBuilt = true;
}

function _dpFiles() {
  var id = activeSakId;
  var data = id ? loadSakData(id) : null;
  return (data && Array.isArray(data.files)) ? data.files : [];
}

// Kravpanelet: samme knapper som kravtabellen (claimTriButtons), så arvede
// verdier vises, oppfinnelseshøyde er låst uten nyhet, og et trykk gjør nøyaktig
// det samme som i tabellen (CLAIM_TOGGLE).
function dpClaimsHtml(claims) {
  var rows = claimOverviewRows(claims);
  var head = '<h3 class="dp-claims-title">Krav</h3>';
  if (!rows.length) return head + '<p class="dp-claims-empty">Ingen krav er lagt inn ennå.</p>';
  var byNum = {};
  (claims || []).forEach(function(c) { if (c && typeof c === 'object') byNum[c.num] = c; });
  return head + '<table class="dp-ov"><thead><tr><th scope="col">Krav</th><th scope="col">Nyhet</th>' +
    '<th scope="col">Oppf.høyde</th></tr></thead><tbody>' +
    rows.map(function(r) {
      var tri = claimTriButtons(claims, byNum[r.num]);
      return '<tr><td>' + r.num + (r.dep ? ' <span class="dp-ov-dep">→ ' + r.dep + '</span>' : '') + '</td><td>' +
        tri.novelty + '</td><td>' + tri.inventive + '</td></tr>';
    }).join('') + '</tbody></table>';
}

// Tegner bare kravpanelet på nytt (kalles når et krav endres) og beholder fokus
// på knappen du trykket på.
function dpRenderClaims(data) {
  if (_dpTab !== 'docs' || !_dpBuilt) return;
  var el = document.getElementById('dp-claims');
  if (!el || !data) return;
  var a = document.activeElement;
  var keep = (a && el.contains(a) && a.dataset && a.dataset.field) ? a.dataset.claim + ':' + a.dataset.field : null;
  el.innerHTML = dpClaimsHtml(data.claims);
  if (keep) {
    var parts = keep.split(':');
    var again = el.querySelector('[data-claim="' + parts[0] + '"][data-field="' + parts[1] + '"]');
    if (again) again.focus();
  }
}

function _dpPaneWidths() {
  return docLayout.widths[docLayout.count];
}

// Legger oppsettet (antall, side, bredder, synlighet) på DOM-en uten å røre iframene.
function _dpApplyLayout() {
  var body = document.getElementById('dp-body');
  if (!body) return;
  var l = docLayout;
  body.classList.toggle('is-claims-left',  l.claimsSide === 'left');
  body.classList.toggle('is-claims-right', l.claimsSide === 'right');
  var claims = document.getElementById('dp-claims');
  var csplit = document.getElementById('dp-csplit');
  claims.hidden = !l.claimsVisible;
  csplit.hidden = !l.claimsVisible;
  claims.style.width = l.claimsWidth + 'px';
  var tog = document.getElementById('dp-claims-toggle');
  tog.textContent = l.claimsVisible ? 'Skjul krav' : 'Vis krav';
  var tools = document.getElementById('dp-tools-toggle');
  tools.textContent = l.hideToolbar ? 'Vis PDF-verktøy' : 'Skjul PDF-verktøy';
  tools.title = l.hideToolbar ? 'Viser PDF-leserens verktøylinje og sidepanel igjen' : 'Skjuler PDF-leserens verktøylinje og sidepanel (også uthevingsverktøyene)';
  _dpApplyFocus();
  document.querySelectorAll('[data-dp-count]').forEach(function(b) {
    b.setAttribute('aria-pressed', Number(b.dataset.dpCount) === l.count ? 'true' : 'false');
  });
  document.querySelectorAll('[data-dp-side]').forEach(function(b) {
    b.setAttribute('aria-pressed', b.dataset.dpSide === l.claimsSide ? 'true' : 'false');
  });
  var w = _dpPaneWidths();
  document.querySelectorAll('.dp-pane').forEach(function(p) {
    var i = Number(p.dataset.dpPane);
    p.hidden = i >= l.count;
    if (i < l.count) p.style.flex = (w[i] * 1000) + ' 1 0';
  });
  document.querySelectorAll('.dp-split[data-dp-split]').forEach(function(s) {
    var i = Number(s.dataset.dpSplit);
    s.hidden = i + 1 >= l.count;
    s.setAttribute('aria-valuenow', String(Math.round(w[i] * 100)));
    s.setAttribute('aria-valuemin', String(Math.round(DOC_PANE_MIN * 100)));
    s.setAttribute('aria-valuemax', String(Math.round((1 - DOC_PANE_MIN) * 100)));
  });
  csplit.setAttribute('aria-valuenow', String(l.claimsWidth));
  csplit.setAttribute('aria-valuemin', String(DOC_CLAIMS_W_MIN));
  csplit.setAttribute('aria-valuemax', String(DOC_CLAIMS_W_MAX));
}

function _dpFillRuleInputs() {
  document.querySelectorAll('[data-dp-rule]').forEach(function(inp) {
    inp.value = docLayout.rules[Number(inp.dataset.dpRule)] || '';
  });
}

function renderDocPanes() {
  _dpFillRuleInputs();
  if (_dpTab !== 'docs') return;
  var cas = _dpActiveCase();
  if (!cas) return;
  _dpBuild();
  if (!_docServedLocally(window.location)) return;
  document.getElementById('dp-toolbar').hidden = false;
  document.getElementById('dp-body').hidden = false;
  _dpApplyLayout();
  _dpFitHeight();

  var data = loadSakData(cas.id);
  document.getElementById('dp-claims').innerHTML = dpClaimsHtml(data && data.claims);

  var files = _dpFiles();
  var picks = _dpManual.map(function(name) {
    if (typeof name !== 'string') return null;
    for (var k = 0; k < files.length; k++) { if (files[k] && files[k].name === name) return k; }
    return null; // filen er slettet eller omdøpt: valget faller bort, regelen gjelder igjen
  });
  var assigned = docSlotAssign(files, docLayout.rules, docLayout.count, picks);
  var listing = dpFolderListing(cas);
  var gone = {};
  if (listing && listing.exists) missingFileIndexes(files, listing.files).forEach(function(k) { gone[k] = true; });
  var root = loadDocRoot();
  for (var i = 0; i < DOC_PANE_MAX; i++) {
    var visible = i < docLayout.count;
    var sel = document.querySelector('[data-dp-pick="' + i + '"]');
    var pin = document.getElementById('dp-pin-' + i);
    var frame = document.getElementById('dp-frame-' + i);
    var empty = document.getElementById('dp-empty-' + i);
    if (!visible) { _dpSetFrame(frame, ''); continue; }
    var idx = assigned[i];
    var manual = Number.isInteger(picks[i]) && idx === picks[i];
    var rule = docLayout.rules[i];
    var opts = '<option value="">' + (manual ? 'Automatisk' : (idx >= 0 ? 'Automatisk: ' + esc(_fileDisplayName(files[idx].name)) : 'Velg fil …')) + '</option>';
    files.forEach(function(f, k) {
      if (!_fileIsPaneDoc(f.name)) return;
      opts += '<option value="' + k + '"' + (manual && k === idx ? ' selected' : '') + '>' + esc(fileListLabel(f)) + (gone[k] ? ' (mangler)' : '') + '</option>';
    });
    sel.innerHTML = opts;
    pin.textContent = manual ? 'valgt for hånd' : (rule ? 'regel: ' + rule : '');
    var isMd = idx >= 0 && _fileIsFormatted(files[idx].name);
    var url = idx >= 0 ? docPaneUrl(root, cas.caseNumber, files[idx].name, window.location, docLayout.hideToolbar && !isMd) : '';
    _dpSetFrame(frame, url || '', isMd ? _fileResolvedName(files[idx].name) : null);
    if (url) {
      empty.hidden = true;
    } else {
      empty.hidden = false;
      empty.textContent = !files.length ? 'Ingen filer registrert på saken.' +
          (document.body.classList.contains('dp-focus-mode') ? ' Avslutt fokus for å legge til filer.' : '')
        : (rule && !manual ? 'Ingen fil passer regelen «' + rule + '». Velg en fil over.' : 'Velg en fil over.');
    }
  }
}

// iframen får ny adresse bare når den faktisk er en annen — ellers mister
// leseren sted og zoom hver gang oppsettet endres.
//
// En ny adresse lastes i en ny iframe som erstatter den gamle. Å gi en iframe
// ny src legger et steg i fanens historikk, og da gikk Tilbake (history.back)
// til forrige fil i panelet i stedet for ut av saken. En ny iframes første
// lasting gjør ikke det. Den laster også filen helt på nytt når bare #-delen er
// annerledes (verktøylinjen skjules eller vises), som leseren ellers ikke leser.
//
// En .md- eller .docx-fil (mdTitle satt, filnavnet) hentes og vises formatert
// som srcdoc i en iframe med sandbox (uten skript); se 04b-markdown.js og
// 04c-docx.js. Sandkassen settes før
// iframen settes inn, og fjernes igjen når panelet bytter til en PDF.
function _dpSetFrame(frame, url, mdTitle) {
  if (!frame) return;
  var old = frame.dataset.url || '';
  if (old === url) { frame.hidden = !url; return; }
  var fresh = frame.cloneNode(false);
  fresh.removeAttribute('src');
  fresh.removeAttribute('srcdoc');
  fresh.removeAttribute('sandbox');
  // Et panel som tømmes (f.eks. fordi filen ble valgt i et annet panel) får
  // også en ny, tom iframe: å fjerne src fra en iframe som står i siden laster
  // about:blank og legger et steg i historikken, og da stoppet Tilbake i saken.
  if (!url) {
    fresh.dataset.url = '';
    fresh.classList.remove('dp-frame-md');
    fresh.hidden = true;
    frame.parentNode.replaceChild(fresh, frame);
    return;
  }
  fresh.classList.toggle('dp-frame-md', mdTitle != null);
  fresh.dataset.url = url;
  fresh.hidden = false;
  if (mdTitle == null) {
    fresh.setAttribute('src', url);
    frame.parentNode.replaceChild(fresh, frame);
    return;
  }
  fresh.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
  frame.parentNode.replaceChild(fresh, frame);
  docRenderedLoad(url, mdTitle).then(function(doc) {
    if (fresh.isConnected && fresh.dataset.url === url) fresh.setAttribute('srcdoc', doc);
  });
}

function _dpSetLayout(patch) {
  dispatch('DOC_LAYOUT_SET', { layout: Object.assign({}, docLayout, patch) });
  renderDocPanes();
}

// ── Saksmappen på disk ─────────────────────────────
// Når en sak åpnes via den lokale serveren, leses filene i saksmappen
// (/docs/list). Nye filer legges til i fillisten; filer i listen som ikke
// finnes på disk merkes «mangler» (aldri slettet). Svaret lagres ikke — det
// leses på nytt neste gang saken åpnes. Feil (server uten /docs/list, nettverk,
// uventet svar) gjør ingenting.
var _folderListing = {};   // saks-id → { key, exists, files } fra siste lesing
var _folderSyncKey = null; // nøkkelen til lesingen som er gjort i denne åpningen

// Hva en lesing gjelder: saken, saksnummeret (mappenavnet) og dokumentroten.
// Endres noe av det, er en gammel lesing ikke lenger riktig og leses på nytt.
function _dpFolderKey(cas) {
  return cas ? cas.id + '|' + cas.caseNumber + '|' + _docRootNormalize(loadDocRoot()) + '|' + _folderGen : null;
}
// Lesingen for saken slik den står nå, eller null hvis den gjelder noe annet.
function dpFolderListing(cas) {
  var l = cas ? _folderListing[cas.id] : null;
  return (l && l.key === _dpFolderKey(cas)) ? l : null;
}

function dpSyncFolder(id) {
  var cas = cases.find(function(c) { return c.id === id; });
  if (!cas) return;
  var mode = _dpSyncMode();
  var key = _dpFolderKey(cas);
  var read;
  if (mode === 'server') {
    if (typeof fetch !== 'function') return;
    var url = window.location.origin + '/docs/list?root=' + encodeURIComponent(_docRootNormalize(loadDocRoot())) +
      '&case=' + encodeURIComponent(cas.caseNumber);
    read = fetch(url, { cache: 'no-store' }).then(function(r) { return r.ok ? r.json() : null; });
  } else if (mode === 'picker' && folderSyncButton(mode, !!_folderHandle, _folderGranted).autoSync) {
    read = readCaseFolder(_folderHandle, cas.caseNumber);
  } else {
    return;
  }
  read.then(function(raw) { _dpApplyListing(id, key, raw); }).catch(function(e) { console.warn('PatentDesk: fillisten for saksmappen kunne ikke leses', e && e.name); });
}

function _dpApplyListing(id, key, raw) {
  var listing = normalizeFolderListing(raw);
  if (!listing) return;
  // Saken kan være slettet, ha fått nytt saksnummer eller ny dokumentrot mens vi
  // ventet: da gjelder svaret en annen mappe, og skal ikke brukes.
  if (_dpFolderKey(cases.find(function(c) { return c.id === id; })) !== key) return;
  listing.key = key;
  _folderListing[id] = listing;
  var data = loadSakData(id);
  var current = (data && Array.isArray(data.files)) ? data.files : [];
  var add = listing.exists ? folderFilesToAdd(current, listing.files) : [];
  if (add.length) {
    dispatch('FILES_SYNC', { id: id, names: add });
  } else if (activeSakId === id && data) {
    renderSakFileList(Object.assign({}, data, { files: current }));
    renderDocPanes();
  }
  // En ny søkeeksport i mappen gir (eller fjerner) fanen Kravkart.
  if (activeSakId === id) {
    dpApplyTab();
    if (_dpTab === 'kk') kkRender();
  }
}

// ── Mappevelger uten server ────────────────────────
// Uten den lokale serveren leser nettleseren saksmappen selv (Chrome/Edge).
// Brukeren velger dokumentroten én gang; mappehåndtaket huskes i IndexedDB.
// Tillatelsen må ofte gis på nytt i en ny økt, og bare et klikk kan be om den.
var _folderHandle = null;    // dokumentroten brukeren har valgt, eller null
var _folderGranted = false;  // har vi lesetilgang nå, uten å spørre?
var _folderGen = 0;          // øker hver gang mappen byttes, så svar fra den forrige mappen forkastes
var _folderLoaded = false;   // er det lagrede håndtaket lest ferdig (så knappen ikke viser feil tekst først)?
var _FH_DB_NAME = 'patentdesk_folder';
var _FH_STORE = 'handles';
var _FH_KEY = 'docroot';

function _fhOpenDb(cb) {
  var req;
  // indexedDB.open kan kaste synkront (privat modus, blokkert lagring)
  try { req = indexedDB.open(_FH_DB_NAME, 1); }
  catch(e) { cb(e); return; }
  req.onupgradeneeded = function(e) {
    var db = e.target.result;
    if (!db.objectStoreNames.contains(_FH_STORE)) db.createObjectStore(_FH_STORE);
  };
  req.onsuccess = function(e) { cb(null, e.target.result); };
  req.onerror   = function()  { cb(req.error || new Error('IndexedDB utilgjengelig')); };
}
// handle = null fjerner det lagrede håndtaket.
function _fhSave(handle, cb) {
  if (isReadOnlyTab()) { cb(new Error('Kun lesing')); return; } // mappehåndtaket eies av fanen som skriver
  _fhOpenDb(function(err, db) {
    if (err) { cb(err); return; }
    var tx;
    try {
      tx = db.transaction(_FH_STORE, 'readwrite');
      if (handle) tx.objectStore(_FH_STORE).put(handle, _FH_KEY);
      else tx.objectStore(_FH_STORE).delete(_FH_KEY);
    } catch(e) { db.close(); cb(e); return; }
    tx.oncomplete = function() { db.close(); cb(null); };
    tx.onerror    = function() { db.close(); cb(tx.error || new Error('Kunne ikke lagre mappen')); };
  });
}
function _fhLoad(cb) {
  _fhOpenDb(function(err, db) {
    if (err) { cb(err); return; }
    var req;
    try { req = db.transaction(_FH_STORE, 'readonly').objectStore(_FH_STORE).get(_FH_KEY); }
    catch(e) { db.close(); cb(e); return; }
    req.onsuccess = function() { db.close(); cb(null, req.result || null); };
    req.onerror   = function() { db.close(); cb(req.error || new Error('Kunne ikke lese mappen')); };
  });
}

function _dpSyncMode() {
  return docFolderSyncMode(_docServedLocally(window.location), folderPickerSupported(window));
}

function dpUpdateFolderButton() {
  var st = folderSyncButton(_dpSyncMode(), !!_folderHandle, _folderGranted);
  var row = document.getElementById('sak-docs-sync-row');
  if (!row) return;
  row.hidden = !st.visible || !_folderLoaded;
  document.getElementById('btn-sak-docs-sync-label').textContent = st.label;
  document.getElementById('btn-sak-docs-repick').hidden = !_folderHandle;
}

// Les saksmappen på nytt for saken som er åpen (nytt håndtak, ny tillatelse).
function _dpResync() {
  _folderSyncKey = null;
  var c = _dpActiveCase();
  if (c) dpOnSakRendered(c.id);
}

function dpPickFolder() {
  var p;
  try { p = window.showDirectoryPicker({ id: 'patentdesk-docroot', mode: 'read' }); }
  catch(e) { return; }
  p.then(function(h) {
    _folderHandle = h;
    _folderGen++;
    _folderLoaded = true;
    _folderGranted = true;
    _dpFolderNote(false);
    _fhSave(h, function() {});
    dpUpdateFolderButton();
    _dpResync();
  }, function() { /* avbrutt, eller avvist av nettleseren */ });
}

// «Slett alt»: også den valgte dokumentroten glemmes. Import beholder den, for
// mappen hører til maskinen, ikke til dataene.
function dpForgetFolder() {
  _folderHandle = null;
  _folderGranted = false;
  _folderGen++;
  _dpFolderNote(false);
  _fhSave(null, function(err) { if (err) console.warn('PatentDesk: den valgte mappen kunne ikke glemmes', err && err.name); });
  dpUpdateFolderButton();
}

// Linjen under «Synk mappe» når tilgangen ikke ble gitt. Bare et klikk kan vise den.
function _dpFolderNote(denied) {
  document.getElementById('sak-docs-sync-note').textContent = denied
    ? 'Fikk ikke tilgang til mappen, så den er ikke synket. Prøv igjen, eller velg den på nytt med «Bytt mappe».' : '';
}

function dpFolderButtonClick() {
  if (!_folderHandle) { dpPickFolder(); return; }
  var h = _folderHandle, id = activeSakId;
  _dpFolderNote(false); // tømmes først, så et nytt avslag også leses opp
  folderPermissionGranted(h, true).then(function(ok) {
    if (_folderHandle !== h) return; // ny mappe valgt mens vi ventet
    _folderGranted = ok;
    if (!ok && activePage === 'sak' && activeSakId === id) _dpFolderNote(true);
    dpUpdateFolderButton();
    if (ok) _dpResync();
  });
}

// load: hvor det lagrede håndtaket hentes fra (standard IndexedDB).
function dpInitFolderHandle(load) {
  if (_dpSyncMode() !== 'picker') return;
  (load || _fhLoad)(function(err, h) {
    _folderLoaded = true;
    // Valgte brukeren en mappe mens vi leste, gjelder den, ikke den gamle.
    if (err || !h || _folderHandle) { dpUpdateFolderButton(); return; }
    _folderHandle = h;
    _folderGen++;
    folderPermissionGranted(h, false).then(function(ok) {
      if (_folderHandle !== h) return;
      _folderGranted = ok;
      dpUpdateFolderButton();
      if (ok) _dpResync();
    });
  });
}

// Mappenavnet som faktisk leses, til meldingen «Saksmappen finnes ikke».
function dpFolderRootName() {
  return (_dpSyncMode() === 'picker' && _folderHandle && _folderHandle.name) ? String(_folderHandle.name) : null;
}

// ── Hendelser ──────────────────────────────────────
document.getElementById('sak-tabs').addEventListener('click', function(e) {
  var b = e.target.closest('[data-sak-tab]');
  if (b) setSakTab(b.dataset.sakTab);
});
document.getElementById('sak-tabs').addEventListener('keydown', function(e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  var tabs = sakTabsVisible(_docServedLocally(window.location), !!kkCurrentFile());
  var i = tabs.indexOf(_dpTab);
  var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
  setSakTab(next);
  var b = document.getElementById({ overview: 'sak-tab-overview', docs: 'sak-tab-docs', kk: 'sak-tab-kk' }[_dpTab]);
  if (b) b.focus();
});

document.getElementById('btn-sak-docs-sync').addEventListener('click', dpFolderButtonClick);
document.getElementById('btn-sak-docs-repick').addEventListener('click', dpPickFolder);

document.getElementById('dp-focus-toggle').addEventListener('click', function() {
  _dpSetLayout({ focus: !docLayout.focus });
  _dpApplyFocus(); // renderDocPanes gjør ingenting på de andre fanene
});

document.getElementById('dp-toolbar').addEventListener('click', function(e) {
  if (e.target.closest('#dp-tools-toggle')) { _dpSetLayout({ hideToolbar: !docLayout.hideToolbar }); return; }
  var c = e.target.closest('[data-dp-count]');
  if (c) { _dpSetLayout({ count: Number(c.dataset.dpCount) }); return; }
  var s = e.target.closest('[data-dp-side]');
  if (s) { _dpSetLayout({ claimsSide: s.dataset.dpSide }); return; }
  if (e.target.closest('#dp-claims-toggle')) _dpSetLayout({ claimsVisible: !docLayout.claimsVisible });
});

document.getElementById('dp-claims').addEventListener('click', function(e) {
  var btn = e.target.closest('.sak-tri-btn[data-field]');
  if (!btn || btn.disabled || !activeSakId) return;
  dispatch('CLAIM_TOGGLE', { id: activeSakId, claimNum: parseInt(btn.dataset.claim, 10), field: btn.dataset.field });
});

document.getElementById('dp-panes').addEventListener('change', function(e) {
  var sel = e.target.closest('[data-dp-pick]');
  if (!sel) return;
  var chosen = sel.value === '' ? null : _dpFiles()[Number(sel.value)];
  _dpManual[Number(sel.dataset.dpPick)] = chosen ? chosen.name : null;
  renderDocPanes();
});

// Plassreglene i Innstillinger
document.querySelectorAll('[data-dp-rule]').forEach(function(inp) {
  inp.addEventListener('change', function() {
    var rules = docLayout.rules.slice();
    rules[Number(inp.dataset.dpRule)] = inp.value;
    dispatch('DOC_LAYOUT_SET', { layout: Object.assign({}, docLayout, { rules: rules }) });
    inp.value = docLayout.rules[Number(inp.dataset.dpRule)];
    showToast('✓ Plassregel lagret');
  });
});

// Skillelinjer: dra, eller piltaster på en skillelinje i fokus. Mens du drar,
// får iframene pointer-events: none (is-dragging), ellers sluker PDF-visningen
// musehendelsene og draget setter seg fast.
function _dpStartDrag(e, el, kind, index) {
  var body = document.getElementById('dp-body');
  var panes = document.getElementById('dp-panes');
  _dpDrag = {
    kind: kind, index: index, x: e.clientX, pointerId: e.pointerId,
    widths: _dpPaneWidths().slice(), claimsWidth: docLayout.claimsWidth,
    panesPx: panes.getBoundingClientRect().width || 1,
    el: el
  };
  body.classList.add('is-dragging');
  el.classList.add('is-active');
  el.setPointerCapture(e.pointerId); // på selve skillelinjen, så klikk og dobbeltklikk også treffer den
  e.preventDefault();
}
function _dpMoveDrag(e) {
  if (!_dpDrag || e.pointerId !== _dpDrag.pointerId) return;
  if (e.buttons === 0) { _dpEndDrag(); return; } // slippet gikk tapt (f.eks. en kontekstmeny): ingen knapp er nede, så draget er over
  var dx = e.clientX - _dpDrag.x;
  if (_dpDrag.kind === 'panes') {
    var w = dragPaneWidths(_dpDrag.widths, _dpDrag.index, dx / _dpDrag.panesPx);
    docLayout.widths[docLayout.count] = w;
  } else {
    var sign = docLayout.claimsSide === 'left' ? 1 : -1;
    docLayout.claimsWidth = Math.round(Math.min(Math.max(_dpDrag.claimsWidth + sign * dx, DOC_CLAIMS_W_MIN), DOC_CLAIMS_W_MAX));
  }
  _dpApplyLayout();
}
function _dpEndDrag() {
  if (!_dpDrag) return;
  _dpDrag.el.classList.remove('is-active');
  document.getElementById('dp-body').classList.remove('is-dragging');
  _dpDrag = null;
  dispatch('DOC_LAYOUT_SET', { layout: docLayout });
}
document.getElementById('dp-body').addEventListener('pointerdown', function(e) {
  if (e.button !== 0) return; // bare venstre knapp drar; høyreklikk og andre knapper gjør ingenting
  var cs = e.target.closest('#dp-csplit');
  if (cs) { _dpStartDrag(e, cs, 'claims', 0); return; }
  var s = e.target.closest('[data-dp-split]');
  if (s) _dpStartDrag(e, s, 'panes', Number(s.dataset.dpSplit));
});
document.getElementById('dp-body').addEventListener('pointermove', _dpMoveDrag);
document.getElementById('dp-body').addEventListener('pointerup', _dpEndDrag);
document.getElementById('dp-body').addEventListener('pointercancel', _dpEndDrag);
document.getElementById('dp-body').addEventListener('dblclick', function(e) {
  if (e.target.closest('#dp-csplit')) {
    _dpSetLayout({ claimsWidth: defaultDocLayout().claimsWidth });
  } else if (e.target.closest('[data-dp-split]')) {
    var widths = Object.assign({}, docLayout.widths);
    widths[docLayout.count] = normalizePaneWidths(null, docLayout.count);
    _dpSetLayout({ widths: widths });
  }
});
document.getElementById('dp-body').addEventListener('keydown', function(e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  var step = (e.key === 'ArrowRight' ? 1 : -1) * 0.02;
  var cs = e.target.closest('#dp-csplit');
  var s = e.target.closest('[data-dp-split]');
  if (cs) {
    var sign = docLayout.claimsSide === 'left' ? 1 : -1;
    _dpSetLayout({ claimsWidth: docLayout.claimsWidth + sign * step * 500 });
  } else if (s) {
    var widths = Object.assign({}, docLayout.widths);
    widths[docLayout.count] = dragPaneWidths(docLayout.widths[docLayout.count], Number(s.dataset.dpSplit), step);
    _dpSetLayout({ widths: widths });
  } else return;
  e.preventDefault();
});

_dpFillRuleInputs();
dpApplyServerChrome();
dpInitFolderHandle();
