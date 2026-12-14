// ── EPO OPS-innstilling ────────────────────────────
(function() {
  var keyInp = document.getElementById('input-ops-key');
  var secInp = document.getElementById('input-ops-secret');
  var status = document.getElementById('ops-status');
  if (!keyInp || !secInp) return;
  function showSaved() {
    status.textContent = hasOpsCreds() ? 'Nøkler lagret' : 'Ikke satt opp';
  }
  var c = loadOpsCreds();
  keyInp.value = c.key; secInp.value = c.secret;
  showSaved();
  // e er change-hendelsen fra et felt; «Test» kaller save() uten
  function save(e) {
    if (isReadOnlyTab()) { onReadOnlyWriteBlocked(); return; }
    saveOpsCreds({ key: keyInp.value.trim(), secret: secInp.value.trim() });
    showSaved();
    if (e) pulseConfirm(e.target);
  }
  keyInp.addEventListener('change', save);
  secInp.addEventListener('change', save);
  document.getElementById('btn-ops-test').addEventListener('click', function() {
    save();
    var btn = this;
    btn.disabled = true;
    status.textContent = 'Tester …';
    opsAccessToken(true).then(function() {
      status.textContent = '✓ Tilkoblet';
    }).catch(function(err) {
      status.textContent = opsErrorMessage(err && err.kind);
    }).then(function() { btn.disabled = false; });
  });
})();

// ── Saksmappe-innstilling ──────────────────────────
(function() {
  var inp = document.getElementById('input-doc-root');
  if (!inp) return;
  var preview = document.getElementById('docroot-preview');
  var saved = loadDocRoot();
  if (saved && saved !== DEFAULT_DOC_ROOT) inp.value = saved;
  function updatePreview() { if (preview) preview.innerHTML = _docRootPreviewHtml(inp.value); }
  updatePreview();
  inp.addEventListener('input', updatePreview);
  inp.addEventListener('change', function() {
    var normalized = _docRootNormalize(this.value);
    this.value = normalized;
    updatePreview();
    dispatch('SETTINGS_DOC_ROOT_CHANGE', { value: normalized });
    pulseConfirm(this);
  });
})();

// ── Lenke til nye saker ────────────────────────────
function renderCaseSourceLinks() {
  var src = loadCaseSource();
  ['case-source-link-home', 'case-source-link-cases'].forEach(function(id) {
    var a = document.getElementById(id);
    if (!a) return;
    a.hidden = !src.url;
    if (src.url) {
      a.href = src.url;
      a.title = caseSourceTitle(src);
      a.setAttribute('aria-label', caseSourceTitle(src));
    } else {
      a.removeAttribute('href');
    }
  });
  ['fd-open-home', 'fd-open-cases'].forEach(function(id) {
    var b = document.getElementById(id);
    if (b) b.hidden = !src.url;
  });
}
function _caseSourceFillInputs() {
  var src = loadCaseSource();
  var u = document.getElementById('input-case-source-url');
  var l = document.getElementById('input-case-source-label');
  if (u) u.value = src.url;
  if (l) l.value = src.label;
}
(function() {
  var u = document.getElementById('input-case-source-url');
  var l = document.getElementById('input-case-source-label');
  var err = document.getElementById('case-source-error');
  if (!u || !l) return;
  _caseSourceFillInputs();
  renderCaseSourceLinks();
  function commit(e) {
    var url = normalizeCaseSourceUrl(u.value);
    if (url === null) {
      if (err) err.textContent = 'Lenken må begynne med https://';
      return;
    }
    if (err) err.textContent = '';
    var src = normalizeCaseSource({ url: url, label: l.value });
    u.value = src.url;
    l.value = src.label;
    var cur = loadCaseSource();
    if (cur.url === src.url && cur.label === src.label) return;
    dispatch('SETTINGS_CASE_SOURCE_CHANGE', { value: src });
    if (e) pulseConfirm(e.target);
  }
  u.addEventListener('change', commit);
  l.addEventListener('change', commit);
})();

// ── Produksjonsmål ─────────────────────────────────
(function() {
  var inp = document.getElementById('input-production-goal');
  if (!inp) return;
  if (productionGoal > 0) inp.value = productionGoal;
  inp.addEventListener('change', function() {
    dispatch('SETTINGS_GOAL_CHANGE', { value: parseInt(this.value, 10) });
    pulseConfirm(this);
  });
})();

