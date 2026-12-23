// ── Saksdetaljer: render ───────────────────────────
// Hvilke seksjoner som hører til et oppdrag. Oppdrag har verken krav,
// klassifisering eller mothold — bare de administrative opplysningene.
var OPPDRAG_HIDDEN_SECTIONS = ['cpc', 'checklist', 'claims', 'mothold'];

function renderSak(id) {
  var cas = cases.find(function(c) { return c.id === id; });
  if (!cas) { navigateTo('hjem'); return; }

  var isOppdrag = cas.type === 'oppdrag';
  var isOp      = isOpCase(cas);
  // Oppdrag og OP-saker har ingen søknadsdeler (krav, CPC, mothold, sjekkliste)
  var noApp     = !isApplication(cas);

  _sakActiveClaimNum  = null;
  _sakEditingLabelNum = null;
  _sakOpenDocPop      = null;
  _kmEditingOrigin    = null;
  _citedIndex         = null; // de andre sakene kan ha endret seg siden sist
  _mhEditing          = {};
  cpcInputResetFor(id);

  var data = loadSakData(id) || defaultSakData(0);
  ensureClaims(data);
  ensureSakDocs(data);
  if (!Array.isArray(data.files)) { ensureSakFiles(data, cas); saveSakData(id, data); }

  // Topptekst + fane-tittel
  document.getElementById('sak-page-title').textContent = cas.caseNumber;
  if (_roundDrawer.open && _roundDrawer.caseId !== id) closeRoundDrawer();
  renderSakRoundLine(cas, data);
  renderRoundDrawer();
  renderSakResponse(cas, data);
  document.title = cas.caseNumber + (cas.title ? ' — ' + cas.title : '') + ' — PatentDesk';
  document.getElementById('sak-sticky-cn').textContent = cas.caseNumber;

  renderSakFrist(cas);
  renderSakForwardButtons(cas);
  renderSakActiveButton(cas);
  renderSakUnassigned(cas);
  renderSakMedl(cas);
  if (typeof dpOnSakRendered === 'function') dpOnSakRendered(id);

  document.getElementById('btn-sak-back')._sakId = id;

  // Saksinformasjon — cases-felt (lesefelt; redigeres via «Rediger sak»)
  document.getElementById('sak-case-number').textContent = cas.caseNumber || '';
  document.getElementById('sak-title').textContent       = cas.title || '';
  document.getElementById('sak-case-notes').value        = cas.notes || '';
  document.getElementById('sak-tags').value              = '';
  renderTagPills(cas.tags || '');

  // Varighet (oppdrag-felt)
  var durField = document.getElementById('sak-duration-field');
  if (durField) durField.style.display = isOppdrag || isOp ? '' : 'none';
  var durInp = document.getElementById('sak-duration');
  if (durInp) durInp.textContent = cas.duration || (workWindowDays(cas) + ' (standard)');

  // Per-sak-buffer (skjules for oppdrag)
  var bufField = document.getElementById('sak-case-buffer-field');
  if (bufField) bufField.style.display = noApp ? 'none' : '';
  var bufInp = document.getElementById('sak-case-buffer');
  if (bufInp) bufInp.textContent = caseBufferLabel(cas);

  // Medlesing (føres inn i «Rediger sak»; skjules for oppdrag)
  var medlField = document.getElementById('sak-medl-field');
  if (medlField) medlField.style.display = noApp ? 'none' : '';
  var medlEntry = noApp ? null : caseMedlFor(medlLog, cas.id);
  document.getElementById('sak-medl').textContent = medlEntry ? medlEntry.reader + ' · ' + toDisplay(medlEntry.sent) : '—';

  // Metalinjen i sakshodet (lesing; redigering skjer fortsatt i «Rediger sak»)
  renderSakMeta(cas);

  // Status-knapper — forenklet for oppdrag
  var statusBtns = document.getElementById('sak-status-btns');
  if (isOp) {
    statusBtns.innerHTML = OP_PHASES.map(function(p) {
      return '<button class="sak-status-btn" data-feature="op-phase" data-status="' + p.status + '">' + esc(p.label) + '</button>';
    }).join('') +
      '<button class="sak-status-btn" data-status="avsluttet"><svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg> Avsluttet</button>';
  } else if (isOppdrag) {
    statusBtns.innerHTML =
      '<button class="sak-status-btn" data-status="ny"><svg class="ti" aria-hidden="true"><use href="#ti-flag"/></svg> Aktiv</button>' +
      '<button class="sak-status-btn" data-status="avsluttet"><svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg> Avsluttet</button>';
  } else {
    statusBtns.innerHTML =
      '<button class="sak-status-btn" data-status="ny"><svg class="ti" aria-hidden="true"><use href="#ti-file-text"/></svg> Ny</button>' +
      '<button class="sak-status-btn" data-status="viderebehandling"><svg class="ti" aria-hidden="true"><use href="#ti-refresh"/></svg> Viderebehandling</button>' +
      '<button class="sak-status-btn" data-status="fristarkiv"><svg class="ti" aria-hidden="true"><use href="#ti-archive"/></svg> Fristarkiv</button>' +
      '<button class="sak-status-btn" data-status="avsluttet"' +
        (cas.status === 'avsluttet' ? ' title="Endre utfall"' : '') +
        '><svg class="ti" aria-hidden="true"><use href="#ti-check"/></svg> Avsluttet' +
        (cas.status === 'avsluttet' && OUTCOMES[cas.outcome] ? ' · ' + esc(OUTCOMES[cas.outcome].label) : '') +
        '</button>';
  }
  document.querySelectorAll('.sak-status-btn').forEach(function(btn) {
    btn.className = 'sak-status-btn';
    if (btn.dataset.status === (cas.status || 'ny')) {
      btn.classList.add(isOppdrag && btn.dataset.status === 'ny' ? 'active-oppdrag'
        : isOp && btn.dataset.status !== 'avsluttet' ? 'active-op' : 'active-' + (cas.status || 'ny'));
    }
  });
  var chipInfo = sakStatusChip(cas.status, isOppdrag, isOp ? (cas.op || {}).outcome : cas.outcome);
  var chip = document.getElementById('sak-status-chip');
  if (chip) {
    chip.textContent = chipInfo.label;
    chip.className = 'sak-status-chip tone-' + chipInfo.tone;
    chip.setAttribute('aria-label', 'Status: ' + chipInfo.label + '. Endre status');
  }
  var hintEl = document.getElementById('sak-status-hint');
  if (hintEl) hintEl.textContent = statusMenuHint(cas.status, isOppdrag, needsMedlesing(cas, medlLog));
  setSakStatusMenu(false);

  renderSakChecklist(noApp ? null : data);
  renderSakOp(cas);
  renderSakOpChecklist(cas, data);

  // Seksjoner skjules på data-sak-section, ikke på overskriftsteksten — den
  // endrer seg, attributtet gjør det ikke.
  document.querySelectorAll('.sak-section[data-sak-section]').forEach(function(sec) {
    // OP-sjekklisten bruker de samme gruppene, men er OP-sakens egen
    var hide = noApp && !sec.closest('#sak-op-checklist') && OPPDRAG_HIDDEN_SECTIONS.indexOf(sec.dataset.sakSection) !== -1;
    sec.style.display = hide ? 'none' : '';
  });
  // En fase uten synlige seksjoner skal ikke stå igjen som en tom flate.
  document.querySelectorAll('.sak-phase').forEach(function(phase) {
    var visible = Array.prototype.filter.call(
      phase.querySelectorAll('.sak-section[data-sak-section]'),
      function(sec) { return sec.style.display !== 'none'; }
    ).length;
    phase.style.display = visible ? '' : 'none';
  });
  applyPhaseCollapse();

  if (!noApp) {
    document.getElementById('sak-num-claims').value        = data.numClaims || '';
    document.getElementById('sak-filing-date').textContent = toDisplay(data.filingDate) || '—';
    document.getElementById('sak-priority-date').textContent = toDisplay(data.priorityDate) || '—';

    renderSakClasses(data);
    renderSakAssessment(data);
  } else {
    // Nullstill søknad-spesifikke felt så stale verdi ikke forurenser oppdrag
    document.getElementById('sak-num-claims').value        = '';
    document.getElementById('sak-filing-date').textContent = '—';
    document.getElementById('sak-priority-date').textContent = '—';
  }

  // Sammendraget summerer krav — uten krav har det ingenting å vise.
  var showSummary = !noApp && (data.numClaims || 0) > 0;
  var summarySection = document.getElementById('sak-summary-section');
  if (summarySection) summarySection.style.display = showSummary ? '' : 'none';
  var sentinel = document.getElementById('sak-summary-sentinel');
  if (sentinel) sentinel.style.display = showSummary ? '' : 'none';

  // Notater
  document.getElementById('sak-notes').value = data.sakNotes || '';
  syncVisNoteState();

  // Saksdokumenter
  renderSakFileList(data);

  var savedEl = document.getElementById('sak-saved');
  clearTimeout(_savedHideTimer);
  if (savedEl) { savedEl.textContent = ''; savedEl.classList.remove('is-on'); }

  // Sticky-bar: uten sammendrag finnes ingen sentinel å observere
  initSakStickyBar(!showSummary);
  updateSakAnchors();
}

