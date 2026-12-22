// ════════════════════════════════════════════════════════════════════════════
// SEKSJON 5 · UI-KOMPONENTER
// Renderfunksjoner: leser AppState, skriver til DOM
// Ingen localStorage-kall, ingen forretningslogikk
// ════════════════════════════════════════════════════════════════════════════

// ── Navigasjon ─────────────────────────────────────
// Sider uten tellemerke i menyen. Alle saker lister hver sak, så et tall der
// sier ikke noe du kan handle på (og telte tidligere bare de avsluttede).
var NAV_PAGES_WITHOUT_BADGE = ['hjem', 'statistikk', 'innstillinger', 'avsluttet'];

// Ren funksjon — se test/navBadge.test.js.
function navHasBadge(page) {
  return NAV_PAGES_WITHOUT_BADGE.indexOf(page) === -1;
}

// Tallene i menymerket. Saker som ikke er fordelt, er ikke dine ennå: de
// telles ikke i merket, men vises som et grått tillegg («+3») ved «Nye saker».
// Ren funksjon — se test/navBadge.test.js.
function navCountParts(page, list) {
  var waiting = page === 'ny' ? list.filter(isUnassigned).length : 0;
  return { own: list.length - waiting, waiting: waiting };
}

function updateNav() {
  // Grupper saker per side i én gjennomgang i stedet for ett filter per fane
  var byPage = { ny: [], viderebehandling: [], fristarkiv: [], avsluttet: [], oppdrag: [], op: [] };
  cases.forEach(function(c) {
    if (c.type === 'oppdrag') { if (c.status !== 'avsluttet') byPage.oppdrag.push(c); return; }
    if (isOpCase(c)) { if (c.status !== 'avsluttet') byPage.op.push(c); return; }
    var s = c.status || 'ny';
    if (byPage[s]) byPage[s].push(c);
  });
  document.querySelectorAll('.nav-tab[data-page]').forEach(function(tab) {
    var page = tab.dataset.page;
    tab.classList.toggle('active', page === activePage);
    var badge = tab.querySelector('.nav-count');
    if (!navHasBadge(page)) { if (badge) badge.remove(); return; }
    if (!badge) { badge = document.createElement('span'); badge.className = 'nav-count'; tab.appendChild(badge); }
    if (page === 'medlesing') {
      badge.textContent = medlNavCount(medlesing, medlLog);
      return;
    }
    var list = byPage[page] || casesForPage(page);
    var parts = navCountParts(page, list);
    badge.textContent = parts.own;
    if (page === 'ny') {
      var extra = tab.querySelector('.nav-count-extra');
      if (!parts.waiting) { if (extra) extra.remove(); }
      else {
        if (!extra) { extra = document.createElement('span'); extra.className = 'nav-count-extra'; tab.appendChild(extra); }
        extra.textContent = '+' + parts.waiting;
        extra.title = parts.waiting + ' ikke fordelt';
      }
    }
    // Oppdrag: farg badge etter alvorlighetsgrad
    if (page === 'oppdrag' || page === 'op') {
      badge.classList.remove('nav-count-urgent', 'nav-count-soon');
      // OP: bare arbeidsfasene — patenthavers svarfrist er ikke din
      var own = page === 'op' ? list.filter(function(c) { return isOpWorkPhase(c) && c.dueDate; }) : list;
      var minDays = own.reduce(function(m, c) { return Math.min(m, daysUntil(c.dueDate)); }, Infinity);
      if (list.length && minDays < 0)       badge.classList.add('nav-count-urgent');
      else if (list.length && minDays <= 7) badge.classList.add('nav-count-soon');
    }
  });
}

function showView(page) {
  var isHjem     = page === 'hjem';
  var isStat     = page === 'statistikk';
  var isSettings = page === 'innstillinger';
  var isSak      = page === 'sak';
  var isMedlesing= page === 'medlesing';
  var isCases    = !isHjem && !isStat && !isSettings && !isSak && !isMedlesing;
  document.getElementById('view-hjem').style.display          = isHjem     ? 'block' : 'none';
  document.getElementById('view-cases').style.display         = isCases    ? 'block' : 'none';
  document.getElementById('view-statistikk').style.display    = isStat     ? 'block' : 'none';
  document.getElementById('view-innstillinger').style.display = isSettings ? 'block' : 'none';
  document.getElementById('view-sak').style.display           = isSak      ? 'block' : 'none';
  document.getElementById('view-medlesing').style.display     = isMedlesing? 'block' : 'none';
  document.body.setAttribute('data-page', page);
  pdBannersPlace(page);
  if (typeof dpOnPageChange === 'function') dpOnPageChange(page);
  syncToastLift();
  // Close any open history rows when navigating away
  document.querySelectorAll('.hist-row.hist-open').forEach(function(r) { r.classList.remove('hist-open'); });
}

function updateCaseStats() {
  var list = casesForPage(activePage);
  var isOversikt = !!(PAGES[activePage] && PAGES[activePage].showAll);
  document.getElementById('case-count').textContent = caseCountText(list, isOversikt);
}

// Tellingen i sidehodet. Saker som ikke er fordelt, er ikke dine ennå og
// telles for seg; i Alle saker er de med i totalen.
// Ren funksjon — se test/unassigned.test.js.
function caseCountText(list, isOversikt) {
  var waiting = list.filter(isUnassigned).length;
  var suffix  = waiting ? ' · ' + waiting + ' ikke fordelt' : '';
  if (isOversikt) return list.length + ' saker totalt' + suffix;
  var n = list.length - waiting;
  return n + ' sak' + (n !== 1 ? 'er' : '') + suffix;
}

// ── Hendelseslogg ──────────────────────────────────
// Fører en hendelse i statistikken og gir id-en tilbake, så «Angre» kan
// fjerne akkurat den.
function logEvent(type, caseNumber, title) {
  var id = uid();
  stats.log.push({ id: id, type: type, caseNumber: caseNumber, title: title || '', date: new Date().toISOString() });
  saveStats();
  return id;
}

function lookupTitle(logEntry) {
  var match = cases.find(function(c) { return c.caseNumber === logEntry.caseNumber; });
  return (match && match.title) || logEntry.title || '';
}

// Hvilken hendelse i statistikken en statusovergang i historikken skrev, så
// en endret dato flyttes på riktig hendelse. Statistikken føres på selve
// overgangen (se statusTransition): realitetsbrev ut fra Ny er en
// nybehandling, fra Viderebehandling en viderebehandling, og en avslutning
// er «avsluttet» — eller «oppdrag» for oppdrag og «op» for OP-saker. Andre overganger, og eldre
// historikk uten from, førte ingenting. Ren funksjon — se test/dataIntegrity.test.js.
function historyLogType(h, isOppdrag) {
  if (!h || (h.type && h.type !== 'status')) return null;
  if (h.to === 'avsluttet') return opPhase(h.from) ? 'op' : isOppdrag ? 'oppdrag' : 'avsluttet';
  if (h.to === 'fristarkiv' && !isOppdrag) {
    if (h.from === 'ny') return 'ny';
    if (h.from === 'viderebehandling') return 'videre';
  }
  return null;
}

// ── Historikk-hjelper ──────────────────────────────
function appendHistory(c, fromStatus, toStatus, type, fromVal, toVal) {
  var hist = Array.isArray(c.history) ? c.history.slice() : [];
  var t = type || 'status';
  if (t === 'frist') {
    hist.push({ type: 'frist', date: new Date().toISOString(), from: fromVal || null, to: toVal || null });
  } else {
    hist.push({ type: 'status', date: new Date().toISOString(), from: fromStatus || null, to: toStatus });
  }
  return hist;
}