// ── Påminnelse for saker som ikke er fordelt ───────
(function() {
  var inp = document.getElementById('input-unassigned-reminder');
  if (!inp) return;
  inp.value = String(unassignedReminder);
  inp.addEventListener('change', function() {
    dispatch('SETTINGS_UNASSIGNED_REMINDER_CHANGE', { value: this.value === '' ? NaN : Number(this.value) });
    pulseConfirm(this);
  });
})();

// ── Belegg-horisont ────────────────────────────────
(function() {
  var sel = document.getElementById('input-belegg-horizon');
  if (!sel) return;
  sel.value = String(beleggHorizon);
  sel.addEventListener('change', function() {
    dispatch('SETTINGS_BELEGG_CHANGE', { value: parseInt(this.value, 10) });
    pulseConfirm(this);
  });
})();

// ── Hva teller i belegget ──────────────────────────
function _renderBeleggCountInputs() {
  document.querySelectorAll('[data-belegg-count]').forEach(function(cb) {
    cb.checked = beleggCounts[cb.dataset.beleggCount] === true;
  });
}
(function() {
  _renderBeleggCountInputs();
  document.querySelectorAll('[data-belegg-count]').forEach(function(cb) {
    cb.addEventListener('change', function() {
      dispatch('SETTINGS_BELEGG_COUNTS_CHANGE', { key: this.dataset.beleggCount, value: this.checked });
      // Avvist (f.eks. skrivebeskyttet fane): boksen viser det som faktisk er lagret
      this.checked = beleggCounts[this.dataset.beleggCount] === true;
    });
  });
})();

// ── Frister (måneder som foreslås i dialogene) ─────
function _renderDeadlineInputs() {
  document.querySelectorAll('[data-dl-key]').forEach(function(inp) {
    var k = inp.dataset.dlKey;
    inp.value = String(deadlines[k]);
    inp.placeholder = String(DEADLINE_DEFAULTS[k]);
  });
  document.querySelectorAll('[data-op-plan-key]').forEach(function(inp) {
    var k = inp.dataset.opPlanKey;
    inp.value = String(opPlan[k]);
    inp.placeholder = String(OP_PLAN_DEFAULTS[k]);
  });
}
(function() {
  document.querySelectorAll('[data-dl-key]').forEach(function(inp) {
    inp.addEventListener('change', function() {
      var raw = this.value.trim();
      var v = parseInt(raw, 10);
      // Tomt felt = standard; et ugyldig tall avvises og feltet tilbakestilles
      if (raw !== '' && !(v >= 1 && v <= DEADLINE_MAX)) { _renderDeadlineInputs(); return; }
      dispatch('SETTINGS_DEADLINE_CHANGE', { key: this.dataset.dlKey, value: raw === '' ? null : v });
      _renderDeadlineInputs();
      pulseConfirm(this);
    });
  });
  document.querySelectorAll('[data-op-plan-key]').forEach(function(inp) {
    inp.addEventListener('change', function() {
      var raw = this.value.trim();
      var v = parseInt(raw, 10);
      var min = this.dataset.opPlanKey === 'formaliaDays' ? 0 : 1;
      if (raw !== '' && !(v >= min && v <= OP_PLAN_MAX)) { _renderDeadlineInputs(); return; }
      dispatch('SETTINGS_OP_PLAN_CHANGE', { key: this.dataset.opPlanKey, value: raw === '' ? null : v });
      _renderDeadlineInputs();
      pulseConfirm(this);
    });
  });
  var reset = document.getElementById('btn-dl-reset');
  if (reset) reset.addEventListener('click', function() {
    dispatch('SETTINGS_DEADLINE_CHANGE', { key: null });
    dispatch('SETTINGS_OP_PLAN_CHANGE', { key: null });
    _renderDeadlineInputs();
  });
  document.querySelectorAll('[data-goto-settings-tab]').forEach(function(a) {
    a.addEventListener('click', function(e) { e.preventDefault(); showSettingsTab(this.dataset.gotoSettingsTab, true); });
  });
  _renderDeadlineInputs();
})();

