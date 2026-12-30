// ════════════════════════════════════════════════════════════════════════════
// SEKSJON 4 · APPSTATE
// Sentralt in-memory state-objekt + dispatch()
// All levende applikasjonstilstand lever her
// ════════════════════════════════════════════════════════════════════════════

// ── Tilstand ───────────────────────────────────────
var activePage = 'hjem';
var sortCol    = 'daysUntil';
var sortDir    = 1;
var tagFilter  = '';

// ── AppState ───────────────────────────────────────
// Sentralt state-objekt. Løse variabler over vil gradvis konsolideres hit.
var AppState = {
  get cases()          { return cases; },
  set cases(v)         { cases = v; },
  get stats()          { return stats; },
  get vacations()      { return vacations; },
  get activePage()     { return activePage; },
  set activePage(v)    { activePage = v; },
  get activeSakId()    { return activeSakId; },
  set activeSakId(v)   { activeSakId = v; },
  get medlesing()       { return medlesing; },
  set medlesing(v)      { medlesing = v; },
  get activeMedlesingId(){ return activeMedlesingId; },
  set activeMedlesingId(v){ activeMedlesingId = v; },
  get undoSnapshot()   { return undoSnapshot; },
  set undoSnapshot(v)  { undoSnapshot = v; },
  get settings() {
    return {
      goal:     productionGoal,
      belegg:   beleggHorizon,
      buffer:   typeBuffers,
      docRoot:  loadDocRoot()
    };
  },
  ui: {
    get drawerCollapsed() { return loadDrawerCollapsed(); },
    get tagFilter()       { return tagFilter; },
    set tagFilter(v)      { tagFilter = v; }
  }
};

// ── dispatch() ─────────────────────────────────────
// Alle handlinger går via dispatch() — wrapperen (se sikkerhetskopi-seksjonen)
// stempler lagringstidspunktet og planlegger sikkerhetskopi og skriving av
// arbeidsfilen etter hver handling.
function dispatch(action, payload) {
  // Kun lesing (en annen fane skriver): bare visningshandlinger kjører, så
  // minnet aldri glir fra det som er lagret
  if (isReadOnlyTab() && !readOnlyAllowsAction(action)) { onReadOnlyWriteBlocked(); return; }
  if (undoInvalidatedBy(undoSnapshot, action, payload)) dropUndo();
  // Et forslag fra «Planlegg» gjelder dataene slik de var; endres noe annet,
  // forkastes det (valgene i menyen regner det bare ut på nytt)
  if (_planPreview && action !== 'SETTINGS_PLAN_RULES_CHANGE' && action !== 'CASES_PLAN_APPLY') planEnd();
  // Handlinger som endrer én sak merker raden for bevegelse i lista (07-ui-nav-lists.js)
  if (ROW_MARK_ACTIONS.indexOf(action) !== -1 && payload) markRow(payload.id);
  // Merket gjelder bare denne handlingen, også om handleren kaster
  try { _dispatch(action, payload); } finally { _rowMark = null; }
  if (isReadOnlyTab()) return;
  _wfStampSaved();
  scheduleAutoBackup();
  scheduleWorkFileWrite();
  noteSaved();
  pdStorageCheck(false);
}

