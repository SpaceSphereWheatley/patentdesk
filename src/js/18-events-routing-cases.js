// ════════════════════════════════════════════════════════════════════════════
// SEKSJON 6 · EVENT-HÅNDTERING
// Alle addEventListener-kall og navigasjonslogikk
// Kaller dispatch() — ingen direkte DOM-skriv eller localStorage
// ════════════════════════════════════════════════════════════════════════════

// ── Utklippstavle ──────────────────────────────────
function copyToClipboard(text, btn) {
  navigator.clipboard.writeText(text).then(function() {
    var orig = btn.textContent;
    btn.textContent = '✓';
    setTimeout(function() { btn.textContent = orig; }, 1500);
  }).catch(function() {
    showToast('✗ Kunne ikke kopiere til utklippstavlen', true);
  });
}

// ── Hash-routing ───────────────────────────────────
var VALID_PAGES = ['hjem','ny','fristarkiv','viderebehandling','avsluttet','statistikk','innstillinger','oppdrag','medlesing','op'];

var activeSakId = null;

function caseNumberToSlug(cn) {
  return (cn || '').replace(/\s+/g, '-');
}
function slugToCaseId(slug) {
  var cn = (slug || '').replace(/-/g, ' ');
  var match = cases.find(function(c) { return c.caseNumber === cn; });
  if (!match) match = cases.find(function(c) { return c.caseNumber.replace(/\s+/g, '-') === slug; });
  return match ? match.id : null;
}

// «Antall krav» og kravetiketten kan ikke lagre per tastetrykk: antall krav
// fordi SAK_CLAIM_COUNT_CHANGE kaller ensureClaims, som kutter kravlista — å
// skrive «12» ville lagret «1» og slettet krav 2–12 underveis — og etiketten
// fordi feltet byttes tilbake til tekst ved blur. De får i stedet en flush
// rett før visningen forlates.
function flushPendingSakEdits() {
  var el = document.activeElement;
  if (!el || !_isTypingTarget(el)) return;
  if (!el.closest || !el.closest('#view-sak')) return;
  clearTimeout(_sakTypingTimer);
  el.dispatchEvent(new Event('change', { bubbles: true }));
  if (el.blur) el.blur();
}

// Lukking og oppdatering av fanen går ikke via navigateTo, så de trenger sin
// egen flush. visibilitychange fanger også fanebytte, der beforeunload ikke
// alltid fyrer.
window.addEventListener('beforeunload', flushPendingSakEdits);
document.addEventListener('visibilitychange', function() {
  if (document.hidden) flushPendingSakEdits();
});

// Hvor mange sider i appen som ligger bak denne i historikken. Hver historikk-
// oppføring appen skriver bærer tallet (første er 0), så det overlever en
// omlasting. 0 = ingen side i appen å gå tilbake til (siden ble åpnet direkte).
function navDepth() {
  var s = history.state;
  return (s && typeof s === 'object' && Number.isInteger(s.idx) && s.idx > 0) ? s.idx : 0;
}

// Rullingen styres av appen, ikke nettleseren: hver historikkoppføring husker
// sin egen plass (scrollY), og tilbake/fram setter den. Nettleserens egen
// gjenoppretting traff feil når saken åpnes øverst og når saken vokser ut av
// kortet (lista tegnes da etter at nettleseren har rullet).
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function rememberScroll() {
  try { history.replaceState(Object.assign({}, history.state || {}, { scrollY: window.scrollY }), ''); }
  catch (e) { /* historikken kan være låst i enkelte innebygde visninger */ }
}

// Plassen lagres også kort etter at du har sluttet å rulle, så en omlasting
// (og «fram») åpner der du var. Endringer i historikken mens siden lukkes,
// blir ikke med, så det kan ikke vente til da.
var _scrollSaveTimer = null;
window.addEventListener('scroll', function() {
  clearTimeout(_scrollSaveTimer);
  _scrollSaveTimer = setTimeout(rememberScroll, 250);
}, { passive: true });

// Plassen en historikkoppføring husket, eller null. Ren funksjon — se test/caseMorph.test.js.
function historyScrollY(state) {
  var y = state && state.scrollY;
  return (typeof y === 'number' && isFinite(y) && y >= 0) ? y : null;
}

// En sak du åpner, starter øverst. Viser du saken du allerede står i, beholdes
// plassen. Ren funksjon — se test/caseMorph.test.js.
function caseOpenScrollsTop(current, sakId, addsHistory) {
  if (!addsHistory) return false;
  return !(current && current.page === 'sak' && current.sakId === sakId);
}

function navigateTo(page, addToHistory) {
  usageRecordNav(page);
  closeBeleggWhy();
  closeCopiedToast();
  closeCaseMoveNotice();
  flushPendingSakEdits();
  if (activePage === 'sak') document.title = 'PatentDesk — Sakslogg';
  // Saksliste-filteret nullstilles ved sidebytte (gjelder nå alle sakslister).
  if (page !== activePage) {
    AppState.ui.tagFilter = '';
    var fi = document.getElementById('tag-filter-input');
    if (fi) fi.value = '';
    var fc = document.getElementById('btn-filter-clear');
    if (fc) fc.style.display = 'none';
  }
  if (typeof page === 'string' && page.indexOf('sak/') === 0) {
    var sakId = page.slice(4);
    var cas   = cases.find(function(c) { return c.id === sakId; });
    var slug  = cas ? caseNumberToSlug(cas.caseNumber) : sakId;
    var toTop = caseOpenScrollsTop({ page: activePage, sakId: activeSakId }, sakId, addToHistory !== false);
    AppState.activeSakId = sakId;
    AppState.activePage  = 'sak';
    if (addToHistory !== false) rememberScroll();
    if (addToHistory !== false) history.pushState({ page: 'sak', sakId: sakId, idx: navDepth() + 1 }, '', '#sak/' + slug);
    render();
    // Etter pushState: lista har fått lagret rullingen sin, så «Tilbake» finner den igjen.
    if (toTop) window.scrollTo(0, 0);
    return;
  }
  if (typeof page === 'string' && page.indexOf('medlesing/') === 0) {
    var medlesingId = page.slice(10);
    AppState.activeMedlesingId = medlesingId;
    AppState.activePage        = 'medlesing';
    if (addToHistory !== false) rememberScroll();
    if (addToHistory !== false) history.pushState({ page: 'medlesing', medlesingId: medlesingId, idx: navDepth() + 1 }, '', '#medlesing/' + medlesingId);
    render();
    return;
  }
  if (VALID_PAGES.indexOf(page) === -1) page = 'hjem';
  AppState.activePage  = page;
  AppState.activeSakId = null;
  AppState.activeMedlesingId = null;
  if (addToHistory !== false) {
    var urlSlug = page === 'avsluttet' ? 'alle-saker' : page;
    rememberScroll();
    history.pushState({ page: page, idx: navDepth() + 1 }, '', '#' + urlSlug);
  }
  render();
}

