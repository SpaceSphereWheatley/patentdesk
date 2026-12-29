// ── Saksdetaljer: event handlers ───────────────────
// Tilbake går til siden du kom fra. Ble saken åpnet direkte (adresse, bokmerke,
// ny fane) finnes ingen side i appen å gå tilbake til, og history.back() ville
// enten ikke gjort noe eller forlatt appen — da åpnes Hjem.
function leaveSak() {
  if (navDepth() > 0) history.back();
  else navigateTo('hjem');
}
document.getElementById('btn-sak-back').addEventListener('click', leaveSak);
document.getElementById('btn-sak-back-bar').addEventListener('click', leaveSak);

// ── Saksdetaljer: cases-felt (lagrer til cases[]) ──
function updateCaseField(id, patch) {
  dispatch('CASE_FIELD_UPDATE', { id: id, patch: patch });
  // Oppdater topptekst
  var updated = cases.find(function(c) { return c.id === id; });
  if (updated) {
    document.getElementById('sak-page-title').textContent = updated.caseNumber;
    document.getElementById('sak-sticky-cn').textContent = updated.caseNumber;
    renderSakMeta(updated);
    document.title = updated.caseNumber + (updated.title ? ' — ' + updated.title : '') + ' — PatentDesk';
  }
}


// «Synlig i oversikten»: maks NOTE_VIS_MAX tegn på én linje (maxlength i
// feltet). Enter lager ingen ny linje, og innlimte linjeskift blir mellomrom.
// Et eldre notat over grensen rettes ikke stille: det beholdes til eieren
// korter det ned eller flytter det til Intern.
// Brukes både på sakssiden og i «Ny sak»/«Rediger sak».
function bindOneLineNote(el) {
  el.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && !e.isComposing) e.preventDefault();
  });
  el.addEventListener('focus', function() { el._prevNote = el.value; });
  // Linjeskiftene slås sammen før teksten kuttes, så så mye som mulig får plass
  el.addEventListener('paste', function(e) {
    var raw = e.clipboardData && e.clipboardData.getData('text');
    if (raw == null) return;
    e.preventDefault();
    var start = el.selectionStart, end = el.selectionEnd;
    var room = NOTE_VIS_MAX - (el.value.length - (end - start));
    if (room <= 0) return;
    el.setRangeText(oneLineNote(raw).slice(0, room), start, end, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // Siste skanse (slipp, autofyll): linjeskift blir mellomrom
  el.addEventListener('input', function() {
    if (!visibleNoteOverLimit(el._prevNote) && /[\r\n]/.test(el.value)) {
      var pos = el.selectionStart;
      var fixed = oneLineNote(el.value).slice(0, NOTE_VIS_MAX);
      el.value = fixed;
      el.setSelectionRange(Math.min(pos, fixed.length), Math.min(pos, fixed.length));
    }
    el._prevNote = el.value;
  });
}
bindOneLineNote(document.getElementById('sak-case-notes'));
document.getElementById('sak-case-notes').addEventListener('input', function() {
  var id = activeSakId; if (!id) return;
  updateCaseField(id, { notes: sanitizeText(this.value) });
  syncVisNoteState();
});
document.getElementById('btn-note-to-int').addEventListener('click', function() {
  var id = activeSakId; if (!id) return;
  dispatch('NOTE_MOVE_TO_INTERNAL', { id: id });
  var cas = cases.find(function(c) { return c.id === id; });
  var data = loadSakData(id) || {};
  document.getElementById('sak-case-notes').value = cas ? cas.notes || '' : '';
  document.getElementById('sak-notes').value = data.sakNotes || '';
  syncVisNoteState();
});

function getTagPillTags() {
  var pills = document.querySelectorAll('#sak-tags-pills .tag-pill-item');
  return Array.from(pills).map(function(p) { return p.dataset.tag; }).filter(Boolean);
}

function addTagPill(tag) {
  var list = document.getElementById('sak-tags-pills');
  if (!list) return;
  var existing = getTagPillTags().map(function(t) { return t.toLowerCase(); });
  if (!tag || existing.indexOf(tag.toLowerCase()) !== -1) return;
  var pill = document.createElement('span');
  pill.className = 'tag-pill-item';
  pill.dataset.tag = tag;
  pill.innerHTML = esc(tag) + '<button class="tag-pill-del" title="Fjern" tabindex="-1" data-feature="tag-remove">✕</button>';
  pill.querySelector('.tag-pill-del').addEventListener('click', function(e) {
    e.stopPropagation();
    pill.remove();
    saveTagPills();
  });
  list.appendChild(pill);
}

function saveTagPills() {
  var id = activeSakId; if (!id) return;
  var tags = getTagPillTags().join(', ');
  updateCaseField(id, { tags: tags || '' });
}

function renderTagPills(val) {
  var list = document.getElementById('sak-tags-pills');
  if (!list) return;
  list.innerHTML = '';
  (val || '').split(',').map(function(t) { return t.trim(); }).filter(Boolean).forEach(addTagPill);
}

document.getElementById('sak-tags').addEventListener('keydown', function(e) {
  if (e.key === 'Enter' && document.querySelector('#sak-tags-wrap .tag-suggestion-item.active')) return; // forslag valgt: autofullfør under tar det
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    var val = this.value.trim().replace(/,+$/, '');
    if (val) { addTagPill(val); saveTagPills(); this.value = ''; }
  } else if (e.key === 'Backspace' && !this.value) {
    var pills = document.querySelectorAll('#sak-tags-pills .tag-pill-item');
    if (pills.length) { pills[pills.length - 1].remove(); saveTagPills(); }
  }
});

document.getElementById('sak-tags').addEventListener('blur', function() {
  var val = this.value.trim().replace(/,+$/, '');
  if (val) { addTagPill(val); saveTagPills(); this.value = ''; }
});

document.getElementById('sak-tags-editor').addEventListener('click', function() {
  document.getElementById('sak-tags').focus();
});

// ── Stikkord: autofullfør med pill-støtte ──────────
(function() {
  var inp = document.getElementById('sak-tags');
  if (!inp) return;
  var wrap = document.getElementById('sak-tags-wrap');
  var suggBox = document.createElement('div');
  suggBox.className = 'tag-suggestions';
  suggBox.style.display = 'none';
  wrap.appendChild(suggBox);
  var activeIdx = -1;

  function hideSugg() { suggBox.style.display = 'none'; suggBox.innerHTML = ''; activeIdx = -1; }
  function showSugg() {
    var term = inp.value.trim().toLowerCase();
    if (!term) { hideSugg(); return; }
    var existing = getTagPillTags().map(function(t) { return t.toLowerCase(); });
    var matches = getAllTags().filter(function(t) {
      return t.indexOf(term) !== -1 && existing.indexOf(t.toLowerCase()) === -1;
    }).slice(0, 8);
    if (!matches.length) { hideSugg(); return; }
    suggBox.innerHTML = matches.map(function(t) {
      return '<div class="tag-suggestion-item">' + highlightMatch(t, term) + '</div>';
    }).join('');
    suggBox.style.display = 'block'; activeIdx = -1;
  }
  function selectSugg(val) {
    addTagPill(val); saveTagPills(); inp.value = ''; hideSugg(); inp.focus();
  }

  inp.addEventListener('input', showSugg);
  inp.addEventListener('keydown', function(e) {
    var items = suggBox.querySelectorAll('.tag-suggestion-item');
    if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); e.stopPropagation(); selectSugg(items[activeIdx].textContent); return; }
    else if (e.key === 'Escape') { hideSugg(); return; }
    items.forEach(function(el, i) { el.classList.toggle('active', i === activeIdx); });
  });
  suggBox.addEventListener('mousedown', function(e) {
    var item = e.target.closest('.tag-suggestion-item');
    if (item) { e.preventDefault(); selectSugg(item.textContent); }
  });
  document.addEventListener('click', function(e) { if (!wrap.contains(e.target)) hideSugg(); });
})();

// Statusmenyen. Knappen finnes i sakshodet og i fanelinjen, men det er én meny:
// den flyttes til knappen du trykket (som nedtrekket for saksmappen).
function setSakStatusMenu(open) {
  var menu = document.getElementById('sak-status-menu');
  if (!menu) return;
  menu.hidden = !open;
  document.querySelectorAll('#view-sak .sak-status-chip').forEach(function(chip) {
    chip.setAttribute('aria-expanded', open && chip.parentNode.contains(menu) ? 'true' : 'false');
  });
}
document.addEventListener('click', function(e) {
  if (!e.target.closest('#view-sak .sak-status-wrap')) setSakStatusMenu(false);
});
document.getElementById('view-sak').addEventListener('click', function(e) {
  var chip = e.target.closest('.sak-status-chip');
  if (!chip) return;
  var menu = document.getElementById('sak-status-menu');
  var open = menu.hidden || !chip.parentNode.contains(menu);
  if (!chip.parentNode.contains(menu)) chip.parentNode.appendChild(menu);
  setSakStatusMenu(open);
  if (open) {
    var cur = menu.querySelector('.sak-status-btn[class*="active-"]') || menu.querySelector('.sak-status-btn');
    if (cur) cur.focus();
  }
});
document.getElementById('view-sak').addEventListener('keydown', function(e) {
  var wrap = e.target.closest('.sak-status-wrap');
  if (!wrap) return;
  if (e.key === 'Escape') { setSakStatusMenu(false); wrap.querySelector('.sak-status-chip').focus(); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    var items = Array.prototype.slice.call(document.querySelectorAll('#sak-status-btns .sak-status-btn'));
    var i = items.indexOf(document.activeElement);
    if (i === -1) return;
    e.preventDefault();
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  }
});

document.getElementById('sak-status-btns').addEventListener('click', function(e) {
  var btn = e.target.closest('.sak-status-btn'); if (!btn) return;
  setSakStatusMenu(false);
  var id  = activeSakId; if (!id) return;
  var theCase = cases.find(function(c) { return c.id === id; });
  if (!theCase) return;
  // Et nytt trykk på «Avsluttet» på en avsluttet sak endrer utfallet.
  if (theCase.status === 'avsluttet' && btn.dataset.status === 'avsluttet' && isApplication(theCase)) {
    editOutcome(id);
    return;
  }
  if (theCase.status === btn.dataset.status) return;
  // Samme flyt som fra sakslista — inkludert fristdialogen. Å trykke på en
  // statusknapp er i seg selv en bekreftelse, så bekreftelsesmodalen hoppes
  // over; stikkord og frist spørres det fortsatt om.
  runStatusTransition(id, btn.dataset.status, { skipConfirm: true });
});

document.getElementById('sak-num-claims').addEventListener('change', function() {
  var id = activeSakId; if (!id) return;
  var cas = cases.find(function(c) { return c.id === id; });
  if (!isApplication(cas)) return;
  var count = Math.max(0, parseInt(this.value, 10) || 0);
  var data = loadSakData(id) || defaultSakData(0);
  var sum = claimsRemovalSummary(data.claims || [], count);
  // Krav uten innhold fjernes uten å spørre; ellers bekreftes det først.
  if (!sum.hasData) { dispatch('SAK_CLAIM_COUNT_CHANGE', { id: id, count: count }); return; }
  openClaimsReduceConfirm(id, data.numClaims || 0, count, sum);
});

// ── Færre krav: bekreftelse ───────────────────────
// Hva som går tapt når kravene over newCount fjernes. assessed = krav med
// nyhet, oppfinnelseshøyde eller formelle feil satt; docClaims/docIds = krav
// med motholdsvalg og hvilke mothold. hasData er false når ingenting går tapt.
// Ren funksjon — se test/newFeatures.test.js.
function claimsRemovalSummary(claims, newCount) {
  var list = claims || [];
  var removed = list.filter(function(c) { return c && c.num > newCount; });
  var to = list.reduce(function(m, c) { return Math.max(m, c ? c.num : 0); }, 0);
  var nums = function(f) { return removed.filter(f).map(function(c) { return c.num; }); };
  var docIds = [];
  removed.forEach(function(c) {
    [c.noveltyDoc].concat(c.inventiveDocs || []).forEach(function(d) {
      if (d && docIds.indexOf(d) === -1) docIds.push(d);
    });
  });
  docIds.sort(function(a, b) { return parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10); });
  var out = {
    from: newCount + 1, to: to,
    assessed:  nums(function(c) { return c.novelty !== null || c.inventive !== null || c.formal !== null; }),
    notes:     nums(function(c) { return !!String(c.notes || '').trim(); }),
    labels:    nums(function(c) { return !!String(c.label || '').trim(); }),
    docClaims: nums(function(c) { return !!c.noveltyDoc || (c.inventiveDocs || []).length > 0; }),
    docIds:    docIds
  };
  out.hasData = !!(out.assessed.length || out.notes.length || out.labels.length || out.docClaims.length);
  return out;
}

