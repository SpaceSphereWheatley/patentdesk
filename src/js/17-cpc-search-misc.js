// ── CPC-event-håndtering ──────────────────────────
function _initCpcLoadButton() {
  var btn = document.getElementById('btn-cpc-load');
  if (!btn) return;
  btn.addEventListener('click', function() { document.getElementById('cpc-file-input').click(); });
}

function initOnboarding() {
  var backdrop = document.getElementById('onboarding-backdrop');
  if (!backdrop) return;
  var steps = Array.prototype.slice.call(backdrop.querySelectorAll('.onb-step'));
  var dots  = Array.prototype.slice.call(backdrop.querySelectorAll('.onb-dot'));
  var btnBack = document.getElementById('btn-onb-back');
  var btnNext = document.getElementById('btn-onb-next');
  var btnSkip = document.getElementById('btn-onb-skip');
  var btnClose = document.getElementById('btn-onb-close');
  var nameInput = document.getElementById('input-onb-name');
  var docRootInput = document.getElementById('input-onb-docroot');
  var docRootPreview = document.getElementById('onb-docroot-preview');
  var current = 0;

  function updateDocRootPreview() { if (docRootPreview) docRootPreview.innerHTML = _docRootPreviewHtml(docRootInput.value); }
  docRootInput.addEventListener('input', updateDocRootPreview);

  function showStep(n) {
    current = n;
    steps.forEach(function(el, i) { el.classList.toggle('onb-step-active', i === n); });
    dots.forEach(function(el, i) { el.classList.toggle('onb-dot-active', i === n); });
    btnBack.style.visibility = n === 0 ? 'hidden' : 'visible';
    if (n === steps.length - 1) {
      btnSkip.textContent = 'Senere';
      btnNext.textContent = 'Last inn cpc.json';
    } else {
      btnSkip.textContent = 'Hopp over';
      btnNext.textContent = 'Neste';
    }
  }

  function persistStep(n) {
    if (n === 0) saveUserName(nameInput.value.trim());
    if (n === 1) {
      var normalized = _docRootNormalize(docRootInput.value) || DEFAULT_DOC_ROOT;
      docRootInput.value = normalized;
      updateDocRootPreview();
      saveDocRoot(normalized);
    }
  }

  function finish() {
    pdSetItem(ONBOARDING_KEY, '1');
    closeBackdrop('onboarding-backdrop');
    _cpcShowNotice();
  }

  btnBack.addEventListener('click', function() {
    if (current > 0) showStep(current - 1);
  });
  btnNext.addEventListener('click', function() {
    persistStep(current);
    if (current === steps.length - 1) {
      pdSetItem(ONBOARDING_KEY, '1');
      closeBackdrop('onboarding-backdrop');
      document.getElementById('cpc-file-input').click();
    } else {
      showStep(current + 1);
    }
  });
  btnSkip.addEventListener('click', function() {
    persistStep(current);
    if (current === steps.length - 1) {
      finish();
    } else {
      showStep(current + 1);
    }
  });
  btnClose.addEventListener('click', function() {
    persistStep(current);
    finish();
  });

  nameInput.value = loadUserName();
  var savedRoot = loadDocRoot();
  if (savedRoot && savedRoot !== DEFAULT_DOC_ROOT) docRootInput.value = savedRoot;
  updateDocRootPreview();
  showStep(0);
}

function initCpcLoadButton() {
  // Innstillinger-knapp
  document.getElementById('btn-settings-cpc-load').addEventListener('click', function() {
    document.getElementById('cpc-file-input').click();
  });

  // Bind file input change alltid ved oppstart — uavhengig av IndexedDB-tilstand
  document.getElementById('cpc-file-input').addEventListener('change', function(e) {
    var file = e.target.files[0]; if (!file) return;
    _cpcLoadFile(file);
    e.target.value = '';
  });

  // Dra-og-slipp på CPC-raden i innstillinger
  var cpcRow = document.getElementById('settings-cpc-row');
  ['dragover', 'dragenter'].forEach(function(evt) {
    cpcRow.addEventListener(evt, function(e) {
      e.preventDefault();
      cpcRow.classList.add('cpc-drop-active');
    });
  });
  ['dragleave', 'dragend', 'drop'].forEach(function(evt) {
    cpcRow.addEventListener(evt, function(e) {
      if (evt === 'dragleave' && cpcRow.contains(e.relatedTarget)) return;
      cpcRow.classList.remove('cpc-drop-active');
    });
  });
  cpcRow.addEventListener('drop', function(e) {
    e.preventDefault();
    var file = e.dataTransfer.files[0];
    if (file) _cpcLoadFile(file);
  });

  _cpcTryLoadFromDb();
}

function _cpcLoadFile(file) {
  _cpcSetBanner('<span class="cpc-banner-loading"><span class="spinner" aria-hidden="true"></span>Lagrer…</span>');
  var reader = new FileReader();
  reader.onload = function(ev) {
    try {
      var data = JSON.parse(ev.target.result);
      _cpcLoaded(data);
      _cpcSaveToDb(data, function(err) {
        if (err) showToast('Lastet, men kunne ikke lagre til database.');
        else showToast('CPC-database lagret — lastes automatisk neste gang.');
      });
    } catch(err) {
      showToast('Kunne ikke lese filen — ugyldig format.');
      _cpcTryLoadFromDb();
    }
  };
  reader.readAsText(file, 'utf-8');
}