function savedLabelText(d) {
  return 'Lagret ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

// Alt lagres stille og umiddelbart. Indikatoren er der bare for å bekrefte at
// det faktisk skjedde — uten å be om oppmerksomhet. Den toner ut igjen: blir
// den stående, viser den etter hvert et klokkeslett som ikke lenger sier noe
// om det du nettopp gjorde.
var SAVED_VISIBLE_MS = 4000;
var _savedHideTimer = null;
function noteSaved() {
  var el = document.getElementById('sak-saved');
  if (!el || activePage !== 'sak') return;
  el.textContent = savedLabelText(new Date());
  el.classList.add('is-on');
  clearTimeout(_savedHideTimer);
  _savedHideTimer = setTimeout(function() { el.classList.remove('is-on'); }, SAVED_VISIBLE_MS);
}

// ── Handlingstyper ─────────────────────────────────
// Hver handling har sin funksjon (payload, handlingstype); _dispatch slår opp i tabellen.

function act_CASE_STATUS_CHANGE(payload) {
  var id        = payload.id;
  var toStatus  = payload.toStatus;
  var logType   = payload.logType || null;
  var newDueDate = payload.newDueDate || null;
  var theCase   = cases.find(function(c) { return c.id === id; });
  if (!theCase) return;
  var fromStatus = theCase.status;
  // Oppdater state. Stikkord fra avslutningsdialogen følger med i samme
  // endring, så «Angre» tar dem også.
  var patch = statusChangePatch(toStatus, payload.outcome, newDueDate);
  // OP-saker: fasens frist foreslås på nytt (opStatusPatch)
  if (isOpCase(theCase)) Object.assign(patch, opStatusPatch(theCase, toStatus, payload.outcome));
  if (typeof payload.tags === 'string') patch.tags = payload.tags;
  patch.history = appendHistory(theCase, fromStatus, toStatus);
  // «Svar mottatt»: mottaksdato og hva som kom inn følger overgangen
  var respExtra = sanitizeResponseExtra(payload.historyExtra);
  if (respExtra) {
    var last = patch.history.length - 1;
    patch.history[last] = Object.assign({}, patch.history[last], respExtra);
  }
  AppState.undoSnapshot = undoPatchSnapshot(theCase, patch, { activeCase: activeCase, medlLog: medlLog });
  AppState.cases = cases.map(function(c) {
    return c.id === id ? Object.assign({}, c, patch) : c;
  });
  // Persister
  saveCases();
  // Rundeøyeblikksbilder i saksdetaljene (eneste krok); «Angre» tar dem tilbake
  var roundsBefore = applyRoundsTransition(theCase, fromStatus, toStatus, patch, respExtra);
  if (roundsBefore) {
    AppState.undoSnapshot.roundsBefore = roundsBefore;
    AppState.undoSnapshot.roundsCaseId = id;
  }
  if (logType) AppState.undoSnapshot.logIds.push(logEvent(logType, theCase.caseNumber, theCase.title));
  // Render
  render();
  if (activeSakId === id) renderSak(id);
  showUndoToast('Sak ' + AppState.undoSnapshot.label + ' flyttet');
  return;
}

function act_MEDL_SEND(payload) {
  var mc = cases.find(function(c) { return c.id === payload.id; });
  if (!canSendToMedleser(mc) || !payload.reader) return;
  // En ny utsending fjerner «Pågår» fra saken; å rette en åpen gjør det ikke.
  // Angre-steget for en tidligere handling skal heller ikke sette den tilbake.
  if (!openMedlFor(medlLog, mc.id)) {
    if (activeCase && activeCase.id === mc.id) { activeCase = null; saveActiveCase(null); }
    var snap = AppState.undoSnapshot;
    if (snap && snap.activeCase && snap.activeCase.id === mc.id) snap.activeCase = null;
  }
  medlLog = sendToMedleser(medlLog, mc, payload.reader, payload.sent, uid());
  saveMedlLog(medlLog);
  render();
  return;
}

function act_MEDL_SET(payload) {
  // Fra «Rediger sak». Et nytt navn skrevet inn der legges også på lista.
  var sc = cases.find(function(c) { return c.id === payload.id; });
  if (!isApplication(sc)) return;
  var reader = sanitizeText(payload.reader || '').trim();
  if (reader && payload.addToList) {
    medleserList = addMedleser(medleserList, reader);
    saveMedleserList(medleserList);
  }
  var nextLog = setCaseMedlesing(medlLog, sc, reader, payload.date, uid());
  if (nextLog !== medlLog) { medlLog = nextLog; saveMedlLog(medlLog); }
  render();
  return;
}

function act_MEDL_RETURN(payload) {
  medlLog = returnFromMedleser(medlLog, payload.id, todayStr());
  saveMedlLog(medlLog);
  render();
  return;
}

function act_MEDLESER_ADD(payload) {
  medleserList = addMedleser(medleserList, sanitizeText(payload.name));
  saveMedleserList(medleserList);
  render();
  return;
}

function act_MEDLESER_TOGGLE(payload) {
  medleserList = medleserList.map(function(m, i) { return i === payload.idx ? { name: m.name, active: !m.active } : m; });
  saveMedleserList(medleserList);
  render();
  return;
}

function act_MEDLESER_DELETE(payload) {
  // Statistikken ligger i loggen og blir stående.
  medleserList = medleserList.filter(function(m, i) { return i !== payload.idx; });
  saveMedleserList(medleserList);
  render();
  return;
}

function act_ACTIVE_CASE_TOGGLE(payload) {
  var target = cases.find(function(c) { return c.id === payload.id; });
  if (!canBeActiveCase(target)) return;
  activeCase = toggleActiveCase(activeCase, payload.id, new Date().toISOString());
  saveActiveCase(activeCase);
  render();
  return;
}

function act_CASE_UNASSIGNED_SET(payload) {
  var target = cases.find(function(c) { return c.id === payload.id; });
  if (!canBeUnassigned(target)) return;
  var uPatch = unassignedPatch(target, !!payload.value, new Date().toISOString());
  AppState.cases = cases.map(function(c) {
    return c.id === payload.id ? Object.assign({}, c, uPatch) : c;
  });
  saveCases();
  render();
  showToast(payload.value ? 'Sak ' + target.caseNumber + ' markert som ikke fordelt' : '✓ Sak ' + target.caseNumber + ' er fordelt til deg');
  return;
}

function act_NAV_GO(payload) {
  navigateTo(payload.page, payload.addToHistory !== false);
  return;
}

function act_CASE_CREATE(payload) {
  var p = payload;
  var newCase = {
    id: uid(), caseNumber: sanitizeText(p.caseNumber), dueDate: p.dueDate,
    status: p.status, title: sanitizeText(p.title),
    notes: sanitizeText(p.notes || ''), tags: normaliseTags(p.tags || ''),
    type: p.type || 'sak', createdAt: new Date().toISOString(),
    history: [{ type: 'status', date: new Date().toISOString(), from: null, to: p.status }]
  };
  if (p.duration) newCase.duration = p.duration;
  if (p.caseBuffer != null && isApplication(newCase)) newCase.caseBuffer = p.caseBuffer;
  // OP-sak: saksdataene fra dialogen; en frist skrevet inn der er satt for hånd
  if (isOpCase(newCase)) {
    newCase.op = Object.assign(normalizeOp(p.op), { dueManual: !!p.dueDate });
    newCase.dueDate = opSyncDue(newCase);
  }
  if (p.unassigned) Object.assign(newCase, unassignedPatch(newCase, true, newCase.createdAt));
  if (p.hasPriority && isApplication(newCase)) newCase.hasPriority = true;
  AppState.cases = cases.concat([newCase]);
  saveCases();
  if (p.filingDate || p.priorityDate) {
    var newData = defaultSakData(0);
    newData.filingDate = p.filingDate || '';
    newData.priorityDate = p.priorityDate || '';
    saveSakData(newCase.id, newData);
  }
  render();
  return;
}

function act_CASE_EDIT(payload) {
  var p = payload;
  AppState.cases = cases.map(function(c) {
    if (c.id !== p.id) return c;
    var patch = { caseNumber: sanitizeText(p.caseNumber), dueDate: p.dueDate, title: sanitizeText(p.title),
                  notes: sanitizeText(p.notes || ''), tags: normaliseTags(p.tags || ''),
                  type: p.type || c.type, caseBuffer: p.caseBuffer != null ? p.caseBuffer : null };
    if (p.type === 'oppdrag') { patch.status = p.status || 'ny'; patch.duration = p.duration; patch.caseBuffer = null; }
    else if (p.type === 'op') {
      // Fasen og OP-dataene endres på sakssiden; dialogen endrer nummer,
      // tittel, notater, stikkord, eget vindu og fasens frist.
      // Bufferen er planen for Avgjørelse (dra i tidslinjen) og beholdes
      patch.status = c.status; patch.duration = p.duration; patch.caseBuffer = c.caseBuffer != null ? c.caseBuffer : null;
      var opUpd = opApplyUpdate(c, p.dueDate !== c.dueDate ? { dueDate: p.dueDate } : {});
      if (opUpd) { patch.op = opUpd.op; patch.dueDate = opUpd.dueDate; }
    }
    else                      { patch.status = p.status;  delete patch.duration; }
    patch.outcome = normaliseOutcome(patch.status, c.outcome);
    Object.assign(patch, unassignedPatch(Object.assign({}, c, patch), !!p.unassigned, new Date().toISOString()));
    Object.assign(patch, priorityPatch(Object.assign({}, c, patch), !!p.hasPriority));
    // Record frist change in history if dueDate changed
    var histPatch = {};
    if (patch.dueDate !== c.dueDate) {
      histPatch.history = appendHistory(c, null, null, 'frist', c.dueDate, patch.dueDate);
    }
    return Object.assign({}, c, patch, histPatch);
  });
  saveCases();
  // Innleverings- og prioritetsdatoen ligger i saksdetaljene (pt_sak_*),
  // ikke i cases[]
  if (p.type !== 'oppdrag' && p.type !== 'op' && typeof p.filingDate === 'string') {
    var editData = loadSakData(p.id) || defaultSakData(0);
    var priorityDate = typeof p.priorityDate === 'string' ? p.priorityDate : (editData.priorityDate || '');
    if ((editData.filingDate || '') !== p.filingDate || (editData.priorityDate || '') !== priorityDate) {
      var prevApp = { filingDate: editData.filingDate, priorityDate: editData.priorityDate };
      editData.filingDate = p.filingDate;
      editData.priorityDate = priorityDate;
      saveSakData(p.id, editData);
      ensureSakDocs(editData);
      applyAutoDocFlags(p.id, editData, editData.docs, prevApp, { notify: true });
    }
  }
  render();
  return;
}

function act_CASE_DELETE(payload) {
  var theCase = cases.find(function(c) { return c.id === payload.id; });
  var rawSak = null;
  try { rawSak = localStorage.getItem(sakKey(payload.id)); } catch(e) { console.warn('PatentDesk: saksdata kunne ikke leses; angre gjenoppretter ikke detaljene', e && e.name); }
  if (!theCase) return;
  AppState.undoSnapshot = {
    mode: 'reinsert', caseId: payload.id, index: cases.indexOf(theCase),
    before: Object.assign({}, theCase), logIds: [],
    label: theCase.caseNumber,
    sakId: payload.id,
    sakData: rawSak,
    activeCase: activeCase,
    medlLog: medlLog
  };
  AppState.cases = cases.filter(function(c) { return c.id !== payload.id; });
  try { pdRemoveItem(sakKey(payload.id)); } catch(e) { /* foreldreløse nøkler ryddes ved oppstart */ }
  saveCases();
  render();
  showUndoToast('Sak ' + AppState.undoSnapshot.label + ' slettet');
  return;
}

function act_CASE_UNDO() {
  if (!undoSnapshot) return;
  // Bare det handlingen endret tas tilbake — endringer på andre saker
  // mens «Angre» sto framme, blir stående.
  cases  = casesAfterUndo(cases, undoSnapshot);
  stats  = Object.assign({}, stats, { log: statsLogAfterUndo(stats.log, undoSnapshot.logIds) });
  // Gjenopprett saksdetaljer som ble fjernet ved sletting
  if (undoSnapshot.sakId && undoSnapshot.sakData != null) {
    lsSetSafe(sakKey(undoSnapshot.sakId), undoSnapshot.sakData);
  }
  // Fjernede krav settes tilbake; resten av saksdetaljene blir som de er
  if (undoSnapshot.mode === 'docs') {
    _mhEditing = {}; // radene kan ha fått andre plasser
    var dsData = loadSakData(undoSnapshot.caseId);
    if (dsData) {
      dsData.docs = undoSnapshot.before.docs;
      dsData.claims = undoSnapshot.before.claims;
      saveSakData(undoSnapshot.caseId, dsData);
    }
  }
  if (undoSnapshot.mode === 'classes') {
    var clData = loadSakData(undoSnapshot.caseId);
    if (clData) { clData.classes = undoSnapshot.before.classes; saveSakData(undoSnapshot.caseId, clData); }
  }
  if (undoSnapshot.mode === 'claims') {
    var ccData = loadSakData(undoSnapshot.caseId);
    if (ccData) {
      ccData.numClaims = undoSnapshot.before.numClaims;
      ccData.claims = undoSnapshot.before.claims;
      saveSakData(undoSnapshot.caseId, ccData);
    }
  }
  // «Flytt hele notatet til Intern»: det interne notatet settes tilbake
  if (undoSnapshot.sakNotesBefore !== undefined) {
    var snData = loadSakData(undoSnapshot.caseId);
    if (snData) { snData.sakNotes = undoSnapshot.sakNotesBefore; saveSakData(undoSnapshot.caseId, snData); }
  }
  // Statusendring: bare rundene settes tilbake, resten av saksdetaljene står
  if (undoSnapshot.roundsCaseId) {
    var rdData = loadSakData(undoSnapshot.roundsCaseId);
    if (rdData) {
      rdData.rounds = roundsAfterUndo(roundsOf(rdData), undoSnapshot);
      saveSakData(undoSnapshot.roundsCaseId, rdData);
    }
  }
  activeCase = activeCaseAfterUndo(undoSnapshot, activeCase);
  saveActiveCase(activeCase);
  medlLog = medlLogAfterUndo(undoSnapshot.medlLog, medlLog);
  saveMedlLog(medlLog);
  // Medlesing du gjør for andre: posten slik den var (opprettet → fjernet)
  if (undoSnapshot.mode === 'medlesing') {
    medlesing = medlesingAfterUndo(medlesing, undoSnapshot);
    saveMedlesing(medlesing);
  }
  AppState.undoSnapshot = null;
  saveCases(); saveStats();
  render();
  if (typeof kkRefreshCited === 'function') kkRefreshCited();
  showToast('✓ Handling angret');
  return;
}

function act_CASE_COMPLETE(payload) {
  // Håndteres av runStatusTransition; rutes hit som CASE_STATUS_CHANGE
  dispatch('CASE_STATUS_CHANGE', payload);
  return;
}

function act_OP_UPDATE(payload) {
  // OP-dataene fra sakssiden: ett eller flere felt (se opApplyUpdate)
  var ouCase = cases.find(function(c) { return c.id === payload.id; });
  var ouPatch = opApplyUpdate(ouCase, payload.changes);
  if (!ouPatch) { if (isOpCase(ouCase)) showToast('✗ Inndatoen er obligatorisk — skriv inn en gyldig dato', true); return; }
  if (ouPatch.dueDate !== ouCase.dueDate) {
    ouPatch.history = appendHistory(ouCase, null, null, 'frist', ouCase.dueDate, ouPatch.dueDate);
  }
  // «✓ Bekreft» (payload.undo) får ett angresteg; andre OP-endringer er som før
  if (payload.undo) AppState.undoSnapshot = undoPatchSnapshot(ouCase, ouPatch, { activeCase: activeCase, medlLog: medlLog });
  AppState.cases = cases.map(function(c) { return c.id === payload.id ? Object.assign({}, c, ouPatch) : c; });
  saveCases();
  render();
  if (activeSakId === payload.id) renderSak(payload.id);
  if (payload.undo) showUndoToast('Frist bekreftet for ' + ouCase.caseNumber);
  return;
}

function act_CASE_COMPLETE_OPPDRAG(payload) {
  var id = payload.id;
  var theCase = cases.find(function(c) { return c.id === id; });
  if (!theCase) return;
  var opPatch = { status: 'avsluttet', history: appendHistory(theCase, theCase.status, 'avsluttet') };
  AppState.undoSnapshot = undoPatchSnapshot(theCase, opPatch, { activeCase: activeCase, medlLog: medlLog });
  AppState.cases = cases.map(function(c) {
    return c.id === id ? Object.assign({}, c, opPatch) : c;
  });
  saveCases();
  AppState.undoSnapshot.logIds.push(logEvent('oppdrag', theCase.caseNumber, theCase.title));
  render();
  showUndoToast('Oppdrag ' + theCase.caseNumber + ' avsluttet');
  return;
}

function act_CASE_FIELD_UPDATE(payload) {
  var id = payload.id; var patch = payload.patch;
  var histPatch = {};
  if (patch.dueDate !== undefined) {
    var prev = (cases.find(function(c) { return c.id === id; }) || {}).dueDate;
    if (prev !== patch.dueDate) {
      histPatch = { history: appendHistory(cases.find(function(c){ return c.id===id; }) || {}, null, null, 'frist', prev, patch.dueDate) };
    }
  }
  AppState.cases = cases.map(function(c) {
    return c.id === id ? Object.assign({}, c, patch, histPatch) : c;
  });
  saveCases();
  return;
}

function act_SAK_DURATION_CHANGE(payload) {
  AppState.cases = cases.map(function(c) {
    return c.id === payload.id ? Object.assign({}, c, { duration: payload.value }) : c;
  });
  saveCases();
  return;
}

function act_SAK_CLAIM_COUNT_CHANGE(payload) {
  var id = payload.id;
  var data = loadSakData(id) || defaultSakData(0);
  // Fjernes krav med innhold, kan det angres: kravene som var, tas vare på.
  if (payload.undoable) {
    var ccCase = cases.find(function(c) { return c.id === id; });
    AppState.undoSnapshot = {
      mode: 'claims', caseId: id, logIds: [], label: ccCase ? ccCase.caseNumber : '',
      before: { numClaims: data.numClaims, claims: JSON.parse(JSON.stringify(data.claims || [])) },
      activeCase: activeCase, medlLog: medlLog
    };
  }
  data.numClaims = payload.count;
  ensureClaims(data);
  saveSakData(id, data);
  renderSakAssessment(data);
  // «→ nå krav / → strøket» i innvendingene følger kravlista
  var ccResCase = cases.find(function(c) { return c.id === id; });
  if (ccResCase && activeSakId === id) renderSakResponse(ccResCase, data);
  if (payload.undoable) showUndoToast(payload.toast || 'Krav fjernet');
  return;
}

function act_CLAIM_MAPPING_CHANGE(payload) {
  // Kravkobling på ett krav. Tømmes eller overskrives en vurdering, kan
  // det angres; kravlista som var, tas vare på (som ved færre krav).
  var cmCase = cases.find(function(c) { return c.id === payload.id; });
  var cmData = loadSakData(payload.id);
  if (!cmCase || !cmData || !Array.isArray(cmData.claims)) return;
  var cmRound = mappingRound(cmCase, roundsOf(cmData));
  if (!cmRound) return;
  var cmIdx = cmData.claims.findIndex(function(c) { return c && c.num === payload.claimNum; });
  if (cmIdx === -1) return;
  var cmOld = cmData.claims[cmIdx];
  var cmRes = applyClaimChange(cmOld, payload.mapping, cmRound, cmData.docs || []);
  if (cmRes.lost) {
    AppState.undoSnapshot = {
      mode: 'claims', caseId: payload.id, logIds: [], label: cmCase.caseNumber || '',
      before: { numClaims: cmData.numClaims, claims: JSON.parse(JSON.stringify(cmData.claims)) },
      activeCase: activeCase, medlLog: medlLog
    };
  }
  var before = claimShownValues(cmData.claims);
  cmData.claims = cmData.claims.slice();
  cmData.claims[cmIdx] = cmRes.claim;
  saveSakData(payload.id, cmData);
  if (activeSakId === payload.id) {
    if (!claimVerdictsEqual(cmOld, cmRes.claim)) {
      renderSakAssessment(cmData);
      lightClaimCascade(payload.id, before, cmData.claims, payload.claimNum);
    } else if (!payload.quiet) renderClaimRows(cmData, [payload.claimNum]);
    renderSakResponse(cmCase, cmData);
  }
  if (cmRes.lost) showUndoToast('Krav ' + payload.claimNum + ': vurderingen er endret');
  return;
}

function act_CLAIM_MAPPING_SAME_REST(payload) {
  // «Samme nummer for resten»: mange krav på én gang, så det kan alltid angres
  var srCase = cases.find(function(c) { return c.id === payload.id; });
  var srData = loadSakData(payload.id);
  if (!srCase || !srData || !Array.isArray(srData.claims)) return;
  var srRound = mappingRound(srCase, roundsOf(srData));
  if (!srRound) return;
  var srRes = applySameNumberRest(srData.claims, srRound, srData.docs || []);
  if (!srRes.count) return;
  AppState.undoSnapshot = {
    mode: 'claims', caseId: payload.id, logIds: [], label: srCase.caseNumber || '',
    before: { numClaims: srData.numClaims, claims: JSON.parse(JSON.stringify(srData.claims)) },
    activeCase: activeCase, medlLog: medlLog
  };
  srData.claims = srRes.claims;
  saveSakData(payload.id, srData);
  if (activeSakId === payload.id) {
    renderSakAssessment(srData);
    renderSakResponse(srCase, srData);
  }
  showUndoToast(srRes.count + ' krav satt til samme nummer' + (srRes.lost ? '. Vurderingene er tømt' : ''));
  return;
}

function act_OBJECTION_STATE_SET(payload) {
  // Vurdering av én (gruppert) innvending i runden saken er i nå
  var osCase = cases.find(function(c) { return c.id === payload.id; });
  if (!isApplication(osCase) || osCase.status !== 'viderebehandling') return;
  if (payload.round !== examinationRound(osCase) || OBJECTION_STATES.indexOf(payload.state) === -1) return;
  var osData = loadSakData(payload.id);
  if (!osData) return;
  osData.objectionStates = objectionStatesAfterSet(objectionStatesOf(osData), payload.round, payload.objIds, payload.state);
  if (!Object.keys(osData.objectionStates).length) delete osData.objectionStates;
  saveSakData(payload.id, osData);
  if (activeSakId === payload.id) renderSakResponse(osCase, osData);
  return;
}

function act_OBJECTION_ADD(payload) {
  // Egen innvending: reist i runde k («Ny i denne runden») eller i brev L
  var oaCase = cases.find(function(c) { return c.id === payload.id; });
  if (!isApplication(oaCase) || oaCase.status !== 'viderebehandling') return;
  var oaData = loadSakData(payload.id);
  if (!oaData) return;
  var oaRound = objectionRound(oaCase, roundsOf(oaData));
  if (!oaRound) return;
  var oaList = objectionsOf(oaData);
  if (oaList.length >= OBJECTION_MAX_MANUAL) { showToast('✗ Maks ' + OBJECTION_MAX_MANUAL + ' egne innvendinger', true); return; }
  var oaObj = makeManualObjection(payload.text, payload.isNew ? examinationRound(oaCase) : oaRound.n,
    oaList.map(function(o) { return o && o.id; }), Date.now(), Math.random);
  if (!oaObj) return;
  oaData.objections = oaList.concat([oaObj]);
  saveSakData(payload.id, oaData);
  if (activeSakId === payload.id) renderSakResponse(oaCase, oaData, { closeForm: true });
  return;
}

function act_OBJECTION_DELETE(payload) {
  var odCase = cases.find(function(c) { return c.id === payload.id; });
  if (!isApplication(odCase) || odCase.status !== 'viderebehandling') return;
  var odData = loadSakData(payload.id);
  if (!odData) return;
  var odOut = objectionsAfterDelete(odData, payload.objId);
  if (!odOut.objections.length) delete odOut.objections;
  if (!Object.keys(odOut.objectionStates).length) delete odOut.objectionStates;
  saveSakData(payload.id, odOut);
  if (activeSakId === payload.id) renderSakResponse(odCase, odOut);
  return;
}

function act_ROUND_BACKFILL(payload) {
  // «Lagre nåværende vurdering som runde N»: bare når saken er forbi et
  // brev og ikke har noen runder som kan vises
  var bfCase = cases.find(function(c) { return c.id === payload.id; });
  if (!bfCase) return;
  var bfData = loadSakData(payload.id) || defaultSakData(0);
  if (!canBackfillRound(bfCase, visibleRounds(bfCase, roundsOf(bfData)))) return;
  var bfView = ensureClaims(Object.assign({}, bfData, { claims: Array.isArray(bfData.claims) ? bfData.claims.slice() : [] }));
  bfData.rounds = [backfillRound(bfCase, bfView)];
  saveSakData(payload.id, bfData);
  if (activeSakId === payload.id) renderSak(payload.id);
  showToast('✓ Vurderingen er lagret som runde ' + bfData.rounds[0].n);
  return;
}

function act_SAK_FILING_DATE_CHANGE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  var prevApp = { filingDate: data.filingDate, priorityDate: data.priorityDate };
  data.filingDate = payload.date;
  saveSakData(payload.id, data);
  ensureSakDocs(data);
  applyAutoDocFlags(payload.id, data, data.docs, prevApp, { notify: true });
  return;
}