// Linjene i bekreftelsen, én per slags innhold. Ren funksjon — se
// test/newFeatures.test.js.
function claimsRemovalLines(sum) {
  var lines = [];
  if (sum.assessed.length)  lines.push('Vurdering på krav ' + formatClaimRanges(sum.assessed));
  if (sum.docClaims.length) lines.push('Motholdsvalg (' + sum.docIds.join(', ') + ') på krav ' + formatClaimRanges(sum.docClaims));
  if (sum.notes.length)     lines.push('Notater på krav ' + formatClaimRanges(sum.notes));
  if (sum.labels.length)    lines.push('Etikett' + (sum.labels.length > 1 ? 'er' : '') + ' på krav ' + formatClaimRanges(sum.labels));
  return lines;
}

var _claimsReduce = null; // { id, from, to, count } mens bekreftelsen er åpen

function _claimsRangeText(from, to) { return from === to ? String(from) : from + '–' + to; }

function openClaimsReduceConfirm(id, oldCount, newCount, sum) {
  _claimsReduce = { id: id, oldCount: oldCount, count: newCount, range: _claimsRangeText(sum.from, sum.to) };
  document.getElementById('claims-reduce-title').textContent = 'Fjerne krav ' + _claimsReduce.range + '?';
  document.getElementById('claims-reduce-intro').textContent =
    'Du endrer antall krav fra ' + oldCount + ' til ' + newCount + '. Dette forsvinner fra kravene som fjernes:';
  document.getElementById('claims-reduce-list').innerHTML = claimsRemovalLines(sum).map(function(l) {
    return '<li>' + esc(l) + '</li>';
  }).join('');
  document.getElementById('btn-claims-reduce-keep').textContent = 'Behold ' + oldCount + ' krav';
  document.getElementById('btn-claims-reduce-confirm').textContent = 'Fjern krav ' + _claimsReduce.range;
  openBackdrop('claims-reduce-backdrop');
}

function closeClaimsReduce(confirmed) {
  var p = _claimsReduce;
  _claimsReduce = null;
  closeBackdrop('claims-reduce-backdrop');
  if (!p) return;
  if (!confirmed) {
    var inp = document.getElementById('sak-num-claims');
    if (inp && activeSakId === p.id) inp.value = p.oldCount || '';
    return;
  }
  dispatch('SAK_CLAIM_COUNT_CHANGE', { id: p.id, count: p.count, undoable: true, toast: 'Krav ' + p.range + ' fjernet' });
}

document.getElementById('btn-claims-reduce-keep').addEventListener('click', function() { closeClaimsReduce(false); });
document.getElementById('btn-claims-reduce-confirm').addEventListener('click', function() { closeClaimsReduce(true); });
document.getElementById('claims-reduce-backdrop').addEventListener('click', function(e) { if (e.target === this) closeClaimsReduce(false); });

document.getElementById('view-sak').addEventListener('change', function(e) {
  var cb = e.target.closest('.sak-checkbox'); if (!cb) return;
  var id = activeSakId; if (!id) return;
  var label = cb.closest('.sak-check-row');
  if (label) label.classList.toggle('sak-check-done', cb.checked);
  dispatch('CHECKLIST_TOGGLE', { id: id, itemId: cb.dataset.itemId, checked: cb.checked });
  // OP-oppgaver: «Nå» og tellerne følger kryssene; fokus blir på samme punkt
  if (cb.closest('#sak-op-checklist')) {
    var itemId = cb.dataset.itemId;
    var cas = cases.find(function(c) { return c.id === id; });
    if (cas) renderSakOpChecklist(cas, loadSakData(id));
    var again = Array.prototype.filter.call(document.querySelectorAll('#sak-op-checklist .sak-checkbox'),
      function(x) { return x.dataset.itemId === itemId; })[0];
    if (again) again.focus();
    return;
  }
  var fold = cb.closest('.sak-fold');
  if (fold) {
    var boxes = fold.querySelectorAll('.sak-checkbox[data-item-id]');
    var done = fold.querySelectorAll('.sak-checkbox[data-item-id]:checked').length;
    fold.querySelector('.sak-fold-count').textContent = done + ' / ' + boxes.length;
    fold.querySelector('.sak-fold-bar span').style.width = (boxes.length ? Math.round(done / boxes.length * 100) : 0) + '%';
  }
});

// CPC-klasser: legg til (via Enter i inputfeltet).
// Teksten blir databasens kode når én kode passer (cpcResolveInput). En kode som
// passer to, lagres ikke; en ukjent kode lagres først ved Enter nummer to.
var _cpcUnknownPending = '';
function _cpcSetInputMsg(text) {
  var el = document.getElementById('cpc-input-msg');
  if (el) el.textContent = text;
}
// Feltet deles av alle saker. Åpnes en annen sak, tømmes tekst, forslag, melding
// og ventende Enter, så en ukjent kode fra sak A ikke lagres i sak B med ett trykk.
// Samme sak tegnet på nytt beholder det som er skrevet. Kalles fra renderSak.
var _cpcInputCaseId = null;
function cpcInputResetFor(id) {
  if (id === _cpcInputCaseId) return;
  _cpcInputCaseId = id;
  _cpcUnknownPending = '';
  _cpcSetInputMsg('');
  var inp = document.getElementById('sak-class-assumed-input');
  if (inp) inp.value = '';
  var box = document.getElementById('cpc-suggestions');
  if (box) { box.style.display = 'none'; box.innerHTML = ''; }
}
document.getElementById('sak-class-assumed-input').addEventListener('input', function() {
  _cpcUnknownPending = '';
  _cpcSetInputMsg('');
});
document.getElementById('sak-class-assumed-input').addEventListener('keydown', function(e) {
  if (e.key === 'Enter') {
    var box = document.getElementById('cpc-suggestions');
    if (box.style.display !== 'none' && box.querySelector('.cpc-suggestion.active')) return;
    var codeInp = document.getElementById('sak-class-assumed-input');
    var id = activeSakId; if (!id) return;
    var res = cpcResolveInput(codeInp.value, _cpcDb, _cpcIndex);
    if (res.status === 'empty') return;
    if (res.status === 'ambiguous' || (res.status === 'unknown' && _cpcUnknownPending !== res.code)) {
      _cpcUnknownPending = res.status === 'unknown' ? res.code : '';
      _cpcSetInputMsg(cpcInputMessage(res));
      return;
    }
    _cpcUnknownPending = '';
    _cpcSetInputMsg('');
    codeInp.value = '';
    dispatch('CPC_ADD', { id: id, code: res.code });
  }
});
// CPC-klasser: hierarki-tooltip.
// Med mus kommer den etter en liten forsinkelse, så den ikke blinker mens man
// beveger seg over lista. Med tastatur kommer den med én gang — der er
// fokuseringen allerede en bevisst handling. Raden har fokuserbare barn
// (avkryssingsboksen og fjern-knappen), så tabbing inn i raden holder; ingen
// nye tabbstopp er lagt til.
var _tooltipTimer = null;
var _cpcOpenTip   = null;

function showCpcTooltip(row, delay) {
  var tip = row && row.querySelector('.sak-class-tooltip');
  clearTimeout(_tooltipTimer);
  if (!tip) return;
  if (delay) {
    _tooltipTimer = setTimeout(function() { tip.style.display = 'block'; _cpcOpenTip = tip; }, delay);
  } else {
    tip.style.display = 'block';
    _cpcOpenTip = tip;
  }
}

function hideCpcTooltip(row) {
  clearTimeout(_tooltipTimer);
  var tip = row ? row.querySelector('.sak-class-tooltip') : _cpcOpenTip;
  if (tip) tip.style.display = 'none';
  if (tip === _cpcOpenTip) _cpcOpenTip = null;
}

(function() {
  var list = document.getElementById('sak-classes-list');
  // Notatfeltet viser ikke hierarkiet: tooltipen ville dekket raden over mens du skriver.
  function inNote(e) { return !!(e.target.closest && e.target.closest('.sak-class-note-input')); }
  list.addEventListener('mouseover', function(e) {
    var row = e.target.closest('.sak-class-row');
    if (row && inNote(e)) { hideCpcTooltip(row); return; }
    if (row) showCpcTooltip(row, 600);
  });
  list.addEventListener('mouseout', function(e) {
    var row = e.target.closest('.sak-class-row');
    if (row) hideCpcTooltip(row);
  });
  list.addEventListener('focusin', function(e) {
    var row = e.target.closest('.sak-class-row');
    if (row && inNote(e)) { hideCpcTooltip(row); return; }
    if (row) showCpcTooltip(row, 0);
  });
  list.addEventListener('focusout', function(e) {
    var row = e.target.closest('.sak-class-row');
    // Flyttes fokus innad i raden, skal tooltipen bli stående.
    if (row && !row.contains(e.relatedTarget)) hideCpcTooltip(row);
  });
})();

// Samme hierarki-tooltip på CPC-klassene til motholdene
(function() {
  var list = document.getElementById('sak-docs-mothold');
  var item = function(e) { return e.target.closest && e.target.closest('.mh-cpc-item'); };
  list.addEventListener('mouseover', function(e) { var it = item(e); if (it) showCpcTooltip(it, 600); });
  list.addEventListener('mouseout',  function(e) { var it = item(e); if (it) hideCpcTooltip(it); });
  list.addEventListener('focusin',   function(e) { var it = item(e); if (it) showCpcTooltip(it, 0); });
  list.addEventListener('focusout',  function(e) { var it = item(e); if (it) hideCpcTooltip(it); });
})();

document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape' && _cpcOpenTip) hideCpcTooltip(null);
});

// Tomtilstandene fører rett til handlingen de beskriver
document.getElementById('sak-classes-list').addEventListener('click', function(e) {
  if (!e.target.closest('#btn-cpc-empty-add')) return;
  var inp = document.getElementById('sak-class-assumed-input');
  if (inp) inp.focus();
});
document.getElementById('sak-docs-mothold').addEventListener('click', function(e) {
  if (!e.target.closest('#btn-mh-empty-add')) return;
  if (activeSakId) dispatch('DOC_ADD', { id: activeSakId });
});

// CPC-klasser: bytt I/A på en valgt klasse
document.getElementById('sak-classes-list').addEventListener('click', function(e) {
  var btn = e.target.closest('.sak-class-role'); if (!btn || !activeSakId) return;
  var idx = parseInt(btn.dataset.idx, 10);
  dispatch('CPC_ROLE_SET', { id: activeSakId, idx: idx, role: btn.textContent === 'I' ? 'A' : 'I' });
  var again = this.querySelector('.sak-class-role[data-idx="' + idx + '"]');
  if (again) again.focus();
});

// CPC-klasser: notatfeltet i hver rad. Enter eller å gå ut lagrer, Esc setter
// tilbake det lagrede. Lista tegnes ikke på nytt når notatet lagres, så et klikk
// et annet sted i lista treffer det du klikket på.
function cpcNoteCommit(inp) {
  if (!inp || inp.readOnly || !activeSakId) return;
  var note = cpcCleanNote(inp.value);
  if (note === cpcCleanNote(inp.defaultValue)) return;
  dispatch('CPC_NOTE_SET', { id: activeSakId, idx: parseInt(inp.dataset.idx, 10), note: note, render: false });
  var saved = (((loadSakData(activeSakId) || {}).classes || [])[parseInt(inp.dataset.idx, 10)] || {}).note;
  saved = typeof saved === 'string' ? saved : '';
  inp.defaultValue = saved;
  if (document.activeElement !== inp) inp.value = saved;
  inp.title = saved;
}
document.getElementById('sak-classes-list').addEventListener('focusout', function(e) {
  if (e.target.classList && e.target.classList.contains('sak-class-note-input')) cpcNoteCommit(e.target);
});
document.getElementById('sak-classes-list').addEventListener('keydown', function(e) {
  var inp = e.target.closest && e.target.closest('.sak-class-note-input'); if (!inp) return;
  if (e.key === 'Enter') { e.preventDefault(); cpcNoteCommit(inp); inp.value = inp.defaultValue; }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); inp.value = inp.defaultValue; }
  else if (e.key === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) {
    // Tab går nedover notatkolonnen (Shift+Tab oppover); fra første/siste felt som vanlig
    var all = Array.prototype.slice.call(this.querySelectorAll('.sak-class-note-input'));
    var next = all[all.indexOf(inp) + (e.shiftKey ? -1 : 1)];
    if (next) { e.preventDefault(); next.focus(); }
  }
});
// Ble fanen kun-lesing etter at lista ble tegnet, låses feltet når det får fokus.
document.getElementById('sak-classes-list').addEventListener('focusin', function(e) {
  if (e.target.classList && e.target.classList.contains('sak-class-note-input') && isReadOnlyTab()) e.target.readOnly = true;
});