// ── Standard per sakstype (varighet + buffer) ──────
function _renderWorkWindowInputs() {
  document.querySelectorAll('[data-ww-key]').forEach(function(inp) {
    var k = inp.dataset.wwKey;
    inp.value = String(workWindows[k]);
    inp.placeholder = String(WORK_WINDOW_DEFAULTS[k]);
  });
  document.querySelectorAll('[data-tb-key]').forEach(function(inp) {
    var k = inp.dataset.tbKey;
    inp.value = String(typeBuffers[k]);
    inp.placeholder = String(TYPE_BUFFER_DEFAULTS[k]);
  });
  document.querySelectorAll('[data-soft-key]').forEach(function(sel) {
    sel.value = planRules.soft[sel.dataset.softKey] ? 'soft' : 'firm';
  });
  var mp = document.getElementById('input-plan-max-postpone');
  if (mp) { mp.value = String(planRules.maxPostpone); mp.placeholder = String(PLAN_RULES_DEFAULTS.maxPostpone); }
  if (fDuration) fDuration.placeholder = 'Standard: ' + workWindows.oppdrag;
}
(function() {
  document.querySelectorAll('[data-ww-key]').forEach(function(inp) {
    inp.addEventListener('change', function() {
      var raw = this.value.trim();
      var v = parseInt(raw, 10);
      // Tomt felt = standard; et ugyldig tall avvises og feltet tilbakestilles
      if (raw !== '' && !(v >= 1 && v <= WORK_WINDOW_MAX)) { _renderWorkWindowInputs(); return; }
      dispatch('SETTINGS_WORK_WINDOW_CHANGE', { key: this.dataset.wwKey, value: raw === '' ? null : v });
      _renderWorkWindowInputs();
      pulseConfirm(this);
    });
  });
  document.querySelectorAll('[data-tb-key]').forEach(function(inp) {
    inp.addEventListener('change', function() {
      var raw = this.value.trim();
      var v = parseInt(raw, 10);
      if (raw !== '' && !(v >= 0 && v <= TYPE_BUFFER_MAX)) { _renderWorkWindowInputs(); return; }
      dispatch('SETTINGS_TYPE_BUFFER_CHANGE', { key: this.dataset.tbKey, value: raw === '' ? null : v });
      _renderWorkWindowInputs();
      pulseConfirm(this);
    });
  });
  document.querySelectorAll('[data-soft-key]').forEach(function(sel) {
    sel.addEventListener('change', function() {
      var soft = Object.assign({}, planRules.soft);
      soft[this.dataset.softKey] = this.value === 'soft';
      dispatch('SETTINGS_PLAN_RULES_CHANGE', { rules: Object.assign({}, planRules, { soft: soft }), toast: '✓ Frist lagret' });
      _renderWorkWindowInputs();
      pulseConfirm(this);
    });
  });
  var mpInp = document.getElementById('input-plan-max-postpone');
  if (mpInp) mpInp.addEventListener('change', function() {
    var raw = this.value.trim();
    var v = parseInt(raw, 10);
    if (raw !== '' && !(v >= 0 && v <= PLAN_POSTPONE_MAX)) { _renderWorkWindowInputs(); return; }
    dispatch('SETTINGS_PLAN_RULES_CHANGE', { rules: Object.assign({}, planRules, { maxPostpone: raw === '' ? PLAN_RULES_DEFAULTS.maxPostpone : v }), toast: '✓ Grense for utsettelse lagret' });
    _renderWorkWindowInputs();
    pulseConfirm(this);
  });
  var reset = document.getElementById('btn-ww-reset');
  if (reset) reset.addEventListener('click', function() {
    dispatch('SETTINGS_WORK_WINDOW_CHANGE', { key: null });
    _renderWorkWindowInputs();
  });
  _renderWorkWindowInputs();
})();