function act_CLAIM_TOGGLE(payload) {
  var id = payload.id; var claimNum = payload.claimNum; var field = payload.field;
  var data = loadSakData(id) || defaultSakData(0);
  var claim = data.claims.find(function(c) { return c.num === claimNum; });
  if (!claim) return;
  var before = claimShownValues(data.claims);
  if (field === 'formal') {
    setClaimFormal(claim, triToggleFormal(claim.formal));
  } else {
    // Det som vises (arvet ✓ gir ✗; «i.v.» gir ✓) er utgangspunktet
    if (!setClaimAssessment(data.claims, claim, field, triToggle(effectiveClaimValue(data.claims, claim, field)))) return;
  }
  saveSakData(id, data);
  renderSakAssessmentRows(data, claimsAffectedBy(data.claims, claimNum));
  lightClaimCascade(id, before, data.claims, claimNum);
  return;
}

function act_CLAIM_FORMAL_TYPE_TOGGLE(payload) {
  // Undertype på formelle feil (taster 4–7 eller velgeren ved knappen)
  var ftData = loadSakData(payload.id) || defaultSakData(0);
  var ftClaim = (ftData.claims || []).find(function(c) { return c.num === payload.claimNum; });
  if (!ftClaim || FORMAL_TYPES.indexOf(payload.formalType) === -1) return;
  toggleFormalType(ftClaim, payload.formalType);
  saveSakData(payload.id, ftData);
  renderSakAssessmentRows(ftData, [payload.claimNum]);
  return;
}

function act_CLAIM_SKIP_TOGGLE(payload) {
  // «Nyhet og OH ikke vurdert» (tast 8 eller velgeren for formelle feil)
  var skData = loadSakData(payload.id) || defaultSakData(0);
  var skClaim = (skData.claims || []).find(function(c) { return c.num === payload.claimNum; });
  if (!skClaim) return;
  var before = claimShownValues(skData.claims);
  toggleClaimSkip(skData.claims, skClaim);
  saveSakData(payload.id, skData);
  renderSakAssessmentRows(skData, claimsAffectedBy(skData.claims, payload.claimNum));
  lightClaimCascade(payload.id, before, skData.claims, payload.claimNum);
  return;
}

function act_DOC_ADD(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  ensureSakDocs(data);
  data.docs.push({ id: nextDocId(data.docs), ref: '', pubDate: '', effDate: '', p: false, e: false, d: false,
                   npl: false, url: '', retrieved: '', publisher: '', passage: '' });
  saveSakData(payload.id, data);
  saveMhView('full'); // et nytt mothold fylles ut i Detaljer
  renderSakDocs(data);
  return;
}

function act_DOC_ADD_FROM_CHART(payload) {
  // «+ Legg til» i Kravkart: ett dokument sist i motholdslisten, bare nummeret
  var dcData = loadSakData(payload.id) || defaultSakData(0);
  ensureSakDocs(dcData);
  var dcRef = sanitizeText(payload.ref);
  var dcRes = addCitedDoc(dcData.docs, dcRef);
  if (dcRes.status !== 'added') return;   // fantes fra før eller ulesbart: ingenting skrives
  var dcCase = cases.find(function(c) { return c.id === payload.id; });
  AppState.undoSnapshot = {
    mode: 'docs', caseId: payload.id, logIds: [], label: dcCase ? dcCase.caseNumber : '',
    before: { docs: JSON.parse(JSON.stringify(dcData.docs)), claims: JSON.parse(JSON.stringify(dcData.claims || [])) },
    activeCase: activeCase, medlLog: medlLog
  };
  dcData.docs = dcRes.docs;
  saveSakData(payload.id, dcData);
  renderSakDocs(dcData);
  showUndoToast(dcRes.docId + ' lagt til i motholdslisten');
  return;
}

// Flytt ett mothold (dra, eller Alt + ↑/↓): nye D-numre, og kravene peker
// fortsatt på samme dokument. Bare før første brev. Ett angresteg.
function act_DOC_MOVE(payload) {
  var data = loadSakData(payload.id);
  if (!data) return;
  ensureSakDocs(data);
  var mvCase = cases.find(function(c) { return c.id === payload.id; });
  if (!docMoveAllowed(mvCase)) return;
  var next = moveDocTo(data.docs, data.claims, payload.from, payload.to);
  if (!next) return;
  AppState.undoSnapshot = {
    mode: 'docs', caseId: payload.id, logIds: [], label: mvCase.caseNumber,
    before: { docs: JSON.parse(JSON.stringify(data.docs)), claims: JSON.parse(JSON.stringify(data.claims || [])) },
    activeCase: activeCase, medlLog: medlLog
  };
  var toast = docMoveToast(data.docs, payload.from, payload.to);
  _mhEditing = mhEditingAfterMove(_mhEditing, payload.from, payload.to);
  // Står markøren i et felt under et mothold, leser renderSakDocs raden fra
  // det gamle DOM-et; gi den raden sin nye plass, så riktig mothold holdes åpent
  var act = document.activeElement;
  var focusRow = act && act.closest && act.closest('#sak-docs-mothold .mh-details');
  if (focusRow) focusRow.dataset.idx = String(docIndexAfterMove(parseInt(focusRow.dataset.idx, 10), payload.from, payload.to));
  data.docs = next.docs;
  data.claims = next.claims;
  saveSakData(payload.id, data);
  var mhList = document.getElementById('sak-docs-mothold');
  var mhRows = function() { return mhList.querySelectorAll('.mh-row'); };
  var mhBase = mhList.getBoundingClientRect().top;
  var mhOnGrip = !!(act && act.closest && act.closest('.mh-grip') && mhList.contains(act));
  var mhTops = docTopsAfterMove(rowTops(mhRows()), payload.from, payload.to);
  renderSakDocs(data);
  renderSakClaimsTable(data);
  // Fokus før glidet: mens raden glir, står den på gammel plass, og da ruller
  // ikke nettleseren den nye plassen inn i synsfeltet
  var mhGrip = mhOnGrip && mhList.querySelector('.mh-grip[data-idx="' + payload.to + '"]');
  if (mhGrip) mhGrip.focus();
  var mhShift = mhList.getBoundingClientRect().top - mhBase; // siden kan ha rullet
  mhTops = mhTops.map(function(t) { return t + mhShift; });
  // Radene glir til ny plass. Dratt med musen står raden alt der du slapp den.
  var mhNow = mhRows(), mhLead = mhNow[payload.to];
  if (payload.dragged) mhTops[payload.to] = null;
  slideRows(mhNow, mhTops, { top: 0, bottom: window.innerHeight }, mhLead);
  showUndoToast(toast);
  return;
}