// CPC-klasser: slett og toggle inUse (delegert)
document.getElementById('sak-classes-list').addEventListener('click', function(e) {
  var btn = e.target.closest('.btn-sak-class-del'); if (!btn) return;
  var id  = activeSakId; if (!id) return;
  dispatch('CPC_REMOVE', { id: id, idx: parseInt(btn.dataset.idx, 10) });
});
document.getElementById('sak-classes-list').addEventListener('change', function(e) {
  var cb = e.target.closest('.sak-class-inuse-cb'); if (!cb) return;
  var id = activeSakId; if (!id) return;
  dispatch('CPC_INUSE_TOGGLE', { id: id, idx: parseInt(cb.dataset.idx, 10), checked: cb.checked });
});

// CPC-klasser: kopier grovklasser (kind 'rough'), hovedgrupper (kind 'low') eller
// hele koden (kind 'full', bare én rad: klikk på koden).
// scope: 'all', 'selected' («I bruk») eller 'one' (rad idx). Aldri mellomrom i teksten.
function copyCpcClasses(btn, kind, scope, idx) {
  var id = activeSakId; if (!id) return;
  var data = loadSakData(id) || defaultSakData(0);
  var arr = data.classes || [];
  if (!arr.length) { showToast('Ingen klasser å kopiere.'); return; }
  var list = cpcCopyList(arr, scope, idx);
  if (!list.length) { showToast(scope === 'selected' ? 'Ingen valgte klasser.' : 'Ingen klasser å kopiere.'); return; }
  var str = cpcCopyText(list, kind);
  if (!str) { showToast('Ingen gyldige klasser.'); return; }
  var what = scope === 'one' ? (kind === 'full' ? 'Klasse' : kind === 'rough' ? 'Grovklasse' : 'Hovedgruppe')
    : (kind === 'rough' ? 'Grovklasser' : 'Hovedgrupper') + (scope === 'selected' ? ' (valgte)' : ' (alle)');
  navigator.clipboard.writeText(str).then(function() {
    showToast(what + ' kopiert: ' + str);
    pulseConfirm(btn);
  }).catch(function() { showToast('Kunne ikke kopiere til utklippstavle.'); });
}
['btn-copy-rough-all', 'btn-copy-rough-sel', 'btn-copy-main-all', 'btn-copy-main-sel'].forEach(function(bid) {
  var b = document.getElementById(bid);
  b.addEventListener('click', function() { copyCpcClasses(this, this.dataset.kind, this.dataset.scope); });
});
document.getElementById('sak-classes-list').addEventListener('click', function(e) {
  var btn = e.target.closest('.btn-sak-class-copy, .sak-class-tag'); if (!btn) return;
  copyCpcClasses(btn, btn.dataset.kind, 'one', parseInt(btn.dataset.idx, 10));
});

// CPC-klasser: sorter etter hierarki (ett angresteg)
document.getElementById('btn-sort-classes').addEventListener('click', function() {
  if (activeSakId) dispatch('CPC_SORT', { id: activeSakId });
});

// CPC-klasser: flytt med Alt + ↑/↓ fra en rad; fokus følger klassen
document.getElementById('sak-classes-list').addEventListener('keydown', function(e) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  var row = e.target.closest('.sak-class-row-movable'); if (!row || !activeSakId) return;
  e.preventDefault();
  var from = parseInt(row.dataset.idx, 10);
  var to = from + (e.key === 'ArrowUp' ? -1 : 1);
  var n = this.querySelectorAll('.sak-class-row').length;
  if (to < 0 || to >= n) return;
  // Fra notatfeltet: lagre det som er skrevet før raden flyttes, og bli i feltet
  var inNote = e.target.classList.contains('sak-class-note-input');
  if (inNote) cpcNoteCommit(e.target);
  dispatch('CPC_MOVE', { id: activeSakId, from: from, to: to });
  var at = isReadOnlyTab() ? from : to;
  var next = this.querySelector((inNote ? '.sak-class-note-input' : '.sak-class-grip') + '[data-idx="' + at + '"]');
  if (next) next.focus();
});

// CPC-klasser: dra i grepet for å flytte
(function() {
  var list = document.getElementById('sak-classes-list');
  var dragFrom = -1;
  function clearMarks() {
    list.querySelectorAll('.sak-class-drop-before, .sak-class-drop-after').forEach(function(r) {
      r.classList.remove('sak-class-drop-before', 'sak-class-drop-after');
    });
  }
  // Innsettingsplass (0..n) ut fra musens høyde over radene
  function insertPos(e) {
    var rows = list.querySelectorAll('.sak-class-row');
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) return i;
    }
    return rows.length;
  }
  list.addEventListener('dragstart', function(e) {
    var grip = e.target.closest && e.target.closest('.sak-class-grip');
    if (!grip || isReadOnlyTab()) { e.preventDefault(); return; }
    dragFrom = parseInt(grip.dataset.idx, 10);
    var row = grip.closest('.sak-class-row');
    row.classList.add('sak-class-dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(dragFrom)); } catch (err) { /* noen nettlesere krever data; ellers likegyldig */ }
    if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(row, 12, row.offsetHeight / 2);
  });
  list.addEventListener('dragover', function(e) {
    if (dragFrom < 0) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    clearMarks();
    var rows = list.querySelectorAll('.sak-class-row');
    var pos = insertPos(e);
    if (cpcInsertToIndex(dragFrom, pos) === dragFrom) return;
    if (pos < rows.length) rows[pos].classList.add('sak-class-drop-before');
    else if (rows.length) rows[rows.length - 1].classList.add('sak-class-drop-after');
  });
  list.addEventListener('drop', function(e) {
    if (dragFrom < 0) return;
    e.preventDefault();
    var to = cpcInsertToIndex(dragFrom, insertPos(e));
    var from = dragFrom;
    dragFrom = -1;
    clearMarks();
    if (activeSakId && to !== from) dispatch('CPC_MOVE', { id: activeSakId, from: from, to: to });
  });
  list.addEventListener('dragend', function() {
    dragFrom = -1;
    clearMarks();
    list.querySelectorAll('.sak-class-dragging').forEach(function(r) { r.classList.remove('sak-class-dragging'); });
  });
})();

// ── EPO OPS: nøkler og oppslag ─────────────────────
var OPS_BASE = 'https://ops.epo.org/3.2';

function loadOpsCreds() {
  try { return { key: localStorage.getItem(OPS_KEY_KEY) || '', secret: localStorage.getItem(OPS_SECRET_KEY) || '' }; }
  catch(e) { return { key: '', secret: '' }; }
}
function saveOpsCreds(c) {
  lsSetSafe(OPS_KEY_KEY, c.key); lsSetSafe(OPS_SECRET_KEY, c.secret);
  _opsToken = null; // nye nøkler — det gamle tokenet hører til de forrige
}
function hasOpsCreds() { var c = loadOpsCreds(); return !!(c.key && c.secret); }

// Feil fra OPS-kallene bærer en kind som opsErrorMessage() kjenner.
function OpsError(kind) { this.kind = kind; }