// ── Ferieperioder ──────────────────────────────────
(function() {
  var btnAdd      = document.getElementById('btn-vac-add');
  var btnCancel   = document.getElementById('btn-vac-cancel');
  var btnAddOpen  = document.getElementById('btn-vac-add-open');
  var addForm     = document.getElementById('vac-add-form');
  var inpFrom     = document.getElementById('vac-from');
  var inpTo       = document.getElementById('vac-to');
  var inpLabel    = document.getElementById('vac-label');
  var errEl       = document.getElementById('vac-error');
  if (!btnAdd) return;

  var editIdx = null; // null = legg-til-modus, ellers indeks som redigeres

  _dp.init(inpFrom);
  _dp.init(inpTo);

  function resetForm() {
    editIdx = null;
    inpFrom.value = inpTo.value = inpLabel.value = '';
    if (errEl) errEl.textContent = '';
    btnAdd.textContent = '+ Legg til';
    if (btnCancel) btnCancel.style.display = 'none';
    if (addForm) addForm.style.display = 'none';
  }

  function openForm() {
    if (addForm) addForm.style.display = 'flex';
  }

  // Åpne legg-til-skjema
  if (btnAddOpen && addForm) {
    btnAddOpen.addEventListener('click', function() {
      resetForm();
      openForm();
      if (inpFrom) inpFrom.focus();
    });
  }

  if (btnCancel) btnCancel.addEventListener('click', resetForm);

  btnAdd.addEventListener('click', function() {
    if (errEl) errEl.textContent = '';
    var from  = parseDate(inpFrom.value.trim());
    var to    = parseDate(inpTo.value.trim());
    var label = (inpLabel.value.trim() || 'Ferie');
    if (!from || !isValidDate(inpFrom.value.trim())) { if (errEl) errEl.textContent = 'Ugyldig fra-dato.'; return; }
    if (!to   || !isValidDate(inpTo.value.trim()))   { if (errEl) errEl.textContent = 'Ugyldig til-dato.'; return; }
    if (to < from) { if (errEl) errEl.textContent = 'Til-dato må være etter fra-dato.'; return; }
    var savedIdx = editIdx;
    if (editIdx !== null) {
      dispatch('VACATION_EDIT', { idx: editIdx, from: from, to: to, label: label });
    } else {
      dispatch('VACATION_ADD', { from: from, to: to, label: label });
    }
    resetForm();
    // Skjemaet lukkes, så raden med perioden får pulsen (en ny står sist i vacations)
    var rowBtn = document.querySelector('#vacation-list .btn-vac-edit[data-idx="' +
      (savedIdx !== null ? savedIdx : vacations.length - 1) + '"]');
    pulseConfirm(rowBtn && rowBtn.closest('.vac-status-row'));
  });

  document.getElementById('vacation-list').addEventListener('click', function(e) {
    var delBtn = e.target.closest('.btn-vac-del');
    if (delBtn) { dispatch('VACATION_DELETE', { idx: parseInt(delBtn.dataset.idx, 10) }); return; }
    var editBtn = e.target.closest('.btn-vac-edit');
    if (editBtn) {
      var idx = parseInt(editBtn.dataset.idx, 10);
      var v = vacations[idx];
      if (!v) return;
      editIdx = idx;
      inpFrom.value  = toDisplay(v.from);
      inpTo.value    = toDisplay(v.to);
      inpLabel.value = v.label || '';
      btnAdd.textContent = 'Lagre';
      if (btnCancel) btnCancel.style.display = '';
      openForm();
      inpFrom.focus();
    }
  });
})();

// ── Medlesing ───────────────────────────────────────
// Datofelt → ISO, eller '' når datoen er tom eller ugyldig.
function medlIsoOrEmpty(text) {
  var t = String(text || '').trim();
  return t && isValidDate(t) ? parseDate(t) : '';
}