function initCpcAutocomplete() {
  var inp  = document.getElementById('sak-class-assumed-input');
  var box  = document.getElementById('cpc-suggestions');
  var activeIdx = -1;

  function hideSug() { box.style.display = 'none'; box.innerHTML = ''; activeIdx = -1; }

  function showSug(items) {
    if (!items.length) { hideSug(); return; }
    activeIdx = -1;
    box.innerHTML = items.map(function(item, i) {
      return '<div class="cpc-suggestion" data-idx="' + i + '" data-code="' + esc(item.code) + '" data-title="' + esc(item.title) + '">' +
        '<span class="cpc-sug-code">' + esc(cpcDisplayCode(item.code)) + '</span>' +
        ' <span class="cpc-sug-title">' + esc(item.title) + '</span>' +
        '</div>';
    }).join('');
    box.style.display = 'block';
  }

  function selectSug(code) {
    inp.value = code;
    hideSug();
    inp.focus();
  }

  inp.addEventListener('input', function() { showSug(cpcSearch(inp.value)); });

  inp.addEventListener('keydown', function(e) {
    var items = box.querySelectorAll('.cpc-suggestion');
    if (!items.length) return;
    if      (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); selectSug(items[activeIdx].dataset.code); return; }
    else if (e.key === 'Escape') { hideSug(); return; }
    items.forEach(function(el, i) { el.classList.toggle('active', i === activeIdx); });
  });

  box.addEventListener('mousedown', function(e) {
    var item = e.target.closest('.cpc-suggestion');
    if (item) { e.preventDefault(); selectSug(item.dataset.code); }
  });

  document.addEventListener('click', function(e) {
    if (!inp.contains(e.target) && !box.contains(e.target)) hideSug();
  });
}

// ── Stikkord-autocomplete ──────────────────────────
function getAllTags() {
  var freq = {};
  cases.forEach(function(c) {
    if (!c.tags) return;
    c.tags.split(',').forEach(function(t) { var tag = t.trim().toLowerCase(); if (tag) freq[tag] = (freq[tag] || 0) + 1; });
  });
  return Object.keys(freq).sort(function(a, b) { return freq[b] - freq[a] || a.localeCompare(b, 'nb'); });
}

function initTagFilterAutocomplete() {
  var inp = document.getElementById('tag-filter-input');
  if (!inp) return;
  var wrap = inp.parentNode;
  if (!wrap.classList.contains('tag-input-wrap')) {
    var w = document.createElement('div'); w.className = 'tag-input-wrap';
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp); wrap = w;
  }
  var suggBox = document.createElement('div'); suggBox.className = 'tag-suggestions'; suggBox.style.display = 'none';
  wrap.appendChild(suggBox);
  var activeIdx = -1;

  function hideSugg() { suggBox.style.display = 'none'; suggBox.innerHTML = ''; activeIdx = -1; }
  function showSugg() {
    var term = inp.value.trim().toLowerCase();
    if (!term) { hideSugg(); return; }
    var matches = getAllTags().filter(function(t) { return t.indexOf(term) !== -1 && t !== term; }).slice(0, 8);
    if (!matches.length) { hideSugg(); return; }
    suggBox.innerHTML = matches.map(function(t) {
      return '<div class="tag-suggestion-item">' + highlightMatch(t, term) + '</div>';
    }).join('');
    suggBox.style.display = 'block'; activeIdx = -1;
  }
  function selectSugg(val) {
    inp.value = val;
    dispatch('TAG_FILTER_SET', { tag: val });
    hideSugg(); inp.focus();
  }

  inp.addEventListener('input', showSugg);
  inp.addEventListener('keydown', function(e) {
    var items = suggBox.querySelectorAll('.tag-suggestion-item');
    if (!items.length) return;
    if      (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); selectSugg(items[activeIdx].textContent); return; }
    else if (e.key === 'Escape') { hideSugg(); return; }
    items.forEach(function(el, i) { el.classList.toggle('active', i === activeIdx); });
  });
  suggBox.addEventListener('mousedown', function(e) {
    var item = e.target.closest('.tag-suggestion-item');
    if (item) { e.preventDefault(); selectSugg(item.textContent); }
  });
  document.addEventListener('click', function(e) { if (!wrap.contains(e.target)) hideSugg(); });
}

function initTagAutocomplete(inputEl) {
  if (!inputEl || inputEl.dataset.autocompleteInit) return;
  inputEl.dataset.autocompleteInit = '1';
  var wrap = inputEl.parentNode;
  if (!wrap.classList.contains('tag-input-wrap') && !wrap.classList.contains('tag-pill-editor')) {
    var w = document.createElement('div'); w.className = 'tag-input-wrap';
    inputEl.parentNode.insertBefore(w, inputEl); w.appendChild(inputEl); wrap = w;
  }
  var suggBox = document.createElement('div'); suggBox.className = 'tag-suggestions'; suggBox.style.display = 'none';
  wrap.appendChild(suggBox);
  var activeIdx = -1;

  function getLastTerm() { var parts = inputEl.value.split(','); return parts[parts.length - 1].trim().toLowerCase(); }
  function replaceLastTerm(chosen) {
    var parts = inputEl.value.split(',');
    parts[parts.length - 1] = ' ' + chosen;
    inputEl.value = parts.join(',').replace(/^\s*,\s*/, '') + ', ';
    inputEl.value = inputEl.value.replace(/^\s+/, '');
    hideSuggestions(); inputEl.focus();
  }
  function hideSuggestions() { suggBox.style.display = 'none'; suggBox.innerHTML = ''; activeIdx = -1; }
  function showSuggestions(term) {
    if (!term) { hideSuggestions(); return; }
    var matches = getAllTags().filter(function(t) { return t.indexOf(term) !== -1 && t !== term; }).slice(0, 8);
    if (!matches.length) { hideSuggestions(); return; }
    suggBox.innerHTML = matches.map(function(t) {
      return '<div class="tag-suggestion-item">' + highlightMatch(t, term) + '</div>';
    }).join('');
    suggBox.style.display = 'block'; activeIdx = -1;
  }

  inputEl.addEventListener('input', function() { showSuggestions(getLastTerm()); });
  inputEl.addEventListener('keydown', function(e) {
    var items = suggBox.querySelectorAll('.tag-suggestion-item');
    if (!items.length) return;
    if      (e.key === 'ArrowDown')                  { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); }
    else if (e.key === 'ArrowUp')                    { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); }
    else if (e.key === 'Enter' && activeIdx >= 0)    { e.preventDefault(); e.stopPropagation(); replaceLastTerm(items[activeIdx].textContent); return; }
    else if (e.key === 'Escape')                     { hideSuggestions(); return; }
    items.forEach(function(el, i) { el.classList.toggle('active', i === activeIdx); });
  });
  suggBox.addEventListener('mousedown', function(e) {
    var item = e.target.closest('.tag-suggestion-item');
    if (item) { e.preventDefault(); replaceLastTerm(item.textContent); }
  });
  document.addEventListener('click', function(e) { if (!wrap.contains(e.target)) hideSuggestions(); });
}