// Tokenet varer ca. 20 minutter; det gjenbrukes til ett minutt før det går ut.
var _opsToken = null; // { value, expires }
function opsAccessToken(force) {
  if (!force && _opsToken && Date.now() < _opsToken.expires) return Promise.resolve(_opsToken.value);
  var c = loadOpsCreds();
  if (!c.key || !c.secret) return Promise.reject(new OpsError('nocreds'));
  return fetch(OPS_BASE + '/auth/accesstoken', {
    method: 'POST',
    headers: { 'Authorization': 'Basic ' + btoa(c.key + ':' + c.secret),
               'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials'
  }).then(function(r) {
    if (r.status === 400 || r.status === 401) throw new OpsError('auth');
    if (r.status === 403) throw new OpsError('quota');
    if (!r.ok) throw new OpsError('http');
    return r.json();
  }).then(function(j) {
    var secs = parseInt(j.expires_in, 10) || 1200;
    _opsToken = { value: j.access_token, expires: Date.now() + (secs - 60) * 1000 };
    return _opsToken.value;
  });
}

// Henter { pubDate, effDate, kind } for en referanse. Ved 401 er tokenet
// gått ut på serversiden — da hentes et nytt én gang. Gir epodoc-nummeret uten
// kind-kode 404 (kinesiske bruksmodeller, CN…U), prøves nummeret med kind-kode,
// så docdb-formatet (CN.202789304.U), før feilen meldes.
function opsFetchDates(ref) {
  var pn = opsPubNumber(ref);
  if (!pn) return Promise.reject(new OpsError('badref'));
  var paths = ['epodoc/' + pn.epodoc];
  if (pn.kind) {
    paths.push('epodoc/' + pn.epodoc + pn.kind);
    paths.push('docdb/' + pn.epodoc.slice(0, 2) + '.' + pn.epodoc.slice(2) + '.' + pn.kind);
  }
  function get(path, retry) {
    return opsAccessToken(retry).then(function(token) {
      return fetch(OPS_BASE + '/rest-services/published-data/publication/' + path + '/biblio',
                   { headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/json' } });
    }).then(function(r) {
      if (r.status === 401 && !retry) return get(path, true);
      if (r.status === 404) throw new OpsError('notfound');
      if (r.status === 403) throw new OpsError('quota');
      if (!r.ok) throw new OpsError('http');
      return r.json().catch(function() { throw new OpsError('parse'); }).then(function(j) {
        var dates = parseOpsBiblio(j, pn.kind);
        if (!dates) throw new OpsError('parse');
        return dates;
      });
    });
  }
  function tryPath(i) {
    return get(paths[i], false).catch(function(e) {
      if (e instanceof OpsError && e.kind === 'notfound' && i + 1 < paths.length) return tryPath(i + 1);
      throw e;
    });
  }
  return tryPath(0).catch(function(e) {
    // fetch() kaster TypeError når nettet eller brannmuren stopper kallet
    throw e instanceof OpsError ? e : new OpsError('network');
  });
}

// Publikasjonene som har et søknadsnummer (app = opsAppNumber()), som
// [{ ref, pubDate, title }]. Tom liste når OPS ikke finner noe (søket gir 404).
// Feil som opsFetchDates. Bare Authorization og Accept sendes, som i opsFetchDates:
// en ekstra header (X-OPS-Range) utløste CORS-preflight som OPS ikke godtar, og
// oppslaget endte som «ingen kontakt». Standard Range er de 25 første treffene.
function opsFetchApps(app) {
  function get(retry) {
    return opsAccessToken(retry).then(function(token) {
      return fetch(OPS_BASE + '/rest-services/published-data/search/biblio?q=' +
                   encodeURIComponent('ap=' + app.cc + app.num),
                   { headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/json' } });
    }).then(function(r) {
      if (r.status === 401 && !retry) return get(true);
      if (r.status === 404) return [];
      if (r.status === 403) throw new OpsError('quota');
      if (!r.ok) throw new OpsError('http');
      return r.json().catch(function() { throw new OpsError('parse'); }).then(parseOpsAppHits);
    });
  }
  return get(false).catch(function(e) {
    throw e instanceof OpsError ? e : new OpsError('network');
  });
}

// ── Mothold ────────────────────────────────────────
var MH_PARTY_FIELDS = ['applicants', 'inventors', 'cpc', 'ipc'];

// Lista «også i N saker» lukkes ved klikk utenfor og med Esc.
document.addEventListener('click', function(e) {
  document.querySelectorAll('#sak-docs-mothold details.mh-cited[open]').forEach(function(d) {
    if (!d.contains(e.target)) d.removeAttribute('open');
  });
});
document.getElementById('sak-docs-mothold').addEventListener('keydown', function(e) {
  var v = e.target.closest && e.target.closest('.mh-v[data-copy]');
  if (v && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mhCopyValue(v); return; }
  if (e.key !== 'Escape') return;
  // Esc i et felt under nummeret: samme som «Ferdig»
  var det = e.target.closest && e.target.closest('.mh-details');
  if (det && e.target.matches('input')) {
    e.stopPropagation();
    mhToggleEdit(parseInt(det.dataset.idx, 10), true);
    return;
  }
  var open = e.target.closest && e.target.closest('details.mh-cited[open]');
  if (!open) return;
  e.stopPropagation();
  open.removeAttribute('open');
  var sum = open.querySelector('summary'); if (sum) sum.focus();
});

// Mothold: flytt med Alt + ↑/↓ fra håndtaket; fokus følger motholdet
document.getElementById('sak-docs-mothold').addEventListener('keydown', function(e) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  var grip = e.target.closest && e.target.closest('.mh-grip');
  if (!grip || !activeSakId) return;
  e.preventDefault();
  var from = parseInt(grip.dataset.idx, 10);
  var to = from + (e.key === 'ArrowUp' ? -1 : 1);
  if (to < 0 || to >= this.querySelectorAll('.mh-row').length) return;
  dispatch('DOC_MOVE', { id: activeSakId, from: from, to: to });
  var next = this.querySelector('.mh-grip[data-idx="' + (isReadOnlyTab() ? from : to) + '"]');
  if (next) next.focus();
});

// Mothold: dra i håndtaket for å flytte
(function() {
  var list = document.getElementById('sak-docs-mothold');
  var dragFrom = -1;
  function clearMarks() {
    list.querySelectorAll('.mh-drop-before, .mh-drop-after').forEach(function(r) {
      r.classList.remove('mh-drop-before', 'mh-drop-after');
    });
  }
  function insertPos(e) {
    var rows = list.querySelectorAll('.mh-row');
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) return i;
    }
    return rows.length;
  }
  list.addEventListener('dragstart', function(e) {
    var grip = e.target.closest && e.target.closest('.mh-grip');
    if (!grip) return; // annen dra (tekst i et felt) går som før
    if (isReadOnlyTab()) { e.preventDefault(); return; }
    dragFrom = parseInt(grip.dataset.idx, 10);
    var row = grip.closest('.mh-row');
    row.classList.add('mh-row-dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', row.querySelector('.mh-id').textContent); } catch (err) { /* noen nettlesere krever data */ }
    if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(row, 12, row.offsetHeight / 2);
  });
  list.addEventListener('dragover', function(e) {
    if (dragFrom < 0) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    clearMarks();
    var rows = list.querySelectorAll('.mh-row');
    var pos = insertPos(e);
    if (cpcInsertToIndex(dragFrom, pos) === dragFrom) return;
    if (pos < rows.length) rows[pos].classList.add('mh-drop-before');
    else if (rows.length) rows[rows.length - 1].classList.add('mh-drop-after');
  });
  list.addEventListener('drop', function(e) {
    if (dragFrom < 0) return;
    e.preventDefault();
    var from = dragFrom, to = cpcInsertToIndex(dragFrom, insertPos(e));
    dragFrom = -1;
    clearMarks();
    if (activeSakId && to !== from) dispatch('DOC_MOVE', { id: activeSakId, from: from, to: to, dragged: true });
  });
  list.addEventListener('dragend', function() {
    dragFrom = -1;
    clearMarks();
    list.querySelectorAll('.mh-row-dragging').forEach(function(r) { r.classList.remove('mh-row-dragging'); });
  });
})();

document.getElementById('btn-mothold-add').addEventListener('click', function() {
  var id = activeSakId; if (!id) return;
  dispatch('DOC_ADD', { id: id });
});

document.getElementById('sak-docs-mothold').addEventListener('click', function(e) {
  var id = activeSakId; if (!id) return;
  var del = e.target.closest('[data-mh-del]');
  if (del) { dispatch('DOC_REMOVE', { id: id, idx: parseInt(del.dataset.mhDel, 10) }); return; }
  var restore = e.target.closest('[data-mh-restore]');
  if (restore) { dispatch('DOC_RESTORE', { id: id, idx: parseInt(restore.dataset.mhRestore, 10) }); return; }
  var editBtn = e.target.closest('[data-mh-edit]');
  if (editBtn) { mhToggleEdit(parseInt(editBtn.dataset.mhEdit, 10)); return; }
  var copyV = e.target.closest('.mh-v[data-copy]');
  if (copyV) {
    // Et dra for å markere tekst skal ikke kopiere hele verdien
    var sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length) return;
    mhCopyValue(copyV);
    return;
  }
  var citedOpen = e.target.closest('[data-cited-open]');
  if (citedOpen) { navigateTo('sak/' + citedOpen.dataset.citedOpen); return; }
  var ops = e.target.closest('.mh-ops');
  if (ops) { mhOpsFetch(id, parseInt(ops.dataset.ops, 10), 'fill'); return; }
  var kind = e.target.closest('.mh-kind-btn');
  if (kind) {
    if (kind.getAttribute('aria-pressed') === 'true') return;
    clearTimeout(_sakTypingTimer);
    mhFlushTypingInRow(parseInt(kind.dataset.idx, 10));
    dispatch('DOC_FIELD_CHANGE', { id: id, idx: parseInt(kind.dataset.idx, 10),
      field: 'npl', value: kind.dataset.mhKind === 'npl' });
    return;
  }
  var flag = e.target.closest('.mh-flag');
  if (flag) {
    dispatch('DOC_FIELD_CHANGE', { id: id, idx: parseInt(flag.dataset.idx, 10),
      field: flag.dataset.flag, value: flag.getAttribute('aria-pressed') !== 'true' });
    return;
  }
  var go = e.target.closest('[data-mh-goto]');
  if (go) { mhGotoDetails(parseInt(go.dataset.mhGoto, 10)); return; }
});

// Detaljer | Rapport i overskriften
// Konklusjon: varselet viser teksten som ble kopiert, og sier fra om uferdige krav
function copyClaimConclusion(btn, lang) {
  if (!activeSakId) return;
  var claims = (loadSakData(activeSakId) || defaultSakData(0)).claims;
  var tpl = getConclusionTemplate(lang);
  var text = lang === 'no' ? claimConclusionNo(claims, tpl) : claimConclusionEn(claims, tpl);
  mhCopyValue(btn, text, function() { showCopiedToast(claimConclusionToast(claims, lang), text, btn); });
}
document.getElementById('btn-concl-en').addEventListener('click', function() { copyClaimConclusion(this, 'en'); });
document.getElementById('btn-concl-no').addEventListener('click', function() { copyClaimConclusion(this, 'no'); });

document.querySelectorAll('.sak-seg-btn[data-mh-view]').forEach(function(b) {
  b.addEventListener('click', function() {
    saveMhView(b.dataset.mhView);
    rerenderMhDocs();
  });
});

// Last ned motholdene som xft-fil (AbS og SANT)
document.getElementById('btn-mh-abs-export').addEventListener('click', function() {
  var id = activeSakId; if (!id) return;
  var data = loadSakData(id) || defaultSakData(0);
  ensureSakDocs(data);
  var c = cases.find(function(x) { return x.id === id; });
  var out = buildAbsCrossfile(data.docs, data.claims, c && c.caseNumber);
  if (!out) return;
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out.xml], { type: 'application/xml;charset=utf-8' }));
  a.download = out.fileName; a.click();
  setTimeout(function() { URL.revokeObjectURL(a.href); }, 1000);
});

function rerenderMhDocs() {
  if (!activeSakId) return;
  var data = loadSakData(activeSakId) || defaultSakData(0);
  ensureSakDocs(data);
  renderSakDocs(data);
}

// D-nummeret i Rapport: bytt til Detaljer og vis motholdet.
function mhGotoDetails(idx) {
  saveMhView('full');
  rerenderMhDocs();
  var row = document.querySelector('#sak-docs-mothold .mh-row[data-idx="' + idx + '"]');
  if (!row) return;
  row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  row.classList.add('mh-row-flash');
  setTimeout(function() { row.classList.remove('mh-row-flash'); }, 1200);
  var ref = row.querySelector('.mh-ref-inp, .mh-restore');
  if (ref) ref.focus({ preventScroll: true });
}

// Henter opplysningene for mothold idx fra OPS. mode 'fill' fyller bare tomme
// felt; 'replace' bytter ut alle (etter ja i «Erstatte opplysningene?»).
// Referansen tas fra feltet slik det står nå, og lagres først så oppslaget og
// saken er enige.
function mhOpsFetch(id, idx, mode) {
  var row = document.querySelector('#sak-docs-mothold .mh-row[data-idx="' + idx + '"]');
  var btn = row && row.querySelector('.mh-ops');
  if (!btn) return;
  if (mode === 'fill' && btn.getAttribute('aria-disabled') === 'true') return;
  var key = id + '|' + idx;
  var inp = row.querySelector('.mh-ref-inp');
  var ref = inp ? inp.value.trim() : '';
  var token = opsBusyStart(_mhOpsBusy, key);
  // Ett oppslag om gangen per mothold. Samme nummer en gang til gjør ingenting;
  // ble nummeret endret mens det første pågikk, kjøres et nytt etterpå.
  if (!token) {
    if (mode === 'replace' || normalizePubNumber(ref) !== normalizePubNumber(_mhOpsBusyRef[key])) {
      _mhOpsPending[key] = mode === 'replace' ? 'replace' : (_mhOpsPending[key] || 'fill');
    }
    return;
  }
  _mhOpsBusyRef[key] = ref;
  // Ikke clearTimeout her: en ventende lagring hører til feltet du skriver i.
  dispatch('DOC_FIELD_CHANGE', { id: id, idx: idx, field: 'ref', value: ref });
  mhSetBusy(idx, true);
  opsFetchDates(ref).then(function(dates) {
    if (activeSakId === id) mhFlushTypingInRow(idx); // det du skriver nå, skal regnes med
    var data = loadSakData(id) || defaultSakData(0);
    ensureSakDocs(data);
    var doc = data.docs[idx];
    // Motholdet kan ha blitt fjernet eller endret mens vi ventet
    if (!opsResultApplies(doc, ref)) {
      if (!_mhOpsPending[key]) showToast('Motholdet er endret — oppslaget ble forkastet.');
      return;
    }
    var plan = mode === 'replace' ? opsReplacePlan(dates) : opsFillPlan(doc, dates);
    var prevDocs = data.docs.map(function(d) { return Object.assign({}, d); });
    Object.keys(plan.patch).forEach(function(f) {
      dispatch('DOC_FIELD_CHANGE', { id: id, idx: idx, field: f, value: plan.patch[f], noAuto: true });
    });
    if (activeSakId === id) {
      var det = document.querySelector('#sak-docs-mothold .mh-details[data-idx="' + idx + '"]');
      // Fylt fra OPS og du står ikke i feltene: vis som tekst
      if (mhLeaveAfterFill(_mhEditing[idx], !!(det && det.contains(document.activeElement)))) delete _mhEditing[idx];
      refreshMhDetails(loadSakData(id), idx);
    }
    showToast(mode === 'replace' ? '✓ Opplysningene er byttet ut med data fra OPS (' + dates.kind + ')'
                                 : opsFillMessage(plan, dates));
    dispatch('DOC_AUTO_FLAGS', { id: id, idx: idx, prevDocs: prevDocs, replaced: mode === 'replace' });
  }).catch(function(err) {
    var cur = (loadSakData(id) || defaultSakData(0)).docs;
    var curInp = document.querySelector('#sak-docs-mothold .mh-ref-inp[data-idx="' + idx + '"]');
    // Bare når feltet fortsatt har nummeret vi slo opp, ingen nytt oppslag venter, og fanen kan lagre
    if (opsOffersAppLookup(err && err.kind, ref, cur && cur[idx]) && opsResultApplies(cur[idx], ref) && activeSakId === id &&
        !_mhOpsPending[key] && curInp && curInp.value.trim() === ref && !isReadOnlyTab()) openMhApp(id, idx, ref, mode);
    else showToast(opsErrorMessage(err && err.kind));
  }).then(function() {
    if (!opsBusyEnd(_mhOpsBusy, key, token)) return;
    delete _mhOpsBusyRef[key];
    if (activeSakId === id) mhSetBusy(idx, false);
    var next = _mhOpsPending[key];
    delete _mhOpsPending[key];
    if (next && activeSakId === id) mhOpsFetch(id, idx, next);
  });
}
var _mhOpsPending = {}, _mhOpsBusyRef = {};