// Notatet «Synlig i oversikten»: teller og, for et eldre notat over grensen,
// en advarsel med «Flytt hele notatet til Intern». Begge feltene vises alltid.
function syncVisNoteState() {
  var vis = document.getElementById('sak-case-notes');
  if (!vis) return;
  var count = document.getElementById('sak-case-notes-count');
  var warn  = document.getElementById('sak-case-notes-warn');
  var text  = visibleNoteWarnText(vis.value);
  if (count) {
    count.textContent = noteCountText(vis.value);
    count.classList.toggle('is-over', !!text);
  }
  if (warn) {
    warn.hidden = !text;
    document.getElementById('sak-case-notes-warn-text').textContent = text;
  }
}

function renderSakMeta(cas) {
  var el = document.getElementById('sak-meta-line'); if (!el) return;
  var isOppdrag = cas.type === 'oppdrag';
  var data = loadSakData(cas.id) || {};
  var medlEntry = !isApplication(cas) ? null : caseMedlFor(medlLog, cas.id);
  var parts = sakMetaParts({
    title: isOpCase(cas) ? opCaseTitle(cas) : (cas.title || ''), isOppdrag: isOppdrag,
    isApplication: isApplication(cas),
    durationLabel: cas.duration ? cas.duration + ' arb.dager' : workWindowDays(cas) + ' arb.dager (standard)',
    filing: data.filingDate, priority: data.priorityDate,
    bufferLabel: metaBufferLabel(cas),
    medl: medlEntry ? medlEntry.reader + ' · ' + toDisplay(medlEntry.sent) : ''
  });
  el.textContent = '';
  var hasTitle = !!String(cas.title == null ? '' : cas.title).trim();
  parts.forEach(function(p) {
    var sp = document.createElement('span');
    sp.className = 'sak-hf' + (hasTitle && p.key === 'title' ? ' sak-meta-title' : '');
    if (p.label) sp.appendChild(document.createTextNode(p.label + ' '));
    if (sakHeadCopyable(p.key)) {
      var v = document.createElement('span');
      sakHeadMakeCopyable(v, p.key);
      v.textContent = p.value;
      sp.appendChild(v);
    } else {
      sp.appendChild(document.createTextNode(p.value));
    }
    var fid = sakEditFieldId(p.key, cas);
    if (fid) sp.appendChild(sakHeadEditButton(p.key));
    el.appendChild(sp);
  });
}

// Navnet på hvert felt i sakshodet, til verktøytips og skjermleser.
var SAK_HEAD_NAMES = { caseNumber: 'saksnummer', title: 'tittel', filing: 'innleveringsdato',
  priority: 'prioritetsdato', buffer: 'buffer', medl: 'medlesing', duration: 'varighet', due: 'frist', date: 'datoen' };

// En verdi i sakshodet som kopieres ved klikk (eller Enter/mellomrom).
function sakHeadMakeCopyable(el, key) {
  el.className = 'sak-hf-copy';
  el.setAttribute('data-sak-copy', key);
  el.dataset.feature = 'sak-head-copy';
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');
  el.title = 'Klikk for å kopiere ' + SAK_HEAD_NAMES[key];
}

// Blyanten ved et felt i sakshodet: åpner «Rediger sak» med feltet valgt.
function sakHeadEditButton(key) {
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'sak-hf-edit';
  b.setAttribute('data-sak-edit', key);
  b.dataset.feature = 'sak-head-edit';
  b.title = 'Rediger ' + SAK_HEAD_NAMES[key];
  b.setAttribute('aria-label', b.title);
  b.innerHTML = '<svg class="ti" aria-hidden="true"><use href="#ti-pencil"/></svg>';
  return b;
}

// ── Faser: kollaps ────────────────────────────────
// Valget huskes globalt, ikke per sak: kollapser du «Saken» én gang fordi du
// sjelden trenger den, skal den være lukket på neste sak også.
// Ikke pt_sak_-prefikset: det het tidligere pt_sak_phases_collapsed, og
// oppryddingen av foreldreløse saksdetaljer slettet det ved hver oppstart.
var PHASE_COLLAPSE_KEY = 'pt_phases_collapsed';

function loadPhaseCollapse() {
  try { return JSON.parse(localStorage.getItem(PHASE_COLLAPSE_KEY)) || {}; }
  catch(e) { return {}; }
}
function savePhaseCollapse(state) { lsSetSafe(PHASE_COLLAPSE_KEY, JSON.stringify(state)); }

function _activeSakStatus() {
  var c = activeSakId && cases.find(function(x) { return x.id === activeSakId; });
  return c ? (c.status || 'ny') : 'ny';
}

function applyPhaseCollapse() {
  var state = loadPhaseCollapse();
  var status = _activeSakStatus();
  document.querySelectorAll('.sak-phase').forEach(function(phase) {
    var collapsed = isPhaseCollapsed(state, phase.dataset.phase, status);
    phase.classList.toggle('sak-phase-collapsed', collapsed);
    var head = phase.querySelector('.sak-phase-head');
    if (head) head.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });
}

document.querySelectorAll('.sak-phase-head').forEach(function(head) {
  head.addEventListener('click', function() {
    var phase = head.closest('.sak-phase');
    if (!phase) return;
    var state = loadPhaseCollapse();
    var status = _activeSakStatus();
    state[phaseCollapseKey(phase.dataset.phase, status)] = !isPhaseCollapsed(state, phase.dataset.phase, status);
    savePhaseCollapse(state);
    applyPhaseCollapse();
    animateSection(phase.querySelector('.sak-phase-body'), !phase.classList.contains('sak-phase-collapsed'));
    updateSakAnchors();
  });
});

// ── Sticky-bar: ankere ────────────────────────────
function updateSakAnchors() {
  document.querySelectorAll('.sak-anchor').forEach(function(a) {
    var phase = document.getElementById('sak-phase-' + a.dataset.anchor);
    a.style.display = (phase && phase.style.display !== 'none') ? '' : 'none';
  });
  initSakAnchorSpy();
}

// Ankeret skal vise hvor du er, ikke bare hvor du sist klikket. Observeren
// følger fasene og markerer den øverste som er i syne. Den kobles ned og opp
// per sak, slik sticky-observeren allerede gjør, så den ikke lekker.
var _sakAnchorObserver = null;

function setActiveAnchor(name) {
  document.querySelectorAll('.sak-anchor').forEach(function(a) {
    a.classList.toggle('active', a.dataset.anchor === name);
  });
}

function initSakAnchorSpy() {
  if (_sakAnchorObserver) _sakAnchorObserver.disconnect();
  var phases = Array.prototype.filter.call(
    document.querySelectorAll('.sak-phase'),
    function(ph) { return ph.style.display !== 'none'; }
  );
  if (!phases.length) { setActiveAnchor(null); return; }

  var visible = {};
  _sakAnchorObserver = new IntersectionObserver(function(entries) {
    entries.forEach(function(en) { visible[en.target.dataset.phase] = en.isIntersecting; });
    // Øverste fase som er i syne vinner, slik at ankeret følger lesretningen.
    for (var i = 0; i < phases.length; i++) {
      if (visible[phases[i].dataset.phase]) { setActiveAnchor(phases[i].dataset.phase); return; }
    }
  }, { threshold: 0, rootMargin: '-80px 0px -60% 0px' });
  phases.forEach(function(ph) { _sakAnchorObserver.observe(ph); });
}

document.getElementById('sak-anchors').addEventListener('click', function(e) {
  var btn = e.target.closest('.sak-anchor'); if (!btn) return;
  var phase = document.getElementById('sak-phase-' + btn.dataset.anchor);
  if (!phase) return;
  // Et anker som peker inn i en lukket fase åpner den, ellers hopper man til
  // en overskrift uten innhold.
  var state = loadPhaseCollapse();
  var status = _activeSakStatus();
  if (isPhaseCollapsed(state, phase.dataset.phase, status)) {
    state[phaseCollapseKey(phase.dataset.phase, status)] = false;
    savePhaseCollapse(state);
    applyPhaseCollapse();
  }
  phase.scrollIntoView({ behavior: 'smooth', block: 'start' });
  setActiveAnchor(btn.dataset.anchor);
});

// Sjekklistene: klikk på raden åpner/lukker. Delegert, siden radene tegnes på nytt per sak.
document.getElementById('view-sak').addEventListener('click', function(e) {
  var head = e.target.closest('.sak-fold-head'); if (!head) return;
  var sec = head.closest('.sak-fold'); if (!sec) return;
  var open = !sec.classList.contains('is-open');
  sec.classList.toggle('is-open', open);
  head.setAttribute('aria-expanded', open ? 'true' : 'false');
  sec.querySelector('.sak-fold-body').hidden = !open;
  animateSection(sec.querySelector('.sak-fold-body'), open);
  // OP-sjekklisten åpner etter fasen og lagrer ikke valget (navnene kan
  // overlappe med søknadsmalens grupper)
  if (sec.closest('#sak-op-checklist')) return;
  var state = loadChecklistOpen();
  state[sec.dataset.fold] = open;
  lsSetSafe(CHECKLIST_OPEN_KEY, JSON.stringify(state));
});