// ── Escape ─────────────────────────────────────────
document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeAllBackdrops(); });

// Tastaturkartet for kravtabellen. Rent oppslag — lytteren under gjør resten.
// Se test/claimKeyboard.test.js.
function claimKeyAction(key) {
  switch (key) {
    case 'j': case 'J': case 'ArrowDown': return { type: 'move', delta: 1 };
    case 'k': case 'K': case 'ArrowUp':   return { type: 'move', delta: -1 };
    case '1': return { type: 'field', field: 'novelty' };
    case '2': return { type: 'field', field: 'inventive' };
    case '3': return { type: 'field', field: 'formal' };
    case 'y': case 'Y': return { type: 'set', value: true };
    case 'n': case 'N': return { type: 'set', value: false };
    case '?': return { type: 'set', value: null };
    case ' ': return { type: 'toggle' };
    case 'c': case 'C': return { type: 'copyDocs' };
    case 's': case 'S': return { type: 'toggleDep' };
    case 'Escape': return { type: 'exit' };
    case '4': case '5': case '6': case '7': return { type: 'formalType', formalType: FORMAL_TYPE_KEYS[key] };
    case '8': return { type: 'skip' };
    default: return null;
  }
}

// ── Tastatursnarveier ──────────────────────────────
// Tallene følger rekkefølgen i menyen til venstre: 1 er øverst. Endres menyen,
// endres denne lista og oversikten («?») med den (test/navShortcuts.test.js).
var NAV_SHORTCUTS = ['hjem', 'ny', 'viderebehandling', 'oppdrag', 'op', 'fristarkiv', 'medlesing', 'avsluttet'];
function navShortcutPage(key) {
  var i = /^[1-9]$/.test(key || '') ? Number(key) - 1 : -1;
  return i >= 0 && i < NAV_SHORTCUTS.length ? NAV_SHORTCUTS[i] : null;
}
function _isTypingTarget(el) {
  if (!el) return false;
  var tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}
function _anyBackdropOpen() { return !!document.querySelector('.modal-backdrop.open'); }

document.addEventListener('keydown', function(e) {
  // Hopp over når en modifikator holdes (Ctrl+K m.fl. håndteres separat),
  // når man skriver i et felt, eller når en dialog allerede er åpen.
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (_isTypingTarget(e.target)) return;
  if (_anyBackdropOpen()) return;
  // Står markøren i kravtabellen, eier den 1–8 og ?;
  // sidenavigasjonen viker.
  if (sakClaimCursorActive()) return;
  var page = navShortcutPage(e.key);
  switch (e.key) {
    case '?': e.preventDefault(); openBackdrop('shortcuts-backdrop'); break;
    case '/': {
      // Fokuser saksliste-filteret når det er synlig
      var fb = document.getElementById('avsluttet-filter-bar'), fi = document.getElementById('tag-filter-input');
      if (fb && fb.style.display !== 'none' && fi && fi.offsetParent !== null) { e.preventDefault(); fi.focus(); fi.select(); }
      break;
    }
    case 'n': case 'N': e.preventDefault(); openModal(null); break;
    default:
      if (page) { e.preventDefault(); navigateTo(page); }
  }
});
document.getElementById('btn-shortcuts-close').addEventListener('click', function() { closeBackdrop('shortcuts-backdrop'); });
document.getElementById('shortcuts-backdrop').addEventListener('click', function(e) { if (e.target === this) closeBackdrop('shortcuts-backdrop'); });

// ── Flerfane-vakt ──────────────────────────────────
// storage-eventet fyrer kun i ANDRE faner enn den som skrev. Endres saksdata i
// en annen fane, er denne fanens minne utdatert — og en lagring herfra ville
// overskrevet den andre fanens endringer (siste-skriver-vinner). Vi varsler
// (én gang) i stedet for å auto-laste på nytt, for ikke å forkaste pågående
// redigering i denne fanen.
var _multiTabWarned = false;