function pageFromHash() {
  var hash = location.hash.replace('#', '').trim();
  if (hash.indexOf('sak/') === 0) {
    var slug = hash.slice(4);
    var id   = slugToCaseId(slug);
    AppState.activeSakId = id;
    return 'sak';
  }
  if (hash.indexOf('medlesing/') === 0) {
    AppState.activeMedlesingId = hash.slice(10);
    return 'medlesing';
  }
  if (hash === 'alle-saker') return 'avsluttet';
  return VALID_PAGES.indexOf(hash) !== -1 ? hash : 'hjem';
}

// Historikkoppføringen siden åpnes med. Adressen beholdes for en saksside og
// en åpen medlesing — ellers ble den «#sak», og en omlasting mistet saken.
// En ukjent sak åpner Hjem. Ren funksjon — se test/logicFixes.test.js.
function initialHistoryEntry(page, sakId, medlesingId, hash) {
  if (page === 'sak') {
    if (!sakId) return { page: 'hjem', state: { page: 'hjem' }, url: '#hjem' };
    return { page: 'sak', state: { page: 'sak', sakId: sakId }, url: '#' + hash };
  }
  if (page === 'medlesing' && medlesingId) {
    return { page: 'medlesing', state: { page: 'medlesing', medlesingId: medlesingId }, url: '#' + hash };
  }
  return { page: page, state: { page: page }, url: '#' + (page === 'avsluttet' ? 'alle-saker' : page) };
}

window.addEventListener('popstate', function(e) {
  closeCopiedToast();
  closeCaseMoveNotice();
  flushPendingSakEdits();
  var leaving = { page: activePage, sakId: activeSakId };
  if (e.state && e.state.page === 'sak') {
    AppState.activeSakId = e.state.sakId || null;
    AppState.activePage  = 'sak';
  } else if (e.state && e.state.page === 'medlesing' && e.state.medlesingId) {
    AppState.activeMedlesingId = e.state.medlesingId;
    AppState.activePage        = 'medlesing';
  } else {
    var page = (e.state && e.state.page) || pageFromHash() || 'hjem';
    AppState.activePage        = page;
    AppState.activeSakId       = null;
    AppState.activeMedlesingId = null;
  }
  caseHistoryRender(leaving, { page: activePage, sakId: activeSakId }, historyScrollY(e.state));
});

// ── Kortliste-klikk ────────────────────────────────
var _openDropdownId = null;

function closeAllDropdowns() {
  document.querySelectorAll('.card-dropdown').forEach(function(d) { d.parentNode && d.parentNode.removeChild(d); });
  _openDropdownId = null;
}

document.addEventListener('click', function(e) {
  if (!e.target.closest('.case-card-menu') && !e.target.closest('.sak-more-wrap') && !e.target.closest('.home-row-more')) closeAllDropdowns();
});

document.getElementById('case-list').addEventListener('click', function(e) {
  var histBtn  = e.target.closest('.btn-card-hist');
  var moreBtn  = e.target.closest('.btn-card-more');
  var card     = e.target.closest('.case-card');

  if (histBtn) {
    e.stopPropagation();
    openHistoryModal(histBtn.dataset.id);
    return;
  }

  if (moreBtn) {
    e.stopPropagation();
    var id = moreBtn.dataset.id;
    if (_openDropdownId === id) { closeAllDropdowns(); return; }
    closeAllDropdowns();
    _openDropdownId = id;
    var c = cases.find(function(x) { return x.id === id; });
    if (!c) return;
    var dropdown = document.createElement('div');
    dropdown.className = 'card-dropdown';
    var act = rowAction(c.status || 'ny', c.type === 'oppdrag', needsMedlesing(c, medlLog));
    var actIcon = act && act.type === 'medl-send' ? 'ti-users' : 'ti-check';
    dropdown.innerHTML =
      '<button class="card-dropdown-item btn-hist-item" data-id="' + id + '"><svg class="ti" aria-hidden="true"><use href="#ti-clock"/></svg> Historikk</button>' +
      (act ? '<button class="card-dropdown-item btn-row-action" data-id="' + id + '"><svg class="ti" aria-hidden="true"><use href="#' + actIcon + '"/></svg> ' + esc(act.label) + '</button>' : '') +
      sendNoMedlItemHtml(c, medlLog) +
      activeCaseMenuItemHtml(c) +
      unassignedMenuItemsHtml(c) +
      medlMenuItemsHtml(c, act && act.type === 'medl-send') +
      (c.status === 'avsluttet' && isApplication(c)
        ? '<button class="card-dropdown-item btn-row-outcome" data-id="' + id + '"><svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg> Endre utfall</button>'
        : '') +
      '<button class="card-dropdown-item btn-copy-path" data-cn="' + esc(c.caseNumber) + '"><svg class="ti" aria-hidden="true"><use href="#ti-copy"/></svg> Kopier mappe-sti</button>' +
      '<button class="card-dropdown-item btn-edit" data-id="' + id + '"><svg class="ti" aria-hidden="true"><use href="#ti-pencil"/></svg> Rediger</button>' +
      '<button class="card-dropdown-item danger btn-del" data-id="' + id + '"><svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg> Slett</button>';
    moreBtn.closest('.case-card-menu').appendChild(dropdown);

    dropdown.addEventListener('click', function(ev) {
      var btn = ev.target.closest('button');
      if (!btn) return;
      ev.stopPropagation();
      closeAllDropdowns();
      // Fokus tilbake til raden før handlingen: en ny render finner den igjen på sak-id,
      // og en dialog husker raden som den å gå tilbake til.
      var rowEl = btn.closest('.case-card') || document.querySelector('#case-list .case-card[data-id="' + id + '"]');
      if (rowEl) rowEl.focus();
      if (btn.classList.contains('btn-hist-item')) {
        openHistoryModal(btn.dataset.id);
      } else if (handleUnassignedMenuClick(btn)) {
        // håndtert
      } else if (handleMedlMenuClick(btn)) {
        // håndtert
      } else if (btn.classList.contains('btn-row-action')) {
        runRowAction(btn.dataset.id);
      } else if (btn.classList.contains('btn-active-toggle')) {
        dispatch('ACTIVE_CASE_TOGGLE', { id: btn.dataset.id });
      } else if (btn.classList.contains('btn-row-outcome')) {
        editOutcome(btn.dataset.id);
      } else if (btn.classList.contains('btn-copy-path')) {
        copyToClipboard(buildCasePath(btn.dataset.cn), btn);
      } else if (btn.classList.contains('btn-edit')) {
        var c2 = cases.find(function(x) { return x.id === btn.dataset.id; });
        if (c2) openModal(c2);
      } else if (btn.classList.contains('btn-del')) {
        openConfirm(btn.dataset.id);
      }
    });
    return;
  }

  // Klikk på kortet (ikke knapper) → sakssiden
  if (card && !e.target.closest('button')) {
    openCaseRow(card);
  }
});