// ── Framoverknappen ───────────────────────────────
// Etiketten og målet leses ut av statusmodellen, slik at knappen aldri kan
// komme i utakt med hva overgangen faktisk gjør.
function renderSakForwardButtons(cas) {
  var action = forwardAction(cas.status || 'ny', cas.type === 'oppdrag', needsMedlesing(cas, medlLog));
  ['btn-sak-forward', 'btn-sak-forward-sticky'].forEach(function(btnId) {
    var btn = document.getElementById(btnId);
    if (!btn) return;
    if (!action) { btn.style.display = 'none'; return; }
    var icon = action.choice === 'medl' ? 'ti-users' : 'ti-check';
    btn.innerHTML = '<svg class="ti" aria-hidden="true"><use href="#' + icon + '"/></svg> ' +
                    '<span class="btn-label">' + esc(action.label) + '</span>';
    btn.setAttribute('aria-label', action.label);
    btn.style.display = '';
  });
}

function runForwardAction() {
  var id  = activeSakId; if (!id) return;
  var cas = cases.find(function(c) { return c.id === id; }); if (!cas) return;
  var action = forwardAction(cas.status || 'ny', cas.type === 'oppdrag', needsMedlesing(cas, medlLog));
  if (!action) return;
  if (action.choice === 'medl') { openMedlSendModal(id); return; }
  if (action.choice === 'videre') { openVidereChoice(id, cas.caseNumber); return; }
  // Selve trykket er bekreftelsen; stikkord og frist spørres det fortsatt om.
  runStatusTransition(id, action.toStatus, { skipConfirm: true });
}

document.getElementById('btn-sak-forward').addEventListener('click', runForwardAction);
document.getElementById('btn-sak-forward-sticky').addEventListener('click', runForwardAction);

// «Rediger sak» åpner den samme modalen som ⋯-menyen bruker.
document.getElementById('btn-sak-edit-fields').addEventListener('click', function() {
  var cas = activeSakId && cases.find(function(c) { return c.id === activeSakId; });
  if (cas) openModal(cas);
});

// Sakshodet: klikk på en verdi kopierer den; blyanten åpner «Rediger sak»
// med feltet valgt. Kopiering virker også i en skrivebeskyttet fane.
(function() {
  var view = document.getElementById('view-sak');
  function copyFrom(el) {
    var text = el && (el.dataset.copyText || el.textContent);
    if (text) mhCopyValue(el, text);
  }
  view.addEventListener('click', function(e) {
    var edit = e.target.closest('[data-sak-edit]');
    if (edit) {
      if (isReadOnlyTab()) return;
      var cas = activeSakId && cases.find(function(c) { return c.id === activeSakId; });
      if (cas) openModal(cas, sakEditFieldId(edit.getAttribute('data-sak-edit'), cas));
      return;
    }
    var v = e.target.closest('[data-sak-copy]');
    if (!v) return;
    // Et dra for å markere tekst i verdien skal ikke kopiere hele verdien
    var sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed && v.contains(sel.anchorNode)) return;
    copyFrom(v);
  });
  view.addEventListener('keydown', function(e) {
    var v = e.target.closest && e.target.closest('[data-sak-copy]');
    if (v && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); copyFrom(v); }
  });
})();

// «Fjern utsettelse» gir saken standardbufferen for typen tilbake.
document.getElementById('sak-frist').addEventListener('click', function(e) {
  if (!e.target.closest('#sak-frist-unpostpone')) return;
  var cas = activeSakId && cases.find(function(c) { return c.id === activeSakId; });
  if (!cas) return;
  dispatch('CASE_FIELD_UPDATE', { id: cas.id, patch: { caseBuffer: null } });
  render();
});

// Fristblokken: én visning av fristen, som sier hvem den tilhører.
function renderSakFrist(cas) {
  var box = document.getElementById('sak-frist');
  if (!box) return;
  // Tidslinjen står i blokken; uten den er «Historikk»-knappen veien inn
  var histBtn = document.getElementById('btn-sak-history');
  if (histBtn) histBtn.style.display = '';
  var info = box.querySelector('.sak-frist-info');
  renderSakKeyDates(cas);
  info.hidden = !cas.dueDate;
  if (!cas.dueDate) {
    // Uten frist står tidslinjen alene i blokken
    box.className = 'sak-frist';
    var alone = renderSakTimeline(cas);
    box.style.display = alone ? '' : 'none';
    if (alone && histBtn) histBtn.style.display = 'none';
    return;
  }

  // En utsatt sak måles mot den faktiske fristen; planen står under.
  // En avsluttet sak viser alltid den faktiske fristen.
  var effDue    = fristDisplayDate(cas);
  var days      = daysUntil(effDue);
  var postponed = postponedDaysFor(cas);
  var isApplicant = (isApplication(cas) && cas.status === 'fristarkiv') || isOpWaitPhase(cas);

  box.className = 'sak-frist' + (isApplicant ? ' sak-frist-applicant' : '');
  document.getElementById('sak-frist-owner').textContent = fristOwnerLabel(cas);
  var dueEl = document.getElementById('sak-frist-date');
  dueEl.textContent = toDisplay(effDue);
  // Kopiering gir den faktiske fristen, selv om en planlagt dato vises
  dueEl.dataset.copyText = sakFristCopyText(cas);
  dueEl.title = 'Klikk for å kopiere den faktiske fristen (' + dueEl.dataset.copyText + ')';

  var left = document.getElementById('sak-frist-left');
  // Tallet står stort og enheten ved siden av; uten tall (i dag, Avsluttet) bare teksten.
  var parts = fristCountdownParts(cas, days, workDaysUntil(effDue));
  left.textContent = '';
  if (parts.num) {
    var numEl = document.createElement('b');
    numEl.className = 'sak-frist-num';
    numEl.textContent = parts.num;
    left.appendChild(numEl);
    left.appendChild(document.createTextNode(' ')); // mellomrom for skjermleser og kopiering; avstanden i layouten kommer fra CSS gap
  }
  var unitEl = document.createElement('span');
  unitEl.className = 'sak-frist-unit';
  unitEl.textContent = parts.unit;
  left.appendChild(unitEl);
  left.className = 'sak-frist-left' + (parts.num ? ' has-num' : '');
  left.title = fristCountdownLabel(cas, days, workDaysUntil(effDue));

  var meta = document.getElementById('sak-frist-meta');
  var metaMode = fristMetaMode(cas);
  if (metaMode === 'postponed') {
    meta.innerHTML = '<span class="sak-frist-postponed">Planlagt ' + esc(toDisplay(effDueFor(cas))) + '  ·  utsatt ' +
      postponed + (postponed === 1 ? ' dag' : ' dager') + ' etter fristen</span> ' +
      '<button type="button" class="sak-frist-unpostpone" id="sak-frist-unpostpone">Fjern utsettelse</button>';
    meta.style.display = '';
  } else if (metaMode === 'buffer' && isOpCase(cas)) {
    var obd = bufferDaysFor(cas);
    meta.textContent = 'Planlagt ferdig ' + toDisplay(effDueFor(cas)) + '  ·  ' + obd + (obd === 1 ? ' dag' : ' dager') + ' før fristen' +
      (opDueIsEstimate(cas) ? '  ·  anslag' : '');
    meta.style.display = '';
  } else if (metaMode === 'buffer') {
    var bd = bufferDaysFor(cas);
    meta.textContent = 'Faktisk frist ' + toDisplay(cas.dueDate) + '  ·  ' + bd + (bd === 1 ? ' dags' : ' dagers') + ' buffer trukket fra';
    meta.style.display = '';
  } else if (opDueIsEstimate(cas)) {
    meta.textContent = 'Anslag, regnet fra inndatoen. Legg inn datoen fra SANT når den er kjent.';
    meta.style.display = '';
  } else {
    meta.style.display = 'none';
  }

  var note = document.getElementById('sak-frist-note');
  var noteText = fristOwnerNote(cas);
  note.title = noteText;
  note.setAttribute('aria-label', noteText);
  note.style.display = noteText ? '' : 'none';
  box.style.display = '';
  if (renderSakTimeline(cas) && histBtn) histBtn.style.display = 'none';
}

// Nøkkeldatoene mellom fristen og tidslinjen.
function renderSakKeyDates(cas) {
  var el = document.getElementById('sak-keys');
  var k = caseKeyDates(cas, loadSakData(cas.id), todayStr());
  el.hidden = !k;
  if (!k) return;
  document.getElementById('sak-key-public').textContent = toDisplay(k.publicDate);
  document.getElementById('sak-key-public-from').textContent = '18 md. etter ' + k.from;
  document.getElementById('sak-key-age-row').hidden = k.ageMonths == null;
  document.getElementById('sak-key-age').textContent =
    k.ageMonths == null ? '' : k.ageMonths < 1 ? 'Under 1 md.' : k.ageMonths + ' md.';
}