// Nøklene som holder egentlig data — saker, statistikk, ferier, saksdetaljer
// og medlesinger — ikke backup-status, schema-flagg e.l.
// Ren funksjon — se test/exportSearch.test.js.
function isDataStorageKey(key) {
  if (typeof key !== 'string' || !key) return false;
  return key === STORAGE_KEY || key === STATS_KEY || key === VACATION_KEY ||
         key === MEDLESING_KEY || key === MEDL_LOG_KEY || key === MEDLESERE_KEY ||
         key.indexOf(SAK_KEY_PREFIX) === 0;
}
// Med Web Locks erstattes varselet av kun-lesing-linjen (09c-tab-lock-banners.js);
// uten dem gjelder det som før.
window.addEventListener('storage', function(e) {
  if (_pdTab.lockSupported || _multiTabWarned || !e.key) return;
  if (!isDataStorageKey(e.key)) return;
  _multiTabWarned = true;
  showToast('⚠ Dataene ble endret i en annen fane. Last inn siden på nytt for å unngå å overskrive.', true);
});

// ── Globalt søk (Ctrl+K) ───────────────────────────
var _searchHits = [], _searchSel = 0;

function openGlobalSearch() {
  var inp = document.getElementById('global-search-input');
  inp.value = '';
  _searchHits = []; _searchSel = 0;
  _renderSearchResults('');
  openBackdrop('search-backdrop');
  inp.focus();
}

// Rangering: saksnummer-prefiks > saksnummer > tittel > stikkord > notater
// > saksdetaljene (motholdsnumre, søkere og oppfinnere, CPC-klasser, saksnotater).
function searchCases(q) { return searchCaseList(q, cases, loadSakData); }

// Treff i en saks detaljer. Publikasjonsnumre og klasser sammenlignes uten
// mellomrom og skilletegn, så «WO 2020/1234» finner WO2020123456A1.
function _detailsMatch(q, d) {
  if (!d) return false;
  var qn = normalizePubNumber(q);
  var docs = Array.isArray(d.docs) ? d.docs : [];
  if (docs.some(function(x) {
    var ref = String((x && x.ref) || '');
    if (ref.toLowerCase().indexOf(q) > -1 || (qn.length >= 3 && normalizePubNumber(ref).indexOf(qn) > -1)) return true;
    // Søker og oppfinner på motholdet
    if (['applicants', 'inventors'].some(function(f) {
      return typeof (x && x[f]) === 'string' && x[f].toLowerCase().indexOf(q) > -1;
    })) return true;
    // CPC- og IPC-klassene på motholdet, sammenlignet uten mellomrom
    return qn.length >= 3 && ['cpc', 'ipc'].some(function(f) {
      return typeof (x && x[f]) === 'string' && normalizePubNumber(x[f]).indexOf(qn) > -1;
    });
  })) return true;
  var classes = Array.isArray(d.classes) ? d.classes : [];
  if (qn.length >= 3 && classes.some(function(x) { return normalizePubNumber((x && x.code) || '').indexOf(qn) > -1; })) return true;
  // Notatet på en CPC-klasse
  if (classes.some(function(x) { return typeof (x && x.note) === 'string' && x.note.toLowerCase().indexOf(q) > -1; })) return true;
  return String(d.sakNotes || '').toLowerCase().indexOf(q) > -1;
}

// detailsFn(id) gir saksdetaljene (pt_sak_*). De leses bare når søket har
// minst tre tegn og saken ikke allerede traff på feltene i sakslista.
// Ren funksjon — se test/exportSearch.test.js.
function searchCaseList(q, list, detailsFn) {
  q = (q || '').trim().toLowerCase();
  if (!q) return [];
  var hits = [];
  (list || []).forEach(function(c) {
    var cn = (c.caseNumber || '').toLowerCase();
    var score = -1;
    if      (cn.indexOf(q) === 0)                                  score = 0;
    else if (cn.indexOf(q) > -1)                                   score = 1;
    else if ((c.title || '').toLowerCase().indexOf(q) > -1)        score = 2;
    else if ((c.tags  || '').toLowerCase().indexOf(q) > -1)        score = 3;
    else if ((c.notes || '').toLowerCase().indexOf(q) > -1)        score = 4;
    else if (q.length >= 3 && _detailsMatch(q, detailsFn(c.id)))   score = 5;
    if (score >= 0) hits.push({ c: c, score: score });
  });
  hits.sort(function(a, b) {
    if (a.score !== b.score) return a.score - b.score;
    return (a.c.caseNumber || '') < (b.c.caseNumber || '') ? -1 : 1;
  });
  return hits.slice(0, 10).map(function(h) { return h.c; });
}

// Fristteksten i en treffrad. Statusen står i forløpssporet (trackHtml), så
// her står bare fristen; tom for avsluttede saker og saker uten frist.
function _searchHitDue(c) {
  if (c.status === 'avsluttet' || !c.dueDate) return '';
  var d = daysUntil(deadlineFor(c));
  return d < 0 ? Math.abs(d) + ' d forfalt' : d === 0 ? 'frist i dag' : d + ' d igjen';
}

// Én treffrad: forløpsspor, saksnummer, tittel og frist. Ren funksjon.
function _searchHitHtml(c, selected) {
  var due = _searchHitDue(c);
  return '<div class="search-hit' + (selected ? ' search-hit-sel' : '') + '" data-id="' + esc(c.id) + '" role="option"' + (selected ? ' aria-selected="true"' : '') + '>' +
    trackHtml(c) +
    '<span class="search-hit-cn">' + esc(c.caseNumber) + '</span>' +
    '<span class="search-hit-t">' + esc(c.title || '') + '</span>' +
    (due ? '<span class="search-hit-meta">' + esc(due) + '</span>' : '') +
  '</div>';
}

function _renderSearchResults(q) {
  var box = document.getElementById('global-search-results');
  _searchHits = searchCases(q);
  if (_searchSel >= _searchHits.length) _searchSel = 0;
  if (!q.trim()) { box.innerHTML = ''; return; }
  if (!_searchHits.length) {
    box.innerHTML = '<div class="search-empty">Ingen treff</div>';
    return;
  }
  box.innerHTML = _searchHits.map(function(c, i) { return _searchHitHtml(c, i === _searchSel); }).join('');
  box.querySelectorAll('.search-hit').forEach(function(row) {
    row.addEventListener('click', function() { _openSearchHit(row.dataset.id); });
  });
}