// ── Historikk-modal ─────────────────────────────────
function openHistoryModal(id) {
  var cas = cases.find(function(c) { return c.id === id; });
  if (!cas) return;
  document.getElementById('history-modal-cn').textContent = cas.caseNumber;
  var body = document.getElementById('history-modal-body');
  function renderHistBody() {
    // Samme hendelser som tidslinjen, nyeste først
    var events = caseEvents(cas, loadSakData(id), medlLog).reverse();
    if (!events.length) {
      body.innerHTML = '<p class="hist-modal-empty">Ingen historikk registrert.</p>';
      return;
    }
    body.innerHTML = events.map(function(ev) {
      var origIdx = ev.histIdx;
      var h = origIdx == null ? null : cas.history[origIdx];
      var isStatus = h && (!h.type || h.type === 'status');
      var iconCls  = !h || isStatus ? 'hist-modal-icon' : 'hist-modal-icon hist-modal-icon-frist';
      var icon, mainHtml, subHtml = '';
      if (!h) {
        icon = '•';
        mainHtml = esc(ev.label);
      } else if (isStatus) {
        var cfgTo = STATUS_CONFIG[h.to || h.status] || {};
        icon = cfgTo.histIcon || '•';
        var pills = !h.from
          ? 'Opprettet som ' + _histPill(h.to || h.status)
          : _histPill(h.from) + ' <span class="hist-modal-arrow">→</span> ' + _histPill(h.to);
        mainHtml = h.from && ev.label ? esc(ev.label) : pills;
        if (h.from && ev.label) subHtml = '<div class="hist-modal-sub">' + pills + '</div>';
      } else {
        icon = '📅';
        mainHtml = 'Frist endret <span class="hist-modal-arrow">' + _histDate(h.from) + ' → ' + _histDate(h.to) + '</span>';
      }
      var dt = h && !ev.received && h.date ? new Date(h.date) : null;
      var displayDate = !ev.date ? '—' : _histDate(ev.date) + (dt ? '  ' +
        String(dt.getHours()).padStart(2,'0') + ':' + String(dt.getMinutes()).padStart(2,'0') : '');
      // Datoer fra «Rediger sak» og medlesing rettes der; bare historikken her
      var edit = !h ? '' :
        ' <button class="hist-date-edit-btn" data-idx="' + origIdx + '" title="Endre dato" data-feature="history-edit-date">✎</button>' +
        '<span class="hist-date-input-wrap" style="display:none;">' +
          '<input class="field-input hist-date-input" type="text" placeholder="åååå.mm.dd" maxlength="10" value="' + esc(toDisplay(ev.date)) + '" data-idx="' + origIdx + '" />' +
          '<button class="hist-date-save-btn btn-secondary btn-sm" data-idx="' + origIdx + '" data-feature="history-save-date">Lagre</button>' +
          '<button class="hist-date-cancel-btn btn-secondary btn-sm" data-idx="' + origIdx + '" data-feature="history-cancel-date">Avbryt</button>' +
        '</span>';
      return '<div class="hist-modal-item">' +
        '<div class="' + iconCls + '">' + icon + '</div>' +
        '<div class="hist-modal-text">' +
          '<div class="hist-modal-main">' + mainHtml + '</div>' + subHtml +
          '<div class="hist-modal-date">' +
            '<span class="hist-date-display">' + displayDate + '</span>' + edit +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    // Wire up edit/save/cancel
    body.querySelectorAll('.hist-date-edit-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var item = btn.closest('.hist-modal-item');
        item.querySelector('.hist-date-display').style.display = 'none';
        btn.style.display = 'none';
        item.querySelector('.hist-date-input-wrap').style.display = '';
        item.querySelector('.hist-date-input').focus();
      });
    });
    body.querySelectorAll('.hist-date-cancel-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var item = btn.closest('.hist-modal-item');
        item.querySelector('.hist-date-display').style.display = '';
        item.querySelector('.hist-date-edit-btn').style.display = '';
        item.querySelector('.hist-date-input-wrap').style.display = 'none';
      });
    });
    body.querySelectorAll('.hist-date-save-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var idx  = parseInt(btn.dataset.idx, 10);
        var inp  = body.querySelector('.hist-date-input[data-idx="' + idx + '"]');
        var val  = inp ? inp.value.trim() : '';
        if (!isValidDate(val)) { inp.style.borderColor = 'var(--danger)'; return; }
        var d       = new Date(parseDate(val) + 'T12:00:00');
        var newIso  = d.toISOString();
        var origH   = cas.history ? cas.history[idx] : null;
        var origDate = origH ? origH.date : newIso;
        dispatch('HIST_DATE_EDIT', { caseId: id, histIdx: idx, newDate: newIso, originalDate: origDate });
        cas = cases.find(function(c) { return c.id === id; });
        renderHistBody();
        if (activeSakId === id) renderSakFrist(cas);
      });
    });
  }

  renderHistBody();
  openBackdrop('history-backdrop');
}

// En dato i Historikk-vinduet; klikk kopierer den (som i sakshodet)
function _histDate(iso) {
  var shown = toDisplay(iso || '');
  return !shown ? '' : '<span class="sak-hf-copy" role="button" tabindex="0" title="Klikk for å kopiere datoen" data-hist-copy data-feature="sak-head-copy">' + esc(shown) + '</span>';
}

function _histPill(status) {
  if (!status) return '?';
  var cfg = STATUS_CONFIG[status] || {};
  var cls = cfg.pill || '';
  return '<span class="hist-modal-pill ' + cls + '">' + esc(cfg.label || status) + '</span>';
}

// ════════════════════════════════════════════════════════════════════════════
// ── Pågående sak: visning ──────────────────────────
// Markeringen fjernes av seg selv når saken er slettet, sendt til Fristarkiv
// eller avsluttet. Det sjekkes ved hver render, så alle veier dit dekkes.
function pruneActiveCase() {
  if (activeCase && !resolveActiveCase(activeCase, cases)) {
    activeCase = null;
    saveActiveCase(null);
  }
}

function isActiveCaseId(id) {
  return !!activeCase && activeCase.id === id;
}

// Valget i ⋯-menyene; tomt for saker som ikke kan markeres.
function activeCaseMenuItemHtml(c) {
  if (!canBeActiveCase(c)) return '';
  var on = isActiveCaseId(c.id);
  return '<button class="card-dropdown-item btn-active-toggle" data-id="' + c.id + '">' +
    '<span class="active-dot' + (on ? '' : ' active-dot-off') + '" aria-hidden="true"></span> ' +
    (on ? 'Fjern pågående-markering' : 'Marker som pågående') + '</button>';
}

function activeCasePillHtml(c) {
  return isActiveCaseId(c.id) ? '<span class="flag flag-active" title="Saken du holder på med">Pågår</span>' : '';
}

// postponePillHtml: merket «Utsatt til …» på en utsatt viderebehandling i
// sakslistene og fristlista. Nedtellingen ved siden av måles mot fristen.
function postponePillHtml(c) {
  var n = postponedDaysFor(c);
  if (!n) return '';
  var tip = 'Planlagt ' + n + (n === 1 ? ' dag' : ' dager') + ' etter fristen ' + toDisplay(c.dueDate) +
            '. Fristen flytter seg ikke.';
  return '<span class="flag flag-postpone" title="' + esc(tip) + '">Utsatt til ' + esc(toDisplay(effDueFor(c))) + '</span>';
}