// Lagrer det som står i feltet du skriver i på denne raden, uten å flytte
// markøren, så et oppslag ikke fyller et felt du holder på med.
function mhFlushTypingInRow(idx) {
  var row = document.querySelector('#sak-docs-mothold .mh-row[data-idx="' + idx + '"]');
  var act = document.activeElement;
  // Bare feltene under nummeret: nummerfeltet lagres når du forlater det
  if (!row || !row.contains(act) || !isMhDetailInput(act)) return;
  clearTimeout(_sakTypingTimer);
  act.dispatchEvent(new Event('change', { bubbles: true }));
}

function mhSetBusy(idx, on) {
  var row = document.querySelector('#sak-docs-mothold .mh-row[data-idx="' + idx + '"]');
  if (!row) return;
  var b = row.querySelector('.mh-ops'), busy = row.querySelector('.mh-busy');
  if (b) { if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); }
  if (busy) busy.hidden = !on;
}

// «✎ Rediger» / «✓ Ferdig». Ved «Ferdig» lagres det som står i feltet du er i
// først, og knappen får fokus etterpå så tastaturet ikke mister plassen.
function mhToggleEdit(idx, forceDone) {
  var id = activeSakId; if (!id) return;
  var row = document.querySelector('#sak-docs-mothold .mh-row[data-idx="' + idx + '"]');
  var editingNow = !!(row && row.querySelector('.mh-details input'));
  var done = forceDone || editingNow;
  if (done) {
    var act = document.activeElement;
    if (act && row && row.contains(act) && act.matches('input')) {
      clearTimeout(_sakTypingTimer);
      act.dispatchEvent(new Event('change', { bubbles: true }));
    }
    // En ugyldig dato lagres ikke — bli i feltene så den ikke forsvinner
    var bad = row && row.querySelector('.mh-details input[aria-invalid="true"]');
    if (bad) { bad.focus(); showToast('Datoen er ugyldig. Rett den eller tøm feltet først.', true); return; }
  }
  _mhEditing[idx] = !done;
  if (row && row.contains(document.activeElement)) document.activeElement.blur();
  var data = loadSakData(id) || defaultSakData(0);
  ensureSakDocs(data);
  renderSakDocs(data);
  var b = document.querySelector('#sak-docs-mothold [data-mh-edit="' + idx + '"]');
  if (b) b.focus();
  if (!done) {
    var first = document.querySelector('#sak-docs-mothold .mh-details[data-idx="' + idx + '"] input');
    if (first) first.focus();
  }
}