function _openSearchHit(id) {
  closeBackdrop('search-backdrop');
  navigateTo('sak/' + id);
}

document.addEventListener('keydown', function(e) {
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault();
    openGlobalSearch();
  }
});

document.getElementById('btn-open-global-search').addEventListener('click', openGlobalSearch);
document.getElementById('global-search-input').addEventListener('input', function() {
  _searchSel = 0;
  _renderSearchResults(this.value);
});

document.getElementById('global-search-input').addEventListener('keydown', function(e) {
  if (e.key === 'ArrowDown')      { e.preventDefault(); if (_searchHits.length) { _searchSel = (_searchSel + 1) % _searchHits.length; _renderSearchResults(this.value); } }
  else if (e.key === 'ArrowUp')   { e.preventDefault(); if (_searchHits.length) { _searchSel = (_searchSel - 1 + _searchHits.length) % _searchHits.length; _renderSearchResults(this.value); } }
  else if (e.key === 'Enter')     { e.preventDefault(); if (_searchHits[_searchSel]) _openSearchHit(_searchHits[_searchSel].id); }
});

document.getElementById('search-backdrop').addEventListener('click', function(e) {
  if (e.target === this) closeBackdrop('search-backdrop');
});

// ── Se etter oppdatering ───────────────────────────
// Leser APP_VERSION fra main på GitHub og sammenligner. Ren GET uten data ut;
// ingenting lagres, og ingenting lastes ned automatisk. Sjekken går én gang ved
// oppstart (checkUpdateOnStart, varsellinje) og når knappen klikkes. «Last ned» henter
// PatentDesk.html fra main og lagrer den via nettleseren — bare ved klikk.
// «Installer» (bare når den lokale serveren, Start-Apper.ps1, støtter det)
// henter samme fil, kontrollerer den og sender den til serveren, som
// overskriver PatentDesk.html og beholder den gamle som PatentDesk.previous.html.
// NB: stiene under er en offentlig kontrakt for utgitte kopier. Flyttes eller
// omdøpes filene på main, får alle installerte kopier 404 og viser «frakoblet».
var UPDATE_CHECK_URL = 'https://raw.githubusercontent.com/SpaceSphereWheatley/patentdesk/main/src/js/01-config-templates.js';
var UPDATE_FILE_URL = 'https://raw.githubusercontent.com/SpaceSphereWheatley/patentdesk/main/PatentDesk.html';
var UPDATE_DOWNLOAD_URL = 'https://github.com/SpaceSphereWheatley/patentdesk/blob/main/PatentDesk.html';
// Endringsloggen på main. Samme adresse står som fast lenke i menyfoten (index.html).
var CHANGELOG_URL = 'https://github.com/SpaceSphereWheatley/patentdesk/blob/main/CHANGELOG.md';
var UPDATE_TIMEOUT_MS = 8000;
var UPDATE_DOWNLOAD_TIMEOUT_MS = 30000;
// Den lokale serveren (samme opprinnelse som appen). Gammel server: 404 → ingen «Installer».
var UPDATE_PING_URL = '/update/ping';
var UPDATE_APPLY_URL = '/update/apply';
var UPDATE_RELOAD_DELAY_MS = 1500;
// Felles for menyfoten og varsellinjen: true mens noe installeres eller lastes
// ned (og etter en vellykket installasjon, til siden lastes på nytt). To
// installasjoner på rad ville overskrevet PatentDesk.previous.html med ny versjon.
var _updBusy = false;
// Menyfoten har installert eller lastet ned: et sent svar fra oppstartssjekken vises ikke.
var _updMenuUsed = false;