// ── Saksrader som tastaturmål ──────────────────────
// Kortet åpnes med et kort fargeskifte (CSS: .go-open, bare uten redusert bevegelse).
function openCaseRow(card) {
  card.classList.remove('go-open');
  void card.offsetWidth;
  card.classList.add('go-open');
  caseOpenFrom(card, card.dataset.id);
}

// Piltaster, Home/End og Enter virker bare når selve raden har fokus: i ⏱/⋯
// og i en åpen ⋯-meny beholder knappene sin egen oppførsel.
document.getElementById('case-list').addEventListener('keydown', function(e) {
  var card = e.target;
  // Åpen ⋯-meny: Esc lukker og gir fokus til raden, Tab ut lukker menyen
  var owner = card.closest ? card.closest('.case-card') : null;
  if (owner && this.querySelector('.card-dropdown') && (e.key === 'Escape' || (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey))) {
    closeAllDropdowns();
    owner.focus();
    if (e.key === 'Escape') e.preventDefault();
    return;
  }
  if (!card.classList || !card.classList.contains('case-card')) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    openCaseRow(card);
  } else if ((e.key === 'm' || e.key === 'M')) {
    var more = card.querySelector('.btn-card-more');
    if (!more) return;
    e.preventDefault();
    more.click();
    var first = card.querySelector('.card-dropdown button');
    if (first) first.focus();
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
    var cards = Array.prototype.slice.call(this.querySelectorAll('.case-card:not(.case-ghost)'));
    var to = nextRowIndex(cards.indexOf(card), cards.length, e.key);
    if (to === -1) return;
    e.preventDefault();
    cards[to].focus();
  }
});
// Raden som får fokus (tastatur eller klikk) er den ene som står i tabulatorrekkefølgen.
document.getElementById('case-list').addEventListener('focusin', function(e) {
  var card = e.target.closest ? e.target.closest('.case-card') : null;
  if (!card) return;
  setRovingRow(this, Array.prototype.indexOf.call(this.children, card));
});

// ── Pågående sak i drawer ──────────────────────────
document.getElementById('drawer-active-open').addEventListener('click', function() {
  if (this.dataset.id) navigateTo('sak/' + this.dataset.id);
});
document.getElementById('drawer-active-clear').addEventListener('click', function() {
  if (activeCase) dispatch('ACTIVE_CASE_TOGGLE', { id: activeCase.id });
});

// ── Logo → hjem ────────────────────────────────────
document.getElementById('logo-home-link').addEventListener('click', function(e) {
  e.preventDefault(); navigateTo('hjem');
});

// ── Sortering ──────────────────────────────────────
document.getElementById('case-list-head').addEventListener('click', function(e) {
  var btn = e.target.closest('.clh[data-sort]'); if (!btn) return;
  _lsSet(ALL_SORT_STORE_KEY, JSON.stringify(nextAllSort(loadAllSort(), btn.dataset.sort)));
  render();
  var again = document.querySelector('#case-list-head .clh[data-sort="' + btn.dataset.sort + '"]');
  if (again) again.focus();
});
document.querySelectorAll('th.sortable').forEach(function(th) {
  th.addEventListener('click', function() {
    var col = th.dataset.col;
    sortCol === col ? sortDir *= -1 : (sortCol = col, sortDir = 1);
    render();
  });
});

// ── Navigasjon-tabs ────────────────────────────────
document.querySelectorAll('.nav-tab[data-page]').forEach(function(tab) {
  tab.addEventListener('click', function(e) { e.preventDefault(); navigateTo(tab.dataset.page); });
});

// ── Historikk-modal ────────────────────────────────
document.getElementById('btn-history-close').addEventListener('click', function() { closeBackdrop('history-backdrop'); });
document.getElementById('history-backdrop').addEventListener('click', function(e) { if (e.target === this) closeBackdrop('history-backdrop'); });
(function() {
  var body = document.getElementById('history-modal-body');
  function copy(e) {
    var v = e.target.closest('[data-hist-copy]');
    if (!v) return;
    if (e.type === 'keydown') {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
    }
    // Et dra for å markere tekst i datoen skal ikke kopiere hele datoen
    var sel = window.getSelection && window.getSelection();
    if (e.type === 'click' && sel && !sel.isCollapsed && v.contains(sel.anchorNode)) return;
    mhCopyValue(v, v.textContent);
  }
  body.addEventListener('click', copy);
  body.addEventListener('keydown', copy);
})();
document.getElementById('sak-tl').addEventListener('click', function(e) {
  if (e.target.closest('.sak-tl-more') && activeSakId) openHistoryModal(activeSakId);
});
document.getElementById('btn-sak-history').addEventListener('click', function() {
  if (activeSakId) openHistoryModal(activeSakId);
});