// text: det som kopieres, når det ikke er det elementet viser. msg: egen melding,
// eller en funksjon som viser sitt eget varsel.
function mhCopyValue(el, text, msg) {
  if (text == null) text = el.textContent;
  var ok = function() {
    if (typeof msg === 'function') msg(); else showToast(msg || copyToastText(text));
    el.classList.add('mh-v-copied');
    setTimeout(function() { el.classList.remove('mh-v-copied'); }, 700);
  };
  var fallback = function() {
    // Eldre nettlesere / file:// uten utklippstavle-API: kopier via markering
    // Er teksten en annen enn den som vises, markeres et skjult element med den.
    var src = el, tmp = null;
    if (text !== el.textContent) {
      tmp = document.createElement('span');
      tmp.textContent = text;
      tmp.style.position = 'fixed'; tmp.style.left = '-9999px';
      document.body.appendChild(tmp);
      src = tmp;
    }
    var r = document.createRange(); r.selectNodeContents(src);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    var res = false;
    try { res = document.execCommand('copy'); } catch (e) { /* res forblir false og meldes under */ }
    s.removeAllRanges();
    if (tmp) tmp.remove();
    if (res) ok(); else showToast('Kunne ikke kopiere til utklippstavle.');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
  else fallback();
}

// ── Automatisk oppslag når et nytt nummer føres inn ──
// Nummeret slik det var da du gikk inn i feltet; skrivingen lagres underveis,
// så det lagrede nummeret er alt det nye når feltet forlates.
var _mhRefAtFocus = {};
document.getElementById('sak-docs-mothold').addEventListener('focusin', function(e) {
  var inp = e.target.closest('.mh-ref-inp');
  if (inp) _mhRefAtFocus[inp.dataset.idx] = inp.value.trim();
});

function mhAfterRefCommit(id, idx, prevRef, newRef) {
  var data = loadSakData(id) || defaultSakData(0);
  ensureSakDocs(data);
  var doc = data.docs[idx];
  if (!doc || doc.withdrawn) return;
  var action = opsAutoAction(prevRef, newRef, doc, hasOpsCreds());
  if (action === 'fill') mhOpsFetch(id, idx, 'fill');
  else if (action === 'ask') openMhReplace(id, idx, prevRef, newRef, doc);
  if (action !== 'ask') mhRefAutoFlags(id, idx, prevRef);
}

// Nytt nummer, samme datoer: landkoden avgjør om E gjelder.
function mhRefAutoFlags(id, idx, prevRef, clearOnly) {
  var data = loadSakData(id);
  if (!data || !data.docs || !data.docs[idx]) return;
  ensureSakDocs(data);
  if (data.docs[idx].ref === prevRef) return;
  var prevDocs = data.docs.map(function(d, i) { return Object.assign({}, d, i === idx ? { ref: prevRef } : null); });
  dispatch('DOC_AUTO_FLAGS', { id: id, idx: idx, prevDocs: prevDocs, clearOnly: !!clearOnly });
}

var _mhReplace = null; // { id, idx, ref, prevRef }
function openMhReplace(id, idx, prevRef, newRef, doc) {
  _mhReplace = { id: id, idx: idx, ref: newRef, prevRef: prevRef };
  document.getElementById('mh-replace-text').textContent = mhReplaceText(idx, prevRef, newRef, doc);
  openBackdrop('mh-replace-backdrop');
  document.getElementById('btn-mh-replace-ok').focus();
}
function closeMhReplace(replace) {
  var r = _mhReplace;
  _mhReplace = null;
  closeBackdrop('mh-replace-backdrop');
  if (!r || activeSakId !== r.id) return;
  var inp = document.querySelector('#sak-docs-mothold .mh-ref-inp[data-idx="' + r.idx + '"]');
  if (inp) inp.focus(); // tastaturet tilbake til nummeret
  if (!replace) { mhRefAutoFlags(r.id, r.idx, r.prevRef); return; }
  if (!inp || inp.value.trim() !== r.ref) { showToast('Nummeret er endret igjen — ingenting er byttet ut.'); return; }
  // Relevante deler gjaldt det gamle dokumentet. De tømmes nå, ikke når OPS
  // svarer: da gjelder det også når oppslaget feiler, og det du skriver mens
  // du venter, beholdes.
  // Feiler oppslaget, skal ikke en E bli stående på et annet lands nummer.
  // Datoene hører til det gamle dokumentet, så ingenting settes ut fra dem.
  mhRefAutoFlags(r.id, r.idx, r.prevRef, true);
  dispatch('DOC_FIELD_CHANGE', { id: r.id, idx: r.idx, field: 'passage', value: '' });
  refreshMhDetails(loadSakData(r.id), r.idx);
  mhOpsFetch(r.id, r.idx, 'replace');
}
document.getElementById('btn-mh-replace-keep').addEventListener('click', function() { closeMhReplace(false); });
document.getElementById('btn-mh-replace-ok').addEventListener('click', function() { closeMhReplace(true); });
document.getElementById('mh-replace-backdrop').addEventListener('click', function(e) { if (e.target === this) closeMhReplace(false); });

// «Slå opp som søknadsnummer»: etter 404 på et nummer som kan være et
// søknadsnummer. Trinn 1 spør, trinn 2 lar deg velge blant publikasjonene.
// Ingenting lagres før du trykker «Bruk».
// mode er oppslagets: har du sagt ja til «Erstatt», gjelder det også her.
var _mhApp = null; // { id, idx, ref, mode, hits, busy }
function openMhApp(id, idx, ref, mode) {
  _mhApp = { id: id, idx: idx, ref: ref, mode: mode, hits: null, busy: false };
  document.getElementById('mh-app-text').textContent =
    'OPS fant ingen publikasjon med nummeret ' + ref + '. Det kan være et søknadsnummer. Slå opp som søknadsnummer?';
  document.getElementById('mh-app-list').textContent = '';
  document.getElementById('mh-app-list').hidden = true;
  document.getElementById('mh-app-list').removeAttribute('aria-busy');
  var ok = document.getElementById('btn-mh-app-ok');
  ok.textContent = 'Slå opp'; ok.disabled = false;
  openBackdrop('mh-app-backdrop');
  ok.focus();
}
function closeMhApp() {
  var a = _mhApp;
  _mhApp = null;
  closeBackdrop('mh-app-backdrop');
  if (!a || activeSakId !== a.id) return;
  var inp = document.querySelector('#sak-docs-mothold .mh-ref-inp[data-idx="' + a.idx + '"]');
  if (inp) inp.focus();
}
// Mens OPS svarer: tre grå rader der treffene kommer, så dialogen ikke hopper
// når listen kommer. Teksten og knappen sier fra til skjermleseren.
function mhAppShowSkeleton() {
  var list = document.getElementById('mh-app-list');
  list.textContent = '';
  for (var i = 0; i < 3; i++) {
    var row = document.createElement('div');
    row.className = 'mh-app-skel';
    list.appendChild(row);
  }
  list.setAttribute('aria-busy', 'true');
  list.hidden = false;
  document.getElementById('mh-app-text').textContent = 'Slår opp søknadsnummeret hos OPS …';
  document.getElementById('btn-mh-app-ok').textContent = 'Slår opp …';
}
function mhAppShowHits(a) {
  var list = document.getElementById('mh-app-list');
  list.textContent = '';
  list.removeAttribute('aria-busy');
  a.hits.forEach(function(h, i) {
    var lbl = document.createElement('label');
    lbl.className = 'mh-app-opt';
    var r = document.createElement('input');
    r.type = 'radio'; r.name = 'mh-app-pick'; r.value = String(i); r.checked = i === 0;
    r.dataset.feature = 'mh-app-pick';
    lbl.appendChild(r);
    lbl.appendChild(document.createTextNode(' ' + h.ref + (h.pubDate ? ' · ' + h.pubDate : '') + (h.title ? ' · ' + h.title : '')));
    list.appendChild(lbl);
  });
  list.hidden = false;
  document.getElementById('mh-app-text').textContent =
    'Publikasjoner for søknadsnummeret ' + a.ref + '. Velg den som skal brukes som mothold:';
  var ok = document.getElementById('btn-mh-app-ok');
  ok.textContent = 'Bruk'; ok.disabled = false;
  var first = list.querySelector('input');
  if (first) first.focus();
}
function mhAppOk() {
  var a = _mhApp; if (!a || a.busy) return;
  var ok = document.getElementById('btn-mh-app-ok');
  if (!a.hits) {
    var app = opsAppNumber(a.ref);
    if (!app) { closeMhApp(); return; }
    // Fokus til «Avbryt» før knappen slås av, ellers slipper Tab ut av dialogen
    document.getElementById('btn-mh-app-cancel').focus();
    a.busy = true; ok.disabled = true;
    mhAppShowSkeleton();
    opsFetchApps(app).then(function(hits) {
      if (_mhApp !== a) return;
      if (!hits.length) { closeMhApp(); showToast(opsErrorMessage('appnone')); return; }
      a.hits = hits; a.busy = false;
      mhAppShowHits(a);
    }).catch(function(err) {
      if (_mhApp !== a) return;
      closeMhApp();
      showToast(opsErrorMessage(err && err.kind));
    });
    return;
  }
  var pick = document.querySelector('#mh-app-list input:checked');
  var hit = pick && a.hits[parseInt(pick.value, 10)];
  closeMhApp();
  if (!hit || activeSakId !== a.id) return;
  var inp = document.querySelector('#sak-docs-mothold .mh-ref-inp[data-idx="' + a.idx + '"]');
  if (!inp || inp.value.trim() !== a.ref) { showToast('Nummeret er endret igjen — ingenting er byttet ut.'); return; }
  inp.value = hit.ref;
  mhOpsFetch(a.id, a.idx, a.mode);
}
document.getElementById('btn-mh-app-cancel').addEventListener('click', closeMhApp);
document.getElementById('btn-mh-app-ok').addEventListener('click', mhAppOk);
document.getElementById('mh-app-backdrop').addEventListener('click', function(e) { if (e.target === this) closeMhApp(); });

document.getElementById('sak-docs-mothold').addEventListener('input', function(e) {
  var id = activeSakId; if (!id) return;
  var partyInp = e.target.closest('.mh-party-inp');
  if (partyInp && MH_PARTY_FIELDS.indexOf(partyInp.dataset.field) > -1) {
    partyInp.title = partyInp.value;
    var pIdx = parseInt(partyInp.dataset.idx, 10), pField = partyInp.dataset.field, pVal = partyInp.value;
    debounceSakEdit(function() {
      dispatch('DOC_FIELD_CHANGE', { id: id, idx: pIdx, field: pField, value: pVal });
    });
    return;
  }
  var citeInp = e.target.closest('.mh-cite-inp');
  if (citeInp) {
    citeInp.title = citeInp.value;
    var cIdx = parseInt(citeInp.dataset.idx, 10), cField = citeInp.dataset.field, cVal = citeInp.value;
    debounceSakEdit(function() {
      dispatch('DOC_FIELD_CHANGE', { id: id, idx: cIdx, field: cField, value: cVal });
    });
    return;
  }
  var urlInp = e.target.closest('.mh-url-inp');
  if (urlInp) {
    urlInp.title = urlInp.value;
    syncMhExtLink(urlInp);
    var uIdx = parseInt(urlInp.dataset.idx, 10), uVal = urlInp.value;
    debounceSakEdit(function() {
      dispatch('DOC_FIELD_CHANGE', { id: id, idx: uIdx, field: 'url', value: uVal.trim() });
    });
    return;
  }
  var titleInp = e.target.closest('.mh-title-inp');
  if (titleInp) {
    titleInp.title = titleInp.value; // hele tittelen ved hover når den er kuttet
    var tIdx = parseInt(titleInp.dataset.idx, 10), tVal = titleInp.value;
    debounceSakEdit(function() {
      dispatch('DOC_FIELD_CHANGE', { id: id, idx: tIdx, field: 'title', value: tVal.trim() });
    });
    return;
  }
  var inp = e.target.closest('.mh-ref-inp'); if (!inp) return;
  syncMhExtLink(inp);
  var idx = parseInt(inp.dataset.idx, 10), val = inp.value;
  debounceSakEdit(function() {
    dispatch('DOC_FIELD_CHANGE', { id: id, idx: idx, field: 'ref', value: val.trim() });
  });
});
document.getElementById('sak-docs-mothold').addEventListener('change', function(e) {
  var id = activeSakId; if (!id) return;
  var dateInp = e.target.closest('.mh-date-inp');
  if (dateInp) {
    // Ugyldig dato lagres ikke; feltet markeres til den rettes
    // NPL: publisert kan være bare år eller måned (4.133.0)
    var dRow = dateInp.closest('.mh-row');
    var iso = (dRow && dRow.dataset.npl === '1' && dateInp.dataset.field === 'pubDate')
      ? partialDateFromInput(dateInp.value) : filingDateFromInput(dateInp.value);
    if (iso === null) { dateInp.setAttribute('aria-invalid', 'true'); return; }
    dateInp.removeAttribute('aria-invalid');
    dispatch('DOC_FIELD_CHANGE', { id: id, idx: parseInt(dateInp.dataset.idx, 10),
      field: dateInp.dataset.field, value: iso });
    return;
  }
  var partyInp = e.target.closest('.mh-party-inp');
  if (partyInp && MH_PARTY_FIELDS.indexOf(partyInp.dataset.field) > -1) {
    clearTimeout(_sakTypingTimer);
    dispatch('DOC_FIELD_CHANGE', { id: id, idx: parseInt(partyInp.dataset.idx, 10),
      field: partyInp.dataset.field, value: partyInp.value });
    return;
  }
  var citeInp = e.target.closest('.mh-cite-inp');
  if (citeInp) {
    clearTimeout(_sakTypingTimer);
    dispatch('DOC_FIELD_CHANGE', { id: id, idx: parseInt(citeInp.dataset.idx, 10),
      field: citeInp.dataset.field, value: citeInp.value });
    return;
  }
  var urlInp = e.target.closest('.mh-url-inp');
  if (urlInp) {
    clearTimeout(_sakTypingTimer);
    dispatch('DOC_FIELD_CHANGE', { id: id, idx: parseInt(urlInp.dataset.idx, 10),
      field: 'url', value: urlInp.value.trim() });
    return;
  }
  var titleInp = e.target.closest('.mh-title-inp');
  if (titleInp) {
    clearTimeout(_sakTypingTimer);
    dispatch('DOC_FIELD_CHANGE', { id: id, idx: parseInt(titleInp.dataset.idx, 10),
      field: 'title', value: titleInp.value.trim() });
    return;
  }
  var inp = e.target.closest('.mh-ref-inp'); if (!inp) return;
  clearTimeout(_sakTypingTimer);
  var rIdx = parseInt(inp.dataset.idx, 10), newRef = inp.value.trim();
  var prevRef = Object.prototype.hasOwnProperty.call(_mhRefAtFocus, inp.dataset.idx) ? _mhRefAtFocus[inp.dataset.idx] : newRef;
  _mhRefAtFocus[inp.dataset.idx] = newRef;
  dispatch('DOC_FIELD_CHANGE', { id: id, idx: rIdx, field: 'ref', value: newRef });
  mhAfterRefCommit(id, rIdx, prevRef, newRef);
});

// Kravsvurdering: mothold-velger
document.getElementById('sak-claims-tbody').addEventListener('click', function(e) {
  var id = activeSakId; if (!id) return;
  var pick = e.target.closest('[data-doc-pick]');
  if (pick && !pick.disabled) {
    dispatch('CLAIM_DOC_TOGGLE', { id: id, claimNum: parseInt(pick.dataset.claim, 10),
      field: pick.dataset.field, docId: pick.dataset.docPick });
    return;
  }
  var fPick = e.target.closest('[data-formal-pick]');
  if (fPick) {
    dispatch('CLAIM_FORMAL_TYPE_TOGGLE', { id: id, claimNum: parseInt(fPick.dataset.claim, 10),
      formalType: fPick.dataset.formalPick });
    return;
  }
  var skipBtn = e.target.closest('[data-claim-skip]');
  if (skipBtn) {
    dispatch('CLAIM_SKIP_TOGGLE', { id: id, claimNum: parseInt(skipBtn.dataset.claimSkip, 10) });
    return;
  }
  var copyBtn = e.target.closest('[data-doc-copy]');
  if (copyBtn) {
    dispatch('CLAIM_DOC_COPY', { id: id, claimNum: parseInt(copyBtn.dataset.docCopy, 10), field: copyBtn.dataset.field });
    return;
  }
  var chip = e.target.closest('[data-doc-pop]');
  if (chip) {
    var num = parseInt(chip.dataset.docPop, 10), field = chip.dataset.field;
    _sakOpenDocPop = (_sakOpenDocPop && _sakOpenDocPop.claimNum === num && _sakOpenDocPop.field === field)
      ? null : { claimNum: num, field: field };
    renderSakClaimsTable(loadSakData(id) || defaultSakData(0));
  }
});

// Klikk utenfor eller Escape lukker mothold-velgeren
document.addEventListener('click', function(e) {
  if (!_sakOpenDocPop) return;
  if (e.target.closest('.claim-doc-wrap')) return;
  _sakOpenDocPop = null;
  var id = activeSakId; if (!id) return;
  renderSakClaimsTable(loadSakData(id) || defaultSakData(0));
});

document.addEventListener('keydown', function(e) {
  if (e.key !== 'Escape' || !_sakOpenDocPop) return;
  _sakOpenDocPop = null;
  var id = activeSakId; if (!id) return;
  renderSakClaimsTable(loadSakData(id) || defaultSakData(0));
});

// Velgeren er plassert i viewporten, så den må følge chipen når noe ruller
// eller vinduet endrer størrelse.
window.addEventListener('scroll', function() { if (_sakOpenDocPop) positionDocPop(); }, true);
window.addEventListener('resize', function() { if (_sakOpenDocPop) positionDocPop(); });

// ── Rundeskuff: hendelser ──────────────────────────
document.getElementById('sak-page-round').addEventListener('click', function(e) {
  if (e.target.closest('.btn-round')) {
    if (_roundDrawer.open) closeRoundDrawer(); else openRoundDrawer(activeSakId);
    return;
  }
  if (e.target.closest('.rd-link') && activeSakId) dispatch('ROUND_BACKFILL', { id: activeSakId });
});
document.getElementById('round-drawer').addEventListener('click', function(e) {
  var tab = e.target.closest('.rd-tab');
  if (tab) { _roundDrawer.n = parseInt(tab.dataset.round, 10); renderRoundDrawer(); return; }
  if (e.target.closest('.rd-pin')) {
    _roundDrawer.pinned = !_roundDrawer.pinned && roundPinAllowed();
    renderRoundDrawer();
    var pinBtn = this.querySelector('.rd-pin');
    if (pinBtn) pinBtn.focus();
    return;
  }
  if (e.target.closest('.rd-close')) {
    closeRoundDrawer();
    var rb = document.querySelector('#sak-page-round .btn-round');
    if (rb) rb.focus();
  }
});
// Klikk utenfor lukker et overlegg (ikke en festet skuff). mousedown, så et
// klikk som tegner skuffen på nytt ikke regnes som «utenfor».
document.addEventListener('mousedown', function(e) {
  if (!_roundDrawer.open || _roundDrawer.pinned) return;
  if (e.target.closest('#round-drawer') || e.target.closest('#sak-page-round .btn-round')) return;
  // Å skjule/vise sidemenyen lukker ikke skuffen — festeregelen sjekkes på nytt
  if (e.target.closest('#drawer-toggle-btn')) return;
  closeRoundDrawer();
});
document.addEventListener('keydown', function(e) {
  if (e.key !== 'Escape' || !_roundDrawer.open || _roundDrawer.pinned) return;
  // Esc i en åpen dialog lukker bare dialogen
  if (document.querySelector('.modal-backdrop.open')) return;
  closeRoundDrawer();
  var rb = document.querySelector('#sak-page-round .btn-round');
  if (rb) rb.focus();
});
window.addEventListener('resize', function() { if (_roundDrawer.open) renderRoundDrawer(); });

// Kravsvurdering: tri-toggle knapper
document.getElementById('sak-claims-tbody').addEventListener('click', function(e) {
  // § 13-knappen i kravkoblingen ser lik ut, men har ikke data-field
  var btn = e.target.closest('.sak-tri-btn[data-field]'); if (!btn) return;
  if (btn.disabled) return;
  var id = activeSakId; if (!id) return;
  dispatch('CLAIM_TOGGLE', {
    id: id,
    claimNum: parseInt(btn.dataset.claim, 10),
    field: btn.dataset.field
  });
});

// Kravsnote og motholdreferanse lagres mens du skriver, ikke først når du
// forlater feltet: navigerer du bort uten å blurre, fjernes elementet fra
// DOM-en og change rekker aldri å fyre. Begge dispatchene tegner ingenting, så
// det koster ikke noe å lagre ofte.
var SAK_TYPING_DEBOUNCE_MS = 400;
var _sakTypingTimer = null;

function debounceSakEdit(fn) {
  clearTimeout(_sakTypingTimer);
  _sakTypingTimer = setTimeout(fn, SAK_TYPING_DEBOUNCE_MS);
}

document.getElementById('sak-claims-tbody').addEventListener('input', function(e) {
  var inp = e.target.closest('.sak-claim-note'); if (!inp) return;
  var id  = activeSakId; if (!id) return;
  var num = parseInt(inp.dataset.claim, 10), val = inp.value;
  debounceSakEdit(function() {
    dispatch('CLAIM_NOTE_CHANGE', { id: id, claimNum: num, note: val.trim() });
  });
});
document.getElementById('sak-claims-tbody').addEventListener('change', function(e) {
  var inp = e.target.closest('.sak-claim-note'); if (!inp) return;
  var id  = activeSakId; if (!id) return;
  clearTimeout(_sakTypingTimer);
  dispatch('CLAIM_NOTE_CHANGE', { id: id, claimNum: parseInt(inp.dataset.claim, 10), note: inp.value.trim() });
});

// ── Kravtabellen: tastaturmarkør ──────────────────
// Markøren aktiveres ved å fokusere en ja/nei-knapp — altså ved å tabbe inn i
// tabellen eller klikke i den — og forlates med Escape. Så lenge den er aktiv
// eier kravtabellen tastene; ellers gjelder de globale snarveiene som før.
var _sakKeyField = 'novelty';

function sakClaimCursorActive() {
  if (activePage !== 'sak' || _sakActiveClaimNum === null) return false;
  // Et uthevet krav er ikke nok: så lenge fokus står utenfor tabellen skal
  // 1–8 og ? bety det de betyr ellers i appen. Dette er også det
  // snarveismodalen lover — «tabb inn i den eller klikk en ja/nei-knapp».
  var tbody = document.getElementById('sak-claims-tbody');
  var el    = document.activeElement;
  if (!tbody || !el || !tbody.contains(el)) return false;
  // Etikettvisningen svarer selv på Enter og mellomrom. Står fokus der, skal
  // ikke markøren i tillegg slå om en verdi på raden den tilfeldigvis står på.
  // Det samme gjelder kravnummeret (selvstendig/uselvstendig).
  return !(el.closest && el.closest('.sak-tag-display, .sak-num-tog'));
}

function paintClaimCursor() {
  var tbody = document.getElementById('sak-claims-tbody');
  if (!tbody) return;
  tbody.querySelectorAll('.sak-claim-active-cell').forEach(function(td) {
    td.classList.remove('sak-claim-active-cell');
  });
  tbody.querySelectorAll('tr').forEach(function(tr) {
    tr.classList.toggle('sak-claim-active-row', +tr.dataset.claim === _sakActiveClaimNum);
  });
  // Kravtreet markerer det samme kravet
  document.querySelectorAll('#sak-claims-tree [data-kt-num]').forEach(function(node) {
    node.classList.toggle('kt-active', +node.dataset.ktNum === _sakActiveClaimNum);
  });
  if (_sakActiveClaimNum === null) return;
  var btn = tbody.querySelector('[data-claim="' + claimSelVal(_sakActiveClaimNum) + '"][data-field="' + _sakKeyField + '"]');
  var td  = btn && btn.closest('td');
  if (td) td.classList.add('sak-claim-active-cell');
}

function moveClaimCursor(delta, data) {
  var n = data.numClaims || 0;
  if (!n) return;
  var next = (_sakActiveClaimNum || 0) + delta;
  _sakActiveClaimNum = Math.min(n, Math.max(1, next));
  var btn = document.querySelector('#sak-claims-tbody [data-claim="' + claimSelVal(_sakActiveClaimNum) + '"][data-field="' + _sakKeyField + '"]');
  if (btn && !btn.disabled) btn.focus();
  paintClaimCursor();
  renderSakClaimsTree(data, _sakActiveClaimNum);
}

document.getElementById('sak-claims-tbody').addEventListener('focusin', function(e) {
  var btn = e.target.closest('.sak-tri-btn[data-claim][data-field]');
  if (!btn) return;
  _sakActiveClaimNum = parseInt(btn.dataset.claim, 10);
  _sakKeyField       = btn.dataset.field;
  paintClaimCursor();
});

document.addEventListener('keydown', function(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (_isTypingTarget(e.target)) return;
  if (_anyBackdropOpen()) return;
  if (!sakClaimCursorActive()) return;

  var action = claimKeyAction(e.key);
  if (!action) return;
  var id = activeSakId; if (!id) return;
  var data = loadSakData(id) || defaultSakData(0);
  if (!data.numClaims) return;
  e.preventDefault();

  if (action.type === 'move')  { moveClaimCursor(action.delta, data); return; }
  if (action.type === 'exit')  {
    _sakActiveClaimNum = null;
    paintClaimCursor();
    renderSakClaimsTree(data, null);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    return;
  }
  if (action.type === 'field') {
    _sakKeyField = action.field;
    var b = document.querySelector('#sak-claims-tbody [data-claim="' + claimSelVal(_sakActiveClaimNum) + '"][data-field="' + _sakKeyField + '"]');
    if (b && !b.disabled) b.focus();
    paintClaimCursor();
    return;
  }
  if (action.type === 'toggleDep') {
    dispatch('CLAIM_DEP_TOGGLE', { id: id, claimNum: _sakActiveClaimNum });
    var tb = document.querySelector('#sak-claims-tbody [data-claim="' + claimSelVal(_sakActiveClaimNum) + '"][data-field="' + _sakKeyField + '"]');
    if (tb && !tb.disabled) tb.focus();
    paintClaimCursor();
    return;
  }
  if (action.type === 'copyDocs') {
    dispatch('CLAIM_DOC_COPY', { id: id, claimNum: _sakActiveClaimNum, field: _sakKeyField });
    var cb = document.querySelector('#sak-claims-tbody [data-claim="' + claimSelVal(_sakActiveClaimNum) + '"][data-field="' + _sakKeyField + '"]');
    if (cb && !cb.disabled) cb.focus();
    paintClaimCursor();
    return;
  }
  if (action.type === 'formalType') {
    // 4–7: undertype på formelle feil, uansett hvilken kolonne markøren står i
    dispatch('CLAIM_FORMAL_TYPE_TOGGLE', { id: id, claimNum: _sakActiveClaimNum, formalType: action.formalType });
    var fb = document.querySelector('#sak-claims-tbody [data-claim="' + claimSelVal(_sakActiveClaimNum) + '"][data-field="' + _sakKeyField + '"]');
    if (fb && !fb.disabled) fb.focus();
    paintClaimCursor();
    return;
  }
  if (action.type === 'skip') {
    // 8: nyhet og oppfinnelseshøyde ikke vurdert (av/på). Radene beholder fokus.
    dispatch('CLAIM_SKIP_TOGGLE', { id: id, claimNum: _sakActiveClaimNum });
    paintClaimCursor();
    return;
  }
  if (action.type === 'toggle') {
    dispatch('CLAIM_TOGGLE', { id: id, claimNum: _sakActiveClaimNum, field: _sakKeyField });
  } else if (action.type === 'set') {
    dispatch('CLAIM_SET', { id: id, claimNum: _sakActiveClaimNum, field: _sakKeyField, value: action.value });
  }
  paintClaimCursor();
});

// ── Kravtre: klikk på node ─────────────────────────
var _sakEditingLabelNum = null;

document.getElementById('sak-claims-tree').addEventListener('click', function(e) {
  var header = e.target.closest('[data-kt-toggle]');
  var node   = !header && e.target.closest('[data-kt-num]');
  if (!header && !node) return;
  var id = activeSakId; if (!id) return;
  var data = loadSakData(id) || defaultSakData(0);
  if (header) {
    var rootNum = parseInt(header.dataset.ktToggle, 10);
    var children = data.claims.filter(function(c) { return c.dep === rootNum; });
    if (children.length) {
      _ktCollapsed[rootNum] = !_ktCollapsed[rootNum];
    }
    _sakActiveClaimNum = rootNum;
  } else {
    _sakActiveClaimNum = parseInt(node.dataset.ktNum, 10);
  }
  renderSakClaimsTable(data);
});

// ── Etikett: klikk for redigering ─────────────────
document.getElementById('sak-claims-tbody').addEventListener('click', function(e) {
  var span = e.target.closest('.sak-tag-display'); if (!span) return;
  _sakEditingLabelNum = parseInt(span.dataset.claimLabel, 10);
  var id = activeSakId; if (!id) return;
  var data = loadSakData(id) || defaultSakData(0);
  renderSakClaimsTable(data);
  setTimeout(function() { var inp = document.querySelector('.sak-tag-input'); if (inp) inp.focus(); }, 0);
});

document.getElementById('sak-claims-tbody').addEventListener('blur', function(e) {
  var inp = e.target.closest('.sak-tag-input'); if (!inp) return;
  var id = activeSakId; if (!id) return;
  _sakEditingLabelNum = null;
  dispatch('CLAIM_LABEL_CHANGE', {
    id: id, claimNum: parseInt(inp.dataset.claim, 10), label: inp.value.trim()
  });
}, true);

document.getElementById('sak-claims-tbody').addEventListener('keydown', function(e) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  var span = e.target.closest('.sak-tag-display'); if (!span) return;
  e.preventDefault();
  span.click();
});