// Ny med prioritet fra annen søknad: myk frist (isPrioritySoft)
function priorityPillHtml(c) {
  if (!isPrioritySoft(c)) return '';
  return '<span class="flag flag-prio" title="Prioritet fra annen søknad — myk frist">prio</span>';
}

// OP-sak: fristen er et anslag regnet fra inndatoen (opDueIsEstimate)
function opEstimatePillHtml(c) {
  if (!opDueIsEstimate(c)) return '';
  return '<span class="flag flag-op-est" title="Anslått frist, regnet fra inndatoen. Datoen fra SANT tar over når den legges inn.">anslag</span>';
}

// ── Ikke fordelt: visning ──────────────────────────
function unassignedPillHtml(c) {
  if (!isUnassigned(c)) return '';
  var today = todayStr();
  var wait  = unassignedWaitDays(c, today);
  var stale = isUnassignedStale(c, unassignedReminder, today);
  var tip = 'Meldt på' + (wait !== null ? ' for ' + wait + (wait === 1 ? ' dag' : ' dager') + ' siden' : '') +
    ', ikke fordelt ennå. Teller ikke i belegget.' + (stale ? ' Har du fått svar?' : '');
  return '<span class="flag flag-unassigned' + (stale ? ' is-stale' : '') + '" title="' + esc(tip) + '">' +
    'Ikke fordelt' + (stale ? ' · ' + wait + 'd' : '') + '</span>';
}

// Ferie-merket for en sak. For en sak som ikke er fordelt er kollisjonen
// bare mulig, så merket er dempet og teksten sier det.
function vacationTipText(c) {
  return isUnassigned(c) ? 'Perioden overlapper ferie, hvis du får saken' : 'Perioden overlapper ferie';
}

// Valgene i ⋯-menyene; tomt for saker som ikke kan vente på fordeling.
function unassignedMenuItemsHtml(c) {
  if (!canBeUnassigned(c)) return '';
  if (!isUnassigned(c)) {
    return '<button class="card-dropdown-item btn-unassigned-on" data-id="' + c.id + '"><svg class="ti" aria-hidden="true"><use href="#ti-clock"/></svg> Marker som ikke fordelt</button>';
  }
  return '<button class="card-dropdown-item btn-unassigned-off" data-id="' + c.id + '"><svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg> Bekreft fordelt</button>' +
    '<button class="card-dropdown-item danger btn-unassigned-drop" data-id="' + c.id + '"><svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg> Fikk den ikke (slett)</button>';
}

// Klikk på et av valgene over. Returnerer true når klikket er håndtert.
function handleUnassignedMenuClick(btn) {
  var id = btn.dataset.id;
  if (btn.classList.contains('btn-unassigned-on'))  { dispatch('CASE_UNASSIGNED_SET', { id: id, value: true });  return true; }
  if (btn.classList.contains('btn-unassigned-off')) { dispatch('CASE_UNASSIGNED_SET', { id: id, value: false }); return true; }
  if (btn.classList.contains('btn-unassigned-drop')) { dropUnassignedCase(id); return true; }
  return false;
}

// «Fikk den ikke»: saken slettes, med angre i varselet.
function dropUnassignedCase(id) {
  var leaveSak = activePage === 'sak' && activeSakId === id;
  dispatch('CASE_DELETE', { id: id });
  if (leaveSak) navigateTo('ny');
}

// Linjen over fristblokken på sakssiden.
function renderSakUnassigned(cas) {
  var box = document.getElementById('sak-unassigned');
  if (!box) return;
  var on = isUnassigned(cas);
  box.hidden = !on;
  if (!on) return;
  var today = todayStr();
  var wait  = unassignedWaitDays(cas, today);
  var stale = isUnassignedStale(cas, unassignedReminder, today);
  box.classList.toggle('is-stale', stale);
  var since = cas.unassignedSince || cas.createdAt;
  document.getElementById('sak-unassigned-text').innerHTML =
    '<strong>Ikke fordelt ennå</strong>' +
    (wait !== null ? ' · meldt på ' + esc(formatDateTime(since)) + ' (' + wait + (wait === 1 ? ' dag' : ' dager') + ' siden)' : '') +
    '<small>' + (stale ? 'Saken har ventet lenge. Har du fått svar? ' : '') +
    'Saken teller ikke i belegget før du bekrefter at du har fått den.</small>';
}

function renderActiveCaseChip() {
  var chip = document.getElementById('drawer-active');
  if (!chip) return;
  var c = resolveActiveCase(activeCase, cases);
  chip.hidden = !c;
  if (!c) return;
  var since = activeCase.since ? ' · markert ' + formatDateTime(activeCase.since) : '';
  var open = document.getElementById('drawer-active-open');
  open.dataset.id = c.id;
  open.title = 'Pågår: ' + c.caseNumber + (c.title ? ' – ' + c.title : '') + since;
  document.getElementById('drawer-active-cn').textContent = c.caseNumber;
  document.getElementById('drawer-active-title').textContent = c.title || '';
}