document.getElementById('btn-sak-active').addEventListener('click', function() {
  if (activeSakId) dispatch('ACTIVE_CASE_TOGGLE', { id: activeSakId });
});

document.getElementById('btn-sak-unassigned-confirm').addEventListener('click', function() {
  if (activeSakId) dispatch('CASE_UNASSIGNED_SET', { id: activeSakId, value: false });
});
document.getElementById('btn-sak-unassigned-drop').addEventListener('click', function() {
  if (activeSakId) dropUnassignedCase(activeSakId);
});

document.getElementById('btn-sak-more').addEventListener('click', function(e) {
  e.stopPropagation();
  var id = activeSakId; if (!id) return;
  if (_openDropdownId === 'sak-more') { closeAllDropdowns(); return; }
  closeAllDropdowns();
  _openDropdownId = 'sak-more';
  var c = cases.find(function(x) { return x.id === id; });
  if (!c) return;
  var dropdown = document.createElement('div');
  dropdown.className = 'card-dropdown';
  dropdown.innerHTML =
    '<button class="card-dropdown-item btn-sak-hist"><svg class="ti" aria-hidden="true"><use href="#ti-clock"/></svg> Historikk</button>' +
    '<button class="card-dropdown-item btn-sak-edit"><svg class="ti" aria-hidden="true"><use href="#ti-pencil"/></svg> Rediger sak</button>' +
    activeCaseMenuItemHtml(c) +
    unassignedMenuItemsHtml(c) +
    medlMenuItemsHtml(c, needsMedlesing(c, medlLog)) +
    sendNoMedlItemHtml(c, medlLog) +
    (c.status === 'avsluttet' && isApplication(c)
      ? '<button class="card-dropdown-item btn-sak-outcome"><svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg> Endre utfall</button>'
      : '') +
    '<button class="card-dropdown-item btn-sak-copy-path" data-cn="' + esc(c.caseNumber) + '"><svg class="ti" aria-hidden="true"><use href="#ti-copy"/></svg> Kopier mappe-sti</button>' +
    '<button class="card-dropdown-item danger btn-sak-del" data-id="' + id + '"><svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg> Slett sak</button>';
  this.closest('.sak-more-wrap').appendChild(dropdown);
  dropdown.addEventListener('click', function(ev) {
    var btn = ev.target.closest('button');
    if (!btn) return;
    ev.stopPropagation();
    closeAllDropdowns();
    if (handleUnassignedMenuClick(btn)) {
      // håndtert
    } else if (handleMedlMenuClick(btn)) {
      // håndtert
    } else if (btn.classList.contains('btn-sak-hist')) {
      openHistoryModal(id);
    } else if (btn.classList.contains('btn-sak-edit')) {
      openModal(c);
    } else if (btn.classList.contains('btn-active-toggle')) {
      dispatch('ACTIVE_CASE_TOGGLE', { id: btn.dataset.id });
    } else if (btn.classList.contains('btn-sak-outcome')) {
      editOutcome(id);
    } else if (btn.classList.contains('btn-sak-copy-path')) {
      copyToClipboard(buildCasePath(btn.dataset.cn), btn);
    } else if (btn.classList.contains('btn-sak-del')) {
      openConfirm(btn.dataset.id);
    }
  });
});