// Tidslinjen til høyre i fristblokken (kortversjonen av Historikk). Bygges med
// textContent: medleserens navn er fri tekst. true = den vises.
function renderSakTimeline(cas) {
  var el = document.getElementById('sak-tl');
  var box = document.getElementById('sak-frist');
  if (!el) return false;
  var t = caseTimeline(cas, loadSakData(cas.id), medlLog, todayStr());
  var shown = isApplication(cas);
  el.hidden = !shown;
  box.classList.toggle('has-tl', shown);
  var old = el.querySelector('ol');
  if (old) el.removeChild(old);
  if (!shown) return false;
  var ol = document.createElement('ol');
  ol.className = 'tl-list';
  ol.setAttribute('aria-label', 'Tidslinje for saken');
  t.rows.forEach(function(r) {
    var li = document.createElement('li');
    li.className = r.next ? 'tl-next' + (r.overdue ? ' is-overdue' : '') : '';
    var time = document.createElement('time');
    time.dateTime = r.date;
    sakHeadMakeCopyable(time, 'date');
    time.textContent = toDisplay(r.date);
    var text = document.createElement('span');
    text.textContent = r.label;
    if (r.key) {
      text.className = 'sak-hf';
      text.appendChild(sakHeadEditButton(r.key));
    }
    li.appendChild(time);
    li.appendChild(text);
    ol.appendChild(li);
  });
  // Knappen gjenbrukes: den har fokus å få tilbake etter Historikk-dialogen
  var more = el.querySelector('.sak-tl-more');
  if (!more) {
    more = document.createElement('button');
    more.type = 'button';
    more.className = 'sak-tl-more';
    more.dataset.feature = 'sak-tl-history';
    el.appendChild(more);
  }
  el.insertBefore(ol, more);
  more.textContent = 'Vis hele historikken' + (t.hidden ? ' (' + t.hidden + ' til)' : '');
  return true;
}


// Kravstabellen, kravtreet, resultatsammendraget, granskingsrapporten og
// progressbarene er alle avledet av de samme kravdataene — og av cascaden
// mellom dem. Endres ett krav kan alle fem bli utdaterte, så de tegnes under
// ett i stedet for at hvert kallsted må huske hele settet.
function renderSakAssessment(data) {
  renderSakClaimsTable(data);   // tegner også kravtreet
  renderSakResultSummary(data);
  renderSakDocs(data);          // kategoriene per mothold er avledet av kravene
  updateSakProgress(data);
  if (typeof dpRenderClaims === 'function') dpRenderClaims(data);
}

// Samme som over, men bytter bare ut de oppgitte kravradene. De avledede
// visningene må uansett regnes om — de summerer alle krav.
function renderSakAssessmentRows(data, claimNums) {
  renderClaimRows(data, claimNums);
  renderSakResultSummary(data);
  renderSakDocs(data);
  updateSakProgress(data);
  if (typeof dpRenderClaims === 'function') dpRenderClaims(data);
}

// Én rad i dokumentlisten. Ren — se test/fileLabel.test.js. missing = filen
// finnes ikke i saksmappen på disk (se test/folderSync.test.js).
function sakFileRowHtml(f, i, fileUrl, missing) {
  return '<div class="sak-docs-dropdown-row' + (missing ? ' sak-docs-missing' : '') + '" data-idx="' + i + '">' +
    '<a class="sak-docs-open" data-idx="' + i + '" href="' + esc(fileUrl) + '" target="_blank" rel="noopener" title="' + esc(_fileResolvedName(f.name)) + '" data-feature="doc-open"><span class="sak-docs-file-icon">' + _fileIcon(f.name) + '</span><span class="sak-docs-open-label">' + esc(fileListLabel(f)) + '</span>' +
      (missing ? '<span class="sak-docs-missing-tag" title="Filen finnes ikke i saksmappen">mangler</span>' : '') + '</a>' +
    '<button class="sak-docs-copy" data-idx="' + i + '" title="Kopier sti" aria-label="Kopier sti" data-feature="doc-copy-path"><svg class="ti" aria-hidden="true"><use href="#ti-copy"/></svg></button>' +
    '<button class="sak-docs-rename" data-idx="' + i + '" title="Endre navn" aria-label="Endre navn" data-feature="doc-rename"><svg class="ti" aria-hidden="true"><use href="#ti-pencil"/></svg></button>' +
    '<button class="sak-docs-del" data-idx="' + i + '" title="Slett" aria-label="Slett" data-feature="doc-delete"><svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg></button>' +
  '</div>';
}

function renderSakFileList(data) {
  var list = document.getElementById('sak-docs-list');
  if (!list) return;
  var files = data.files || [];
  var cas = activeSakId && cases.find(function(c) { return c.id === activeSakId; });
  var root = loadDocRoot();
  // Mappen på disk (lest av serveren når saken ble åpnet): filer som ikke
  // finnes der merkes. Finnes ikke selve saksmappen, står det én melding i
  // stedet for en merking på hver fil.
  var listing = cas && typeof dpFolderListing === 'function' ? dpFolderListing(cas) : null;
  var missing = {};
  if (listing && listing.exists) missingFileIndexes(files, listing.files).forEach(function(k) { missing[k] = true; });
  var note = (listing && !listing.exists)
    ? '<p class="sak-docs-note">Saksmappen finnes ikke på disk (' + esc(_docRootJoin((typeof dpFolderRootName === 'function' && dpFolderRootName()) || root, cas.caseNumber, '').replace(/\\$/, '')) + ').</p>'
    : '';
  if (!files.length) {
    list.innerHTML = note + '<p class="sak-docs-empty">Ingen filer registrert.</p>';
    return;
  }
  list.innerHTML = note + files.map(function(f, i) {
    var fileUrl = cas
      ? _docFileUrl(root, cas.caseNumber, f.name, window.location)
      : '#';
    return sakFileRowHtml(f, i, fileUrl, !!missing[i]);
  }).join('');
}

// Sjekklistens egne grupper — Forberedelse, Gransking, Rapport — er de samme
// stegene som sakssiden deler seg inn i som fase 1–3. Lå hele listen i
// Gransking, sto «Rapport»-punktene en fase unna rapporten de gjelder. Gruppene
// legges derfor i fasen de hører til. Malen er brukerens egen, så en gruppe vi
// ikke kjenner igjen havner samlet i Gransking, der hele listen lå før — ingen
// punkter forsvinner av at noen har døpt om en gruppe.
var CHECKLIST_PHASE_MAP = {
  'forberedelse': 'saken',
  'gransking':    'gransking',
  'rapport':      'vurdering'
};

function checklistGroupPhase(name) {
  var key = String(name == null ? '' : name).trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(CHECKLIST_PHASE_MAP, key)
    ? CHECKLIST_PHASE_MAP[key] : null;
}

function groupChecklistByPhase(template) {
  var out = { saken: [], gransking: [], vurdering: [], rest: [] };
  (template || []).forEach(function(g) {
    out[checklistGroupPhase(g.phase) || 'rest'].push(g);
  });
  return out;
}

// Fasene står i denne rekkefølgen i src/index.html og i ankerne: det du jobber
// mest med (Vurdering) øverst. test/caseLayout.test.js leser rekkefølgen derfra.

// Sjekklistene er oppslagsverk, ikke hovedarbeidet: de står lukket med én linje
// (navn + framdrift) til du åpner dem. Valget huskes globalt, som fasene.
// Ikke pt_sak_-prefikset, så oppryddingen av foreldreløse saksdetaljer lar det stå.
var CHECKLIST_OPEN_KEY = 'pt_checklists_open';

function checklistGroupCounts(data, group) {
  var items = (group && Array.isArray(group.items)) ? group.items : [];
  var checks = (data && data.checklist) || {};
  var done = items.filter(function(it) { return checks[it.id] === true; }).length;
  return { done: done, total: items.length };
}
function checklistOpenKey(name) { return String(name == null ? '' : name).trim().toLowerCase(); }
function isChecklistOpen(state, name) {
  var key = checklistOpenKey(name);
  return !!(state && Object.prototype.hasOwnProperty.call(state, key) && state[key]);
}
function loadChecklistOpen() {
  try { return JSON.parse(localStorage.getItem(CHECKLIST_OPEN_KEY)) || {}; }
  catch(e) { return {}; }
}

// Metalinjen under saksnummeret. Ren funksjon: returnerer delene i rekkefølge,
// uten HTML — kalleren setter dem inn som tekst.
// Bufferen vises bare når saken har en egen verdi. Standarden for typen står i
// Innstillinger og er ikke noe som er satt på saken; i Fristarkiv er bufferen ikke aktiv.
function metaBufferLabel(c) {
  if (!c || c.status === 'fristarkiv' || c.caseBuffer == null) return '';
  return caseBufferLabel(c);
}