function act_DOC_REMOVE(payload) {
  _mhEditing = {}; // radene kan få nye plasser
  var data = loadSakData(payload.id) || defaultSakData(0);
  ensureSakDocs(data);
  var doc = data.docs[payload.idx];
  if (!doc) return;
  var drCase = cases.find(function(c) { return c.id === payload.id; });
  // Etter første brev er D-numrene låst — merk i stedet for å slette
  var withdraw = docRemoveWithdraws(drCase);
  var docsBefore = data.docs.slice();
  if (!withdraw) {
    AppState.undoSnapshot = {
      mode: 'docs', caseId: payload.id, logIds: [], label: drCase ? drCase.caseNumber : '',
      before: { docs: JSON.parse(JSON.stringify(data.docs)), claims: JSON.parse(JSON.stringify(data.claims || [])) },
      activeCase: activeCase, medlLog: medlLog
    };
  }
  var next = withdraw ? withdrawDocAt(data.docs, data.claims, payload.idx)
                      : removeDocAt(data.docs, data.claims, payload.idx);
  data.docs = next.docs;
  data.claims = next.claims;
  saveSakData(payload.id, data);
  renderSakDocs(data);
  renderSakClaimsTable(data);
  if (withdraw) {
    showToast(doc.id + ' merket ikke lenger relevant');
  } else {
    showUndoToast(docRemoveToast(docsBefore, payload.idx));
  }
  return;
}

function act_DOC_RESTORE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  ensureSakDocs(data);
  if (!data.docs[payload.idx]) return;
  data.docs = restoreDocAt(data.docs, payload.idx);
  saveSakData(payload.id, data);
  renderSakDocs(data);
  renderSakClaimsTable(data);
  return;
}

// P og E settes av seg selv når en dato endres (autoDocFlags). Aldri etter
// første brev. Tar E mothold ut av oppfinnelseshøyden, kan det angres.
// opts: replacedIdx (motholdet er byttet ut), notify (si fra med en melding),
// clearOnly (bare fjern flagg).
function applyAutoDocFlags(caseId, data, prevDocs, prevApp, opts) {
  opts = opts || {};
  var c = cases.find(function(x) { return x.id === caseId; });
  if (!c || lettersSent(c.history) > 0) return;
  var app = { filingDate: data.filingDate, priorityDate: data.priorityDate };
  var changes = [];
  data.docs.forEach(function(d, i) {
    if (d.withdrawn || !prevDocs[i]) return;
    var patch = autoDocFlags(prevDocs[i], d, prevApp, app, opts.replacedIdx === i);
    if (opts.clearOnly) Object.keys(patch).forEach(function(f) { if (patch[f]) delete patch[f]; });
    if (Object.keys(patch).length) changes.push({ idx: i, patch: patch });
  });
  if (!changes.length) return;
  // Et eldre angresteg for motholdene ville overskrevet flaggene
  if (undoSnapshot && undoSnapshot.mode === 'docs' && undoSnapshot.caseId === caseId) dropUndo();
  var before = { docs: JSON.parse(JSON.stringify(data.docs)), claims: JSON.parse(JSON.stringify(data.claims || [])) };
  var lost = [];
  var parts = changes.map(function(ch) {
    var d = data.docs[ch.idx];
    if (ch.patch.e) lost = lost.concat(docsLosingInventive(data.claims, d.id));
    Object.assign(d, ch.patch);
    return d.id + ' ' + Object.keys(ch.patch).map(function(f) {
      return (ch.patch[f] ? '' : 'ikke ') + f.toUpperCase();
    }).join(', ');
  });
  ensureSakDocs(data);
  saveSakData(caseId, data);
  if (activeSakId === caseId) { refreshMhFlags(data); renderSakClaimsTable(data); }
  var msg = 'Satt fra datoene: ' + parts.join('; ');
  if (lost.length) {
    AppState.undoSnapshot = { mode: 'docs', caseId: caseId, logIds: [], label: c.caseNumber,
      before: before, activeCase: activeCase, medlLog: medlLog };
    lost.sort(function(a, b) { return a - b; });
    showUndoToast(msg + '. Tatt ut av oppfinnelseshøyde for krav ' + formatClaimRanges(lost));
  } else if (opts.notify) {
    showToast(msg);
  }
}

// Etter et OPS-oppslag: flaggene regnes én gang, når alle datoene er ført inn.
function act_DOC_AUTO_FLAGS(payload) {
  var data = loadSakData(payload.id);
  if (!data) return;
  ensureSakDocs(data);
  var app = { filingDate: data.filingDate, priorityDate: data.priorityDate };
  applyAutoDocFlags(payload.id, data, payload.prevDocs, app,
    { replacedIdx: payload.replaced ? payload.idx : -1, clearOnly: payload.clearOnly });
  return;
}

function act_DOC_FIELD_CHANGE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  ensureSakDocs(data);
  var doc = data.docs[payload.idx];
  if (!doc) return;
  // Patent | NPL: E fjernes ved bytte til NPL, og raden tegnes på nytt
  if (payload.field === 'npl') {
    data.docs[payload.idx] = setDocKind(doc, payload.value === true);
    ensureSakDocs(data);
    saveSakData(payload.id, data);
    renderSakDocs(data);
    renderSakClaimsTable(data);
    syncMhAbsExport(data.docs);
    return;
  }
  var isDate = payload.field === 'pubDate' || payload.field === 'effDate' || payload.field === 'retrieved';
  var isUrl  = payload.field === 'url';
  var isParty = payload.field === 'applicants' || payload.field === 'inventors';
  var isCpc   = payload.field === 'cpc' || payload.field === 'ipc';
  var isCite  = payload.field === 'publisher' || payload.field === 'passage';
  var isText = payload.field === 'ref' || payload.field === 'title' || isParty || isCpc || isCite;
  var autoFlags = !payload.noAuto && (payload.field === 'pubDate' || payload.field === 'effDate');
  var prevDocs = autoFlags ? data.docs.map(function(d) { return Object.assign({}, d); }) : null;
  doc[payload.field] = isUrl                   ? capUrlText(payload.value)
                     : isCpc                   ? capCpcText(payload.value)
                     : isParty                 ? capPartyText(payload.value)
                     : isCite                  ? capCiteText(payload.value)
                     : isText                  ? sanitizeText(payload.value)
                     : isDate                  ? String(payload.value || '')
                     : !!payload.value;
  // E-dokumenter kan ikke være Y/X for oppfinnelseshøyde — rydd bort
  // kravsreferansene
  if (payload.field === 'e' && doc.e) ensureSakDocs(data);
  saveSakData(payload.id, data);
  // Referansen skrives i feltet som allerede står i DOM-en; å tegne lista
  // på nytt midt i redigeringen ville flyttet markøren.
  if (isDate) {
    refreshMhFlags(data);
    if (autoFlags) applyAutoDocFlags(payload.id, data, prevDocs, { filingDate: data.filingDate, priorityDate: data.priorityDate });
  } else if (payload.field === 'ref') {
    refreshMhFlags(data); // E-forslaget og varselet avhenger av landkoden
    refreshMhCited(data);
    syncMhAbsExport(data.docs);
  } else if (!isText && !isUrl) {
    renderSakDocs(data);
    renderSakClaimsTable(data);
  }
  return;
}

function act_CLAIM_DOC_TOGGLE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  ensureSakDocs(data);
  var claim = data.claims.find(function(c) { return c.num === payload.claimNum; });
  if (!claim) return;
  // Uselvstendige krav følger kravet de avhenger av: ingen eget nyhetsvalg
  if (payload.field === 'novelty' && !claimOwnsNoveltyDoc(data.claims, claim)) return;
  // Oppfinnelseshøyden er låst (arver nyhetsmotholdet) når kravet mangler nyhet
  if (payload.field === 'inventive' && !canCopyClaimDocs(data.claims, claim, 'inventive')) return;
  var firstPick = payload.field === 'novelty' && !anyIndependentNoveltyDoc(data.claims);
  toggleClaimDoc(claim, payload.field, payload.docId, data.docs);
  // Bare det aller første nyhetsvalget gjelder resten av kravsettet; et
  // senere valg eller en bevisst tømming på et annet krav står
  if (firstPick) fillEmptyNoveltyDocs(data.claims, claim, data.docs);
  // Nyhet tar nøyaktig ett mothold, så velgeren lukkes etter valget
  if (payload.field === 'novelty') _sakOpenDocPop = null;
  saveSakData(payload.id, data);
  // Nyhetsvalget kan fylle ut andre selvstendige krav: tegn alle radene
  renderSakAssessmentRows(data, payload.field === 'novelty'
    ? data.claims.map(function(c) { return c.num; })
    : claimsAffectedBy(data.claims, payload.claimNum));
  return;
}

function act_CLAIM_DOC_COPY(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  ensureSakDocs(data);
  var claim = data.claims.find(function(c) { return c.num === payload.claimNum; });
  if (!claim) return;
  if (!canCopyClaimDocs(data.claims, claim, payload.field)) return;
  if (!copyClaimDocsFromAbove(data.claims, payload.claimNum, payload.field, data.docs)) return;
  // Kopien er et ferdig valg — velgeren lukkes for begge felt, så det
  // ikke trengs et ekstra klikk for å komme videre.
  _sakOpenDocPop = null;
  saveSakData(payload.id, data);
  renderSakAssessmentRows(data, claimsAffectedBy(data.claims, payload.claimNum));
  return;
}

function act_CLAIM_NOTE_CHANGE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  var claim = data.claims.find(function(c) { return c.num === payload.claimNum; });
  if (claim) { claim.notes = sanitizeText(payload.note); saveSakData(payload.id, data); }
  return;
}

function act_CLAIM_SET(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  var claim = data.claims.find(function(c) { return c.num === payload.claimNum; });
  if (!claim) return;
  var before = claimShownValues(data.claims);
  if (payload.field === 'formal') setClaimFormal(claim, payload.value);
  else if (!setClaimAssessment(data.claims, claim, payload.field, payload.value)) return;
  saveSakData(payload.id, data);
  renderSakAssessmentRows(data, claimsAffectedBy(data.claims, payload.claimNum));
  lightClaimCascade(payload.id, before, data.claims, payload.claimNum);
  return;
}

function act_CLAIM_DEP_CHANGE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  if (!isValidDep(payload.claimNum, payload.dep)) return;
  var before = claimShownValues(data.claims);
  if (!applyDepChange(data.claims, payload.claimNum, payload.dep).length) return;
  saveSakData(payload.id, data);
  // Avhengigheten styrer cascaden, som styrer de effektive verdiene — altså
  // sammendraget, rapporten og fremdriften, ikke bare tabellraden.
  renderSakAssessment(data);
  lightClaimCascade(payload.id, before, data.claims, payload.claimNum);
  return;
}

function act_CLAIM_DEP_TOGGLE(payload, action) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  var fn = action === 'CLAIM_DEP_RESET' ? resetDep : toggleDepIndependent;
  var before = claimShownValues(data.claims);
  if (!fn(data.claims, payload.claimNum).length) return;
  saveSakData(payload.id, data);
  renderSakAssessment(data);
  lightClaimCascade(payload.id, before, data.claims, payload.claimNum);
  return;
}

function act_CLAIM_LABEL_CHANGE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  var claim = data.claims.find(function(c) { return c.num === payload.claimNum; });
  if (!claim) return;
  claim.label = sanitizeText(payload.label);
  saveSakData(payload.id, data);
  renderClaimRows(data, [payload.claimNum]);
  return;
}

function act_CHECKLIST_TOGGLE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  data.checklist[payload.itemId] = payload.checked ? true : null;
  saveSakData(payload.id, data);
  updateSakProgress(data);
  return;
}

function act_CPC_ADD(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  if (!data.classes) data.classes = [];
  if (!data.classes.some(function(c) { return c.code === payload.code; })) {
    data.classes.push({ code: payload.code, inUse: false });
  }
  saveSakData(payload.id, data);
  renderSakClasses(data);
  return;
}

function act_CPC_REMOVE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  data.classes.splice(payload.idx, 1);
  saveSakData(payload.id, data);
  renderSakClasses(data);
  return;
}