(function() {
  var btnNew       = document.getElementById('btn-medl-new');
  var btnNewSave   = document.getElementById('btn-medl-new-save');
  var btnNewCancel = document.getElementById('btn-medl-new-cancel');
  var newForm      = document.getElementById('medl-new-form');
  var inpCaseNum   = document.getElementById('medl-new-casenumber');
  var inpSaksb     = document.getElementById('medl-new-saksbehandler');
  var inpSaksbNew  = document.getElementById('medl-new-saksbehandler-name');
  var inpType      = document.getElementById('medl-new-type');
  var inpDate      = document.getElementById('medl-new-date');
  var inpDue       = document.getElementById('medl-new-due');
  var errEl        = document.getElementById('medl-new-error');
  if (!btnNew) return;

  _dp.init(inpDate);
  _dp.init(inpDue);
  // Advarsler (fullført lesing av samme sak, dato frem i tid) må bekreftes:
  // andre klikk på «Opprett likevel» med de samme verdiene oppretter.
  var pendingWarnKey = null;
  function clearWarn() {
    pendingWarnKey = null;
    btnNewSave.textContent = 'Opprett';
  }

  // Saksbehandler velges fra den felles kollegalista (Innstillinger → Medlesere).
  // Fylles på nytt ved fokus, så endringer i lista mens skjemaet står åpent
  // kommer med; valget beholdes hvis det fortsatt finnes.
  function fillSaksbOptions(keep) {
    var prev = keep ? inpSaksb.value : '';
    inpSaksb.innerHTML = '<option value="">— Velg saksbehandler —</option>' +
      medlNewReaderOptions(medleserList).map(function(n) {
        return '<option value="' + esc(n) + '">' + esc(n) + '</option>';
      }).join('') +
      '<option value="' + esc(MEDL_NEW_OPTION) + '">+ Ny saksbehandler…</option>';
    inpSaksb.value = prev;
    if (inpSaksb.selectedIndex < 0) inpSaksb.value = '';
    if (!keep) inpSaksbNew.value = '';
    inpSaksbNew.style.display = inpSaksb.value === MEDL_NEW_OPTION ? '' : 'none';
  }

  inpSaksb.addEventListener('focus', function() { fillSaksbOptions(true); });

  inpSaksb.addEventListener('change', function() {
    var isNew = inpSaksb.value === MEDL_NEW_OPTION;
    inpSaksbNew.style.display = isNew ? '' : 'none';
    if (isNew) inpSaksbNew.focus();
  });

  function resetNewForm() {
    inpCaseNum.value = '';
    fillSaksbOptions();
    inpType.value = 'normal';
    inpDate.value = toDisplay(todayStr());
    inpDue.value = '';
    clearWarn();
    if (errEl) errEl.textContent = '';
    newForm.style.display = 'none';
  }

  btnNew.addEventListener('click', function() {
    resetNewForm();
    newForm.style.display = 'flex';
    inpCaseNum.focus();
  });
  btnNewCancel.addEventListener('click', resetNewForm);

  btnNewSave.addEventListener('click', function() {
    if (errEl) errEl.textContent = '';
    var caseNumber    = inpCaseNum.value.trim();
    var pick          = resolveMedlReaderPick(medleserList, inpSaksb.value, inpSaksbNew.value, MEDL_NEW_OPTION);
    var fields = { caseNumber: caseNumber, date: medlIsoOrEmpty(inpDate.value), due: medlIsoOrEmpty(inpDue.value) };
    var check = checkMedlesingFields(fields, medlesing, todayStr());
    if (!check.error && pick.error) check.error = pick.error;
    if (check.error) { clearWarn(); errEl.textContent = check.error; return; }
    var key = JSON.stringify([fields, pick.name, inpType.value]);
    if (check.warnings.length && pendingWarnKey !== key) {
      pendingWarnKey = key;
      errEl.textContent = '⚠ ' + check.warnings.join(' ') + ' Klikk «Opprett likevel» for å fortsette.';
      btnNewSave.textContent = 'Opprett likevel';
      return;
    }
    dispatch('MEDLESING_CREATE', { caseNumber: caseNumber, saksbehandler: pick.name, addToList: pick.addToList, type: inpType.value, date: fields.date, due: fields.due });
    resetNewForm();
  });

  document.getElementById('medl-tbody').addEventListener('click', function(e) {
    var row = e.target.closest('.medl-row');
    if (row) navigateTo('medlesing/' + row.dataset.id);
  });

  document.getElementById('medl-back-link').addEventListener('click', function(e) {
    e.preventDefault();
    navigateTo('medlesing');
  });

  document.getElementById('medl-phases').addEventListener('change', function(e) {
    var cb = e.target.closest('.medl-checkbox');
    if (!cb || !activeMedlesingId) return;
    dispatch('MEDLESING_ITEM_TOGGLE', { id: activeMedlesingId, itemId: cb.dataset.itemId, checked: cb.checked });
  });

  document.getElementById('medl-d-type').addEventListener('change', function(e) {
    if (!activeMedlesingId) return;
    dispatch('MEDLESING_TYPE_CHANGE', { id: activeMedlesingId, type: e.target.value });
  });

  // Notatet lagres mens du skriver (kort pause), og straks når feltet
  // forlates eller siden lukkes, så ingenting går tapt.
  var notatEl = document.getElementById('medl-d-notat');
  var notatTimer = null, notatFor = null;
  function flushNotat() {
    clearTimeout(notatTimer); notatTimer = null;
    if (!notatFor) return;
    var id = notatFor; notatFor = null;
    dispatch('MEDLESING_NOTAT_CHANGE', { id: id, notat: notatEl.value });
  }
  notatEl.addEventListener('input', function() {
    if (!activeMedlesingId) return;
    if (notatFor && notatFor !== activeMedlesingId) flushNotat();
    notatFor = activeMedlesingId;
    clearTimeout(notatTimer);
    notatTimer = setTimeout(flushNotat, 400);
  });
  notatEl.addEventListener('change', flushNotat);
  notatEl.addEventListener('blur', flushNotat);
  window.addEventListener('pagehide', flushNotat);
  window.addEventListener('beforeunload', flushNotat);

  // Saksnummer, saksbehandler, dato og frist rettes i detaljvisningen
  function editMedl(changes) {
    if (!activeMedlesingId) return;
    dispatch('MEDLESING_EDIT', { id: activeMedlesingId, changes: changes });
  }
  var dCase = document.getElementById('medl-d-casenumber');
  var dSaksb = document.getElementById('medl-d-saksbehandler');
  var dSaksbNew = document.getElementById('medl-d-saksbehandler-name');
  var dDate = document.getElementById('medl-d-date');
  var dDue = document.getElementById('medl-d-due');
  _dp.init(dDate);
  _dp.init(dDue);
  dCase.addEventListener('change', function() { editMedl({ caseNumber: dCase.value }); });
  dDate.addEventListener('change', function() { editMedl({ date: medlIsoOrEmpty(dDate.value) }); });
  dDue.addEventListener('change', function() { editMedl({ due: medlIsoOrEmpty(dDue.value) }); });
  dSaksb.addEventListener('change', function() {
    if (dSaksb.value === MEDL_NEW_OPTION) { dSaksbNew.style.display = ''; dSaksbNew.focus(); return; }
    dSaksbNew.style.display = 'none';
    editMedl({ saksbehandler: dSaksb.value });
  });
  dSaksbNew.addEventListener('change', function() {
    var pick = resolveMedlReaderPick(medleserList, MEDL_NEW_OPTION, dSaksbNew.value, MEDL_NEW_OPTION);
    if (pick.error) { showToast('✗ ' + pick.error, true); return; }
    editMedl({ saksbehandler: pick.name, addToList: pick.addToList });
  });

  // Hjem: «Medlesing – frist snart» åpner lesingen
  var dueBox = document.getElementById('home-medl-due-list');
  if (dueBox) dueBox.addEventListener('click', function(e) {
    var row = e.target.closest('.home-medl-due-row');
    if (row) navigateTo('medlesing/' + row.dataset.id);
  });

  document.getElementById('btn-medl-complete').addEventListener('click', function() {
    if (!activeMedlesingId) return;
    dispatch('MEDLESING_COMPLETE_TOGGLE', { id: activeMedlesingId });
  });

  document.getElementById('btn-medl-delete').addEventListener('click', function() {
    if (activeMedlesingId) openConfirm(activeMedlesingId, 'medlesing');
  });
})();

// ── Nullstill statistikk ───────────────────────────
document.getElementById('btn-reset-stats').addEventListener('click', function() { openBackdrop('reset-backdrop'); });
document.getElementById('btn-reset-cancel').addEventListener('click', function() { closeBackdrop('reset-backdrop'); });
document.getElementById('reset-backdrop').addEventListener('click', function(e) { if (e.target === this) closeBackdrop('reset-backdrop'); });
document.getElementById('btn-reset-confirm').addEventListener('click', function() {
  dispatch('STATS_RESET');
});