// Feltene i metalinjen: { key, label, value }. Verdien er nøyaktig det som
// vises (og det som kopieres); etiketten står foran den. Tittelen har ingen.
// Ren funksjon — se test/sakHeadFields.test.js.
function sakMetaParts(o) {
  var parts = [];
  function add(key, label, value) { if (value) parts.push({ key: key, label: label, value: value }); }
  add('title', '', String(o.title == null ? '' : o.title).trim());
  // Søknadens datoer og medlesing står i tidslinjen i fristblokken
  if (o.isApplication) return parts;
  if (o.isOppdrag) {
    add('duration', 'Varighet', o.durationLabel);
    return parts;
  }
  // Bare felt som har data: et tomt felt viser ingenting, ikke en «—».
  add('filing', 'Innlevert', toDisplay(o.filing));
  add('priority', 'Prioritet', toDisplay(o.priority));
  add('buffer', 'Buffer', o.bufferLabel);
  add('medl', 'Medlesing', String(o.medl == null ? '' : o.medl).trim());
  return parts;
}

// Fristen som kopieres fra fristblokken: alltid den faktiske fristen
// (dueDate), også når blokken viser en planlagt dato (buffer).
// Ren funksjon — se test/sakHeadFields.test.js.
function sakFristCopyText(c) {
  return c && c.dueDate ? toDisplay(c.dueDate) : '';
}

// Sakshodet: verdiene som kopieres med ett klikk.
var SAK_HEAD_COPY_KEYS = ['caseNumber', 'title', 'filing', 'priority', 'due'];
function sakHeadCopyable(key) { return SAK_HEAD_COPY_KEYS.indexOf(key) !== -1; }

// Feltet i «Rediger sak» som blyanten ved et felt i sakshodet velger, for
// sakens type. null: dialogen har ikke det feltet for denne typen.
// Ren funksjon — se test/sakHeadFields.test.js.
function sakEditFieldId(key, c) {
  if (!c) return null;
  var kind = c.type === 'oppdrag' ? 'oppdrag' : isOpCase(c) ? 'op' : 'app';
  var map = {
    app:     { caseNumber: 'f-case-number', due: 'f-due-date', title: 'f-title', filing: 'f-filing-date',
               priority: 'f-priority-date', buffer: 'f-case-buffer', medl: 'f-medl-reader' },
    oppdrag: { caseNumber: 'f-case-number-op', due: 'f-due-date-op', title: 'f-title', duration: 'f-duration' },
    op:      { caseNumber: 'f-op-number', due: 'f-op-due', title: 'f-title', duration: 'f-op-duration' }
  };
  return map[kind][key] || null;
}

function _checklistItemsHtml(data, group) {
  return group.items.map(function(item) {
    var checked = data.checklist[item.id] === true;
    return '<label class="sak-check-row sak-check-clickable' + (checked ? ' sak-check-done' : '') + '">' +
      '<input type="checkbox" class="sak-checkbox" data-item-id="' + esc(item.id) + '"' + (checked ? ' checked' : '') + '  data-feature="checklist-toggle-item"/>' +
      '<span class="sak-check-label">' + esc(item.label) + '</span>' +
    '</label>';
  }).join('');
}

// Hver gruppe er en sammenleggbar rad: navn, framdrift og en pil. Innholdet er
// alltid i DOM-en (lukket via hidden), så avkryssing og tellere virker uendret.
function _checklistFoldHtml(data, g, titleHtml, bodyHtml, open) {
  var c = checklistGroupCounts(data, g);
  var key = esc(checklistOpenKey(g.phase));
  var bodyId = 'sak-fold-body-' + key.replace(/[^a-z0-9]+/g, '-');
  var pct = c.total ? Math.round(c.done / c.total * 100) : 0;
  return '<section class="sak-section sak-fold' + (open ? ' is-open' : '') + '" data-sak-section="checklist" data-fold="' + key + '">' +
    '<h2 class="sak-fold-h"><button type="button" class="sak-fold-head" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="' + bodyId + '" data-feature="section-fold">' +
      '<span class="sak-fold-title">' + titleHtml + '</span>' +
      '<span class="sak-fold-bar" aria-hidden="true"><span style="width:' + pct + '%"></span></span>' +
      '<span class="sak-fold-count">' + c.done + ' / ' + c.total + '</span>' +
      '<span class="sak-fold-chev" aria-hidden="true">▸</span>' +
    '</button></h2>' +
    '<div class="sak-fold-body" id="' + bodyId + '"' + (open ? '' : ' hidden') + '>' + bodyHtml + '</div>' +
  '</section>';
}

// Én gruppe per fase er normalen, og da er gruppenavnet radens overskrift.
// Reserveplassen i Gransking kan ha flere, og beholder da gruppetitlene inni.
function _checklistSlotHtml(data, groups, fallbackTitle) {
  if (!groups.length) return '';
  var state = loadChecklistOpen();
  if (fallbackTitle) {
    var inner = groups.map(function(g) {
      return '<div class="sak-check-phase">' +
        '<div class="sak-check-phase-title">' + esc(g.phase) + '</div>' +
        _checklistItemsHtml(data, g) +
      '</div>';
    }).join('');
    var all = { phase: fallbackTitle, items: [] };
    groups.forEach(function(g) { all.items = all.items.concat(g.items); });
    return _checklistFoldHtml(data, all, esc(fallbackTitle),
      '<div class="sak-checklist">' + inner + '</div>', isChecklistOpen(state, fallbackTitle));
  }
  return groups.map(function(g) {
    return _checklistFoldHtml(data, g, esc(g.phase),
      '<div class="sak-checklist sak-checklist-flat">' + _checklistItemsHtml(data, g) + '</div>',
      isChecklistOpen(state, g.phase));
  }).join('');
}

// ── Oppgaver for OP-saker ───────────────────────────
// Sjekklisten fra OP-malen og milepælene i én liste (opTasksHtml, 04a).
function renderSakOpChecklist(cas, data) {
  var el = document.getElementById('sak-op-checklist');
  if (!el) return;
  if (!isOpCase(cas)) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = opTasksHtml(cas, (data && data.checklist) || {}, getOpChecklistTemplate(), todayStr());
}

// «Svar og endringer»: sjekklisten for søkerens svar, øverst i Vurdering.
// Vises bare i Viderebehandling, og starter tom i hver runde.
// ── Rundeskuff ─────────────────────────────────────
// «Runde N ⇥» på rundelinjen åpner forrige runde slik den ble frosset. Skuffen
// er et overlegg som lukkes med Esc, klikk utenfor og når saken forlates;
// festet blir den en kolonne ved siden av innholdet. Festet-tilstanden ligger
// bare i minnet. All tekst fra runden settes med textContent.
var _roundDrawer = { open: false, caseId: null, n: null, pinned: false };

// Festing krever plass til innholdet ved siden av sidemenyen: vindu − sidemeny
// ≥ ROUND_PIN_MIN_CONTENT px (≈ 1320 px vindu med utvidet sidemeny, ≈ 1110 px
// med kollapset). Sidemenyen kollapses ikke automatisk. Ren med argumenter —
// se test/roundsFixes.test.js; uten argumenter leses vindu og sidemeny.
var ROUND_PIN_MIN_CONTENT = 1060;
function roundPinAllowed(winWidth, sidebarWidth) {
  if (winWidth == null) winWidth = window.innerWidth;
  if (sidebarWidth == null) {
    var nav = document.querySelector('.drawer');
    sidebarWidth = nav ? nav.getBoundingClientRect().width : 0;
  }
  return winWidth - sidebarWidth >= ROUND_PIN_MIN_CONTENT;
}

// Runden har ingen lagret vurdering: ingen krav, eller nyhet og
// oppfinnelseshøyde er uvurdert på alle. Ren funksjon — se test/roundsFixes.test.js.
function roundIsUnassessed(round) {
  var claims = round && Array.isArray(round.claims) ? round.claims : [];
  return claims.every(function(c) {
    return !c || (c.novelty == null && c.inventive == null && claimSkipSource(claims, c) === null);
  });
}