// ── Saksdokumenter dropdown ─────────────────────────
(function() {
  var dd = document.getElementById('sak-docs-dropdown');

  // Saksmappe finnes to steder — i sakshodet og i fanelinjen — men det er
  // ett nedtrekk. Det flyttes inn i wrapperen til knappen som åpnet det, slik
  // at den absolutte plasseringen og lytterne under fortsetter å virke uendret.
  document.addEventListener('click', function(e) {
    var trigger = e.target.closest('.btn-sak-docs');
    if (trigger) {
      e.stopPropagation();
      var wrap = trigger.closest('.sak-docs-wrap');
      if (!wrap) return;
      if (dd.style.display !== 'none' && wrap.contains(dd)) { dd.style.display = 'none'; return; }
      if (!wrap.contains(dd)) wrap.appendChild(dd);
      dd.style.display = '';
      return;
    }
    if (!dd.contains(e.target)) dd.style.display = 'none';
  });

  function activeSakFile(idx) {
    var cas = activeSakId && cases.find(function(c) { return c.id === activeSakId; });
    if (!cas) return null;
    var data = loadSakData(cas.id);
    if (!data || !Array.isArray(data.files) || !data.files[idx]) return null;
    return { cas: cas, data: data, file: data.files[idx] };
  }

  dd.addEventListener('click', function(e) {
    // Venstreklikk på en dokumentlenke: la nettleseren navigere (target=_blank),
    // og lukk nedtrekket. Midtklikk gir auxclick (ikke click) og håndteres nativt
    // av nettleseren som bakgrunnsfane uten å lukke nedtrekket.
    // En .md- eller .docx-fil vises formatert i en ny fane (bare via den lokale serveren);
    // fanen åpnes i selve klikket, så den ikke stoppes som en popup.
    var openLink = e.target.closest('.sak-docs-open');
    if (openLink) {
      dd.style.display = 'none';
      var mdCtx = activeSakFile(parseInt(openLink.getAttribute('data-idx'), 10));
      if (mdCtx && _fileIsFormatted(mdCtx.file.name) && _docServedLocally(window.location)) {
        var tab = window.open('', '_blank');
        if (tab) {
          e.preventDefault();
          mdOpenInTab(tab, openLink.href, _fileResolvedName(mdCtx.file.name));
        }
      }
      return;
    }

    var copyBtn = e.target.closest('.sak-docs-copy');
    if (copyBtn) {
      var ctx2 = activeSakFile(parseInt(copyBtn.getAttribute('data-idx'), 10));
      if (!ctx2) return;
      var path = _docRootJoin(loadDocRoot(), ctx2.cas.caseNumber, _fileResolvedName(ctx2.file.name));
      navigator.clipboard.writeText(path).then(function() {
        var orig = copyBtn.innerHTML;
        copyBtn.innerHTML = '<svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg>';
        copyBtn.classList.add('copied');
        setTimeout(function() {
          copyBtn.innerHTML = orig;
          copyBtn.classList.remove('copied');
        }, 2000);
      });
      return;
    }

    var delBtn = e.target.closest('.sak-docs-del');
    if (delBtn) {
      if (!activeSakId) return;
      dispatch('FILE_DELETE', { id: activeSakId, idx: parseInt(delBtn.getAttribute('data-idx'), 10) });
      return;
    }

    var renameBtn = e.target.closest('.sak-docs-rename');
    if (renameBtn) {
      var idx = parseInt(renameBtn.getAttribute('data-idx'), 10);
      var ctx3 = activeSakFile(idx);
      if (!ctx3) return;
      var row = renameBtn.closest('.sak-docs-dropdown-row');
      var openBtnEl = row.querySelector('.sak-docs-open');
      // To felt: visningsnavn (bare i listen) og filnavn (lenken).
      var mkInput = function(cls, value, placeholder, label) {
        var el = document.createElement('input');
        el.type = 'text';
        el.className = 'sak-docs-rename-input ' + cls;
        el.maxLength = FILE_LABEL_MAX;
        el.value = value;
        el.placeholder = placeholder;
        el.setAttribute('aria-label', label);
        return el;
      };
      var labelInput = mkInput('sak-docs-label-input', ctx3.file.label || '', _fileDisplayName(ctx3.file.name), 'Navn i PatentDesk');
      var input = mkInput('sak-docs-name-input', ctx3.file.name, 'Filnavn', 'Filnavn');
      labelInput.title = 'Navn i PatentDesk (tomt = filnavnet)';
      input.title = 'Filnavn i saksmappen';
      var edit = document.createElement('div');
      edit.className = 'sak-docs-edit';
      edit.appendChild(labelInput);
      edit.appendChild(input);
      openBtnEl.replaceWith(edit);
      labelInput.focus();
      labelInput.select();
      var done = false;
      var commit = function() {
        if (done) return;
        done = true;
        var next = applyFileEdit(ctx3.file, input.value, labelInput.value);
        if (next.name !== ctx3.file.name || (next.label || '') !== (ctx3.file.label || '')) {
          dispatch('FILE_RENAME', { id: activeSakId, idx: idx, name: input.value, label: labelInput.value });
        } else {
          renderSakFileList(ctx3.data);
        }
      };
      var cancel = function() {
        if (done) return;
        done = true;
        renderSakFileList(ctx3.data);
      };
      [labelInput, input].forEach(function(el) {
        el.addEventListener('keydown', function(ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancel(); }
        });
        // Lagre når fokus forlater begge feltene, ikke ved bytte mellom dem.
        el.addEventListener('blur', function() {
          setTimeout(function() { if (!edit.contains(document.activeElement)) commit(); }, 0);
        });
      });
      return;
    }
  });

  var addInput = document.getElementById('sak-docs-add-input');
  var addBtn   = document.getElementById('btn-sak-docs-add');
  addBtn.addEventListener('click', function() {
    var name = addInput.value.trim();
    if (!name || !activeSakId) return;
    dispatch('FILE_ADD', { id: activeSakId, name: name });
    addInput.value = '';
  });
  addInput.addEventListener('keydown', function(ev) {
    if (ev.key === 'Enter') { ev.preventDefault(); addBtn.click(); }
  });

  var folderBtn = document.getElementById('btn-sak-docs-folder');
  folderBtn.addEventListener('click', function() {
    var cas = activeSakId && cases.find(function(c) { return c.id === activeSakId; });
    if (!cas) return;
    copyToClipboard(buildCasePath(cas.caseNumber), folderBtn);
  });

  var openAllBtn = document.getElementById('btn-sak-docs-openall');
  openAllBtn.addEventListener('click', function() {
    var cas = activeSakId && cases.find(function(c) { return c.id === activeSakId; });
    if (!cas) return;
    var data = loadSakData(cas.id);
    var files = (data && data.files) || [];
    var root = loadDocRoot();
    var pdfs = files.filter(function(f) { return _fileIsPdf(f.name); });
    if (!pdfs.length) { showToast('Ingen PDF-dokumenter å åpne.'); return; }
    pdfs.forEach(function(f) {
      var fileUrl = _docFileUrl(root, cas.caseNumber, f.name, window.location);
      window.open(fileUrl, '_blank');
    });
    dd.style.display = 'none';
  });
})();

// ── Slett sak ──────────────────────────────────────
var pendingDeleteId   = null;
var pendingDeleteType = 'case';
function openConfirm(id, type)  {
  pendingDeleteId = id;
  pendingDeleteType = type || 'case';
  var isMedl = pendingDeleteType === 'medlesing';
  document.getElementById('confirm-modal-title').textContent = isMedl ? 'Slett medlesing' : 'Slett sak';
  var textEl = document.querySelector('#confirm-backdrop .modal-text');
  if (textEl) textEl.textContent = isMedl
    ? 'Er du sikker på at du vil slette denne medlesingen? Dette kan ikke angres.'
    : 'Er du sikker på at du vil slette denne saken? Dette kan ikke angres.';
  openBackdrop('confirm-backdrop');
}
function closeConfirm()   { pendingDeleteId = null; pendingDeleteType = 'case'; closeBackdrop('confirm-backdrop'); }
document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirm);
document.getElementById('confirm-backdrop').addEventListener('click', function(e) { if (e.target === this) closeConfirm(); });
document.getElementById('btn-confirm-delete').addEventListener('click', function() {
  if (pendingDeleteId) {
    dispatch(pendingDeleteType === 'medlesing' ? 'MEDLESING_DELETE' : 'CASE_DELETE', { id: pendingDeleteId });
  }
  closeConfirm();
});