function act_CPC_INUSE_TOGGLE(payload) {
  var data = loadSakData(payload.id) || defaultSakData(0);
  var tgCls = data.classes[payload.idx];
  if (tgCls) {
    tgCls.inUse = payload.checked;
    // Første avkryssing gir I; et merke fra før (også sovende) beholdes
    if (payload.checked && tgCls.role !== 'I' && tgCls.role !== 'A') tgCls.role = 'I';
  }
  saveSakData(payload.id, data);
  renderSakClasses(data);
  return;
}

// I/A-merket på en valgt klasse. Uten angresteg (ett klikk bytter tilbake).
function act_CPC_ROLE_SET(payload) {
  var data = loadSakData(payload.id);
  if (!data || !Array.isArray(data.classes)) return;
  var cls = data.classes[payload.idx];
  if (!cls || !cls.inUse || (payload.role !== 'I' && payload.role !== 'A') || cls.role === payload.role) return;
  cls.role = payload.role;
  saveSakData(payload.id, data);
  renderSakClasses(data);
  return;
}

// Notatet på en klasse. Tomt notat fjerner feltet. Uten angresteg.
function act_CPC_NOTE_SET(payload) {
  var data = loadSakData(payload.id);
  if (!data || !Array.isArray(data.classes)) return;
  var cls = data.classes[payload.idx];
  if (!cls) return;
  var note = cpcCleanNote(payload.note);
  if ((cls.note || '') === note) return;
  if (note) cls.note = note; else delete cls.note;
  saveSakData(payload.id, data);
  // render: false — notatfeltet oppdaterer raden selv (se cpcNoteRowUpdate)
  if (payload.render !== false) renderSakClasses(data);
  return;
}

// «Sorter etter hierarki»: ett angresteg. Allerede sortert: ingenting lagres.
function act_CPC_SORT(payload) {
  var data = loadSakData(payload.id);
  if (!data || !Array.isArray(data.classes)) return;
  var sorted = cpcSortClasses(data.classes);
  if (sorted.every(function(c, i) { return c === data.classes[i]; })) {
    showToast('Klassene står allerede i hierarkisk rekkefølge.');
    return;
  }
  var srtCase = cases.find(function(c) { return c.id === payload.id; });
  AppState.undoSnapshot = {
    mode: 'classes', caseId: payload.id, logIds: [], label: srtCase ? srtCase.caseNumber : '',
    before: { classes: JSON.parse(JSON.stringify(data.classes)) },
    activeCase: activeCase, medlLog: medlLog
  };
  data.classes = sorted;
  saveSakData(payload.id, data);
  renderSakClasses(data);
  showUndoToast('Klasser sortert');
  return;
}

// Flytt én klasse (dra, eller Alt + ↑/↓). Uten angresteg.
function act_CPC_MOVE(payload) {
  var data = loadSakData(payload.id);
  if (!data) return;
  var moved = cpcMoveClass(data.classes, payload.from, payload.to);
  if (!moved) return;
  data.classes = moved;
  saveSakData(payload.id, data);
  renderSakClasses(data);
  return;
}

function act_VACATION_ADD(payload) {
  var addClash = vacationClashText(vacationClashes(vacations, payload.from, payload.to));
  vacations.push({ from: payload.from, to: payload.to, label: payload.label });
  saveVacations();
  renderVacationList();
  showToast((addClash ? '⚠ ' : '✓ ') + 'Ferieperiode lagt til' + addClash);
  return;
}

function act_VACATION_EDIT(payload) {
  if (vacations[payload.idx]) {
    var editClash = vacationClashText(vacationClashes(vacations, payload.from, payload.to, payload.idx));
    vacations[payload.idx] = { from: payload.from, to: payload.to, label: payload.label };
    saveVacations();
    renderVacationList();
    showToast((editClash ? '⚠ ' : '✓ ') + 'Ferieperiode oppdatert' + editClash);
  }
  return;
}

function act_VACATION_DELETE(payload) {
  vacations.splice(payload.idx, 1);
  saveVacations();
  renderVacationList();
  showToast('✓ Ferieperiode fjernet');
  return;
}

function act_FILE_ADD(payload) {
  var fData = loadSakData(payload.id) || defaultSakData(0);
  var fCas  = cases.find(function(c) { return c.id === payload.id; });
  ensureSakFiles(fData, fCas);
  fData.files.push({ name: sanitizeText(payload.name) });
  saveSakData(payload.id, fData);
  renderSakFileList(fData);
  if (typeof renderDocPanes === 'function') renderDocPanes();
  showToast('✓ Fil lagt til');
  return;
}

function act_FILES_SYNC(payload) {
  // Filer funnet i saksmappen legges til; allerede registrerte hoppes over
  // Et sent svar for en sak som er slettet eller erstattet mens serveren
  // leste mappen, skal ikke skrive noe.
  var syCas  = cases.find(function(c) { return c.id === payload.id; });
  var syData = syCas ? loadSakData(payload.id) : null;
  if (!syCas || !syData) return;
  ensureSakFiles(syData, syCas);
  var syAdd = folderFilesToAdd(syData.files, payload.names);
  if (!syAdd.length) return;
  syAdd.forEach(function(n) { syData.files.push({ name: sanitizeText(n) }); });
  saveSakData(payload.id, syData);
  if (activeSakId === payload.id) {
    renderSakFileList(syData);
    if (typeof renderDocPanes === 'function') renderDocPanes();
  }
  if (activeSakId === payload.id) showToast('✓ ' + syAdd.length + (syAdd.length === 1 ? ' ny fil' : ' nye filer') + ' funnet i saksmappen');
  return;
}

function act_FILE_RENAME(payload) {
  var fData = loadSakData(payload.id) || defaultSakData(0);
  var fCas  = cases.find(function(c) { return c.id === payload.id; });
  ensureSakFiles(fData, fCas);
  if (fData.files[payload.idx]) fData.files[payload.idx] = applyFileEdit(fData.files[payload.idx], payload.name, payload.label);
  saveSakData(payload.id, fData);
  renderSakFileList(fData);
  if (typeof renderDocPanes === 'function') renderDocPanes();
  showToast('✓ Navn endret');
  return;
}

function act_FILE_DELETE(payload) {
  var fData = loadSakData(payload.id) || defaultSakData(0);
  var fCas  = cases.find(function(c) { return c.id === payload.id; });
  ensureSakFiles(fData, fCas);
  fData.files.splice(payload.idx, 1);
  saveSakData(payload.id, fData);
  renderSakFileList(fData);
  if (typeof renderDocPanes === 'function') renderDocPanes();
  showToast('✓ Fil slettet');
  return;
}

function act_SAK_NOTES_CHANGE(payload) {
  var nData = loadSakData(payload.id) || defaultSakData(0);
  nData.sakNotes = sanitizeText(payload.notes || '');
  saveSakData(payload.id, nData);
  return;
}

// «Flytt hele notatet til Intern»: et eldre notat som er for langt for
// «Synlig i oversikten» havner under det interne notatet. Ingenting går tapt.
function act_NOTE_MOVE_TO_INTERNAL(payload) {
  var mvCase = cases.find(function(c) { return c.id === payload.id; });
  if (!mvCase) return;
  var mvData = loadSakData(payload.id) || defaultSakData(0);
  var moved = moveNoteToInternal(mvCase.notes, mvData.sakNotes);
  AppState.undoSnapshot = undoPatchSnapshot(mvCase, { notes: '' },
    { activeCase: activeCase, medlLog: medlLog, sakNotesBefore: mvData.sakNotes || '' });
  mvData.sakNotes = sanitizeText(moved.sakNotes);
  saveSakData(payload.id, mvData);
  AppState.cases = cases.map(function(c) { return c.id === payload.id ? Object.assign({}, c, { notes: '' }) : c; });
  saveCases();
  showUndoToast('Notatet er flyttet til Intern');
  return;
}

function act_STATS_LOG_DATE_EDIT(payload) {
  var logEntry = stats.log[payload.idx];
  if (!logEntry) return;
  stats.log[payload.idx] = Object.assign({}, logEntry, { date: replaceDatePart(logEntry.date, payload.date) });
  saveStats();
  renderStats();
  return;
}

function act_CHECKLIST_TEMPLATE_RESET(payload) {
  if (payload && payload.kind === 'op') resetOpChecklistTemplate();
  else resetChecklistTemplate();
  renderCle();
  _cleUpdateSummary();
  showToast('✓ Sjekkliste tilbakestilt til standard');
  return;
}

function act_STATS_RESET() {
  stats = { log: [] };
  saveStats();
  var leg = document.querySelector('.chart-legend'); if (leg) leg.remove();
  closeBackdrop('reset-backdrop');
  renderStats();
  return;
}

function act_SETTINGS_GOAL_CHANGE(payload) {
  var val = payload.value;
  productionGoal = isNaN(val) || val < 0 ? 0 : val;
  saveGoal(productionGoal);
  showToast('✓ Produksjonsmål lagret');
  if (activePage === 'statistikk') renderStats();
  return;
}

function act_SETTINGS_UNASSIGNED_REMINDER_CHANGE(payload) {
  unassignedReminder = normalizeUnassignedReminder(payload.value);
  saveUnassignedReminder(unassignedReminder);
  var remInp = document.getElementById('input-unassigned-reminder');
  if (remInp) remInp.value = String(unassignedReminder);
  showToast(unassignedReminder ? '✓ Påminnelse etter ' + unassignedReminder + ' dager' : '✓ Påminnelse slått av');
  return;
}

function act_SETTINGS_BELEGG_CHANGE(payload) {
  var val = payload.value;
  if ([30, 60, 90].indexOf(val) !== -1) {
    beleggHorizon = val;
    saveBeleggHorizon(val);
    showToast('✓ Belegg-horisont lagret');
    if (activePage === 'hjem') renderBeleggCard();
  }
  return;
}

// Én bryter for hva som teller i belegget (Innstillinger › Belegg)
function act_SETTINGS_BELEGG_COUNTS_CHANGE(payload) {
  if (!payload || !Object.prototype.hasOwnProperty.call(BELEGG_COUNTS_DEFAULTS, payload.key) || typeof payload.value !== 'boolean') return;
  var next = Object.assign({}, beleggCounts);
  next[payload.key] = payload.value;
  beleggCounts = normalizeBeleggCounts(next);
  saveBeleggCounts(beleggCounts);
  _renderBeleggCountInputs(); // Innstillinger og «Hva teller?» viser det samme
  showToast('✓ Belegg lagret');
  if (activePage === 'hjem') renderBeleggCard();
  return;
}

function act_SETTINGS_TYPE_BUFFER_CHANGE(payload) {
  // value null = tilbake til standard for den typen
  if (!(payload.key in TYPE_BUFFER_DEFAULTS)) return;
  var nextBuf = Object.assign({}, typeBuffers);
  nextBuf[payload.key] = payload.value == null ? TYPE_BUFFER_DEFAULTS[payload.key] : payload.value;
  typeBuffers = normalizeTypeBuffers(nextBuf);
  saveTypeBuffers(typeBuffers);
  showToast('✓ Standard buffer lagret');
  render();
  return;
}

function act_SETTINGS_WORK_WINDOW_CHANGE(payload) {
  // value null = tilbake til standard for den typen; key null = alle typer,
  // og da tilbakestilles også bufferne
  var next = Object.assign({}, workWindows);
  if (payload.key == null) {
    next = Object.assign({}, WORK_WINDOW_DEFAULTS);
    typeBuffers = normalizeTypeBuffers(TYPE_BUFFER_DEFAULTS);
    saveTypeBuffers(typeBuffers);
    // Fast/myk og grensen for utsettelse står i samme tabell; valgene i
    // «Planlegg»-menyen beholdes
    planRules = normalizePlanRules(Object.assign({}, planRules,
      { soft: PLAN_RULES_DEFAULTS.soft, maxPostpone: PLAN_RULES_DEFAULTS.maxPostpone }));
    savePlanRules(planRules);
  } else if (payload.key in WORK_WINDOW_DEFAULTS) {
    next[payload.key] = payload.value == null ? WORK_WINDOW_DEFAULTS[payload.key] : payload.value;
  }
  workWindows = normalizeWorkWindows(next);
  saveWorkWindows(workWindows);
  showToast(payload.key == null ? '✓ Standardverdier tilbakestilt' : '✓ Standard varighet lagret');
  render();
  return;
}