function rdEl(tag, cls, text) {
  var el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function renderSakRoundLine(cas, data) {
  var el = document.getElementById('sak-page-round');
  el.textContent = '';
  var text = sakRoundLine(cas);
  if (!text) return;
  el.appendChild(rdEl('span', null, text));
  var rounds = visibleRounds(cas, roundsOf(data));
  if (rounds.length) {
    var n = rounds[rounds.length - 1].n;
    var btn = rdEl('button', 'btn-round', 'Runde ' + n + ' ⇥');
    btn.type = 'button';
    btn.setAttribute('aria-controls', 'round-drawer');
    btn.setAttribute('aria-expanded', _roundDrawer.open && _roundDrawer.caseId === cas.id ? 'true' : 'false');
    btn.title = 'Vis vurderingen fra runde ' + n + ' slik den var da brevet ble sendt';
    el.appendChild(btn);
  } else if (canBackfillRound(cas, rounds)) {
    var sent = lettersSent(cas.history);
    var link = rdEl('button', 'rd-link', 'Lagre nåværende vurdering som runde ' + sent);
    link.type = 'button';
    link.title = 'Lagrer kravene slik de står nå, som runde ' + sent;
    el.appendChild(link);
  }
}

function openRoundDrawer(caseId) {
  _roundDrawer = { open: true, caseId: caseId, n: null, pinned: false };
  renderRoundDrawer();
  var close = document.querySelector('#round-drawer button[aria-label="Lukk"]');
  if (close) close.focus();
}

function closeRoundDrawer() {
  var wasOpen = _roundDrawer.open;
  _roundDrawer = { open: false, caseId: null, n: null, pinned: false };
  renderRoundDrawer();
  return wasOpen;
}

function roundMetaText(round) {
  var parts = [];
  if (round.letter && round.letter.date) parts.push('Brev ' + toDisplay(round.letter.date));
  if (round.letter && round.letter.deadline) parts.push('frist ' + toDisplay(round.letter.deadline));
  if (round.response) {
    var what = responseChangesLabel(round.response.changes);
    parts.push('svar ' + (round.response.date ? toDisplay(round.response.date) : 'mottatt') + (what ? ' (' + what + ')' : ''));
  }
  if (round.backfilled) parts.push('lagret i ettertid');
  return parts.join(' · ');
}

function renderRoundDrawer() {
  var el = document.getElementById('round-drawer');
  if (!el) return;
  var btn = document.querySelector('#sak-page-round .btn-round');
  var cas = _roundDrawer.open ? cases.find(function(c) { return c.id === _roundDrawer.caseId; }) : null;
  var rounds = cas ? visibleRounds(cas, roundsOf(loadSakData(cas.id))) : [];
  if (!_roundDrawer.open || !rounds.length) {
    _roundDrawer = { open: false, caseId: null, n: null, pinned: false };
    el.hidden = true;
    el.textContent = '';
    el.classList.remove('rd-is-pinned');
    document.body.classList.remove('rd-pinned');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    return;
  }
  var round = rounds.find(function(r) { return r.n === _roundDrawer.n; }) || rounds[rounds.length - 1];
  _roundDrawer.n = round.n;
  if (!roundPinAllowed()) _roundDrawer.pinned = false;
  var pinned = _roundDrawer.pinned;

  el.textContent = '';
  var head = rdEl('div', 'rd-head');
  head.appendChild(rdEl('span', 'rd-title', 'Runde ' + round.n));
  if (roundPinAllowed()) {
    var pin = rdEl('button', 'rd-ib rd-pin', pinned ? 'Festet' : 'Fest');
    pin.type = 'button';
    pin.setAttribute('aria-pressed', pinned ? 'true' : 'false');
    pin.title = pinned ? 'Løsne – lukkes igjen med Esc eller klikk utenfor' : 'Hold åpen mens du arbeider';
    head.appendChild(pin);
  }
  var close = rdEl('button', 'rd-ib rd-close', '✕');
  close.type = 'button';
  close.setAttribute('aria-label', 'Lukk');
  close.title = pinned ? 'Lukk' : 'Lukk (Esc)';
  head.appendChild(close);
  el.appendChild(head);

  if (rounds.length >= 2) {
    var tabs = rdEl('div', 'rd-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Velg runde');
    rounds.forEach(function(r) {
      var t = rdEl('button', 'rd-tab' + (r.n === round.n ? ' on' : ''), 'Runde ' + r.n);
      t.type = 'button';
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', r.n === round.n ? 'true' : 'false');
      t.dataset.round = String(r.n);
      tabs.appendChild(t);
    });
    el.appendChild(tabs);
  }

  var meta = rdEl('div', 'rd-meta', roundMetaText(round));
  if (!round.backfilled) meta.appendChild(rdEl('span', 'rd-frozen', 'Frosset da brevet ble sendt. Endres ikke av senere arbeid.'));
  el.appendChild(meta);

  var body = rdEl('div', 'rd-body');
  var lines = roundDrawerLines(round);
  if (roundIsUnassessed(round)) body.appendChild(rdEl('div', 'rd-empty', 'Ingen vurdering lagret'));
  if (lines.length) {
    body.appendChild(rdEl('div', 'rd-sec', 'Krav'));
    lines.forEach(function(l) {
      var line = rdEl('div', 'rd-line');
      line.appendChild(rdEl('b', null, String(l.num)));
      var v = rdEl('span', 'rd-v');
      [l.novelty, l.inventive].forEach(function(mark, i) {
        if (i) v.appendChild(document.createTextNode(' '));
        v.appendChild(rdEl('span', mark.indexOf('✓') !== -1 ? 'rd-y' : mark.indexOf('✗') !== -1 ? 'rd-n' : 'rd-na', mark));
      });
      line.appendChild(v);
      var d = l.docs.join(', ');
      line.appendChild(rdEl('span', 'rd-d', [d, l.label].filter(Boolean).join(' · ')));
      body.appendChild(line);
    });
    body.appendChild(rdEl('div', 'rd-legend', 'N = nyhet, O = oppfinnelseshøyde' +
      (lines.some(function(l) { return l.novelty === CLAIM_SKIP_MARK; }) ? ', i.v. = ikke vurdert pga. formelle feil' : '')));
  }
  body.appendChild(rdEl('div', 'rd-sec', 'Dokumenter i runden'));
  var ids = Array.isArray(round.docIds) ? round.docIds : [];
  if (ids.length) {
    var chips = rdEl('div', 'rd-docs');
    ids.forEach(function(id) { chips.appendChild(rdEl('span', 'rd-doc', id)); });
    body.appendChild(chips);
  } else {
    body.appendChild(rdEl('div', 'rd-legend', 'Ingen dokumenter'));
  }
  el.appendChild(body);
  el.appendChild(rdEl('div', 'rd-foot', pinned ? 'Skrivebeskyttet · Festet til du lukker' : 'Skrivebeskyttet · Esc lukker'));

  el.classList.toggle('rd-is-pinned', pinned);
  document.body.classList.toggle('rd-pinned', pinned);
  el.hidden = false;
  if (btn) btn.setAttribute('aria-expanded', 'true');
}

var OBJECTION_STATE_LABEL = { open: 'Åpen', resolved: 'Løst', maintained: 'Opprettholdt', dropped: 'Frafalt' };

// Innvendingsblokken under sjekklisten i «Svar og endringer».
function sakObjectionsHtml(cas, data) {
  var rounds = roundsOf(data);
  var L = objectionRound(cas, rounds);
  var k = examinationRound(cas);
  var sent = lettersSent(cas.history);
  if (!L) {
    var link = canBackfillRound(cas, visibleRounds(cas, rounds))
      ? '<button type="button" class="ob-link" data-ob-backfill="1" data-feature="objection-backfill">Lagre nåværende vurdering som runde ' + sent + '</button>' : '';
    return '<div class="ob-list"><div class="ob-head"><span class="ob-title">Innvendinger fra brev ' + sent + '</span></div>' +
      '<p class="ob-empty">Ingen lagret runde for brev ' + sent + link + '</p></div>';
  }
  var groups = groupObjections(shownObjections(cas, data));
  var claims = Array.isArray(data && data.claims) ? data.claims : [];
  var targets = {};
  groups.forEach(function(g) {
    g.claims.forEach(function(n) { if (!(n in targets)) targets[n] = objectionTargets(n, L, claims); });
  });
  var prog = objectionProgress(groups);
  var rowsHtml = groups.map(function(g) {
    var ids = g.ids.filter(isObjectionId);
    var p = objectionRowParts(g, L.n, targets);
    var struck = !g.manual && p.map === ' → strøket';
    var cls = 'ob-row' + (g.manual ? ' ob-manual' : '') + (!g.isNew && g.state === 'open' ? ' ob-open' : '') + (struck ? ' ob-struck' : '');
    var text = g.manual ? esc(p.ground)
      : '<b>' + esc(p.head) + '</b> · ' + esc(p.ground) +
        (p.map ? ' <span class="ob-map' + (struck ? ' ob-map-struck' : '') + '">' + esc(p.map.replace(/^ /, '')) + '</span>' : '');
    var ctrl = g.isNew
      ? '<span class="ob-new">Ny – tas med i brev ' + k + '</span>'
      : '<span class="ob-seg ob-state" role="group" aria-label="Vurdering">' + OBJECTION_STATES.map(function(s) {
          return '<button type="button" class="ob-st ob-st-' + s + '" data-state="' + s + '" aria-pressed="' + (g.state === s ? 'true' : 'false') + '" data-feature="objection-state">' +
            OBJECTION_STATE_LABEL[s] + '</button>';
        }).join('') + '</span>';
    var del = g.manual ? '<button type="button" class="ob-del" aria-label="Slett innvending" title="Slett innvending" data-feature="objection-delete">×</button>' : '<span class="ob-del"></span>';
    return '<div class="' + cls + '" data-obj-ids="' + esc(ids.join(' ')) + '">' +
      '<span class="ob-text">' + text + '</span>' + (g.manual ? '<span class="ob-tag">Egen</span>' : '') + ctrl + del + '</div>';
  }).join('');
  var empty = groups.length ? '' : '<p class="ob-empty">Ingen innvendinger i brev ' + L.n + '</p>';
  return '<div class="ob-list" data-ob-round="' + k + '">' +
    '<div class="ob-head"><span class="ob-title">Innvendinger fra brev ' + L.n + '</span>' +
      (prog.y ? '<span class="sak-svar-count ob-progress" title="Innvendinger som er vurdert (ikke Åpen). Nye innvendinger (Ny – tas med i brev ' + k + ') telles ikke.">' +
        prog.x + ' / ' + prog.y + ' vurdert</span>' : '') + '</div>' +
    (L.backfilled ? '<p class="ob-note ob-backfilled">Runden er lagret i ettertid – innvendingene kan avvike fra brevet som ble sendt.</p>' : '') +
    empty + rowsHtml +
    '<button type="button" class="ob-add" data-feature="objection-add">+ Innvending</button>' +
    '<form class="ob-form" hidden novalidate>' +
      '<label class="field-label" for="ob-input">Innvending</label>' +
      '<input class="field-input ob-input" id="ob-input" type="text" maxlength="' + OBJECTION_TEXT_MAX + '" autocomplete="off" />' +
      '<div class="ob-form-foot">' +
        '<label class="svar-change"><input type="checkbox" class="ob-isnew"  data-feature="objection-is-new"/> Ny i denne runden</label>' +
        '<span class="ob-count">0 / ' + OBJECTION_TEXT_MAX + '</span><span class="ob-spacer"></span>' +
        '<button type="button" class="btn-secondary ob-cancel" data-feature="objection-cancel">Avbryt</button>' +
        '<button type="submit" class="btn-primary ob-submit" data-feature="objection-submit">Legg til</button>' +
      '</div>' +
    '</form>' +
  '</div>';
}

// Et åpent «+ Innvending»-skjema i blokken: { caseId, text, isNew } eller null
function obOpenFormState(el) {
  var form = el && el.querySelector('.ob-form');
  if (!form || form.hidden) return null;
  return { caseId: el.dataset.obCase || null, text: form.querySelector('.ob-input').value,
    isNew: form.querySelector('.ob-isnew').checked };
}
function obRestoreForm(el, st) {
  var form = el.querySelector('.ob-form'), add = el.querySelector('.ob-add');
  if (!form || !add) return;
  form.hidden = false;
  add.hidden = true;
  form.querySelector('.ob-input').value = st.text;
  form.querySelector('.ob-isnew').checked = st.isNew;
  form.querySelector('.ob-count').textContent = st.text.length + ' / ' + OBJECTION_TEXT_MAX;
}

// opts.closeForm: skjemaet lukkes (etter «Legg til»); ellers overlever et
// åpent skjema at blokken tegnes på nytt i samme sak.
function renderSakResponse(cas, data, opts) {
  var el = document.getElementById('sak-svar');
  if (!el) return;
  var keepForm = !(opts && opts.closeForm) ? obOpenFormState(el) : null;
  if (!isApplication(cas) || cas.status !== 'viderebehandling') { el.innerHTML = ''; delete el.dataset.obCase; return; }
  var round = examinationRound(cas);
  var done = responseChecked(data, round);
  var rows = RESPONSE_CHECKLIST.map(function(item) {
    var on = done.indexOf(item.id) !== -1;
    return '<label class="sak-check-row sak-check-clickable' + (on ? ' sak-check-done' : '') + '">' +
      '<input type="checkbox" class="sak-checkbox" data-svar-id="' + item.id + '"' + (on ? ' checked' : '') + '  data-feature="reply-toggle-item"/>' +
      '<span class="sak-check-label">' + esc(item.label) + '</span>' +
    '</label>';
  }).join('');
  el.innerHTML = '<section class="sak-section" data-sak-section="svar">' +
    '<h2 class="sak-section-title sak-section-title-row">' +
      '<span class="sak-section-title-left">Svar og endringer – runde ' + round + '</span>' +
      '<span class="sak-svar-count">' + done.length + ' / ' + RESPONSE_CHECKLIST.length + '</span>' +
    '</h2>' +
    '<div class="sak-checklist sak-checklist-flat">' + rows + '</div>' +
    sakObjectionsHtml(cas, data) +
  '</section>';
  if (keepForm && keepForm.caseId === cas.id) obRestoreForm(el, keepForm);
  el.dataset.obCase = cas.id;
}
document.getElementById('sak-svar').addEventListener('change', function(e) {
  var box = e.target.closest('[data-svar-id]');
  if (!box || !activeSakId) return;
  dispatch('RESPONSE_CHECK_TOGGLE', { id: activeSakId, item: box.dataset.svarId });
});
function obToggleForm(list, open) {
  var form = list.querySelector('.ob-form'), add = list.querySelector('.ob-add');
  if (!form || !add) return;
  form.hidden = !open;
  add.hidden = open;
  if (open) {
    form.reset();
    form.querySelector('.ob-count').textContent = '0 / ' + OBJECTION_TEXT_MAX;
    form.querySelector('.ob-input').focus();
  } else {
    add.focus();
  }
}
document.getElementById('sak-svar').addEventListener('click', function(e) {
  var list = e.target.closest('.ob-list');
  if (!list || !activeSakId) return;
  if (e.target.closest('[data-ob-backfill]')) { dispatch('ROUND_BACKFILL', { id: activeSakId }); return; }
  if (e.target.closest('.ob-add')) { obToggleForm(list, true); return; }
  if (e.target.closest('.ob-cancel')) { obToggleForm(list, false); return; }
  var row = e.target.closest('.ob-row');
  if (!row) return;
  var ids = (row.dataset.objIds || '').split(' ').filter(isObjectionId);
  var stBtn = e.target.closest('.ob-state button[data-state]');
  if (stBtn && ids.length) {
    dispatch('OBJECTION_STATE_SET', { id: activeSakId, round: parseInt(list.dataset.obRound, 10), objIds: ids, state: stBtn.dataset.state });
    return;
  }
  if (e.target.closest('button.ob-del') && ids.length === 1) dispatch('OBJECTION_DELETE', { id: activeSakId, objId: ids[0] });
});
document.getElementById('sak-svar').addEventListener('submit', function(e) {
  var form = e.target.closest('.ob-form');
  if (!form) return;
  e.preventDefault();
  var input = form.querySelector('.ob-input');
  if (!activeSakId || !cleanObjectionText(input.value)) { input.focus(); return; }
  dispatch('OBJECTION_ADD', { id: activeSakId, text: input.value, isNew: form.querySelector('.ob-isnew').checked });
});
document.getElementById('sak-svar').addEventListener('input', function(e) {
  if (!e.target.classList.contains('ob-input')) return;
  var count = e.target.closest('.ob-form').querySelector('.ob-count');
  if (count) count.textContent = e.target.value.length + ' / ' + OBJECTION_TEXT_MAX;
});
document.getElementById('sak-svar').addEventListener('keydown', function(e) {
  if (e.key === 'Escape' && e.target.closest('.ob-form')) {
    e.stopPropagation();
    obToggleForm(e.target.closest('.ob-list'), false);
  }
});

function renderSakChecklist(data) {
  if (!data) {
    ['saken', 'gransking', 'vurdering', 'rest'].forEach(function(slot) {
      var el = document.getElementById('sak-checklist-' + slot);
      if (el) el.innerHTML = '';
    });
    return;
  }
  var g = groupChecklistByPhase(getChecklistTemplate());
  ['saken', 'gransking', 'vurdering'].forEach(function(phase) {
    var el = document.getElementById('sak-checklist-' + phase);
    if (el) el.innerHTML = _checklistSlotHtml(data, g[phase], null);
  });
  var rest = document.getElementById('sak-checklist-rest');
  if (rest) rest.innerHTML = _checklistSlotHtml(data, g.rest, 'Sjekkliste');
}

// ── Medlesing ───────────────────────────────────────
function renderMedlesing() {
  if (activeMedlesingId) { renderMedlesingDetail(activeMedlesingId); return; }
  renderMedlesingList();
}

function _medlesingTypeLabel(type) {
  return type === 'medium_stor' ? 'Medium/stor' : 'Normal';
}

function renderMedlesingList() {
  document.getElementById('medl-list-view').style.display = 'block';
  document.getElementById('medl-detail-view').style.display = 'none';

  // Pågående først, etter frist; så fullførte, nyeste først
  var sorted = sortMedlesingList(medlesing);
  var outCount = renderMedlOutList();
  document.getElementById('medl-count').textContent = sorted.length + ' medlesing' + (sorted.length !== 1 ? 'er' : '') +
    (outCount ? ' · ' + outCount + ' ute hos medleser' : '');
  document.getElementById('medl-empty').style.display = sorted.length ? 'none' : 'block';

  document.getElementById('medl-tbody').innerHTML = sorted.map(function(rec) {
    var prog = medlesingProgress(medlesingTemplateFor(rec.type), rec.checklist);
    var pct = prog.total ? Math.round(prog.checked / prog.total * 100) : 0;
    return '<tr class="medl-row" data-id="' + esc(rec.id) + '">' +
      // Lesingens eget notat (redigeres i detaljvisningen) står under saksnummeret;
      // caseNoteHtml tar {notes}.
      '<td class="case-no">' + esc(rec.caseNumber) +
        '<div class="medl-note-cell">' + caseNoteHtml({ notes: rec.notat }) + '</div></td>' +
      '<td>' + esc(rec.saksbehandler) + '</td>' +
      '<td><span class="medl-type-pill medl-type-' + esc(rec.type) + '">' + _medlesingTypeLabel(rec.type) + '</span></td>' +
      '<td class="medl-date-cell">' + esc(toDisplay(rec.date)) + '</td>' +
      '<td class="medl-date-cell medl-due-cell">' + medlesingDueCellHtml(rec) + '</td>' +
      '<td>' +
        '<div class="medl-progress-cell">' +
          '<div class="medl-progress-track"><div class="medl-progress-fill" style="width:' + pct + '%"></div></div>' +
          '<span class="medl-progress-txt">' + prog.checked + '/' + prog.total + '</span>' +
        '</div>' +
      '</td>' +
      '<td><span class="medl-status-pill' + (rec.completed ? ' medl-status-done' : '') + '">' + (rec.completed ? 'Fullført' : 'Pågår') + '</span></td>' +
    '</tr>';
  }).join('');
}

// Fristen i lista; med merke når den er nær (som kortet på Hjem).
function medlesingDueCellHtml(rec) {
  if (!rec.due) return '—';
  var html = esc(toDisplay(rec.due));
  if (rec.completed) return html;
  var d = daysUntil(rec.due), wd = workDaysUntil(rec.due);
  if (d >= 0 && wd > MEDL_DUE_WARN_WORKDAYS) return html;
  var b = medlesingDueBadge(d, wd);
  return html + '<span class="days-badge ' + b.cls + '">' + esc(b.text) + '</span>';
}

// Saksbehandler-valget i detaljvisningen: kollegalista (aktive først) med
// den som står på lesingen, selv om vedkommende er fjernet fra lista.
function medlDetailSaksbOptionsHtml(current) {
  return medlReaderChoices(medleserList, current).map(function(m) {
    return '<option value="' + esc(m.name) + '">' + esc(m.name) + (m.active ? '' : ' (ikke på lista)') + '</option>';
  }).join('') + '<option value="' + esc(MEDL_NEW_OPTION) + '">+ Ny saksbehandler…</option>';
}

function renderMedlesingDetail(id) {
  var rec = medlesing.find(function(m) { return m.id === id; });
  if (!rec) { navigateTo('medlesing'); return; }

  document.getElementById('medl-list-view').style.display = 'none';
  document.getElementById('medl-detail-view').style.display = 'block';

  document.getElementById('medl-d-casenumber').value = rec.caseNumber;
  var saksb = document.getElementById('medl-d-saksbehandler');
  saksb.innerHTML = medlDetailSaksbOptionsHtml(rec.saksbehandler);
  saksb.value = rec.saksbehandler;
  var saksbNew = document.getElementById('medl-d-saksbehandler-name');
  saksbNew.value = ''; saksbNew.style.display = 'none';
  document.getElementById('medl-d-date').value = toDisplay(rec.date);
  document.getElementById('medl-d-due').value  = rec.due ? toDisplay(rec.due) : '';
  document.getElementById('medl-d-type').value = rec.type;
  // Notatet lagres mens du skriver: overskriv ikke feltet du står i
  var notatEl = document.getElementById('medl-d-notat');
  if (document.activeElement !== notatEl) notatEl.value = rec.notat || '';

  var template = medlesingTemplateFor(rec.type);
  var prog = medlesingProgress(template, rec.checklist);
  document.getElementById('medl-d-progress-num').textContent = prog.checked + '/' + prog.total;

  var statusEl = document.getElementById('medl-d-status');
  statusEl.textContent = rec.completed ? 'Fullført' : 'Pågår';
  statusEl.className = 'medl-status-pill' + (rec.completed ? ' medl-status-done' : '');

  var btnComplete = document.getElementById('btn-medl-complete');
  btnComplete.textContent = rec.completed ? 'Gjenåpne' : 'Merk som fullført';
  btnComplete.classList.toggle('s-btn-accent', !rec.completed);

  var missing = prog.total - prog.checked;
  var hintEl = document.getElementById('medl-incomplete-hint');
  if (missing === 0) {
    hintEl.style.display = 'none';
  } else {
    hintEl.style.display = 'block';
    hintEl.textContent = rec.completed
      ? 'Fullført med ' + missing + ' punkt' + (missing !== 1 ? 'er' : '') + ' som ikke er krysset av — merket «Mangler» under.'
      : 'Ikke alle punkter er krysset av. Noter eventuelle mangler over — medlesingen kan likevel merkes fullført.';
  }

  document.getElementById('medl-phases').innerHTML = template.map(function(phase) {
    var lastGroup = null;
    var items = phase.items.map(function(item) {
      var checked = rec.checklist[item.id] === true;
      var missingItem = rec.completed && !checked;
      var groupHtml = '';
      if (item.group && item.group !== lastGroup) {
        groupHtml = '<div class="medl-check-group">' + esc(item.group) + '</div>';
      }
      lastGroup = item.group || null;
      return groupHtml +
        '<label class="medl-check-row' + (item.group ? ' medl-check-sub' : '') + (checked ? ' medl-check-done' : '') + (missingItem ? ' medl-check-missing' : '') + '">' +
          '<input type="checkbox" class="medl-checkbox" data-item-id="' + item.id + '"' + (checked ? ' checked' : '') + '  data-feature="medlesing-toggle-item"/>' +
          '<span class="medl-check-label">' + esc(item.label) + '</span>' +
          (missingItem ? '<span class="medl-check-missing-tag">Mangler</span>' : '') +
        '</label>';
    }).join('');
    return '<div class="medl-phase">' +
      '<div class="medl-phase-title">' + esc(phase.phase) + '</div>' +
      items +
    '</div>';
  }).join('');
}

function _cpcHierarchy(code) {
  // Bygg hierarki fra nærmeste nivå-0-forelder opp til (og med) gjeldende kode
  if (!_cpcDb) return [];
  var entry = _cpcDb[code];
  if (!entry) return [];
  var level = entry.l;
  if (level === 0) return [{ code: code, entry: entry, indent: 0 }];

  // Finn alle overordnede koder ved å lete bakover i _cpcKeys
  // Strategi: gå gjennom sorterte keys, finn forgjengere med lavere nivå
  var keys = _cpcKeys;
  var codeIdx = keys.indexOf(code);
  if (codeIdx < 0) return [{ code: code, entry: entry, indent: level }];

  var chain = [{ code: code, entry: entry, level: level }];
  var neededLevel = level - 1;
  for (var i = codeIdx - 1; i >= 0 && neededLevel >= 0; i--) {
    var k = keys[i];
    var e = _cpcDb[k];
    if (!e) continue;
    if (e.l === neededLevel) {
      chain.unshift({ code: k, entry: e, level: e.l });
      if (e.l === 0) break;
      neededLevel--;
    }
  }
  // Legg til innrykk basert på posisjon i chain
  return chain.map(function(item, idx) {
    return { code: item.code, entry: item.entry, indent: idx };
  });
}


// ── OP-panelet ─────────────────────────────────────
// Panelet tegnes på nytt etter hver endring. Feltet som har fokus, får det
// tilbake, så Tab fra ett felt til det neste virker som i et vanlig skjema.
function _opFocusSelector(elm) {
  if (!elm || !elm.closest) return null;
  // Kalenderknappen ved et datofelt: knappen i samme dp-wrap som feltet
  if (elm.classList && elm.classList.contains('dp-trigger')) {
    var inp = elm.parentNode && elm.parentNode.querySelector('input[id]');
    return inp ? '#' + inp.id + ' ~ .dp-trigger' : null;
  }
  if (elm.id) return '#' + elm.id;
  var row = elm.closest('[data-op-opp]');
  if (row && elm.dataset.opOppKey) return '[data-op-opp="' + row.dataset.opOpp + '"] [data-op-opp-key="' + elm.dataset.opOppKey + '"]';
  if (elm.dataset.opOppNew) return '[data-op-opp-new]';
  return null;
}

function renderSakOp(cas) {
  var el = document.getElementById('sak-op');
  if (!el) return;
  if (!isOpCase(cas)) { el.hidden = true; el.innerHTML = ''; return; }
  var active = document.activeElement;
  var focusSel = active && el.contains(active) ? _opFocusSelector(active) : null;
  el.hidden = false;
  el.innerHTML = opPanelHtml(cas);
  el.querySelectorAll('[data-op-dp]').forEach(function(inp) { _dp.init(inp); });
  if (focusSel) {
    var again = el.querySelector(focusSel);
    if (again) again.focus();
  }
}