document.getElementById('sak-claims-tbody').addEventListener('keydown', function(e) {
  if (e.key !== 'Enter') return;
  var inp = e.target.closest('.sak-tag-input'); if (!inp) return;
  inp.blur();
});

// ── Avhengig av: change ────────────────────────────
// Lagrer tallfeltet hvis verdien er endret. Tomt felt nullstiller kravet til
// automatisk tilhørighet; et tall setter den manuelt. Uendret verdi gjør
// ingenting, så Enter/Tab gjennom et automatisk krav ikke låser det.
function commitDepInput(inp) {
  var id = activeSakId; if (!id) return;
  if (inp.dataset.committed) return;
  // Et ugyldig tegn gir value === '' i et tallfelt — det er ikke en tømming.
  if (inp.validity && inp.validity.badInput) { inp.value = inp.defaultValue; return; }
  if (inp.value === inp.defaultValue) return;
  inp.dataset.committed = '1';
  var claimNum = parseInt(inp.dataset.claimDep, 10);
  if (inp.value.trim() === '') {
    dispatch('CLAIM_DEP_RESET', { id: id, claimNum: claimNum });
    return;
  }
  var val = parseInt(inp.value, 10);
  if (!isValidDep(claimNum, val)) {
    // Ugyldig verdi: sett feltet tilbake til det som faktisk er lagret.
    delete inp.dataset.committed;
    inp.value = inp.defaultValue;
    return;
  }
  dispatch('CLAIM_DEP_CHANGE', { id: id, claimNum: claimNum, dep: val });
}

document.getElementById('sak-claims-tbody').addEventListener('change', function(e) {
  var inp = e.target.closest('.sak-dep-inp'); if (!inp) return;
  commitDepInput(inp);
});

// Elementet for et felt i kravtabellen, etter at tabellen er tegnet på nytt.
function claimFieldEl(claimNum, field) {
  var tb = document.getElementById('sak-claims-tbody');
  var n  = claimSelVal(claimNum);
  if (field === 'dep')       return tb.querySelector('.sak-dep-inp[data-claim-dep="' + n + '"]');
  if (field === 'depToggle') return tb.querySelector('.sak-num-tog[data-claim-dep-tog="' + n + '"]');
  if (field === 'note')      return tb.querySelector('.sak-claim-note[data-claim="' + n + '"]');
  if (field === 'label')     return tb.querySelector('[data-claim-label="' + n + '"]');
  if (field === 'novelty')   return tb.querySelector('.sak-tri-btn[data-claim="' + n + '"][data-field="novelty"]');
  return null;
}

// ── Enter/Tab i Avhengig av- og Notat-feltet ───────
document.getElementById('sak-claims-tbody').addEventListener('keydown', function(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  var inp = e.target.closest('.sak-dep-inp, .sak-claim-note'); if (!inp) return;
  var id = activeSakId; if (!id) return;
  var isDep = inp.classList.contains('sak-dep-inp');
  var claimNum = parseInt(isDep ? inp.dataset.claimDep : inp.dataset.claim, 10);
  if (isDep && depKeyResets(e.key, inp.value, inp.classList.contains('dep-manual')) && !(inp.validity && inp.validity.badInput)) {
    e.preventDefault();
    dispatch('CLAIM_DEP_RESET', { id: id, claimNum: claimNum });
    var same = claimFieldEl(claimNum, 'dep');
    if (same) same.focus();
    return;
  }
  var data = loadSakData(id) || defaultSakData(0);
  var target = claimFieldKeyNav(e.key, e.shiftKey, isDep ? 'dep' : 'note', claimNum, data.numClaims || 0);
  if (!target) return;
  e.preventDefault();
  if (isDep) {
    commitDepInput(inp);
  } else {
    clearTimeout(_sakTypingTimer);
    dispatch('CLAIM_NOTE_CHANGE', { id: id, claimNum: claimNum, note: inp.value.trim() });
  }
  var el = claimFieldEl(target.claim, target.field);
  if (!el) return;
  el.focus();
  if (el.select && el.tagName === 'INPUT') el.select();
});

// ── ↺: tilbake til automatisk tilhørighet ──────────
document.getElementById('sak-claims-tbody').addEventListener('click', function(e) {
  var btn = e.target.closest('.sak-dep-reset'); if (!btn) return;
  var id = activeSakId; if (!id) return;
  var claimNum = parseInt(btn.dataset.claimDepReset, 10);
  dispatch('CLAIM_DEP_RESET', { id: id, claimNum: claimNum });
  // Tabellen er tegnet på nytt og knappen er borte — fokus til feltet.
  var inp = claimFieldEl(claimNum, 'dep');
  if (inp) inp.focus();
});