function act_SETTINGS_PLAN_RULES_CHANGE(payload) {
  // Fast/myk frist og grensen (Innstillinger), og valgene i «Planlegg»-menyen
  planRules = normalizePlanRules(payload.rules);
  savePlanRules(planRules);
  if (payload.toast) showToast(payload.toast);
  if (!payload.quiet) render();
  return;
}

function act_CASES_PLAN_APPLY(payload) {
  // Automatisk planlegging: ny buffer på flere saker i én handling, med
  // én «Angre» for alle
  var items = [];
  var byId = {};
  (payload.patches || []).forEach(function(p) { byId[p.id] = p.patch; });
  cases.forEach(function(c) {
    if (byId[c.id]) items.push({ caseId: c.id, before: undoPatchSnapshot(c, byId[c.id], {}).before });
  });
  if (!items.length) return;
  AppState.undoSnapshot = { mode: 'multi', items: items, logIds: [], label: '', activeCase: activeCase, medlLog: medlLog };
  AppState.cases = cases.map(function(c) { return byId[c.id] ? Object.assign({}, c, byId[c.id]) : c; });
  saveCases();
  render();
  showUndoToast(items.length + (items.length === 1 ? ' sak planlagt på nytt' : ' saker planlagt på nytt'));
  return;
}

function act_CASES_SANT_APPLY(payload) {
  // «Sjekk mot SANT»: frist og/eller tittel fra SANT på flere saker i én
  // handling, med én «Angre» for alle (santApplyPatch)
  var santItems = [];
  var santById = Object.create(null);
  (payload.changes || []).forEach(function(ch) {
    var sc = ch && cases.find(function(c) { return c.id === ch.id; });
    var sp = santApplyPatch(sc, ch);
    if (sp) {
      santById[sc.id] = sp;
      santItems.push({ caseId: sc.id, before: undoPatchSnapshot(sc, sp, {}).before });
    }
  });
  if (!santItems.length) return;
  AppState.undoSnapshot = { mode: 'multi', items: santItems, logIds: [], label: '', activeCase: activeCase, medlLog: medlLog };
  AppState.cases = cases.map(function(c) { return santById[c.id] ? Object.assign({}, c, santById[c.id]) : c; });
  saveCases();
  render();
  showUndoToast(santItems.length + (santItems.length === 1 ? ' sak oppdatert fra SANT' : ' saker oppdatert fra SANT'));
  return;
}

function act_SETTINGS_DEADLINE_CHANGE(payload) {
  // value null = tilbake til standard; key null = alle tilbake til standard
  var nextDl = Object.assign({}, deadlines);
  if (payload.key == null) nextDl = Object.assign({}, DEADLINE_DEFAULTS);
  else if (payload.key in DEADLINE_DEFAULTS) {
    nextDl[payload.key] = payload.value == null ? DEADLINE_DEFAULTS[payload.key] : payload.value;
  }
  deadlines = normalizeDeadlines(nextDl);
  saveDeadlines(deadlines);
  showToast(payload.key == null ? '✓ Fristene tilbakestilt' : '✓ Frist lagret');
  return;
}

function act_SETTINGS_OP_PLAN_CHANGE(payload) {
  // value null = tilbake til standard; key null = begge tilbake til standard
  var nextPlan = Object.assign({}, opPlan);
  if (payload.key == null) nextPlan = Object.assign({}, OP_PLAN_DEFAULTS);
  else if (payload.key in OP_PLAN_DEFAULTS) {
    nextPlan[payload.key] = payload.value == null ? OP_PLAN_DEFAULTS[payload.key] : payload.value;
  }
  opPlan = normalizeOpPlan(nextPlan);
  saveOpPlan(opPlan);
  // Anslåtte frister på OP-sakene følger den nye planen, og endringen
  // føres i sakens historikk som andre fristendringer
  var synced = opResync(cases);
  AppState.cases = synced.map(function(c, i) {
    var old = cases[i];
    return c === old ? c : Object.assign({}, c, { history: appendHistory(old, null, null, 'frist', old.dueDate, c.dueDate) });
  });
  saveCases();
  render();
  if (payload.key !== null) showToast('✓ Plan for OP-saker lagret');
  return;
}

function act_RESPONSE_CHECK_TOGGLE(payload) {
  var rc = cases.find(function(c) { return c.id === payload.id; });
  if (!rc) return;
  var rData = loadSakData(payload.id) || defaultSakData(0);
  toggleResponseCheck(rData, examinationRound(rc), payload.item);
  saveSakData(payload.id, rData);
  renderSakResponse(rc, rData);
  updateSakProgress(rData);
  return;
}

function act_HOME_DEADLINE_FILTER_SET(payload) {
  homeDeadlineFilter = normalizeHomeDeadlineFilter(payload.filter);
  saveHomeDeadlineFilter(homeDeadlineFilter);
  if (activePage === 'hjem') renderHomeDeadlines();
  return;
}

function act_SETTINGS_CASE_SOURCE_CHANGE(payload) {
  saveCaseSource(payload.value);
  renderCaseSourceLinks();
  showToast(payload.value.url ? '✓ Lenke til nye saker lagret' : '✓ Lenke til nye saker fjernet');
  return;
}

function act_DOC_LAYOUT_SET(payload) {
  docLayout = normalizeDocLayout(payload.layout);
  saveDocLayout(docLayout);
  return;
}

function act_SETTINGS_DOC_ROOT_CHANGE(payload) {
  saveDocRoot(payload.value);
  showToast('✓ Saksmappe-rot lagret');
  return;
}

function act_CHECKLIST_TEMPLATE_SAVE(payload) {
  if (payload.kind === 'op') saveOpChecklistTemplate(payload.template);
  else saveChecklistTemplate(payload.template);
  var st = document.getElementById('cle-status');
  if (st) { st.textContent = 'Lagret ✓'; setTimeout(function() { st.textContent = ''; }, 2500); }
  _cleUpdateSummary();
  showToast('✓ Sjekkliste-mal lagret');
  closeBackdrop('cle-backdrop');
  return;
}

// «Angre» for en lesing: hele posten slik den var (notatet angres ikke, se
// medlesingAfterUndo). before null = opprettet. index: der posten sto før
// handlingen (tas før lista erstattes).
function _medlUndo(rec, isNew, msg, index) {
  AppState.undoSnapshot = {
    mode: 'medlesing', medlId: rec.id, logIds: [], label: rec.caseNumber,
    before: isNew ? null : Object.assign({}, rec, { checklist: Object.assign({}, rec.checklist) }),
    index: typeof index === 'number' ? index : medlesing.indexOf(rec)
  };
  showUndoToast(msg);
}

function _medlReplace(id, fn) {
  var index = medlesing.findIndex(function(m) { return m.id === id; });
  if (index === -1) return null;
  var rec = medlesing[index];
  var next = fn(rec);
  AppState.medlesing = medlesing.map(function(m) { return m === rec ? next : m; });
  saveMedlesing(medlesing);
  return { before: rec, after: next, index: index };
}

function act_MEDLESING_CREATE(payload) {
  // Et nytt navn fra «+ Ny saksbehandler…» legges på den felles kollegalista.
  if (payload.addToList) {
    medleserList = addMedleser(medleserList, sanitizeText(payload.saksbehandler));
    saveMedleserList(medleserList);
  }
  var rec = {
    id: uid(),
    caseNumber: sanitizeText(payload.caseNumber),
    saksbehandler: sanitizeText(payload.saksbehandler),
    type: payload.type === 'medium_stor' ? 'medium_stor' : 'normal',
    date: payload.date || todayStr(),
    due: payload.due,
    checklist: {},
    notat: '',
    completed: false
  };
  AppState.medlesing = medlesing.concat([rec]);
  saveMedlesing(medlesing);
  navigateTo('medlesing/' + rec.id);
  _medlUndo(rec, true, 'Medlesing ' + rec.caseNumber + ' opprettet');
  return;
}

// Saksnummer, saksbehandler, dato og frist rettet i detaljvisningen.
// changes har bare feltene som er endret; datoene er ISO. En feil stopper og
// feltene settes tilbake; en advarsel vises, men endringen lagres.
function act_MEDLESING_EDIT(payload) {
  var index = medlesing.findIndex(function(m) { return m.id === payload.id; });
  if (index === -1) return;
  var rec = medlesing[index];
  var ch = payload.changes || {};
  var next = applyMedlesingEdit(rec, ch);
  // Advarsler bare for det som faktisk ble endret
  var check = checkMedlesingFields(next, medlesing, todayStr(), rec.id, Object.keys(ch));
  if (!check.error && !next.saksbehandler) check.error = 'Velg saksbehandler.';
  if (check.error) { showToast('✗ ' + check.error, true); renderMedlesingDetail(rec.id); return; }
  if (ch.addToList) {
    medleserList = addMedleser(medleserList, next.saksbehandler);
    saveMedleserList(medleserList);
  }
  AppState.medlesing = medlesing.map(function(m) { return m === rec ? next : m; });
  saveMedlesing(medlesing);
  renderMedlesingDetail(rec.id);
  _medlUndo(rec, false, 'Medlesing ' + next.caseNumber + ' endret' +
    (next.due !== rec.due && !('due' in ch) ? ' · fristen fulgte med til ' + toDisplay(next.due) : '') +
    (check.warnings.length ? ' · ⚠ ' + check.warnings.join(' ') : ''), index);
  return;
}

function act_MEDLESING_COMPLETE_TOGGLE(payload) {
  var r = _medlReplace(payload.id, function(m) { return Object.assign({}, m, { completed: !m.completed }); });
  if (!r) return;
  renderMedlesingDetail(payload.id);
  _medlUndo(r.before, false, r.after.completed ? 'Merket fullført' : 'Gjenåpnet', r.index);
  return;
}

function act_MEDLESING_ITEM_TOGGLE(payload) {
  var r = _medlReplace(payload.id, function(m) {
    var cl = Object.assign({}, m.checklist);
    cl[payload.itemId] = payload.checked ? true : false;
    return Object.assign({}, m, { checklist: cl });
  });
  if (!r) return;
  renderMedlesingDetail(payload.id);
  _medlUndo(r.before, false, payload.checked ? 'Punkt krysset av' : 'Avkrysning fjernet', r.index);
  return;
}

function act_MEDLESING_TYPE_CHANGE(payload) {
  var r = _medlReplace(payload.id, function(m) {
    return Object.assign({}, m, { type: payload.type === 'medium_stor' ? 'medium_stor' : 'normal' });
  });
  if (!r) return;
  renderMedlesingDetail(payload.id);
  _medlUndo(r.before, false, 'Type endret', r.index);
  return;
}

// Lagres mens du skriver (se hendelsene); ingen angre og ingen ny tegning,
// så markøren blir stående.
function act_MEDLESING_NOTAT_CHANGE(payload) {
  var rec = medlesing.find(function(m) { return m.id === payload.id; });
  var notat = sanitizeText(payload.notat || '');
  if (!rec || rec.notat === notat) return;
  _medlReplace(payload.id, function(m) { return Object.assign({}, m, { notat: notat }); });
  return;
}

function act_MEDLESING_DELETE(payload) {
  var rec = medlesing.find(function(m) { return m.id === payload.id; });
  if (!rec) return;
  _medlUndo(rec, false, 'Medlesing ' + rec.caseNumber + ' slettet');
  AppState.medlesing = medlesing.filter(function(m) { return m.id !== payload.id; });
  saveMedlesing(medlesing);
  navigateTo('medlesing');
  return;
}

function act_TAG_FILTER_SET(payload) {
  AppState.ui.tagFilter = payload.tag;
  _filterFadePending = true;
  var inp = document.getElementById('tag-filter-input');
  if (inp) inp.value = payload.tag;
  var clearBtn = document.getElementById('btn-filter-clear');
  if (clearBtn) clearBtn.style.display = payload.tag ? 'flex' : 'none';
  render();
  return;
}