// ── Legg til / Rediger sak ─────────────────────────
var editIdEl   = document.getElementById('edit-id');
var fCaseNum   = document.getElementById('f-case-number');
var fDueDate   = document.getElementById('f-due-date');
var fTitle     = document.getElementById('f-title');
var fNotes     = document.getElementById('f-notes');
// Notatet er det samme som «Synlig i oversikten» på sakssiden: maks
// NOTE_VIS_MAX tegn på én linje. Et eldre, lengre notat beholdes uendret.
function syncModalNoteCount() {
  var el = document.getElementById('f-notes-count');
  if (!el) return;
  el.textContent = noteCountText(fNotes.value);
  el.classList.toggle('is-over', visibleNoteOverLimit(fNotes.value));
}
bindOneLineNote(fNotes);
fNotes.addEventListener('input', syncModalNoteCount);
var fModalTags = document.getElementById('f-modal-tags');
var fieldError = document.getElementById('field-error');
var fieldWarn  = document.getElementById('field-warn');
var _dupWarnPending = false;
var fDuration   = document.getElementById('f-duration');
var fCaseBuffer = document.getElementById('f-case-buffer');
var fFilingDate = document.getElementById('f-filing-date');
var fPriorityDate = document.getElementById('f-priority-date');
var fHasPriority  = document.getElementById('f-has-priority');
var fPlannedDate  = document.getElementById('f-planned-date');

// «Planlagt ferdig» og bufferfeltet er samme tall: frist − dato i
// kalenderdager (plannedDateFromBuffer / bufferFromPlannedDate). Datoen følger
// fristen, slik bufferen gjør. Tom buffer viser standarddatoen som plassholder.
function _modalDueIso() {
  var t = (fDueDate.value || '').trim();
  return t && isValidDate(t) ? parseDate(t) : '';
}
// _modalPlannedTyped: datofeltet var det du skrev i sist. Bare da leses det
// ved lagring (modalPlannedBuffer); ellers er det et speil av bufferen.
var _modalPlannedTyped = false;
function _syncModalPlannedFromBuffer() {
  if (!fPlannedDate) return;
  _modalPlannedTyped = false;
  var due = _modalDueIso();
  var t = (fCaseBuffer.value || '').trim();
  var b = t === '' ? null : parseInt(t, 10);
  fPlannedDate.value = b == null || isNaN(b) ? '' : toDisplay(plannedDateFromBuffer(due, b));
  var def = due ? toDisplay(plannedDateFromBuffer(due, typeBufferFor({ status: getSelectedStatus() }))) : '';
  fPlannedDate.placeholder = def ? 'Standard: ' + def : 'åååå.mm.dd';
}
function _syncModalBufferFromPlanned() {
  _modalPlannedTyped = true;
  var t = (fPlannedDate.value || '').trim();
  if (t === '') { fCaseBuffer.value = ''; return; }
  var due = _modalDueIso();
  if (!due || !isValidDate(t)) return;
  fCaseBuffer.value = String(bufferFromPlannedDate(due, parseDate(t)));
}
if (fPlannedDate) fPlannedDate.addEventListener('input', _syncModalBufferFromPlanned);
fCaseBuffer.addEventListener('input', _syncModalPlannedFromBuffer);
// Ny frist: bufferen står, og datoen følger fristen — men en dato du nettopp
// skrev (f.eks. før fristen var fylt ut) står, og bufferen regnes ut fra den
fDueDate.addEventListener('input', function() {
  if (_modalPlannedTyped) _syncModalBufferFromPlanned(); else _syncModalPlannedFromBuffer();
});

// «Prioritet fra annen søknad» krysses av når eieren endrer en dato i dialogen
// og prioritetsdatoen er før innleveringsdatoen (priorityFromDates); den
// fjernes aldri av seg selv. Å åpne dialogen krysser ikke av (lagret verdi).
function _syncModalPriorityFromDates() {
  if (fHasPriority.checked) return;
  var filing = filingDateFromInput(fFilingDate.value), prio = filingDateFromInput(fPriorityDate.value);
  if (priorityFromDates(filing, prio)) { fHasPriority.checked = true; _syncModalBuffer(true); }
}
[fFilingDate, fPriorityDate].forEach(function(el) { el.addEventListener('change', _syncModalPriorityFromDates); });
// Prioritet endrer bare grensene; det du har skrevet i buffer/dato står
fHasPriority.addEventListener('change', function() { _syncModalBuffer(true); });

// Modal-tidslinje state
// _tlModalHorizon / _tlModalAxisMode er nå i _tlConfig['modal-timeline']

// Bulk-mode i modal
var _modalBulkMode = 'auto'; // 'auto' | 'fast'
var _modalBulkParsed = [];

// kind: valgt verdi i «Type / Status» — 'oppdrag', 'op' eller en søknadsstatus.
function _setModalOppdrag(kind) {
  var isOppdrag = kind === 'oppdrag', isOp = kind === 'op';
  document.getElementById('modal-row-sak').style.display     = isOppdrag || isOp ? 'none' : '';
  document.getElementById('modal-row-oppdrag').style.display = isOppdrag ? '' : 'none';
  document.getElementById('modal-row-opcase').style.display  = isOp ? '' : 'none';
  // Parter og mottaksdato legges inn bare når saken opprettes
  var editing = !!editIdEl.value;
  document.querySelectorAll('#modal-row-opcase .op-create-only').forEach(function(el) { el.style.display = editing ? 'none' : ''; });
  // En OP-sak bytter ikke type, og en søknad blir ikke en OP-sak
  var orig = editing ? cases.find(function(c) { return c.id === editIdEl.value; }) : null;
  var statusRow = document.getElementById('modal-row-status');
  if (statusRow) statusRow.style.display = orig && isOpCase(orig) ? 'none' : '';
  var opRadio = document.querySelector('input[name="status"][value="op"]');
  if (opRadio) opRadio.closest('label').style.display = orig && !isOpCase(orig) ? 'none' : '';
  var prioRow = document.getElementById('modal-row-priority');
  if (prioRow) prioRow.style.display = isOppdrag || isOp ? 'none' : '';
  _syncModalBuffer();
  _syncModalUnassigned();
  _syncModalMedl();
}