// Knappen i hodet på sakssiden.
function renderSakActiveButton(cas) {
  var btn = document.getElementById('btn-sak-active');
  if (!btn) return;
  var can = canBeActiveCase(cas);
  btn.style.display = can ? '' : 'none';
  if (!can) return;
  var on = isActiveCaseId(cas.id);
  btn.classList.toggle('is-on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.title = on ? 'Fjern markeringen' : 'Marker saken som den du holder på med';
  btn.innerHTML = '<span class="active-dot' + (on ? '' : ' active-dot-off') + '" aria-hidden="true"></span> ' +
    (on ? 'Pågår' : 'Marker som pågående');
}

// ════════════════════════════════════════════════════════════════════════════
// ── Hos medleser: visning ──────────────────────────
// Som pågående sak: utsendinger for saker som er slettet, sendt til
// Fristarkiv eller avsluttet lukkes ved hver render. Har saken fått nytt
// saksnummer, følger loggen med.
function pruneMedl() {
  var next = medlLogSyncCaseNumbers(pruneMedlLog(medlLog, cases, todayStr()), cases);
  if (next !== medlLog) { medlLog = next; saveMedlLog(medlLog); }
}

function _medlSinceTxt(entry) {
  var d = daysBetweenIso(entry.sent, todayStr());
  return 'sendt ' + toDisplay(entry.sent) + (d > 0 ? ' (' + d + (d === 1 ? ' dag' : ' dager') + ')' : ' (i dag)');
}

// Valgene i ⋯-menyene; tomt for saker som ikke kan sendes. skipSend: menyen
// har allerede «Send til medlesing» som hovedknapp eller neste steg.
function medlMenuItemsHtml(c, skipSend) {
  if (!canSendToMedleser(c)) return '';
  var icon = '<svg class="ti" aria-hidden="true"><use href="#ti-users"/></svg> ';
  if (openMedlFor(medlLog, c.id)) {
    return '<button class="card-dropdown-item btn-medl-send" data-id="' + c.id + '">' + icon + 'Endre medlesing…</button>' +
      '<button class="card-dropdown-item btn-medl-return" data-id="' + c.id + '"><svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg> Tilbake fra medlesing</button>';
  }
  return skipSend ? '' : '<button class="card-dropdown-item btn-medl-send" data-id="' + c.id + '">' + icon + 'Send til medlesing…</button>';
}

// «Brev sendt uten medlesing»: det aktive valget for en Ny-sak som ikke er
// medlest. Tomt ellers. Ren funksjon — se test/medlGate.test.js.
function sendNoMedlItemHtml(c, log) {
  if (!needsMedlesing(c, log)) return '';
  return '<button class="card-dropdown-item btn-send-no-medl" data-id="' + esc(c.id) + '">' +
    '<svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg> Brev sendt uten medlesing</button>';
}

// Felles for alle ⋯-menyene; true når klikket var et medlesingsvalg.
function handleMedlMenuClick(btn) {
  if (btn.classList.contains('btn-medl-send'))   { openMedlSendModal(btn.dataset.id); return true; }
  if (btn.classList.contains('btn-medl-return')) { dispatch('MEDL_RETURN', { id: btn.dataset.id }); return true; }
  // Valget i seg selv er bekreftelsen; stikkord og frist spørres det fortsatt om.
  if (btn.classList.contains('btn-send-no-medl')) { runStatusTransition(btn.dataset.id, 'fristarkiv', { skipConfirm: true }); return true; }
  return false;
}

function medlPillHtml(c) {
  var m = openMedlFor(medlLog, c.id);
  if (!m) return '';
  return '<span class="flag flag-medl" title="' + esc('Hos medleser: ' + m.reader + ' · ' + _medlSinceTxt(m)) + '"><span class="flag-text">Hos ' + esc(m.reader) + '</span></span>';
}

// Linjen på sakssiden og Oversikt. withCase: vis saksnummer og lenke.
function medlOutHtml(entry, withCase) {
  return '<div class="medl-out" data-id="' + esc(entry.caseId) + '">' +
    '<svg class="ti" aria-hidden="true"><use href="#ti-users"/></svg>' +
    '<span class="medl-out-text">Hos medleser: ' +
      (withCase ? '<a href="#" class="medl-out-case" data-id="' + esc(entry.caseId) + '" data-feature="medlesing-open-case">' + esc(entry.caseNumber) + '</a> – ' : '') +
      '<strong>' + esc(entry.reader) + '</strong> · ' + esc(_medlSinceTxt(entry)) + '</span>' +
    '<span class="medl-out-actions">' +
      (withCase ? '' : '<button class="s-btn btn-medl-send" data-id="' + esc(entry.caseId) + '">Endre</button>') +
      '<button class="s-btn s-btn-accent btn-medl-return" data-id="' + esc(entry.caseId) + '">Tilbake ✓</button>' +
    '</span></div>';
}

function renderSakMedl(cas) {
  var el = document.getElementById('sak-medl-out');
  if (!el) return;
  var m = canSendToMedleser(cas) ? openMedlFor(medlLog, cas.id) : null;
  el.innerHTML = m ? medlOutHtml(m, false) : '';
  el.hidden = !m;
}

// Medlesing-siden: alle gangene du har sendt en sak til medlesing, som
// «Jeg medleser» viser alt du har lest. Åpne rader har Endre og Tilbake ✓
// (samme knapper som på Hjem); tilbakeleverte har ingen. Saksnummeret er en
// lenke bare hvis saken fortsatt finnes. Returnerer antall som er ute nå.
function renderMedlOutList() {
  var tbody = document.getElementById('medl-out-tbody');
  var empty = document.getElementById('medl-out-empty');
  var table = document.getElementById('medl-out-table');
  if (!tbody) return 0;
  var rows = medlHistoryRows(medlLog, todayStr());
  tbody.innerHTML = rows.map(function(r) {
    var exists = cases.some(function(c) { return c.id === r.caseId; });
    var cn = exists
      ? '<a href="#" class="medl-out-case" data-id="' + esc(r.caseId) + '" data-feature="medlesing-open-case">' + esc(r.caseNumber) + '</a>'
      : esc(r.caseNumber);
    var status = r.open
      ? '<span class="medl-status-pill">Hos medleser</span>'
      : '<span class="medl-status-pill medl-status-done">Tilbake</span>';
    var actions = r.open
      ? '<button class="s-btn btn-medl-send" data-id="' + esc(r.caseId) + '">Endre</button> ' +
        '<button class="s-btn s-btn-accent btn-medl-return" data-id="' + esc(r.caseId) + '">Tilbake ✓</button>'
      : '';
    return '<tr data-id="' + esc(r.caseId) + '" data-entry="' + esc(r.id) + '">' +
      '<td class="case-no">' + cn +
        '<div class="medl-note-cell">' + caseNoteHtml(cases.find(function(c) { return c.id === r.caseId; })) + '</div></td>' +
      '<td>' + esc(r.reader) + '</td>' +
      '<td class="medl-date-cell">' + esc(toDisplay(r.sent)) + '</td>' +
      '<td class="medl-date-cell">' + (r.returned ? esc(toDisplay(r.returned)) : '—') + '</td>' +
      '<td class="medl-date-cell">' + (r.days === null ? '—' : r.days + (r.days === 1 ? ' dag' : ' dager')) + '</td>' +
      '<td>' + status + '</td>' +
      '<td class="medl-out-actions-cell">' + actions + '</td>' +
    '</tr>';
  }).join('');
  if (table) table.style.display = rows.length ? '' : 'none';
  if (empty) empty.style.display = rows.length ? 'none' : 'block';
  return rows.filter(function(r) { return r.open; }).length;
}

// Hjem: medlesinger du gjør for andre med MEDL_DUE_WARN_WORKDAYS arbeidsdager
// eller færre igjen (helg, helligdager og ferie teller ikke), og forfalte.
// Det er kollegaens sak som venter. Skjult når det ikke er noen.
function renderHomeMedlDue() {
  var box = document.getElementById('home-medl-due');
  var list = document.getElementById('home-medl-due-list');
  if (!box || !list) return;
  var rows = medlesingDueRows(medlesing, workDaysUntil, daysUntil);
  list.innerHTML = rows.map(function(r) {
    var b = medlesingDueBadge(r.d, r.wd);
    return '<button type="button" class="home-medl-due-row" data-id="' + esc(r.rec.id) + '" data-feature="home-medl-due-open">' +
      '<span class="days-badge ' + b.cls + '">' + esc(b.text) + '</span>' +
      '<span class="home-medl-due-cn">' + esc(r.rec.caseNumber) + '</span>' +
      '<span class="home-medl-due-who">' + esc(r.rec.saksbehandler) + '</span>' +
      '<span class="home-medl-due-date">frist ' + esc(toDisplay(r.rec.due)) + '</span>' +
    '</button>';
  }).join('');
  box.hidden = !rows.length;
}

function renderHomeMedl() {
  var el = document.getElementById('home-medl-out');
  if (!el) return;
  var open = medlLog.filter(function(x) { return !x.returned; });
  el.innerHTML = open.map(function(x) { return medlOutHtml(x, true); }).join('');
  el.hidden = !open.length;
}

// ── Send til medlesing: dialog ─────────────────────
var pendingMedlId = null;

function openMedlSendModal(id) {
  var c = cases.find(function(x) { return x.id === id; });
  if (!canSendToMedleser(c)) return;
  pendingMedlId = id;
  var open = openMedlFor(medlLog, id);
  var today = todayStr();
  var stats = medleserStats(medlLog, today, medleserList);
  var suggested = suggestMedleser(medleserList, medlLog, today);
  var active = medleserList.filter(function(m) { return m.active; });
  // Den som allerede har saken står i lista selv om vedkommende er satt inaktiv.
  if (open && !active.some(function(m) { return _medlKey(m.name) === _medlKey(open.reader); })) {
    active = active.concat([{ name: open.reader, active: false }]);
  }
  function statFor(name) {
    return stats.find(function(r) { return _medlKey(r.name) === _medlKey(name); }) || { last12: 0, lastSent: null };
  }
  document.getElementById('medl-send-title').textContent = open ? 'Endre medlesing' : 'Send til medlesing';
  document.getElementById('medl-send-case').textContent = c.caseNumber;
  var sel = document.getElementById('medl-send-reader');
  sel.innerHTML = active.map(function(m) {
    var s = statFor(m.name);
    return '<option value="' + esc(m.name) + '">' + (m.name === suggested ? '★ ' : '') + esc(m.name) +
      ' · ' + s.last12 + ' siste 12 mnd</option>';
  }).join('');
  sel.value = open ? (active.find(function(m) { return _medlKey(m.name) === _medlKey(open.reader); }) || {}).name : (suggested || '');
  if (active.length && sel.selectedIndex < 0) sel.selectedIndex = 0;
  sel.style.display = active.length ? '' : 'none';
  document.getElementById('medl-send-empty').style.display = active.length ? 'none' : '';
  var sug = document.getElementById('medl-send-suggest');
  if (suggested && !open) {
    var s = statFor(suggested);
    sug.textContent = '★ Foreslått: ' + suggested + ' — ' + s.last12 + ' medlesing' + (s.last12 === 1 ? '' : 'er') +
      ' siste 12 mnd' + (s.lastSent ? ' · sist ' + toDisplay(s.lastSent) : ' · aldri brukt');
    sug.style.display = '';
  } else {
    sug.style.display = 'none';
  }
  document.getElementById('medl-send-date').value = toDisplay(open ? open.sent : today);
  document.getElementById('medl-send-error').textContent = '';
  document.getElementById('btn-medl-send-confirm').disabled = !active.length;
  document.getElementById('btn-medl-send-confirm').textContent = open ? 'Lagre' : 'Send';
  openBackdrop('medl-send-backdrop');
}

function closeMedlSendModal() { closeBackdrop('medl-send-backdrop'); pendingMedlId = null; }

// ── Medlesere i Innstillinger og Statistikk ────────
function renderMedleserList() {
  var el = document.getElementById('medleser-list');
  if (!el) return;
  if (!medleserList.length) {
    el.innerHTML = '<p class="vac-empty">Ingen medlesere registrert ennå.</p>';
    return;
  }
  el.innerHTML = medleserList.map(function(m, i) {
    return '<div class="vac-row medleser-row' + (m.active ? '' : ' medleser-inactive') + '">' +
      '<span class="vac-label">' + esc(m.name) + '</span>' +
      '<label class="medleser-active"><input type="checkbox" class="medleser-toggle" data-idx="' + i + '"' + (m.active ? ' checked' : '') + '  data-feature="medlesing-reader-active"/> aktiv</label>' +
      '<button class="btn-icon btn-medleser-del" data-idx="' + i + '" title="Fjern fra lista" aria-label="Fjern ' + esc(m.name) + '">✕</button>' +
    '</div>';
  }).join('');
}

function renderMedleserStats() {
  var el = document.getElementById('medleser-stats');
  if (!el) return;
  // Begge retninger: dine saker de har lest, og lesinger du gjør for dem.
  var rows = medleserStatsBoth(medlLog, medlesing, todayStr(), medleserList);
  // Data = minst én telt medlesing (registreringer uten navn teller ikke).
  var hasData = rows.some(function(r) { return r.forMeTotal + r.byMeTotal > 0; });
  document.getElementById('medleser-stats-empty').style.display = hasData ? 'none' : '';
  var legend = document.getElementById('medleser-stats-legend');
  if (legend) legend.style.display = hasData ? '' : 'none';
  if (!hasData) { el.innerHTML = ''; return; }
  var max = rows.reduce(function(m, r) { return Math.max(m, r.forMe12 + r.byMe12); }, 0) || 1;
  function pct(n) { return Math.round(n / max * 100); }
  el.innerHTML = '<table class="case-table medleser-stats-table"><thead>' +
    '<tr><th rowspan="2">Kollega</th><th rowspan="2" class="medleser-bar-col" aria-hidden="true"></th>' +
    '<th colspan="2" class="stat-col-num medleser-dir-head">Leste for meg</th>' +
    '<th colspan="2" class="stat-col-num medleser-dir-head">Jeg leste for</th><th rowspan="2">Sist</th></tr>' +
    '<tr><th class="stat-col-num">12 mnd</th><th class="stat-col-num">Totalt</th>' +
    '<th class="stat-col-num">12 mnd</th><th class="stat-col-num">Totalt</th></tr>' +
    '</thead><tbody>' +
    rows.map(function(r) {
      return '<tr><td>' + esc(r.name) + '</td>' +
        '<td class="medleser-bar-col" aria-hidden="true"><span class="medleser-bars">' +
          (r.forMe12 ? '<span class="medleser-bar medleser-bar-forme" style="width:' + pct(r.forMe12) + '%"></span>' : '') +
          (r.byMe12 ? '<span class="medleser-bar medleser-bar-byme" style="width:' + pct(r.byMe12) + '%"></span>' : '') +
        '</span></td>' +
        '<td class="stat-col-num">' + r.forMe12 + '</td><td class="stat-col-num">' + r.forMeTotal + '</td>' +
        '<td class="stat-col-num">' + r.byMe12 + '</td><td class="stat-col-num">' + r.byMeTotal + '</td>' +
        '<td>' + (r.last ? toDisplay(r.last) : '—') + '</td></tr>';
    }).join('') + '</tbody></table>';
}

function render() {
  // Forslaget fra «Planlegg» hører til Hjem
  if (_planPreview && activePage !== 'hjem') { _planPreview = null; planMenuClose(); }
  pruneActiveCase();
  pruneMedl();
  updateNav();
  renderActiveCaseChip();
  showView(activePage);
  if (activePage !== 'sak' && _roundDrawer.open) closeRoundDrawer();
  // Stor visning følger endringer (f.eks. en bjelke dratt der) mens den er åpen
  if (bigTimelineOpen()) renderTimeline({ target: BIG_TL });
  if (activePage === 'hjem')          { renderHjem();          return; }
  if (activePage === 'statistikk')    { renderStats();         return; }
  if (activePage === 'innstillinger') { renderInnstillinger(); return; }
  if (activePage === 'sak')           { renderSak(activeSakId); return; }
  if (activePage === 'medlesing')     { renderMedlesing();      return; }

  var cfg    = PAGES[activePage];
  var sorted = sortedForPage(activePage);
  document.getElementById('page-title').textContent = cfg.title;
  document.getElementById('btn-open-modal').textContent = addButtonLabel(activePage);
  // «Sjekk mot SANT» gjelder hele sakslista og står på alle sakslistene
  document.getElementById('btn-sant-check').hidden = !santButtonVisible(activePage);
  updateCaseStats();

  var isOversikt = !!cfg.showAll;

  // Tidslinje: vis på alle sakssider unntatt avsluttet og oversikt (alle saker).
  // Er den slått sammen, tegnes den ikke — den har ingen bredde å regne fra.
  var tlDock = document.getElementById('cases-tl-dock');
  var tlHost = document.getElementById('cases-tl-host');
  var showTl = activePage !== 'avsluttet' && !isOversikt;
  if (tlDock) tlDock.hidden = !showTl;
  if (!showTl) syncToastLift();
  if (showTl) {
    applyCasesTlCollapsed();
    if (_tlLastCasesPage !== activePage && _tlPageDefaults[activePage]) {
      _tlConfig['cases-timeline'].typeFilter = _tlPageDefaults[activePage].slice();
      _tlLastCasesPage = activePage;
      var casesTlWrap = tlHost.querySelector('.home-timeline-wrap');
      if (casesTlWrap && casesTlWrap._syncVisual) casesTlWrap._syncVisual();
    }
    if (!casesTlCollapsed()) renderTimeline({ target: 'cases-timeline' });
  }

  // Oversikt (Alle saker) → tabell; øvrige → kortliste
  var tableSection = document.querySelector('#view-cases .table-section');
  var caseList     = document.getElementById('case-list');
  var cardEmpty    = document.getElementById('card-list-empty');

  var filterBar = document.getElementById('avsluttet-filter-bar');
  tableSection.style.display = 'none';
  caseList.style.display     = '';
  // Filterlinjen vises nå på alle sakslister, ikke bare oversikten.
  if (filterBar) filterBar.style.display = 'block';
  // Alle sakslister viser samme rad: frist, saksnummer, tittel og forløpsspor.
  // Neste steg ligger i ⋯-menyen.
  renderAllSortHead(isOversikt && sorted.length > 0);
  renderCaseList(sorted, { filter: tagFilter }, caseList, cardEmpty);
}

// ── Kortliste (ny / fristarkiv / viderebehandling) ─
// Tomtilstand: skiller mellom "ingen saker i det hele tatt" og "filteret ga
// null treff", så brukeren vet om løsningen er å opprette en sak eller å
// tømme søket.
function emptyStateMessage(filter, page) {
  var trimmed = (filter || '').trim();
  if (trimmed) return { text: 'Ingen saker matcher «' + trimmed + '».', clearable: true };
  return { text: 'Ingen saker her. Bruk «' + addButtonLabel(page) + '» for å opprette en ny.', clearable: false };
}

// Tellelinjen under filterfeltet: «N av M saker matcher». Tom uten filter og
// når listen er tom (da står tomtilstanden for seg selv). Ren funksjon — se
// test/filterFeedback.test.js.
function filterCountLabel(matched, total, filter) {
  var m = Number(matched) || 0, t = Number(total);
  if (!((filter || '').trim()) || !(t > 0)) return '';
  return m + ' av ' + t + ' saker matcher';
}

// Filterendringen markerer at neste listetegning skal tone inn radene.
var _filterFadePending = false;
function updateFilterCount(matched, total, filter) {
  var el = document.getElementById('filter-count');
  if (!el) return;
  var txt = filterCountLabel(matched, total, filter);
  if (el.textContent === txt) return;
  el.textContent = txt;
  el.classList.remove('is-updated'); void el.offsetWidth; el.classList.add('is-updated');
}

// ── Forløpsspor: HTML ──────────────────────────────
// Ikoner bare på utfallsetikettene og i varselmerket for runde 3+: statusteksten
// står uten ikon foran, så den starter likt i alle rader.
var TRK_ICONS = { granted: 'ti-check', refused: 'ti-x', closed: 'ti-minus', caution: 'ti-alert-triangle' };
var TRK_STATE_TEXT = { done: 'fullført', active: 'pågår', videre: 'pågår', future: 'ikke startet', wait: 'venter på søker',
                       caution: 'pågår, mange runder', granted: 'meddelt', refused: 'avslått', closed: 'henlagt', ended: 'avsluttet' };

// Steget saken står på nå: det første som verken er fullført eller ikke
// startet (i Fristarkiv fra 2. runde er Viderebehandling etter det fullført),
// ellers det siste som er startet.
// Ren funksjon — se test/caseTrack.test.js.
function currentTrackSlot(slots) {
  if (!slots || !slots.length) return null;
  for (var i = 0; i < slots.length; i++) {
    if (slots[i].state !== 'done' && slots[i].state !== 'future') return slots[i];
  }
  for (var j = slots.length - 1; j >= 0; j--) {
    if (slots[j].state !== 'future') return slots[j];
  }
  return slots[0];
}

function _trkIcon(state) {
  var ico = TRK_ICONS[state];
  return ico ? '<svg class="ti" aria-hidden="true"><use href="#' + ico + '"/></svg>' : '';
}

// Statusblokken i alle sakslister og på Hjem: statusteksten over minisporet.
// En avsluttet søknad får en utfallsetikett i sporets sted, oppdrag én bjelke.
// Se test/trackHtml.test.js.
function trackHtml(c) {
  var slots = isOpCase(c) ? opTrack(c) : caseTrack(c);
  if (!slots) {
    var done = c.status === 'avsluttet';
    var oppTxt = 'Oppdrag' + (done ? ' · utført' : c.duration ? ' · ' + c.duration + ' d' : '');
    return '<span class="trk-mini"><span class="trk-mini-label trk-opp">' + esc(oppTxt) + '</span>' +
      '<span class="trk-mini-bar" aria-hidden="true"><span class="trk-mini-seg trk-opp"></span></span></span>';
  }
  var cur = currentTrackSlot(slots);
  var tip = cur.label + (cur.round ? ', runde ' + cur.round : '') + ' — ' + (cur.stateText || TRK_STATE_TEXT[cur.state]);
  if (slots.length === 1) {
    // Utfallet sier seg selv: «Meddelt», ikke «Meddelt — meddelt»
    return '<span class="trk-mini trk-mini-outcome" title="' + esc(cur.label) + '">' +
      '<span class="trk-outcome trk-' + cur.state + '">' + _trkIcon(cur.state) + esc(cur.label) + '</span></span>';
  }
  var warn = cur.state === 'caution';
  var round = cur.round ? '<span class="trk-round' + (warn ? ' is-warn' : '') + '">' + (warn ? _trkIcon('caution') : '') + 'R' + cur.round + '</span>' : '';
  return '<span class="trk-mini" title="' + esc(tip) + '">' +
    '<span class="trk-mini-label trk-' + cur.state + '">' + esc(cur.label) + round + '</span>' +
    '<span class="trk-mini-bar" aria-hidden="true">' +
      slots.map(function(s) { return '<span class="trk-mini-seg trk-' + s.state + (s === cur ? ' is-current' : '') + '"></span>'; }).join('') +
    '</span></span>';
}

// ── Saksrader som tastaturmål ──────────────────────
// Lista er ett tabulatorstopp (roving tabindex): én rad har tabindex 0, de
// andre -1. Funksjonene under er rene; lytteren ligger i 18-events-routing-cases.js.
function caseRowDaysWords(days) {
  if (days < 0) return 'forfalt for ' + Math.abs(days) + (days === -1 ? ' dag' : ' dager') + ' siden';
  if (days === 0) return 'i dag';
  if (days === 1) return 'i morgen';
  return 'om ' + days + ' dager';
}

// Skjermleserteksten for en rad. Fristen følger hvem som eier den: i Fristarkiv
// (og OP-ventefaser) er den søkerens/partenes, ikke din; Avsluttet har ingen.
function caseRowLabel(c, days, title) {
  var parts = [c.caseNumber, title];
  if (isOpCase(c)) parts.push('OP-sak');
  else if (!isApplication(c)) parts.push('Oppdrag');
  if (c.status === 'avsluttet') parts.push('avsluttet');
  else if (!c.dueDate) parts.push('ingen frist');
  else {
    var theirs = (isApplication(c) && c.status === 'fristarkiv') || isOpWaitPhase(c);
    var who = !theirs ? 'frist' : isOpCase(c) ? 'partenes frist' : 'søkerens svarfrist';
    parts.push(who + ' ' + caseRowDaysWords(days));
  }
  return parts.filter(Boolean).join(', ');
}

function clampRowIndex(i, count) {
  if (count <= 0) return -1;
  return Math.max(0, Math.min(count - 1, i));
}

function nextRowIndex(cur, count, key) {
  if (count <= 0) return -1;
  if (key === 'ArrowDown') return clampRowIndex(cur + 1, count);
  if (key === 'ArrowUp') return clampRowIndex(cur - 1, count);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return clampRowIndex(cur, count);
}

// Hvilken rad som får tabindex 0 etter en ny render: samme sak hvis den
// fortsatt finnes, ellers raden på samme plass (klemt inn i lista).
function rovingRowIndex(ids, prevId, prevIndex) {
  var at = prevId == null ? -1 : ids.indexOf(prevId);
  return at !== -1 ? at : clampRowIndex(prevIndex || 0, ids.length);
}

function setRovingRow(listEl, idx) {
  var cards = listEl.querySelectorAll('.case-card:not(.case-ghost)');
  for (var i = 0; i < cards.length; i++) cards[i].tabIndex = i === idx ? 0 : -1;
}


/* ── Rader som forlater lista rolig + fristendring (v4.124.0) ──
   Dataene og tegningen skjer straks som før. Bare et speilbilde (spøkelse) av
   raden som forlot lista animeres: fargeskifte 150 ms, så lukking 180 ms mens
   naboene glir opp. Spøkelset er inert og har ingen data-id. */
var ROW_GHOST_COLOUR_MS  = 150;
var ROW_GHOST_COLLAPSE_MS = 180;
var _caseListSnap = null;
// Engangsmerke: handlingen som endrer en sak (statusendring, ny frist) setter
// id-en, og neste renderCaseList bruker den én gang. Bare den raden får
// bevegelse; en skriving fra en annen fane eller en ren omtegning får ingen.
// dispatch nullstiller merket etter handlingen.
var _rowMark = null;
var ROW_MARK_ACTIONS = ['CASE_STATUS_CHANGE', 'CASE_EDIT', 'OP_UPDATE', 'CASE_COMPLETE_OPPDRAG'];
function markRow(id) { _rowMark = id == null ? null : id; }
function takeRowMark() { var m = _rowMark; _rowMark = null; return m; }

// Fristtrinnet på dagsmerket. Fristarkiv (søknad) er søkerens frist og OP i
// ventefase er partenes: aldri arbeid, uansett hvor nær. Uten dato: ok.
function daysBadgeClass(c, days) {
  if (!c.dueDate) return 'ok';
  var cls = days < 0 ? 'overdue' : days <= 3 ? 'urgent' : days <= 14 ? 'soon' : 'ok';
  if (isApplication(c) && c.status === 'fristarkiv') cls = 'theirs';
  if (isOpWaitPhase(c)) cls = 'theirs';
  return cls;
}

// Fargen merket på en rad som forlater lista går mot: saken slik den er nå.
function leaveBadgeClass(c, days) {
  if (!c) return '';
  if (c.status === 'avsluttet') return 'days-badge-closed';
  return daysBadgeClass(c, days);
}

function caseListKey(page, filter) { return page + '|' + (filter || ''); }

// Den merkede saken forlater lista: den sto der sist, er borte nå, og saken
// finnes fortsatt (en slettet sak er ikke en statusendring). Uten merke: ingen.
function rowsToGhost(prevIds, nextIds, existingIds, markedId) {
  if (markedId == null || !prevIds || !prevIds.length) return [];
  return prevIds.filter(function(id) {
    return id === markedId && nextIds.indexOf(id) === -1 && existingIds.indexOf(id) !== -1;
  });
}

// Den merkede raden fantes før og har nå en annen frist-dato. Uten merke: ingen.
function dueChangedIds(prevRows, nextRows, markedId) {
  if (markedId == null || !prevRows || !nextRows) return [];
  return Object.keys(nextRows).filter(function(id) {
    return id === markedId && Object.prototype.hasOwnProperty.call(prevRows, id) && prevRows[id].due !== nextRows[id].due;
  });
}

// Bildet gjelder bare samme liste og samme side/filter: ellers er forskjellen
// et sidebytte, ikke en reaksjon.
function rowSnapshotUsable(snap, listEl, key) {
  return !!snap && snap.el === listEl && snap.key === key;
}

function _rowMotionOk() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: no-preference)').matches);
}