function compareVersions(a, b) {
  var pa = String(a).replace(/^v/, '').split('.').map(Number);
  var pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (var i = 0; i < 3; i++) {
    var d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

function parseRemoteVersion(text) {
  if (typeof text !== 'string') return null;
  var m = /var\s+APP_VERSION\s*=\s*'(v\d+\.\d+\.\d+)'/.exec(text);
  return m ? m[1] : null;
}

// Henter url som tekst. Returnerer teksten, eller null ved HTTP-feil,
// nettverksfeil eller timeout. Kaster aldri og henger aldri: forespørselen
// avbrytes etter timeoutMs selv uten AbortSignal.timeout.
function fetchTextWithTimeout(fetchFn, url, timeoutMs) {
  var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  var timer;
  var timeout = new Promise(function(resolve) {
    timer = setTimeout(function() {
      if (ctrl) ctrl.abort();
      resolve(null);
    }, timeoutMs);
  });
  var request = Promise.resolve().then(function() {
    // ?t=<nå>: GitHubs CDN og proxyer på jobbnettet mellomlagrer filen; et
    // unikt tillegg tvinger frem en fersk kopi (cache: 'no-store' gjelder bare nettleseren).
    return fetchFn(url + '?t=' + Date.now(), {
      method: 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      signal: ctrl ? ctrl.signal : undefined
    });
  }).then(function(res) {
    if (!res || !res.ok) return null;
    return res.text();
  }).catch(function() { return null; });
  return Promise.race([request, timeout]).then(function(r) { clearTimeout(timer); return r; });
}

// Returnerer { kind: 'new' | 'current' | 'error', remote? }.
function runUpdateCheck(fetchFn, timeoutMs) {
  return fetchTextWithTimeout(fetchFn, UPDATE_CHECK_URL, timeoutMs === undefined ? UPDATE_TIMEOUT_MS : timeoutMs)
    .then(function(text) {
      var remote = parseRemoteVersion(text);
      if (!remote) return { kind: 'error' };
      return { kind: compareVersions(remote, APP_VERSION) > 0 ? 'new' : 'current', remote: remote };
    });
}

// Den nedlastede filen må være PatentDesk — en HTML-side med akkurat den
// versjonen som ble varslet — før den lagres.
function isPatentDeskFile(text, expectedVersion) {
  if (typeof text !== 'string') return false;
  if (!/^\s*<!DOCTYPE html>/i.test(text)) return false;
  return parseRemoteVersion(text) === expectedVersion;
}

// Returnerer { ok: true, text } eller { ok: false }.
function runUpdateDownload(fetchFn, expectedVersion, timeoutMs) {
  return fetchTextWithTimeout(fetchFn, UPDATE_FILE_URL, timeoutMs === undefined ? UPDATE_DOWNLOAD_TIMEOUT_MS : timeoutMs)
    .then(function(text) {
      return isPatentDeskFile(text, expectedVersion) ? { ok: true, text: text } : { ok: false };
    });
}

// Støtter serveren «Installer»? Bare på http://localhost (eller 127.0.0.1) spørres
// det; fra en fil eller en annen vert sendes ingenting. Kaster aldri.
function checkInstallSupport(fetchFn, loc, timeoutMs) {
  var local = !!loc && loc.protocol === 'http:' && (loc.hostname === 'localhost' || loc.hostname === '127.0.0.1');
  if (!local) return Promise.resolve(false);
  return fetchTextWithTimeout(fetchFn, UPDATE_PING_URL, timeoutMs === undefined ? UPDATE_TIMEOUT_MS : timeoutMs)
    .then(function(text) {
      try { return JSON.parse(text).canApply === true; } catch (e) { return false; }
    });
}

// Sender den kontrollerte filen til den lokale serveren. Returnerer svaret som
// objekt, eller null ved HTTP-feil, nettverksfeil, ugyldig svar eller timeout.
function postUpdateFile(fetchFn, text, timeoutMs) {
  var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  var timer;
  var timeout = new Promise(function(resolve) {
    timer = setTimeout(function() {
      if (ctrl) ctrl.abort();
      resolve(null);
    }, timeoutMs === undefined ? UPDATE_DOWNLOAD_TIMEOUT_MS : timeoutMs);
  });
  var request = Promise.resolve().then(function() {
    return fetchFn(UPDATE_APPLY_URL, {
      method: 'POST', body: text, headers: { 'Content-Type': 'text/html; charset=utf-8' },
      cache: 'no-store', credentials: 'same-origin', referrerPolicy: 'no-referrer',
      signal: ctrl ? ctrl.signal : undefined
    });
  }).then(function(res) {
    if (!res || !res.ok) return null;
    return res.text().then(function(t) { return JSON.parse(t); });
  }).catch(function() { return null; });
  return Promise.race([request, timeout]).then(function(r) { clearTimeout(timer); return r; });
}

// Henter, kontrollerer og installerer. Returnerer { ok: true, version } eller
// { ok: false, stage: 'download' | 'apply' }. Feil fil sendes aldri til serveren.
function runUpdateInstall(fetchFn, expectedVersion, timeoutMs) {
  return runUpdateDownload(fetchFn, expectedVersion, timeoutMs).then(function(dl) {
    if (!dl.ok) return { ok: false, stage: 'download' };
    return postUpdateFile(fetchFn, dl.text, timeoutMs).then(function(r) {
      if (r && r.ok === true && r.version === expectedVersion) return { ok: true, version: r.version };
      return { ok: false, stage: 'apply' };
    });
  });
}

// Lagrer teksten som PatentDesk.html i nedlastingsmappen via nettleseren.
function saveAppFile(text) {
  var url = URL.createObjectURL(new Blob([text], { type: 'text/html;charset=utf-8' }));
  var a = document.createElement('a');
  a.href = url; a.download = 'PatentDesk.html'; a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function() { URL.revokeObjectURL(url); }, 10000);
}

function githubLink(href) {
  var a = document.createElement('a'); if (a.dataset) a.dataset.feature = 'update-download-link';
  a.href = href || UPDATE_DOWNLOAD_URL; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
}

// Laster ned den varslede versjonen. Lenken ligger i out og forsvinner mens
// nedlastingen pågår, og «Se etter oppdatering» (btn) er låst så en ny sjekk
// ikke kan gi en ny lenke. Feil lagrer ingenting og gir en lenke til
// GitHub-siden. Returnerer true ved lagring.
function startUpdateDownload(out, fetchFn, expectedVersion, btn) {
  if (_updBusy) return Promise.resolve(false);
  _updBusy = true; _updMenuUsed = true;
  out.className = 'upd-status'; out.textContent = 'Laster ned …';
  if (btn) btn.disabled = true;
  return runUpdateDownload(fetchFn, expectedVersion).then(function(r) {
    _updBusy = false;
    if (btn) btn.disabled = false;
    if (r.ok) {
      try { saveAppFile(r.text); } catch (e) { r = { ok: false }; }
    }
    out.textContent = '';
    if (r.ok) {
      out.className = 'upd-status upd-new';
      // Ligger det en eldre PatentDesk.html der fra før, kaller nettleseren
      // den nye «PatentDesk (1).html» — derfor ikke et bestemt filnavn her.
      out.textContent = 'Lastet ned ' + expectedVersion + ' — åpne den nyeste PatentDesk-filen i nedlastingsmappen';
      return true;
    }
    out.className = 'upd-status upd-error';
    out.appendChild(document.createTextNode('Nedlasting feilet. '));
    var a = githubLink();
    a.textContent = 'Åpne på GitHub';
    out.appendChild(a);
    return false;
  });
}

// Installerer den varslede versjonen via den lokale serveren og laster siden
// på nytt. Låser «Se etter oppdatering» mens det pågår. Feil endrer ingenting
// (serveren bytter filen helt eller ikke i det hele tatt). Returnerer true ved suksess.
function startUpdateInstall(out, fetchFn, expectedVersion, btn, reloadFn, delayMs) {
  if (_updBusy) return Promise.resolve(false);
  _updBusy = true; _updMenuUsed = true;
  out.className = 'upd-status'; out.textContent = 'Installerer …';
  if (btn) btn.disabled = true;
  return runUpdateInstall(fetchFn, expectedVersion).then(function(r) {
    out.textContent = '';
    // Knappen forblir låst etter suksess: siden kjører fortsatt den gamle versjonen
    // til den lastes på nytt, og en ny sjekk ville vist «Installer» igjen.
    if (r.ok) {
      out.className = 'upd-status upd-new';
      out.textContent = 'Installert ' + expectedVersion + ' — laster inn på nytt …';
      setTimeout(reloadFn || function() { location.reload(); }, delayMs === undefined ? UPDATE_RELOAD_DELAY_MS : delayMs);
      return true;
    }
    _updBusy = false;
    if (btn) btn.disabled = false;
    out.className = 'upd-status upd-error';
    out.appendChild(document.createTextNode('Installasjon feilet. '));
    var a = githubLink();
    a.textContent = 'Åpne på GitHub';
    out.appendChild(a);
    return false;
  });
}

function renderUpdateStatus(el, result, fetchFn, btn) {
  el.textContent = '';
  el.className = 'upd-status upd-' + result.kind;
  if (result.kind === 'new') {
    el.appendChild(document.createTextNode(result.remote + ' er tilgjengelig '));
    if (result.canInstall && fetchFn) {
      // Selve klikket er bekreftelsen: ingenting hentes eller skrives før det.
      var inst = document.createElement('a'); if (inst.dataset) inst.dataset.feature = 'update-install-link';
      inst.href = '#';
      inst.textContent = 'Installer';
      inst.onclick = function(e) {
        e.preventDefault();
        startUpdateInstall(el, fetchFn, result.remote, btn);
      };
      el.appendChild(inst);
      el.appendChild(document.createTextNode(' · '));
    }
    // Lenken peker fortsatt på GitHub-siden (Ctrl/⌘-klikk, midtklikk og
    // «Åpne i ny fane» virker som før); et vanlig klikk laster ned direkte.
    var a = githubLink();
    a.textContent = 'Last ned';
    a.onclick = function(e) {
      if (!fetchFn || e.ctrlKey || e.metaKey || e.shiftKey || (e.button !== undefined && e.button !== 0)) return;
      e.preventDefault();
      startUpdateDownload(el, fetchFn, result.remote, btn);
    };
    el.appendChild(a);
    el.appendChild(document.createTextNode(' · '));
    // Viser det nye i en dialog (17a-changelog.js); Ctrl/⌘-klikk åpner GitHub.
    var log = document.createElement('a'); if (log.dataset) log.dataset.feature = 'update-changelog-link';
    log.href = CHANGELOG_URL; log.target = '_blank'; log.rel = 'noopener noreferrer';
    log.textContent = 'Hva er nytt';
    log.onclick = function(e) {
      if (!fetchFn || e.ctrlKey || e.metaKey || e.shiftKey || (e.button !== undefined && e.button !== 0)) return;
      e.preventDefault();
      openChangelogNew(fetchFn, result.remote);
    };
    el.appendChild(log);
  } else if (result.kind === 'current') {
    el.textContent = 'Du har nyeste versjon';
  } else {
    el.textContent = 'Kunne ikke sjekke (frakoblet?)';
  }
}

// Sjekker, og spør ved ny versjon serveren om den kan installere; ellers vises
// bare «Last ned». Som runUpdateCheck, pluss canInstall ved kind 'new'.
function findUpdate(fetchFn, loc) {
  return runUpdateCheck(fetchFn).then(function(result) {
    if (result.kind !== 'new') return result;
    return checkInstallSupport(fetchFn, loc).then(function(ok) {
      result.canInstall = ok;
      return result;
    });
  });
}

// Klikk-håndterer: én sjekk om gangen, knappen låses mens den pågår.
function startUpdateCheck(btn, out, fetchFn) {
  if (btn.disabled) return Promise.resolve(null);
  btn.disabled = true;
  out.className = 'upd-status'; out.textContent = 'Sjekker …';
  return findUpdate(fetchFn, typeof location !== 'undefined' ? location : null).then(function(result) {
    // Varsellinjen installerer eller laster ned i mellomtiden: knappen forblir låst
    if (_updBusy) { out.textContent = ''; return result; }
    renderUpdateStatus(out, result, fetchFn, btn);
    btn.disabled = false;
    return result;
  });
}

// Kobler knappen til sjekken. Gjør ingenting før knappen klikkes.
function wireUpdateCheck(doc, fetchFn) {
  var btn = doc.getElementById('btn-check-update');
  var out = doc.getElementById('update-status');
  if (!btn || !out) return;
  btn.addEventListener('click', function() { startUpdateCheck(btn, out, fetchFn); });
}
function _updFetch(url, opts) { return fetch(url, opts); }
wireUpdateCheck(document, _updFetch);

// ── Sjekk ved oppstart ─────────────────────────────
// Én stille sjekk når appen åpnes: bare en ny versjon gir en varsellinje
// (pdUpdateBanner). Feil og frakoblet sies ikke. En fane som bare leser, sjekker
// ikke, og heller ikke en automatisert nettleser (navigator.webdriver): ellers
// ville nettlesertestene avhenge av hvilken versjon som ligger på main.
function checkUpdateOnStart(fetchFn, loc, nav) {
  if (nav && nav.webdriver) return Promise.resolve();
  return new Promise(function(resolve) { whenTabModeKnown(resolve); }).then(function() {
    if (isReadOnlyTab()) return;
    return findUpdate(fetchFn, loc).then(function(r) {
      if (r.kind === 'new' && !_updBusy && !_updMenuUsed) pdSetUpdate({ remote: r.remote, current: APP_VERSION, canInstall: r.canInstall, phase: 'new' });
    });
  });
}

function _updPhase(u, phase) {
  pdSetUpdate(Object.assign({}, u, { phase: phase, url: UPDATE_DOWNLOAD_URL }));
}

// Knappene i varsellinjen. Mens noe pågår har linjen ingen knapper, og
// «Se etter oppdatering» i menyen er låst og tømt, så det ikke startes to ganger.
function onUpdateBannerAction(action) {
  var u = _pdUpdate;
  if (!u) return;
  if (action === 'update-dismiss') { pdSetUpdate(null); return; }
  if (action === 'update-changelog') { openChangelogNew(_updFetch, u.remote); return; }
  if (_updBusy) return;
  _updBusy = true;
  var btn = document.getElementById('btn-check-update');
  document.getElementById('update-status').textContent = '';
  btn.disabled = true;
  if (action === 'update-install') {
    _updPhase(u, 'installing');
    runUpdateInstall(_updFetch, u.remote).then(function(r) {
      _updPhase(u, r.ok ? 'installed' : 'install-failed');
      if (r.ok) setTimeout(function() { location.reload(); }, UPDATE_RELOAD_DELAY_MS);
      else { _updBusy = false; btn.disabled = false; }
    });
  } else if (action === 'update-download') {
    _updPhase(u, 'downloading');
    runUpdateDownload(_updFetch, u.remote).then(function(r) {
      _updBusy = false;
      btn.disabled = false;
      var ok = r.ok;
      if (ok) { try { saveAppFile(r.text); } catch (e) { ok = false; } }
      _updPhase(u, ok ? 'downloaded' : 'download-failed');
    });
  }
}

// Installeres eller lastes det ned fra menyen, trengs ikke varsellinjen.
document.getElementById('update-status').addEventListener('click', function(e) {
  if (e.target.closest('[data-feature="update-install-link"], [data-feature="update-download-link"]')) pdSetUpdate(null);
}, true);

// ── Konsoll-melding ────────────────────────────────
(function() {
  console.log('PatentDesk ' + APP_VERSION);
})();

// ── Fun facts ──────────────────────────────────────
var FUN_FACTS = [
  'Det første patentet i moderne forstand ble gitt i Venezia i 1474 — over 550 år før EPO.',
  'Albert Einstein jobbet som patentgransker i Bern da han publiserte spesiell relativitetsteori i 1905.',
  'En patentsøknad kan ha hundrevis av krav, men det er som regel krav 1 som avgjør om du får patent.',
  'USPTO mottar over 600 000 patentsøknader i året — omtrent én hvert 52. sekund.',
  'Det mest omstridte patentet i historien er kanskje US-patentet på en «fremgangsmåte for å svinge på en huske» fra 2002.',
  'En patentgransker leser i snitt 50–80 sider teknisk dokumentasjon per søknad.',
  'Prior art kan være hva som helst: en vitenskapelig artikkel, en YouTube-video, eller en gammel produktkatalog.',
  'Det finnes et patent på en treningssykkel for katter. Søknadsnummer US6701872B2.',
  'EPO har over 100 millioner patentdokumenter i sin database — den største åpne teknologidatabasen i verden.',
  'En europeisk patent-søknad gir deg i utgangspunktet 31 måneder fra prioritetsdato på å velge land.',
  'Japan var lenge verdensrekordholderen i antall patentsøknader per innbygger.',
  'Patentbeskyttelse varer som regel 20 år fra søknadsdato — ikke fra innvilgelsesdato.',
  'Omtrent 50 % av alle patentsøknader som granskes får avslag i første runde.',
  'Thomas Edison hadde 1 093 amerikanske patenter — et rekord som stod i over 80 år.',
  'Noen land tillater patent på forretningsmetoder; andre, som Norge, er langt mer restriktive.',
  'Patentlitteratur er den eneste tekniske litteraturen som juridisk sett må beskrive oppfinnelsen godt nok til at en fagperson kan gjenskape den.',
  'Begrepet «patent troll» ble visstnok brukt første gang i 1993 av en advokat i Detroits bilindustri.',
  'En PCT-søknad gir deg inngang til over 150 land med én enkelt internasjonal søknad.',
  'Bredden på kravene er en kunst: for brede krav faller mot prior art, for smale krav er lette å omgå.',
  'Den gjennomsnittlige behandlingstiden for en patentsøknad i Europa er 3–5 år fra innlevering til innvilgelse.'
];

// ── Bulk-legg til saker ────────────────────────────
function _bulkRowId() { return 'br_' + uid(); }

function _normDate(s) {
  s = s.trim();
  if (/^\d{4}[.-]\d{2}[.-]\d{2}$/.test(s)) return s.replace(/\./g, '-');
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(s)) {
    var p = s.split('.'); return p[2] + '-' + p[1] + '-' + p[0];
  }
  return s;
}