// ── Medlesing i «Rediger sak» ──────────────────────
// Navn på lista er trimmet, så ingen kan starte med mellomrom: verdien kan
// ikke kollidere med en kollega. Brukes også av «+ Ny medlesing».
var MEDL_NEW_OPTION = ' +ny';
var fMedlReader = document.getElementById('f-medl-reader');
var fMedlNew    = document.getElementById('f-medl-new');
var fMedlDate   = document.getElementById('f-medl-date');

// Bare når en eksisterende søknad redigeres — ikke for oppdrag eller nye saker.
function _syncModalMedl() {
  var row = document.getElementById('modal-row-medl');
  var st = getSelectedStatus();
  if (row) row.style.display = editIdEl.value && st !== 'oppdrag' && st !== 'op' ? '' : 'none';
}

function _fillModalMedl(c) {
  var cur = c ? caseMedlFor(medlLog, c.id) : null;
  var choices = medlReaderChoices(medleserList, cur ? cur.reader : '');
  fMedlReader.innerHTML = '<option value="">— Ingen —</option>' +
    choices.map(function(m) {
      return '<option value="' + esc(m.name) + '">' + esc(m.name) + (m.active ? '' : ' (inaktiv)') + '</option>';
    }).join('') +
    '<option value="' + MEDL_NEW_OPTION + '">+ Ny medleser…</option>';
  fMedlReader.value = cur ? (choices.find(function(m) { return _medlKey(m.name) === _medlKey(cur.reader); }) || {}).name : '';
  fMedlNew.value = '';
  fMedlDate.value = cur ? toDisplay(cur.sent) : '';
  _syncModalMedlInputs();
}

function _syncModalMedlInputs() {
  var v = fMedlReader.value;
  fMedlNew.style.display = v === MEDL_NEW_OPTION ? '' : 'none';
  fMedlDate.disabled = !v;
  if (v && !fMedlDate.value) fMedlDate.value = toDisplay(todayStr());
}

fMedlReader.addEventListener('change', function() {
  _syncModalMedlInputs();
  if (this.value === MEDL_NEW_OPTION) fMedlNew.focus();
});

// Leser feltene; { error } ved feil, ellers { reader, date, addToList }.
function _readModalMedl() {
  var v = fMedlReader.value;
  if (!v) return { reader: '', date: '', addToList: false };
  var isNew = v === MEDL_NEW_OPTION;
  var reader = isNew ? fMedlNew.value.trim() : v;
  if (!reader) return { error: 'Skriv navnet på den nye medleseren.' };
  var date = filingDateFromInput(fMedlDate.value);
  if (!date) return { error: 'Ugyldig dato for medlesing — bruk formatet åååå.mm.dd.' };
  return { reader: reader, date: date, addToList: isNew };
}

// «Ikke fordelt» gjelder bare Ny søknader; avkrysningen skjules ellers.
function _syncModalUnassigned() {
  var row = document.getElementById('modal-row-unassigned');
  if (row) row.style.display = getSelectedStatus() === 'ny' ? '' : 'none';
}

// Bufferfeltet følger valgt status: skjult der buffer ikke gjelder (oppdrag,
// Fristarkiv), og plassholderen viser standarden for typen. Byttes statusen
// bort fra sakens nåværende, tømmes feltet — egen buffer følger ikke med til
// en ny frist (se modalCaseBuffer). Tilbake til opprinnelig status gir den
// tilbake.
// keepValue: behold det som står i feltene (bare grensene oppdateres).
function _syncModalBuffer(keepValue) {
  if (!fCaseBuffer) return;
  var st = getSelectedStatus();
  var applies = st !== 'oppdrag' && st !== 'op' && st !== 'fristarkiv' && st !== 'avsluttet';
  fCaseBuffer.closest('.field-group').style.display = applies ? '' : 'none';
  if (fPlannedDate) fPlannedDate.closest('.field-group').style.display = applies ? '' : 'none';
  // Ny med prioritet: ingen øvre grense (maxBufferFor)
  if (isPrioritySoft({ type: 'sak', status: st, hasPriority: !!(fHasPriority && fHasPriority.checked) })) fCaseBuffer.removeAttribute('max');
  else fCaseBuffer.max = '365';
  fCaseBuffer.placeholder = 'Standard: ' + typeBufferFor({ status: st });
  // Myk frist kan utsettes etter fristen (canPostpone)
  var late = canPostpone({ type: 'sak', status: st, hasPriority: !!(fHasPriority && fHasPriority.checked) });
  if (late) fCaseBuffer.removeAttribute('min'); else fCaseBuffer.min = '0';
  var hint = document.getElementById('f-case-buffer-hint');
  if (hint) hint.hidden = !late;
  var orig = editIdEl.value ? cases.find(function(c) { return c.id === editIdEl.value; }) : null;
  if (keepValue) return;
  // En dato du har skrevet står ved statusbytte; bufferen regnes fra den
  if (_modalPlannedTyped) { _syncModalBufferFromPlanned(); return; }
  if (isApplication(orig)) {
    fCaseBuffer.value = (st === orig.status && orig.caseBuffer != null) ? String(orig.caseBuffer) : '';
  }
  _syncModalPlannedFromBuffer();
}

function getSelectedStatus() {
  var radios = document.querySelectorAll('input[name="status"]');
  for (var i = 0; i < radios.length; i++) { if (radios[i].checked) return radios[i].value; }
  return modalFallbackStatus(editIdEl.value ? cases.find(function(c) { return c.id === editIdEl.value; }) : null);
}