function removeCaseGhosts(listEl) {
  var g = listEl.querySelectorAll('.case-ghost');
  for (var i = 0; i < g.length; i++) g[i].parentNode.removeChild(g[i]);
}

// Tar kopi av radene som forlater lista, før lista tegnes på nytt.
function captureLeavingRows(listEl, snap, nextIds, markedId) {
  if (!snap || !_rowMotionOk() || !listEl.offsetParent) return [];
  var gone = rowsToGhost(snap.ids, nextIds, cases.map(function(c) { return c.id; }), markedId);
  if (!gone.length) return [];
  var kids = Array.prototype.slice.call(listEl.children);
  var out = [];
  kids.forEach(function(el, i) {
    var id = el.dataset && el.dataset.id;
    if (gone.indexOf(id) === -1) return;
    var anchor = null;
    for (var j = i + 1; j < kids.length; j++) {
      if (kids[j].dataset && nextIds.indexOf(kids[j].dataset.id) !== -1) { anchor = kids[j].dataset.id; break; }
    }
    out.push({ id: id, node: el.cloneNode(true), height: el.offsetHeight, anchor: anchor });
  });
  return out;
}

function playLeavingRows(listEl, leaving) {
  leaving.forEach(function(l) {
    var g = l.node;
    g.classList.add('case-ghost');
    g.removeAttribute('data-id');
    g.removeAttribute('role');
    g.removeAttribute('aria-label');
    g.tabIndex = -1;
    g.setAttribute('aria-hidden', 'true');
    g.setAttribute('inert', '');
    Array.prototype.forEach.call(g.querySelectorAll('[data-id]'), function(n) { n.removeAttribute('data-id'); });
    var ref = null;
    if (l.anchor) {
      Array.prototype.forEach.call(listEl.children, function(k) { if (!ref && k.dataset && k.dataset.id === l.anchor) ref = k; });
    }
    listEl.insertBefore(g, ref);
    var badge = g.querySelector('.days-badge');
    var c = cases.filter(function(x) { return x.id === l.id; })[0];
    var to = c ? leaveBadgeClass(c, daysUntil(deadlineFor(c))) : '';
    g.style.maxHeight = l.height + 'px';
    void g.offsetWidth;
    if (badge && to) {
      badge.className = 'days-badge days-badge-leaving ' + to;
    }
    setTimeout(function() {
      g.classList.add('case-ghost-collapse');
      g.style.maxHeight = '0px';
    }, ROW_GHOST_COLOUR_MS);
    setTimeout(function() { if (g.parentNode) g.parentNode.removeChild(g); }, ROW_GHOST_COLOUR_MS + ROW_GHOST_COLLAPSE_MS + 40);
  });
}