// ── Kravnummeret: selvstendig ↔ uselvstendig ───────
document.getElementById('sak-claims-tbody').addEventListener('click', function(e) {
  var btn = e.target.closest('.sak-num-tog'); if (!btn || btn.disabled) return;
  var id = activeSakId; if (!id) return;
  var claimNum = parseInt(btn.dataset.claimDepTog, 10);
  dispatch('CLAIM_DEP_TOGGLE', { id: id, claimNum: claimNum });
  // Tabellen er tegnet på nytt — gi fokus tilbake til knappen.
  var again = claimFieldEl(claimNum, 'depToggle');
  if (again) again.focus();
});

// ── Kravkobling: opphav, endret/uendret, § 13 ─────
// Koblingen slik den gjelder nå for krav num i den åpne saken: { data, round, claim, m }
function kmContext(num) {
  var id = activeSakId; if (!id) return null;
  var data = loadSakData(id);
  var c = cases.find(function(x) { return x.id === id; });
  if (!data || !c || !Array.isArray(data.claims)) return null;
  var round = mappingRound(c, roundsOf(data));
  var claim = data.claims.find(function(x) { return x && x.num === num; });
  if (!round || !claim) return null;
  return { id: id, data: data, round: round, claim: claim, m: claimMapping(claim, round) };
}

// Neste kobling med ett felt endret; uten gjeldende kobling starter den tom.
function kmNextMapping(ctx, patch) {
  var m = ctx.m || { round: ctx.round.n, origin: [], change: null, p13: null, basis: '' };
  return Object.assign({ round: ctx.round.n, origin: m.origin, change: m.change, p13: m.p13, basis: m.basis }, patch);
}

function kmOriginText(m) {
  if (!m) return '';
  return m.origin.length ? m.origin.join('+') : 'ny';
}

// Lukker opphavsfeltet uten å lagre og viser koblingen slik den var.
function kmCancelOrigin(inp) {
  if (inp.dataset.done) return;
  inp.dataset.done = '1';
  _kmEditingOrigin = null;
  var num = parseInt(inp.dataset.claimOriginInp, 10);
  var data = activeSakId && loadSakData(activeSakId);
  if (data && inp.isConnected) renderClaimRows(data, [num]);
}

// onBlur: et ugyldig opphav lukker feltet uten å lagre i stedet for å vise feil.
function kmCommitOrigin(inp, onBlur) {
  if (inp.dataset.done) return;
  var num = parseInt(inp.dataset.claimOriginInp, 10);
  var ctx = kmContext(num);
  if (!ctx) { _kmEditingOrigin = null; return; }
  var res = parseOrigin(inp.value, ctx.round.claims.length, ctx.round.n);
  if (res && res.error && onBlur) { kmCancelOrigin(inp); return; }
  if (res && res.error) {
    // Feilen vises ved feltet; ingenting lagres, og feltet beholder fokus
    _kmEditingOrigin = { num: num, value: inp.value, error: res.error };
    inp.classList.add('km-inp-err');
    inp.setAttribute('aria-invalid', 'true');
    var errEl = inp.parentNode.querySelector('.km-err');
    if (!errEl) {
      errEl = document.createElement('span');
      errEl.className = 'km-err';
      errEl.setAttribute('role', 'alert');
      inp.parentNode.insertBefore(errEl, inp.nextSibling);
    }
    errEl.textContent = res.error;
    return;
  }
  inp.dataset.done = '1';
  _kmEditingOrigin = null;
  dispatch('CLAIM_MAPPING_CHANGE', { id: ctx.id, claimNum: num,
    mapping: res === null ? null : kmNextMapping(ctx, { origin: res }) });
  if (inp.isConnected) renderClaimRows(loadSakData(ctx.id) || ctx.data, [num]);
}

document.getElementById('sak-claims-tbody').addEventListener('click', function(e) {
  var originBtn = e.target.closest('[data-claim-origin]');
  if (originBtn) {
    var num = parseInt(originBtn.dataset.claimOrigin, 10);
    var ctx = kmContext(num); if (!ctx) return;
    // Et annet krav sitt åpne felt (og feilen der) lukkes uten å lagre
    var stale = _kmEditingOrigin && _kmEditingOrigin.num !== num ? [_kmEditingOrigin.num] : [];
    _kmEditingOrigin = { num: num, value: kmOriginText(ctx.m), error: null };
    renderClaimRows(ctx.data, stale.concat([num]));
    var inp = document.querySelector('#sak-claims-tbody [data-claim-origin-inp="' + claimSelVal(num) + '"]');
    if (inp) { inp.focus(); inp.select(); }
    return;
  }
  var quick = e.target.closest('[data-claim-quick]');
  if (quick) {
    var qnumber = parseInt(quick.dataset.claimQuick, 10);
    // Et felt med ulagret tekst (også utenfor tabellen) lagres først. Skjer
    // det etterpå, forkaster den handlingen «Angre»
    var editing = document.activeElement;
    if (editing && editing.matches('input, textarea, select')) editing.blur();
    var qctx = kmContext(qnumber);
    if (!qctx) return;
    var qnum = qctx.claim.num;
    dispatch('CLAIM_MAPPING_CHANGE', { id: qctx.id, claimNum: qnum,
      mapping: kmNextMapping(qctx, { origin: quick.dataset.quick === 'same' ? [qnum] : [] }) });
    var qAgain = document.querySelector('#sak-claims-tbody [data-claim-origin="' + claimSelVal(qnum) + '"]');
    if (qAgain) qAgain.focus();
    return;
  }
  var seg = e.target.closest('[data-claim-change]');
  if (seg) {
    var sctx = kmContext(parseInt(seg.dataset.claimChange, 10));
    if (!sctx || !sctx.m || sctx.m.change === seg.dataset.change) return;
    var segChange = seg.dataset.change;
    dispatch('CLAIM_MAPPING_CHANGE', { id: sctx.id, claimNum: sctx.claim.num,
      mapping: kmNextMapping(sctx, { change: segChange }) });
    // Tabellen er tegnet på nytt; fokus tilbake til samme knapp
    var segAgain = document.querySelector('#sak-claims-tbody [data-claim-change="' + claimSelVal(sctx.claim.num) + '"][data-change="' + segChange + '"]');
    if (segAgain) segAgain.focus();
    return;
  }
  var p13 = e.target.closest('[data-claim-p13]');
  if (p13) {
    var pctx = kmContext(parseInt(p13.dataset.claimP13, 10));
    if (!pctx || !pctx.m) return;
    var nextP13 = pctx.m.p13 === null ? true : pctx.m.p13 === true ? false : null;
    dispatch('CLAIM_MAPPING_CHANGE', { id: pctx.id, claimNum: pctx.claim.num,
      mapping: kmNextMapping(pctx, { p13: nextP13 }) });
    var again = document.querySelector('#sak-claims-tbody [data-claim-p13="' + claimSelVal(pctx.claim.num) + '"]');
    if (again) again.focus();
  }
});

// Hurtigvalget må ikke ta fokus fra et åpent felt: blur tegner tabellen på
// nytt, og da forsvinner knappen før klikket treffer.
document.getElementById('sak-claims-tbody').addEventListener('mousedown', function(e) {
  if (e.target.closest('[data-claim-quick]')) e.preventDefault();
});

document.getElementById('btn-km-same-rest').addEventListener('click', function() {
  var data = activeSakId && loadSakData(activeSakId);
  if (!data) return;
  var round = claimMappingRoundFor(data);
  var first = (data.claims || []).find(function(c) { return !claimMapping(c, round); });
  dispatch('CLAIM_MAPPING_SAME_REST', { id: activeSakId });
  // Knappen skjules når alt er fylt ut: fokus til første utfylte krav
  var btn = first && document.querySelector('#sak-claims-tbody [data-claim-origin="' + claimSelVal(first.num) + '"]');
  if (btn) btn.focus();
});

document.getElementById('sak-claims-tbody').addEventListener('keydown', function(e) {
  var inp = e.target.closest('.km-origin-inp'); if (!inp) return;
  if (e.key === 'Enter') { e.preventDefault(); kmCommitOrigin(inp); return; }
  if (e.key === 'Escape') {
    e.preventDefault(); e.stopPropagation();
    kmCancelOrigin(inp);
  }
});

document.getElementById('sak-claims-tbody').addEventListener('blur', function(e) {
  var inp = e.target.closest && e.target.closest('.km-origin-inp'); if (!inp) return;
  kmCommitOrigin(inp, true);
}, true);

document.getElementById('sak-claims-tbody').addEventListener('change', function(e) {
  var inp = e.target.closest('.km-basis'); if (!inp) return;
  var ctx = kmContext(parseInt(inp.dataset.claimBasis, 10));
  if (!ctx || !ctx.m) return;
  var basis = sanitizeText(inp.value).trim().slice(0, CLAIM_MAPPING_BASIS_MAX);
  if (basis === ctx.m.basis) return;
  dispatch('CLAIM_MAPPING_CHANGE', { id: ctx.id, claimNum: ctx.claim.num,
    mapping: kmNextMapping(ctx, { basis: basis }), quiet: true });
});

// Saksnotater: auto-lagre ved input
document.getElementById('sak-notes').addEventListener('input', function() {
  var id = activeSakId; if (!id) return;
  dispatch('SAK_NOTES_CHANGE', { id: id, notes: this.value });
});



// Tomt krav-antall: knappen i tomtilstanden flytter fokus til «Antall krav».
document.getElementById('btn-claims-empty-set').addEventListener('click', function() {
  document.getElementById('sak-num-claims').focus();
});

// ── OP-panelet: endringer ──────────────────────────
// Hver endring går som OP_UPDATE. Den sendes etter at fokus har flyttet seg,
// så panelet kan gi fokus tilbake til feltet du gikk til (renderSakOp).
function _opPanelOpponents(panel) {
  var list = [];
  panel.querySelectorAll('.op-opp[data-op-opp]').forEach(function(row) {
    list.push({ name: row.querySelector('[data-op-opp-key="name"]').value,
                agent: row.querySelector('[data-op-opp-key="agent"]').value });
  });
  return list;
}
function _opSend(changes) {
  var id = activeSakId; if (!id) return;
  setTimeout(function() { dispatch('OP_UPDATE', { id: id, changes: changes }); }, 0);
}
function _opDateValue(raw) {
  var t = (raw || '').trim();
  if (!t) return '';
  return isValidDate(t) ? parseDate(t) : null;
}
document.getElementById('sak-op').addEventListener('change', function(e) {
  var t = e.target;
  var changes = {};
  if (t.dataset.opField) {
    changes[t.dataset.opField] = t.value;
  } else if (t.dataset.opDate || t.dataset.opDue) {
    var v = _opDateValue(t.value);
    if (v === null) {
      showToast('✗ Ugyldig dato — bruk formatet åååå.mm.dd', true);
      var cas = cases.find(function(c) { return c.id === activeSakId; });
      if (cas) renderSakOp(cas);
      return;
    }
    changes[t.dataset.opDate || 'dueDate'] = v;
  } else if (t.dataset.opOppKey) {
    // Et tømt navn fjerner ikke innsigeren; bruk krysset for det
    var opps = _opPanelOpponents(this);
    if (opps.some(function(o) { return !o.name.trim(); })) {
      showToast('✗ Innsigeren må ha et navn — bruk krysset for å fjerne', true);
      var cas2 = cases.find(function(c) { return c.id === activeSakId; });
      if (cas2) renderSakOp(cas2);
      return;
    }
    changes.opponents = opps;
  } else if (t.dataset.opOppNew) {
    if (!t.value.trim()) return;
    changes.opponents = _opPanelOpponents(this).concat([{ name: t.value, agent: '' }]);
  } else {
    return;
  }
  _opSend(changes);
});
document.getElementById('sak-op').addEventListener('click', function(e) {
  var rm = e.target.closest('[data-op-remove]');
  if (rm && !rm.disabled) {
    var i = parseInt(rm.dataset.opRemove, 10);
    _opSend({ opponents: _opPanelOpponents(this).filter(function(_, j) { return j !== i; }) });
    return;
  }
  if (e.target.closest('[data-op-action="use-suggestion"]')) { _opSend({ dueManual: false }); return; }
  if (e.target.closest('[data-op-action="confirm-estimate"]')) {
    var cc = cases.find(function(c) { return c.id === activeSakId; });
    var conf = opConfirmChanges(cc);
    if (conf && activeSakId) {
      var cid = activeSakId;
      setTimeout(function() { dispatch('OP_UPDATE', { id: cid, changes: conf, undo: true }); }, 0);
    }
  }
});