// Avsluttet har ingen knapp i «Rediger sak» (settes når saken lukkes). Uten
// avkrysset knapp beholder en avsluttet sak statusen sin i stedet for å bli Ny.
// Ren funksjon — se test/caseMedlesing.test.js.
function modalFallbackStatus(orig) {
  return orig && orig.status === 'avsluttet' ? 'avsluttet' : 'ny';
}
function setSelectedStatus(val) {
  document.querySelectorAll('input[name="status"]').forEach(function(r) { r.checked = (r.value === val); });
  _setModalOppdrag(val);
}
// Fanen «Legg til» åpner på når en ny sak legges til. «Flere saker» er
// standard, men den legger alltid inn Ny søknader, og oppdrag legges inn ett
// og ett — derfor åpner Fristarkiv, Viderebehandling og Oppdrag på «Én sak».
// Rene funksjoner — se test/addModalTab.test.js.
function defaultAddTab(page) {
  return ['fristarkiv', 'viderebehandling', 'oppdrag', 'op'].indexOf(page) >= 0 ? 'sak' : 'bulk';
}
function addButtonLabel(page) {
  return defaultAddTab(page) === 'bulk' ? '+ Legg til saker' : '+ Legg til sak';
}
// focusId: feltet som skal få markøren (blyanten i sakshodet); ellers det første.
function openModal(c, focusId) {
  _modalPlannedTyped = false;   // ny dialog: datofeltet speiler bufferen
  fieldError.textContent = '';
  fieldWarn.textContent  = '';
  _dupWarnPending = false;

  // Determine context
  var defaultOppdrag = !c && activePage === 'oppdrag';
  var isOppdrag = (c && c.type === 'oppdrag') || defaultOppdrag;
  var defaultOp = !c && activePage === 'op';
  var isOp = (c && isOpCase(c)) || defaultOp;

  document.getElementById('modal-title').textContent = c
    ? (isOppdrag ? 'Rediger oppdrag' : isOp ? 'Rediger OP-sak' : 'Rediger sak')
    : 'Legg til sak';

  // Reset adv toggle
  document.getElementById('modal-adv-toggle').classList.remove('open');
  document.getElementById('modal-adv-body').classList.remove('open');

  // Switch to sak pane. Saks-id settes først: fanebyttet bruker den til å
  // avgjøre om tittelen er «Legg til» eller «Rediger».
  editIdEl.value = c ? c.id : '';
  _modalSwitchTab('sak');

  if (c) {
    editIdEl.value   = c.id;
    fCaseNum.value   = c.caseNumber;
    document.getElementById('f-case-number-op').value = c.caseNumber;
    fDueDate.value   = toDisplay(parseDate(c.dueDate || ''));
    document.getElementById('f-due-date-op').value = toDisplay(parseDate(c.dueDate || ''));
    fTitle.value     = c.title;
    fNotes.value     = c.notes || '';
    syncModalNoteCount();
    fModalTags.value = c.tags  || '';
    fDuration.value   = c.duration || '';
    fCaseBuffer.value = c.caseBuffer != null ? String(c.caseBuffer) : '';
    fFilingDate.value = !isApplication(c) ? '' : toDisplay((loadSakData(c.id) || {}).filingDate || '');
    fPriorityDate.value = !isApplication(c) ? '' : toDisplay((loadSakData(c.id) || {}).priorityDate || '');
    _fillModalOp(c);
    if (c.notes || c.tags) {
      document.getElementById('modal-adv-toggle').classList.add('open');
      document.getElementById('modal-adv-body').classList.add('open');
    }
    document.getElementById('f-unassigned').checked = isUnassigned(c);
    fHasPriority.checked = hasPriorityClaim(c);
    _fillModalMedl(c);
    setSelectedStatus(isOppdrag ? 'oppdrag' : isOp ? 'op' : (c.status || 'ny'));
  } else {
    document.getElementById('f-unassigned').checked = UNASSIGNED_NEW_DEFAULT;
    fHasPriority.checked = false;
    _fillModalMedl(null);
    editIdEl.value = fCaseNum.value = fDueDate.value = fTitle.value = fNotes.value = fModalTags.value = fDuration.value = fCaseBuffer.value = fPlannedDate.value = fFilingDate.value = fPriorityDate.value = '';
    document.getElementById('f-case-number-op').value = '';
    document.getElementById('f-due-date-op').value = '';
    _fillModalOp(null);
    syncModalNoteCount();
    var defStatus = defaultOppdrag ? 'oppdrag' : defaultOp ? 'op'
      : (['statistikk','innstillinger','hjem'].indexOf(activePage) >= 0 ? 'ny' : activePage);
    setSelectedStatus(defStatus);
  }

  var openBulk = !c && defaultAddTab(activePage) === 'bulk';
  if (openBulk) _modalSwitchTab('bulk');

  if (openBulk) renderTimeline({ target: 'modal-timeline' });
  else          renderModalSingleDraft();
  openBackdrop('modal-backdrop');
  setTimeout(function() {
    var want = !openBulk && focusId ? document.getElementById(focusId) : null;
    if (want && want.offsetParent !== null) {
      want.focus();
      if (typeof want.select === 'function' && want.tagName === 'INPUT') want.select();
      return;
    }
    (openBulk ? document.getElementById('modal-bulk-paste')
      : isOppdrag ? document.getElementById('f-case-number-op')
      : isOp ? document.getElementById('f-op-number') : fCaseNum).focus();
  }, 50);
}
// OP-feltene i dialogen: tomme for en ny sak, nummer/frist/vindu ved redigering.
var OP_MODAL_FIELDS = ['f-op-number', 'f-op-due', 'f-op-duration', 'f-op-patent', 'f-op-holder',
  'f-op-received', 'f-op-opponent', 'f-op-opponent-agent'];
function _fillModalOp(c) {
  OP_MODAL_FIELDS.forEach(function(fid) { document.getElementById(fid).value = ''; });
  if (!c || !isOpCase(c)) return;
  document.getElementById('f-op-number').value = c.caseNumber || '';
  document.getElementById('f-op-due').value = toDisplay(c.dueDate || '');
  document.getElementById('f-op-duration').value = c.duration || '';
}
function _readModalOp(editing) {
  function v(fid) { return document.getElementById(fid).value; }
  return opModalPayload({ number: v('f-op-number'), due: v('f-op-due'), duration: v('f-op-duration'),
    patentNo: v('f-op-patent'), holder: v('f-op-holder'), received: v('f-op-received'),
    opponent: v('f-op-opponent'), opponentAgent: v('f-op-opponent-agent') }, editing);
}
function closeModal() { closeBackdrop('modal-backdrop'); }