// Frist endret: merket glir over i ny farge og raden får et kort lys.
function animateDueChange(card, oldCls, newCls) {
  var b = card.querySelector('.days-badge');
  if (!b || !newCls) return;
  if (oldCls && oldCls !== newCls) {
    b.classList.remove(newCls);
    b.classList.add(oldCls);
    void b.offsetWidth;
    b.classList.add('days-badge-ease');
    b.classList.remove(oldCls);
    b.classList.add(newCls);
    setTimeout(function() { b.classList.remove('days-badge-ease'); }, 360);
  }
  card.classList.remove('case-due-changed');
  void card.offsetWidth;
  card.classList.add('case-due-changed');
  setTimeout(function() { card.classList.remove('case-due-changed'); }, 750);
}

// ── Felles kortliste-renderer ──────────────────────
function renderCaseList(sorted, opts, listEl, emptyEl) {
  removeCaseGhosts(listEl);
  // Raden med fokus/tabindex 0 før render, så den kan gjenfinnes etterpå
  var ae       = document.activeElement;
  var focused  = ae && ae !== listEl && listEl.contains(ae) ? ae.closest('.case-card') : null;
  var prevCard = focused || listEl.querySelector('.case-card[tabindex="0"]');
  var hadFocus = !!focused;
  var prevId   = prevCard ? prevCard.dataset.id : null;
  var prevIdx  = prevCard ? Array.prototype.indexOf.call(listEl.children, prevCard) : 0;
  var filter      = opts.filter || null;
  var snapKey     = caseListKey(activePage, filter);
  var snap        = rowSnapshotUsable(_caseListSnap, listEl, snapKey) ? _caseListSnap : null;
  var mark        = takeRowMark();

  var rows = sorted;
  if (filter) {
    var terms = filter.toLowerCase().split(',').map(function(t) { return t.trim(); }).filter(Boolean);
    rows = sorted.filter(function(c) {
      var hay = ((c.caseNumber || '') + ' ' + (c.title || '') + ' ' + (c.tags || '') + ' ' + (c.notes || '')).toLowerCase();
      return terms.every(function(term) { return hay.indexOf(term) !== -1; });
    });
  }

  var rowIds = rows.map(function(c) { return c.id; });
  var leaving = captureLeavingRows(listEl, snap, rowIds, mark);
  _caseListSnap = { el: listEl, key: snapKey, ids: rowIds, rows: {} };
  rows.forEach(function(c) {
    _caseListSnap.rows[c.id] = {
      due: c.status === 'avsluttet' ? '' : (c.dueDate || ''),
      cls: c.status === 'avsluttet' ? '' : daysBadgeClass(c, daysUntil(deadlineFor(c)))
    };
  });

  updateFilterCount(rows.length, sorted.length, filter);
  listEl.classList.toggle('is-filter-fade', _filterFadePending && !!filter && rows.length > 0);
  _filterFadePending = false;

  if (!rows.length) {
    listEl.innerHTML = '';
    playLeavingRows(listEl, leaving);
    if (emptyEl) {
      var empty = emptyStateMessage(filter, activePage);
      emptyEl.innerHTML = esc(empty.text) +
        (empty.clearable ? ' <button type="button" class="table-empty-clear" id="btn-empty-clear-filter">Tøm filter</button>' : '');
      emptyEl.style.display = 'block';
    }
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';

  // OP-malen leses én gang for hele lista (linjen «Nå» på OP-kortene)
  var opTpl = rows.some(isOpCase) ? getOpChecklistTemplate() : null;
  listEl.innerHTML = rows.map(function(c) {
    var isOppdrag   = c.type === 'oppdrag';
    var isAvsluttet = c.status === 'avsluttet';
    var days        = daysUntil(deadlineFor(c));
    // I Fristarkiv er fristen søkerens, og i OP-ventefase partenes: nøytral og
    // stiplet, uansett hvor nær (daysBadgeClass).
    var cls         = daysBadgeClass(c, days);
    var isOp        = isOpCase(c);
    var daysTxt     = days < 0 ? Math.abs(days) + 'd forfalt' : days === 0 ? 'I dag' : days + 'd';
    // En OP-fase uten fast frist (Formalia, Skriftveksling) kan stå uten dato
    if (!c.dueDate) daysTxt = 'Ingen frist';
    var tips        = [];
    if (cls === 'theirs') tips.push(isOp ? 'Partenes frist — ikke din arbeidsfrist' : 'Søkerens svarfrist — ikke din arbeidsfrist');
    if (isUnassigned(c)) tips.push('Ikke fordelt ennå — teller ikke i belegget');
    if (periodOverlapsVacation(c, medlLog)) tips.push(vacationTipText(c));
    var closedAgo   = isAvsluttet ? closedDaysAgo(c, todayStr()) : null;
    var daysBadge   = !isAvsluttet
      ? '<span class="days-badge ' + cls + '"' + (tips.length ? ' title="' + esc(tips.join(' · ')) + '"' : '') + '>' +
          esc(daysTxt) + '</span>'
      : closedAgo !== null
        ? '<span class="days-badge days-badge-closed" title="Avsluttet ' + esc(toDisplay(String(closedDate(c)).slice(0, 10))) + '">' +
            (closedAgo === 0 ? 'I dag' : closedAgo + 'd siden') + '</span>'
        : '<span class="days-badge days-badge-placeholder"></span>';
    var tooltip     = c.tags ? ' title="' + esc(c.tags) + '"' : '';
    var cardCls     = (isOppdrag ? ' case-card-oppdrag' : '') + (isOp ? ' case-card-op' : '') + (isActiveCaseId(c.id) ? ' is-active-case' : '') + (isUnassigned(c) ? ' is-unassigned' : '');
    var cnCls       = isOppdrag ? ' case-card-cn-oppdrag' : isOp ? ' case-card-cn-op' : '';
    // Status (tekst over minisporet) først, så fristen — likt i alle lister.
    return '<div class="case-card' + cardCls + '" data-id="' + c.id + '" role="listitem" tabindex="-1" aria-keyshortcuts="m" aria-label="' +
      esc(caseRowLabel(c, days, isOp ? opCaseTitle(c) : c.title)) + '">' +
      trackHtml(c) +
      daysBadge +
      '<span class="case-card-cn' + cnCls + '"' + tooltip + '>' + esc(c.caseNumber) + '</span>' +
      '<span class="case-card-main"><span class="case-card-title">' + esc(isOp ? opCaseTitle(c) : c.title) + '</span>' +
        (isOp ? opNextLineHtml(c, (loadSakData(c.id) || {}).checklist || {}, opTpl) : '') + '</span>' +
      activeCasePillHtml(c) +
      unassignedPillHtml(c) +
      priorityPillHtml(c) +
      postponePillHtml(c) +
      opEstimatePillHtml(c) +
      medlPillHtml(c) +
      caseNoteFlagHtml(c) +
      '<div class="case-card-menu">' +
        '<button class="btn-card-hist" tabindex="-1" data-id="' + c.id + '" title="Historikk" aria-label="Historikk">⏱</button>' +
        '<button class="btn-card-more" tabindex="-1" data-id="' + c.id + '" title="Mer" aria-label="Flere handlinger">⋯</button>' +
      '</div>' +
    '</div>';
  }).join('');
  var ri = rovingRowIndex(rows.map(function(c) { return c.id; }), prevId, prevIdx);
  setRovingRow(listEl, ri);
  if (hadFocus && ri !== -1) listEl.children[ri].focus();
  playLeavingRows(listEl, leaving);
  if (snap && _rowMotionOk()) {
    dueChangedIds(snap.rows, _caseListSnap.rows, mark).forEach(function(id) {
      var card = null;
      Array.prototype.forEach.call(listEl.children, function(k) { if (!card && k.dataset && k.dataset.id === id) card = k; });
      if (card) animateDueChange(card, snap.rows[id].cls, _caseListSnap.rows[id].cls);
    });
  }
}