function act_DEV_TODOS_SET(payload) {
  devTodos = payload.list;
  saveDevTodos(devTodos);
  renderDevTodos();
  return;
}

function act_DATA_IMPORT(payload) {
  var d = payload.data;
  var mergeMode = payload.mode === 'merge';
  if (mergeMode) {
    // Flett saker på id: eksisterende oppdateres, nye legges til. Øvrige data
    // (stats, ferier, mål, dokumentrot, navn, sjekkliste-mal, fristbuffer,
    // medlesinger) røres ikke — kun saker og deres detaljer.
    var idx = {};
    cases.forEach(function(c, i) { idx[c.id] = i; });
    var merged = cases.slice();
    d.cases.forEach(function(ic) {
      if (idx[ic.id] !== undefined) merged[idx[ic.id]] = ic;
      else merged.push(ic);
    });
    cases = merged;
    saveCases();
    var sdWrite = importSakDetailsToWrite(d.sakDetails, d.cases, 'merge');
    Object.keys(sdWrite).forEach(function(id) { saveSakData(id, sdWrite[id]); });
  } else {
    cases = d.cases;
    if (typeof dpReset === 'function') dpReset(); // saksvisningen starter på nytt, som etter «Slett alt»
    if (d.stats) stats = d.stats;
    saveCases(); saveStats();
    var sdAll = importSakDetailsToWrite(d.sakDetails, d.cases, 'replace');
    Object.keys(sdAll).forEach(function(id) { saveSakData(id, sdAll[id]); });
    if (Array.isArray(d.vacations)) { vacations = d.vacations; saveVacations(); }
    if (d.docRoot) {
      saveDocRoot(d.docRoot);
      var inp = document.getElementById('input-doc-root');
      if (inp) inp.value = d.docRoot;
    }
    var s = readImportSettings(d);
    if ('goal' in s) { productionGoal = s.goal; saveGoal(productionGoal); }
    if ('beleggHorizon' in s) { beleggHorizon = s.beleggHorizon; saveBeleggHorizon(beleggHorizon); }
    if ('beleggCounts' in s) { beleggCounts = s.beleggCounts; saveBeleggCounts(beleggCounts); _renderBeleggCountInputs(); }
    if ('userName' in s) {
      saveUserName(s.userName);
      // Med navnet tilbake er det ingen grunn til å vise velkomstdialogen igjen
      // (den kan allerede være åpnet ved oppstart, før arbeidsfilen er lest)
      if (s.userName) {
        try { pdSetItem(ONBOARDING_KEY, '1'); } catch(e) { /* bare et visningsflagg */ }
        var ob = document.getElementById('onboarding-backdrop');
        if (ob && ob.classList.contains('open')) { closeBackdrop('onboarding-backdrop'); _cpcShowNotice(); }
      }
    }
    if ('checklistTemplate' in s) {
      if (s.checklistTemplate) saveChecklistTemplate(s.checklistTemplate);
      else resetChecklistTemplate();
      _cleUpdateSummary();
    }
    if ('checklistTemplateOp' in s) {
      if (s.checklistTemplateOp) saveOpChecklistTemplate(s.checklistTemplateOp);
      else resetOpChecklistTemplate();
      _cleUpdateSummary();
    }
    if ('conclusionTemplate' in s) { saveConclusionTemplate(s.conclusionTemplate); _conclUpdateSummary(); }
    if ('typeBuffers' in s) { typeBuffers = s.typeBuffers; saveTypeBuffers(typeBuffers); }
    if ('workWindows' in s) { workWindows = s.workWindows; saveWorkWindows(workWindows); }
    if ('deadlines' in s) { deadlines = s.deadlines; saveDeadlines(deadlines); }
    if ('opPlan' in s) { opPlan = s.opPlan; saveOpPlan(opPlan); }
    if ('planRules' in s) { planRules = s.planRules; savePlanRules(planRules); }
    if ('palette' in s) { savePalette(s.palette); applyPalette(s.palette); }
    if ('medlesing' in s) { medlesing = s.medlesing; saveMedlesing(medlesing); }
    if ('homeDeadlineFilter' in s) { homeDeadlineFilter = s.homeDeadlineFilter; saveHomeDeadlineFilter(homeDeadlineFilter); }
    if ('docLayout' in s) { docLayout = s.docLayout; saveDocLayout(docLayout); if (typeof renderDocPanes === 'function') renderDocPanes(); }
    if ('activeCase' in s) { activeCase = s.activeCase; saveActiveCase(activeCase); }
    if ('unassignedReminder' in s) { unassignedReminder = s.unassignedReminder; saveUnassignedReminder(unassignedReminder); }
    if ('medlesere' in s) { medleserList = s.medlesere; saveMedleserList(medleserList); }
    if ('medlLog' in s) { medlLog = s.medlLog; saveMedlLog(medlLog); }
    if ('caseSource' in s) { saveCaseSource(s.caseSource); renderCaseSourceLinks(); _caseSourceFillInputs(); }
  }
  // Utviklingslista: flettes ved import, erstattes når arbeidsfilen lastes inn
  var dtNext = devTodosAfterImport(devTodos, d, payload.devTodosReplace === true);
  if (dtNext !== devTodos) { devTodos = dtNext; saveDevTodos(devTodos); renderDevTodos(); }
  // OP-saker: fristene følger planen (innstillingene kan ha kommet med importen)
  var opSynced = opResync(cases);
  if (opSynced.some(function(c, i) { return c !== cases[i]; })) { cases = opSynced; saveCases(); }
  closeBackdrop('import-backdrop');
  var leg = document.querySelector('.chart-legend'); if (leg) leg.remove();
  navigateTo(payload.page || 'ny');
  showToast(payload.toast || (mergeMode ? '✓ Saker slått sammen' : '✓ Saker lastet inn'));
  return;
}

function act_HIST_DATE_EDIT(payload) {
  var cId = payload.caseId, hIdx = payload.histIdx, newIso = payload.newDate;
  var origDate = payload.originalDate; // ISO string of the old date
  var theCase  = cases.find(function(c) { return c.id === cId; });
  var h        = theCase && theCase.history ? theCase.history[hIdx] : null;
  AppState.cases = cases.map(function(c) {
    if (c.id !== cId) return c;
    var hist = (c.history || []).slice();
    if (!hist[hIdx]) return c;
    hist[hIdx] = Object.assign({}, hist[hIdx], { date: newIso });
    // «Svar mottatt» vises med mottaksdatoen, så den følger rettingen
    if (hist[hIdx].received) hist[hIdx].received = isoLocalDate(new Date(newIso));
    return Object.assign({}, c, { history: hist });
  });
  saveCases();
  // Oppdater stats.log via originalDate + caseNumber + type
  if (h && theCase) {
    var targetLogType = historyLogType(h, theCase.type === 'oppdrag');
    if (targetLogType) {
      var cn = theCase.caseNumber;
      var best = null, bestDiff = Infinity;
      stats.log.forEach(function(entry, i) {
        if (entry.caseNumber !== cn || entry.type !== targetLogType) return;
        var diff = Math.abs(new Date(entry.date) - new Date(origDate));
        if (diff < bestDiff) { bestDiff = diff; best = i; }
      });
      if (best !== null) {
        stats.log[best] = Object.assign({}, stats.log[best], { date: newIso });
        saveStats();
      }
    }
  }
  return;
}

function act_DATA_DELETE_ALL(payload) {
  // Uten scope 'file' tømmes bare nettleseren; datamappen kobles fra før
  // dispatch() rekker å planlegge skriving av arbeidsfilen.
  var delScope = payload && payload.scope === 'file' ? 'file' : 'browser';
  deleteAllData(delScope);
  if (delScope === 'browser' && typeof wfForgetFolder === 'function') wfForgetFolder();
  // Minnet nullstilles også — ellers ble det skrevet rett tilbake til
  // arbeidsfilen og sikkerhetskopien ved neste lagring.
  cases = []; stats = { log: [] };
  vacations = []; productionGoal = 0; beleggHorizon = 60;
  unassignedReminder = UNASSIGNED_REMINDER_DEFAULT;
  medlesing = []; activeMedlesingId = null;
  medlLog = []; medleserList = [];
  devTodos = [];
  if (typeof renderDevTodos === 'function') renderDevTodos();
  activeCase = null;
  typeBuffers = normalizeTypeBuffers(null);
  workWindows = normalizeWorkWindows(null);
  deadlines = normalizeDeadlines(null);
  planRules = normalizePlanRules(null);
  beleggCounts = normalizeBeleggCounts(null);
  _renderBeleggCountInputs();
  _conclUpdateSummary(); // pt_conclusion_tpl er slettet
  applyPalette('standard'); // pt_palette er slettet
  homeDeadlineFilter = defaultHomeDeadlineFilter();
  docLayout = defaultDocLayout();
  if (typeof dpForgetFolder === 'function') dpForgetFolder();
  if (typeof dpReset === 'function') dpReset();
  undoSnapshot = null; // en åpen «Angre» skal ikke kunne hente sakene tilbake
  closeBackdrop('delete-all-backdrop-2');
  var leg = document.querySelector('.chart-legend'); if (leg) leg.remove();
  navigateTo('hjem');
  showToast('✓ All data er slettet');
  return;
}

var ACTION_HANDLERS = {
  'CASE_STATUS_CHANGE': act_CASE_STATUS_CHANGE,
  'MEDL_SEND': act_MEDL_SEND,
  'MEDL_SET': act_MEDL_SET,
  'MEDL_RETURN': act_MEDL_RETURN,
  'MEDLESER_ADD': act_MEDLESER_ADD,
  'MEDLESER_TOGGLE': act_MEDLESER_TOGGLE,
  'MEDLESER_DELETE': act_MEDLESER_DELETE,
  'ACTIVE_CASE_TOGGLE': act_ACTIVE_CASE_TOGGLE,
  'CASE_UNASSIGNED_SET': act_CASE_UNASSIGNED_SET,
  'NAV_GO': act_NAV_GO,
  'CASE_CREATE': act_CASE_CREATE,
  'CASE_EDIT': act_CASE_EDIT,
  'CASE_DELETE': act_CASE_DELETE,
  'CASE_UNDO': act_CASE_UNDO,
  'CASE_COMPLETE': act_CASE_COMPLETE,
  'OP_UPDATE': act_OP_UPDATE,
  'CASE_COMPLETE_OPPDRAG': act_CASE_COMPLETE_OPPDRAG,
  'CASE_FIELD_UPDATE': act_CASE_FIELD_UPDATE,
  'SAK_DURATION_CHANGE': act_SAK_DURATION_CHANGE,
  'SAK_CLAIM_COUNT_CHANGE': act_SAK_CLAIM_COUNT_CHANGE,
  'CLAIM_MAPPING_CHANGE': act_CLAIM_MAPPING_CHANGE,
  'CLAIM_MAPPING_SAME_REST': act_CLAIM_MAPPING_SAME_REST,
  'OBJECTION_STATE_SET': act_OBJECTION_STATE_SET,
  'OBJECTION_ADD': act_OBJECTION_ADD,
  'OBJECTION_DELETE': act_OBJECTION_DELETE,
  'ROUND_BACKFILL': act_ROUND_BACKFILL,
  'SAK_FILING_DATE_CHANGE': act_SAK_FILING_DATE_CHANGE,
  'CLAIM_TOGGLE': act_CLAIM_TOGGLE,
  'CLAIM_FORMAL_TYPE_TOGGLE': act_CLAIM_FORMAL_TYPE_TOGGLE,
  'CLAIM_SKIP_TOGGLE': act_CLAIM_SKIP_TOGGLE,
  'DOC_ADD': act_DOC_ADD,
  'DOC_ADD_FROM_CHART': act_DOC_ADD_FROM_CHART,
  'DOC_REMOVE': act_DOC_REMOVE,
  'DOC_MOVE': act_DOC_MOVE,
  'DOC_RESTORE': act_DOC_RESTORE,
  'DOC_FIELD_CHANGE': act_DOC_FIELD_CHANGE,
  'DOC_AUTO_FLAGS': act_DOC_AUTO_FLAGS,
  'CLAIM_DOC_TOGGLE': act_CLAIM_DOC_TOGGLE,
  'CLAIM_DOC_COPY': act_CLAIM_DOC_COPY,
  'CLAIM_NOTE_CHANGE': act_CLAIM_NOTE_CHANGE,
  'CLAIM_SET': act_CLAIM_SET,
  'CLAIM_DEP_CHANGE': act_CLAIM_DEP_CHANGE,
  'CLAIM_DEP_RESET': act_CLAIM_DEP_TOGGLE,
  'CLAIM_DEP_TOGGLE': act_CLAIM_DEP_TOGGLE,
  'CLAIM_LABEL_CHANGE': act_CLAIM_LABEL_CHANGE,
  'CHECKLIST_TOGGLE': act_CHECKLIST_TOGGLE,
  'CPC_ADD': act_CPC_ADD,
  'CPC_REMOVE': act_CPC_REMOVE,
  'CPC_INUSE_TOGGLE': act_CPC_INUSE_TOGGLE,
  'CPC_SORT': act_CPC_SORT,
  'CPC_MOVE': act_CPC_MOVE,
  'CPC_ROLE_SET': act_CPC_ROLE_SET,
  'CPC_NOTE_SET': act_CPC_NOTE_SET,
  'VACATION_ADD': act_VACATION_ADD,
  'VACATION_EDIT': act_VACATION_EDIT,
  'VACATION_DELETE': act_VACATION_DELETE,
  'FILE_ADD': act_FILE_ADD,
  'FILES_SYNC': act_FILES_SYNC,
  'FILE_RENAME': act_FILE_RENAME,
  'FILE_DELETE': act_FILE_DELETE,
  'SAK_NOTES_CHANGE': act_SAK_NOTES_CHANGE,
  'NOTE_MOVE_TO_INTERNAL': act_NOTE_MOVE_TO_INTERNAL,
  'STATS_LOG_DATE_EDIT': act_STATS_LOG_DATE_EDIT,
  'CHECKLIST_TEMPLATE_RESET': act_CHECKLIST_TEMPLATE_RESET,
  'STATS_RESET': act_STATS_RESET,
  'SETTINGS_GOAL_CHANGE': act_SETTINGS_GOAL_CHANGE,
  'SETTINGS_UNASSIGNED_REMINDER_CHANGE': act_SETTINGS_UNASSIGNED_REMINDER_CHANGE,
  'SETTINGS_BELEGG_CHANGE': act_SETTINGS_BELEGG_CHANGE,
  'SETTINGS_TYPE_BUFFER_CHANGE': act_SETTINGS_TYPE_BUFFER_CHANGE,
  'SETTINGS_WORK_WINDOW_CHANGE': act_SETTINGS_WORK_WINDOW_CHANGE,
  'SETTINGS_PLAN_RULES_CHANGE': act_SETTINGS_PLAN_RULES_CHANGE,
  'SETTINGS_BELEGG_COUNTS_CHANGE': act_SETTINGS_BELEGG_COUNTS_CHANGE,
  'CASES_PLAN_APPLY': act_CASES_PLAN_APPLY,
  'CASES_SANT_APPLY': act_CASES_SANT_APPLY,
  'SETTINGS_DEADLINE_CHANGE': act_SETTINGS_DEADLINE_CHANGE,
  'SETTINGS_OP_PLAN_CHANGE': act_SETTINGS_OP_PLAN_CHANGE,
  'RESPONSE_CHECK_TOGGLE': act_RESPONSE_CHECK_TOGGLE,
  'HOME_DEADLINE_FILTER_SET': act_HOME_DEADLINE_FILTER_SET,
  'SETTINGS_CASE_SOURCE_CHANGE': act_SETTINGS_CASE_SOURCE_CHANGE,
  'DOC_LAYOUT_SET': act_DOC_LAYOUT_SET,
  'SETTINGS_DOC_ROOT_CHANGE': act_SETTINGS_DOC_ROOT_CHANGE,
  'CHECKLIST_TEMPLATE_SAVE': act_CHECKLIST_TEMPLATE_SAVE,
  'CONCLUSION_TEMPLATE_SAVE': act_CONCLUSION_TEMPLATE_SAVE,
  'MEDLESING_CREATE': act_MEDLESING_CREATE,
  'MEDLESING_EDIT': act_MEDLESING_EDIT,
  'MEDLESING_COMPLETE_TOGGLE': act_MEDLESING_COMPLETE_TOGGLE,
  'MEDLESING_ITEM_TOGGLE': act_MEDLESING_ITEM_TOGGLE,
  'MEDLESING_TYPE_CHANGE': act_MEDLESING_TYPE_CHANGE,
  'MEDLESING_NOTAT_CHANGE': act_MEDLESING_NOTAT_CHANGE,
  'MEDLESING_DELETE': act_MEDLESING_DELETE,
  'TAG_FILTER_SET': act_TAG_FILTER_SET,
  'DEV_TODOS_SET': act_DEV_TODOS_SET,
  'DATA_IMPORT': act_DATA_IMPORT,
  'HIST_DATE_EDIT': act_HIST_DATE_EDIT,
  'DATA_DELETE_ALL': act_DATA_DELETE_ALL
};

function _dispatch(action, payload) {
  if (Object.prototype.hasOwnProperty.call(ACTION_HANDLERS, action)) {
    ACTION_HANDLERS[action](payload, action);
    return;
  }
  console.warn('PatentDesk dispatch: ukjent handling «' + action + '»');
}

// ── Filtrering og sortering ────────────────────────
function casesForPage(page) {
  if (PAGES[page] && PAGES[page].showAll) return cases;
  if (page === 'oppdrag') return cases.filter(function(c) { return c.type === 'oppdrag' && c.status !== 'avsluttet'; });
  if (page === 'op') return cases.filter(function(c) { return isOpCase(c) && c.status !== 'avsluttet'; });
  return cases.filter(function(c) { return (c.status || 'ny') === page && isApplication(c); });
}

// ── Alle saker: sortering på kolonneoverskriftene ──
// Sorteringen huskes mellom besøk (pt_alle_sort).
var ALL_SORT_KEYS = ['frist', 'cn', 'tittel', 'status'];
var ALL_SORT_STORE_KEY = 'pt_alle_sort';

// Ren funksjon — se test/allCasesSort.test.js.
function normalizeAllSort(v) {
  var key = (v && ALL_SORT_KEYS.indexOf(v.key) !== -1) ? v.key : null;
  if (!key) return { key: 'frist', dir: 'asc' };
  return { key: key, dir: v.dir === 'desc' ? 'desc' : 'asc' };
}

// Samme kolonne snur retningen; en ny kolonne starter stigende.
// Ren funksjon — se test/allCasesSort.test.js.
function nextAllSort(cur, key) {
  var c = normalizeAllSort(cur);
  if (c.key === key) return { key: key, dir: c.dir === 'asc' ? 'desc' : 'asc' };
  return normalizeAllSort({ key: key, dir: 'asc' });
}

// Rekkefølgen i saksflyten: aktive oppdrag, Ny, Viderebehandling, Fristarkiv, Avsluttet.
// OP-saker i en arbeidsfase står med Ny, i en ventefase med Fristarkiv.
// Ren funksjon — se test/allCasesSort.test.js.
function allCasesStatusRank(c) {
  if (c.status === 'avsluttet') return 4;
  if (c.type === 'oppdrag') return 0;
  if (isOpCase(c)) return isOpWorkPhase(c) ? 1 : 3;
  return { ny: 1, viderebehandling: 2, fristarkiv: 3 }[c.status || 'ny'] || 1;
}

// Sorterer en kopi av lista. dueOf gir fristen merket viser (deadlineFor i
// appen); på frist står avsluttede saker alltid sist, sist avsluttet først.
// Saksnummer avgjør når alt annet er likt. Ren funksjon — se test/allCasesSort.test.js.
function sortAllCases(list, sort, dueOf) {
  var srt = normalizeAllSort(sort);
  var sgn = srt.dir === 'desc' ? -1 : 1;
  var due = dueOf || function(c) { return c.dueDate || ''; };
  function str(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function byCn(a, b) { return String(a.caseNumber || '').localeCompare(String(b.caseNumber || ''), 'nb', { numeric: true }); }
  return list.slice().sort(function(a, b) {
    var r = 0;
    if (srt.key === 'frist') {
      var ca = a.status === 'avsluttet', cb = b.status === 'avsluttet';
      if (ca !== cb) return ca ? 1 : -1;
      r = ca ? str(closedDate(b) || '', closedDate(a) || '') : sgn * str(due(a) || '', due(b) || '');
    } else if (srt.key === 'cn') {
      r = sgn * byCn(a, b);
    } else if (srt.key === 'tittel') {
      r = sgn * String(a.title || '').localeCompare(String(b.title || ''), 'nb', { sensitivity: 'base' });
    } else {
      r = sgn * (allCasesStatusRank(a) - allCasesStatusRank(b));
      if (!r) r = str(due(a) || '', due(b) || '');
    }
    return r || byCn(a, b);
  });
}

// Dager siden saken ble avsluttet, eller null. Ren funksjon — se test/allCasesSort.test.js.
function closedDaysAgo(c, todayIso) {
  if (!c || c.status !== 'avsluttet') return null;
  var d = closedDate(c);
  if (!d) return null;
  return Math.round((new Date(todayIso + 'T00:00:00') - new Date(String(d).slice(0, 10) + 'T00:00:00')) / 86400000);
}

function loadAllSort() {
  var raw = _lsGet(ALL_SORT_STORE_KEY), v = null;
  try { v = raw ? JSON.parse(raw) : null; } catch (e) { v = null; }
  return normalizeAllSort(v);
}

function renderAllSortHead(show) {
  var head = document.getElementById('case-list-head');
  if (!head) return;
  head.hidden = !show;
  if (!show) return;
  var cur = loadAllSort();
  var cols = [['frist', 'Frist'], ['cn', 'Saksnr'], ['tittel', 'Tittel'], ['status', 'Status']];
  head.innerHTML = '<span class="clh-label">Sorter:</span>' + cols.map(function(col) {
    var on = cur.key === col[0];
    var dirTxt = cur.dir === 'asc' ? 'stigende' : 'synkende';
    return '<button type="button" class="clh clh-' + col[0] + (on ? ' is-on' : '') + '" data-sort="' + col[0] + '"' +
      ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
      ' title="Sorter på ' + col[1].toLowerCase() + (on ? ' (nå ' + dirTxt + ')' : '') + '" data-feature="list-sort-column">' + col[1] +
      (on ? '<span class="clh-arrow" aria-hidden="true">' + (cur.dir === 'asc' ? '\u25B2' : '\u25BC') + '</span>' : '') +
      '</button>';
  }).join('') + '<span class="clh-menu" aria-hidden="true"></span>';
}

function sortedForPage(page) {
  var ORDER = { ny:0, viderebehandling:1, fristarkiv:2, avsluttet:3 };
  var isOversikt = !!(PAGES[page] && PAGES[page].showAll);
  if (isOversikt) return sortAllCases(casesForPage(page), loadAllSort(), deadlineFor);
  return casesForPage(page).slice().sort(function(a, b) {
    var va, vb;
    if (sortCol === 'daysUntil') {
      va = daysUntil(deadlineFor(a));
      vb = daysUntil(deadlineFor(b));
    }
    else if (sortCol === 'dueDate')  { va = a.dueDate; vb = b.dueDate; }
    else if (sortCol === 'status')   { va = ORDER[a.status] || 0; vb = ORDER[b.status] || 0; }
    else { va = (a[sortCol] || '').toLowerCase(); vb = (b[sortCol] || '').toLowerCase(); }
    return va < vb ? -sortDir : va > vb ? sortDir : 0;
  });
}

