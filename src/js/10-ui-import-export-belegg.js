// ── UI ─────────────────────────────────────────────
function _bkFmtTime(iso) {
  var d = new Date(iso);
  if (isNaN(d)) return iso;
  function p(n) { return (n < 10 ? '0' : '') + n; }
  return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ' kl. ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

// Hva Datamappe-raden skal si når dataene bare ligger i nettleseren. Gir null
// når en mappe er valgt og tilgang er gitt — da viser raden mappestatusen.
// Ren funksjon — se test/dataFolderNotice.test.js.
function dataFolderNotice(supported, dirName, permGranted) {
  var risk = 'Data lagres kun i nettleseren. Tømmes nettleserdata, er alt borte.';
  if (!supported) return { warn: true, sub: risk,
    sub2: 'Denne nettleseren kan ikke lagre til en mappe — eksporter JSON jevnlig.', btn: null };
  if (!dirName) return { warn: true, sub: risk,
    sub2: 'Velg en mappe for arbeidsfil og daglige kopier', btn: 'Velg mappe' };
  if (!permGranted) return { warn: true,
    sub: 'Tilgang ikke gitt til ' + dirName + ' — data lagres foreløpig kun i nettleseren.',
    sub2: 'Arbeidsfilen oppdateres når tilgang er gitt', btn: 'Gi tilgang' };
  return null;
}

// «Koble fra» vises når en mappe er tilkoblet, også uten tilgang.
// Ren funksjon — se test/dataFolderNotice.test.js.
function dataFolderCanDisconnect(supported, dirName) {
  return !!(supported && dirName);
}

function _bkUpdateSettingsUI() {
  var cb = document.getElementById('backup-enabled-cb');
  if (!cb) return;
  cb.checked = backupEnabled();
  var sub = document.getElementById('backup-status-sub');
  var last = localStorage.getItem(BACKUP_LAST_KEY);
  if (sub) {
    var daily = _bkFsaSupported() ? ' + daglig kopi' : '';
    sub.textContent = !backupEnabled()
      ? 'Avslått — ingen øyeblikksbilder eller daglige kopier tas'
      : last
        ? 'Siste øyeblikksbilde: ' + _bkFmtTime(last) + ' (de ' + _BK_MAX_SNAPSHOTS + ' siste)' + daily
        : 'Øyeblikksbilder etter hver endring (de ' + _BK_MAX_SNAPSHOTS + ' siste)' + daily;
  }
  var row = document.getElementById('backup-folder-row');
  if (!row) return;
  row.style.display = '';
  var sub1 = document.getElementById('backup-folder-sub');
  var sub2 = document.getElementById('backup-folder-sub2');
  var btn  = document.getElementById('btn-backup-folder');
  var disc = document.getElementById('btn-backup-folder-disconnect');
  if (disc) disc.style.display = dataFolderCanDisconnect(_bkFsaSupported(), _bkDirHandle && _bkDirHandle.name) ? '' : 'none';
  function setBtn(label) {
    if (!btn) return;
    btn.style.display = label ? '' : 'none';
    if (label) btn.innerHTML = '<svg class="ti" aria-hidden="true"><use href="#ti-folder"/></svg> ' + label;
  }
  function show(n) {
    pdSetFolderNotice(n, _bkDirHandle && _bkDirHandle.name);
    row.classList.toggle('is-data-risk', !!(n && n.warn));
    if (!n) return;
    if (sub1) sub1.textContent = n.sub;
    if (sub2) sub2.textContent = n.sub2;
    setBtn(n.btn);
  }
  if (!_bkFsaSupported() || !_bkDirHandle) { show(dataFolderNotice(_bkFsaSupported(), null, false)); return; }
  var dirName = _bkDirHandle.name;
  _bkDirHandle.queryPermission({ mode: 'readwrite' }).then(function(perm) {
    var notice = dataFolderNotice(true, dirName, perm === 'granted');
    show(notice);
    if (notice) return;
    var wfLast = _lsGet(WORKFILE_LAST_KEY), dayLast = _lsGet(BACKUP_LAST_FILE_KEY);
    if (sub1) sub1.textContent = dirName + (wfLast ? ' — arbeidsfil lagret ' + _bkFmtTime(wfLast) : ' — arbeidsfil ikke skrevet ennå');
    if (sub2) {
      sub2.textContent = !backupEnabled()
        ? 'Daglige kopier er avslått'
        : 'Daglige kopier i ' + DAILY_BACKUP_DIR + '/ (' + DAILY_BACKUP_KEEP + ' siste beholdes)' +
          (dayLast ? ' · siste: ' + _bkFmtTime(dayLast).split(' kl.')[0] : '');
    }
    setBtn('Bytt mappe');
  }).catch(function() { /* bare statusteksten */ });
}

function _bkOpenRestoreModal() {
  var list = document.getElementById('backup-snapshot-list');
  list.innerHTML = '<p class="bk-snap-empty"><span class="spinner" aria-hidden="true"></span> Laster…</p>';
  openBackdrop('backup-restore-backdrop');
  _bkListSnapshots(function(err, snaps) {
    if (err || !snaps.length) {
      list.innerHTML = '<p class="bk-snap-empty">Ingen automatiske sikkerhetskopier ennå. Kopier tas noen sekunder etter hver endring.</p>';
      return;
    }
    list.innerHTML = snaps.map(function(s) {
      var n = Array.isArray(s.cases) ? s.cases.length : 0;
      return '<div class="bk-snap-row">' +
        '<span class="bk-snap-time">' + esc(_bkFmtTime(s.exported)) + '</span>' +
        '<span class="bk-snap-count">' + n + ' sak' + (n !== 1 ? 'er' : '') + '</span>' +
        '<button class="s-btn" data-bk-key="' + esc(s.exported) + '" data-feature="backup-restore-snapshot">Gjenopprett</button>' +
      '</div>';
    }).join('');
  });
}

function _bkRestoreSnapshot(key, btn) {
  function resetBtn() {
    if (btn) { btn.disabled = false; btn.innerHTML = 'Gjenopprett'; }
  }
  _bkListSnapshots(function(err, snaps) {
    var snap = snaps.find(function(s) { return s.exported === key; });
    if (!snap) { resetBtn(); showToast('✗ Fant ikke sikkerhetskopien', true); return; }
    try {
      var prep = prepareImportData(JSON.parse(JSON.stringify(snap)));
      pendingImportData = prep.data;
      _prepareImportModal(0, prep.newer);
      closeBackdrop('backup-restore-backdrop');
      openBackdrop('import-backdrop');
    } catch(e) { resetBtn(); showToast('✗ Kunne ikke lese sikkerhetskopien', true); }
  });
}

document.getElementById('backup-enabled-cb').addEventListener('change', function() {
  try { pdSetItem(BACKUP_ENABLED_KEY, this.checked ? '1' : '0'); } catch(e) { /* bare et valg */ }
  _backupEnabledCache = this.checked;
  _bkUpdateSettingsUI();
  if (this.checked) { showToast('✓ Automatisk sikkerhetskopi på'); scheduleAutoBackup(); }
  else showToast('Automatisk sikkerhetskopi avslått');
});

// Kobler datamappen fra denne nettleseren. Filene i mappen røres ikke; en
// ventende skriving fullføres først, så arbeidsfilen er à jour.
document.getElementById('btn-backup-folder-disconnect').addEventListener('click', function() {
  if (!_bkDirHandle) return;
  if (isReadOnlyTab()) { onReadOnlyWriteBlocked(); return; }
  var name = _bkDirHandle.name;
  var pending = !!_wfTimer && _wfReady;
  if (_wfTimer) { clearTimeout(_wfTimer); _wfTimer = null; }
  (pending ? _wfWrite() : Promise.resolve()).then(function() {
    wfForgetFolder();
    showToast('Datamappen ' + name + ' er koblet fra — data lagres nå kun i nettleseren');
  });
});

document.getElementById('btn-backup-folder').addEventListener('click', function() {
  if (!_bkFsaSupported()) return;
  if (isReadOnlyTab()) { onReadOnlyWriteBlocked(); return; }
  var pick = function() {
    window.showDirectoryPicker({ mode: 'readwrite' }).then(function(handle) {
      _bkDirHandle = handle;
      _bkSaveDirHandle(handle);
      // Ny mappe: ingen kjent arbeidsfil eller daglig kopi ennå
      try {
        pdRemoveItem(BACKUP_LAST_FILE_KEY);
        pdRemoveItem(WORKFILE_LAST_KEY);
        pdRemoveItem(WORKFILE_SYNCED_KEY);
      } catch(e) { /* beste forsøk */ }
      _wfDailyDoneFor = null;
      _bkUpdateSettingsUI();
      showToast('✓ Datamappe valgt: ' + handle.name);
      _wfSync();
    }).catch(function(e) { if (!e || e.name !== 'AbortError') console.warn('PatentDesk: datamappen ble ikke valgt', e && e.name); }); // avbrutt av bruker: stille
  };
  if (_bkDirHandle) {
    _bkDirHandle.queryPermission({ mode: 'readwrite' }).then(function(perm) {
      if (perm === 'granted') { pick(); return; } // bytt mappe
      _wfPermAsked = true; // ingen ny automatisk forespørsel etter denne
      _bkDirHandle.requestPermission({ mode: 'readwrite' }).then(function(p2) {
        if (p2 === 'granted') { _bkUpdateSettingsUI(); _wfSync(); }
        else pick();
      }).catch(pick);
    }).catch(pick);
  } else pick();
});

document.getElementById('btn-backup-restore').addEventListener('click', _bkOpenRestoreModal);
document.getElementById('btn-backup-restore-close').addEventListener('click', function() { closeBackdrop('backup-restore-backdrop'); });
document.getElementById('backup-restore-backdrop').addEventListener('click', function(e) { if (e.target === this) closeBackdrop('backup-restore-backdrop'); });
document.getElementById('backup-snapshot-list').addEventListener('click', function(e) {
  var btn = e.target.closest('[data-bk-key]');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>';
  _bkRestoreSnapshot(btn.dataset.bkKey, btn);
});

// Ta ventende kopi og skriv arbeidsfilen umiddelbart når fanen skjules/lukkes
document.addEventListener('visibilitychange', function() {
  if (document.visibilityState !== 'hidden') return;
  if (_bkTimer) { clearTimeout(_bkTimer); runAutoBackup(); }
  if (_wfTimer) { clearTimeout(_wfTimer); _wfFlush(); }
});

function _bkInit() {
  // Venter på skrivelåsen: en kun-lesing-fane avstemmer, skriver og kopierer ikke
  whenTabModeKnown(function() {
    if (isReadOnlyTab()) { _bkLoadDirHandle(_bkUpdateSettingsUI); return; }
    _bkInitWriter();
  });
}

function _bkInitWriter() {
  _bkLoadDirHandle(function() {
    _bkUpdateSettingsUI();
    usageScheduleFlush(); // tellere som ventet på datamappen
    if (backupEnabled()) scheduleAutoBackup();
    if (!_bkDirHandle || !_bkFsaSupported()) return;
    // Arbeidsfilen avstemmes mot nettleseren før noe skrives til den
    _bkDirHandle.queryPermission({ mode: 'readwrite' }).then(function(perm) {
      if (perm === 'granted') _wfSync();
      else _bkUpdateSettingsUI(); // datamappe-linjen ber om tilgang
    }).catch(function(e) { console.warn('PatentDesk: tilgang til datamappen ble ikke sjekket ved oppstart', e && e.name); });
  });
}

// ── Eksport ────────────────────────────────────────
document.getElementById('btn-export').addEventListener('click', function() {
  var blob = new Blob([JSON.stringify(makeExportPayload(), null, 2)], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'patentdesk-' + todayStr() + '.json'; a.click();
  URL.revokeObjectURL(a.href);
  showToast('✓ Lagret til ' + a.download);
  pulseConfirm(this);
});

document.getElementById('btn-export-csv').addEventListener('click', function() {
  function csvCell(val) { return '"' + String(val || '').replace(/"/g, '""') + '"'; }
  var rows = caseCsvRows(cases, loadSakData).map(function(r) { return r.map(csvCell).join(';'); });
  var blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'patentdesk-' + todayStr() + '.csv'; a.click();
  URL.revokeObjectURL(a.href);
  showToast('✓ Eksportert til ' + a.download);
  pulseConfirm(this);
});

// Radene i CSV-eksporten, med overskrift først. detailsFn(id) gir
// saksdetaljene, der innleveringsdatoen ligger. Oppdrag er «Aktiv» eller
// «Utført» — de har ingen saksflyt. Ren funksjon — se test/exportSearch.test.js.
function caseCsvRows(list, detailsFn) {
  var rows = [['Saksnummer', 'Type', 'Status', 'Utfall', 'Forfallsdato', 'Tittel', 'Notater', 'Stikkord', 'Innleveringsdato', 'Ikke fordelt']];
  (list || []).forEach(function(c) {
    var isOp = c.type === 'oppdrag';
    var isOpC = isOpCase(c);
    var status = isOp ? (c.status === 'avsluttet' ? 'Utført' : 'Aktiv') : ((STATUS_CONFIG[c.status] || {}).label || c.status || '');
    var outcome = isOpC ? (OP_OUTCOMES[(c.op || {}).outcome] || '')
      : !isOp && Object.prototype.hasOwnProperty.call(OUTCOMES, c.outcome) ? OUTCOMES[c.outcome].label : '';
    var d = isOp || isOpC ? null : detailsFn(c.id);
    rows.push([c.caseNumber || '', isOp ? 'Oppdrag' : isOpC ? 'OP-sak' : 'Søknad', status, outcome, toDisplay(c.dueDate || ''),
      c.title || '', c.notes || '', c.tags || '', toDisplay((d && d.filingDate) || ''), isUnassigned(c) ? 'Ja' : '']);
  });
  return rows;
}

// ── Import ─────────────────────────────────────────
var pendingImportData = null;

// Dekoder, migrerer og validerer en eksportfil før den lastes inn — felles for
// filimport, øyeblikksbilder og arbeidsfilen. Kaster ved ugyldig format.
// skipped = antall saker forkastet ved validering.
function prepareImportData(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.cases)) throw new Error('Ugyldig format');
  var newer    = importSchemaCheck(data) === 'newer';
  var migrated = migrateCases(data.cases.map(decodeCase));
  var valid    = migrated.filter(_validateImportCase);
  data.cases   = valid;
  // Saksdetaljene skrives rått til pt_sak_* ved import — rundene normaliseres her
  if (data.sakDetails && typeof data.sakDetails === 'object' && !Array.isArray(data.sakDetails)) {
    // Oppføringer som ikke er rene objekter forkastes, så lokale detaljer beholdes
    Object.keys(data.sakDetails).forEach(function(id) {
      var sd = data.sakDetails[id];
      if (!sd || typeof sd !== 'object' || Array.isArray(sd)) { delete data.sakDetails[id]; return; }
      data.sakDetails[id] = normalizeImportSakDetails(sd);
    });
  }
  // Validate stats structure — ignore if malformed
  if (data.stats && (typeof data.stats !== 'object' || !Array.isArray(data.stats.log))) {
    delete data.stats;
  }
  return { data: data, skipped: migrated.length - valid.length, newer: newer };
}

// Velger hvilke saksdetaljer DATA_IMPORT skriver til pt_sak_*. Flett: bare for
// saker som besto valideringen i samme import. Erstatt: som før, alle
// oppføringer. Aldri en oppføring som ikke er et rent objekt. Ren funksjon —
// se test/roundsFixes.test.js.
function importSakDetailsToWrite(sakDetails, validCases, mode) {
  var out = {};
  if (!sakDetails || typeof sakDetails !== 'object' || Array.isArray(sakDetails)) return out;
  var ok = {};
  (Array.isArray(validCases) ? validCases : []).forEach(function(c) { if (c && c.id != null) ok[c.id] = true; });
  Object.keys(sakDetails).forEach(function(id) {
    var sd = sakDetails[id];
    if (!sd || typeof sd !== 'object' || Array.isArray(sd)) return;
    if (mode === 'merge' && !Object.prototype.hasOwnProperty.call(ok, id)) return;
    out[id] = sd;
  });
  return out;
}

// Fyller import-modalen med antall og fletteforklaring (matcher på sakens id),
// og nullstiller modus til «Erstatt alt». skipped = antall rader forkastet ved validering.
// newer: filen er fra en nyere app (importSchemaCheck) — vis advarselen.
function _prepareImportModal(skipped, newer) {
  var n = pendingImportData ? pendingImportData.cases.length : 0;
  var countTxt = n + ' sak' + (n !== 1 ? 'er' : '');
  if (skipped > 0) countTxt += ' (' + skipped + ' hoppet over — ugyldig format)';
  document.getElementById('import-count').textContent = countTxt;

  var existing = {};
  cases.forEach(function(c) { existing[c.id] = true; });
  var matched = pendingImportData ? pendingImportData.cases.filter(function(c) { return existing[c.id]; }).length : 0;
  var fresh = n - matched;
  var desc = document.getElementById('import-merge-desc');
  if (desc) {
    desc.textContent = 'Beholder nåværende saker. ' +
      matched + ' oppdateres (finnes allerede), ' + fresh + ' ny' + (fresh !== 1 ? 'e' : '') + ' legges til.';
  }
  var warn = document.getElementById('import-newer-warning');
  if (warn) {
    warn.textContent = newer && pendingImportData ? importNewerNotice(pendingImportData) : '';
    warn.hidden = !warn.textContent;
  }
  var replaceRadio = document.querySelector('input[name="import-mode"][value="replace"]');
  if (replaceRadio) replaceRadio.checked = true;
}

function _selectedImportMode() {
  var sel = document.querySelector('input[name="import-mode"]:checked');
  return sel ? sel.value : 'replace';
}

document.getElementById('btn-import').addEventListener('click', function() {
  document.getElementById('import-file-input').value = '';
  document.getElementById('import-file-input').click();
});
document.getElementById('import-file-input').addEventListener('change', function(e) {
  var file = e.target.files[0]; if (!file) return;
  var reader = new FileReader();
  reader.onload = function(ev) {
    try {
      var prep = prepareImportData(JSON.parse(ev.target.result));
      pendingImportData = prep.data;
      _prepareImportModal(prep.skipped, prep.newer);
      openBackdrop('import-backdrop');
    } catch(err) { showToast('✗ Kunne ikke lese filen — ugyldig format', true); }
  };
  reader.readAsText(file);
});
document.getElementById('btn-import-cancel').addEventListener('click', function() { closeBackdrop('import-backdrop'); pendingImportData = null; });
document.getElementById('import-backdrop').addEventListener('click', function(e) { if (e.target === this) { closeBackdrop('import-backdrop'); pendingImportData = null; } });
document.getElementById('btn-import-confirm').addEventListener('click', function() {
  if (!pendingImportData) return;
  dispatch('DATA_IMPORT', { data: pendingImportData, mode: _selectedImportMode() });
  pendingImportData = null;
});

// Hendelsens tidspunkt med ny dato (YYYY-MM-DD) og samme klokkeslett, i lokal
// tid. Ren funksjon — se test/dataIntegrity.test.js.
function replaceDatePart(iso, ymd) {
  var d = new Date(iso), p = ymd.split('-');
  d.setFullYear(+p[0], +p[1] - 1, +p[2]);
  return d.toISOString();
}

// ── Hendelseslogg: klikk ──────────────────────────
document.getElementById('log-tbody').addEventListener('click', function(e) {
  var btn = e.target.closest('.btn-log-edit');
  if (btn) {
    var logId = btn.dataset.logId;
    var idx   = (logId && isNaN(+logId))
      ? stats.log.findIndex(function(entry) { return entry.id === logId; })
      : parseInt(logId, 10);
    var entry = stats.log[idx];
    if (!entry) return;
    openFristModal(
      entry.caseNumber, formatDateTime(entry.date),
      'Endre datoen for denne hendelsen (' + (entry.type || '') + ').',
      function(newDate) {
        dispatch('STATS_LOG_DATE_EDIT', { idx: idx, date: newDate });
      }
    );
    return;
  }
  var card = e.target.closest('.log-card');
  if (card && card.dataset.sakId) { navigateTo('sak/' + card.dataset.sakId); }
});

// ── Belegg-beregning ───────────────────────────────
// beleggCaseDays: arbeidsdagene én sak bokfører i belegget i dagene
// [startOffset, endOffset) etter today (lokal midnatt). Delt av computeBelegg
// og beleggBreakdown, så tallet og forklaringen alltid er like.
// kind: 'overdue' (hele arbeidsvinduet fra i dag), 'prio_overdue' (Ny med prioritet der planen
// og den faktiske fristen er passert: myk frist, ingen straff, 0 dager) eller 'window' (arbeidsvinduet).
function beleggCaseDays(c, today, startOffset, endOffset) {
  var r = beleggCaseOffsets(c, today, startOffset, endOffset);
  return { kind: r.kind, days: r.offsets.length, planDue: r.planDue };
}

// beleggCaseOffsets: de samme dagene som beleggCaseDays teller, men som
// dagforskyvninger fra today (hver er en arbeidsdag). Kurven per dag bruker den
// for å regne saken én gang i stedet for én gang per dag.
function beleggCaseOffsets(c, today, startOffset, endOffset) {
  var planDue = opPlanDue(c, isoLocalDate(today));
  var due     = new Date(planDue + 'T00:00:00');
  var dueOff  = Math.round((due - today) / 86400000);
  var out = [];

  // Forfalt: vinduet ligger i fortiden, men arbeidet er fortsatt ugjort.
  // Bokfør hele arbeidsvinduet på de nærmeste arbeidsdagene fra i dag — det
  // er der arbeidet må presses inn. Er vinduet lengre enn periode 1, går
  // resten over i periode 2.
  if (dueOff < 0) {
    if (isPriorityPastDue(c, isoLocalDate(today))) return { kind: 'prio_overdue', offsets: [], planDue: planDue };
    overduePenaltyOffsets(today, workWindowDays(c)).forEach(function(j) {
      if (j >= startOffset && j < endOffset) out.push(j);
    });
    return { kind: 'overdue', offsets: out, planDue: planDue };
  }

  // Vinduet er workWindowDays arbeidsdager og slutter på (og inkluderer)
  // fristen; fridager inni det strekker det bakover (workWindowStart).
  var ws       = new Date(workWindowStart(planDue, workWindowDays(c)) + 'T00:00:00');
  var winStart = Math.round((ws - today) / 86400000);
  for (var i = Math.max(startOffset, winStart); i < Math.min(endOffset, dueOff + 1); i++) {
    if (!isNonWorkday(addDaysLocal(today, i))) out.push(i);
  }
  return { kind: 'window', offsets: out, planDue: planDue };
}

// beleggCountedCases: sakene som bokfører dager i belegget — de samme for
// kortet (computeBelegg) og kurven per dag (beleggDailyCurve). OP-saker: den
// anslåtte Avgjørelse-blokken er arbeid fra første dag. counts (valgfri)
// erstatter countsInBelegg (tillegget for ikke-fordelte saker).
function beleggCountedCases(log, counts) {
  var list = cases || [];
  return list.concat(opProvisionalCases(list)).filter(counts || function(c) { return countsInBelegg(c, log); });
}

// ── Belegg per dag (stripen under sporet i stor visning) ────────────────────
// beleggDailyCurve: én post per dag i [0, days) fra today (lokal midnatt):
// { offset, date, workday, busy, pct }. busy er summen av
// beleggCaseDays(c, today, i, i+1) over de samme sakene som kortet, så summen
// over [0, H) er computeBelegg(H).busy. En arbeidsdag har kapasitet 1, så
// pct = busy · 100; fridager (helg, rød dag, ferie) har pct null.
// Rene funksjoner — se test/beleggCurve.test.js.
function beleggDailyCurve(days, log, today) {
  if (log === undefined) log = typeof medlLog !== 'undefined' ? medlLog : [];
  if (!today) { today = new Date(); today.setHours(0, 0, 0, 0); }
  var out = [];
  for (var i = 0; i < days; i++) {
    var d = addDaysLocal(today, i);
    out.push({ offset: i, date: isoLocalDate(d), workday: !isNonWorkday(d), busy: 0, pct: 0 });
  }
  beleggCountedCases(log).forEach(function(c) {
    // Hver sak regnes én gang; dagene den bokfører legges oppå kurven
    beleggCaseOffsets(c, today, 0, days).offsets.forEach(function(i) {
      if (out[i].workday) out[i].busy += 1;
    });
  });
  out.forEach(function(o) { o.pct = o.workday ? o.busy * 100 : null; });
  return out;
}

// beleggCurvePeak: den høyeste arbeidsdagen i de første horizonDays dagene,
// den tidligste ved likt. null uten arbeidsdager.
function beleggCurvePeak(curve, horizonDays) {
  var best = null;
  (curve || []).forEach(function(o) {
    if (!o.workday || o.offset >= horizonDays) return;
    if (!best || o.pct > best.pct) best = { pct: o.pct, date: o.date };
  });
  return best;
}

var BELEGG_WEEKDAYS_SHORT = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'];
// beleggCurvePeakText: «Høyest belegg: 300 % (man 21. des)», tom uten topp.
function beleggCurvePeakText(peak) {
  if (!peak) return '';
  var d = new Date(peak.date + 'T00:00:00');
  return 'Høyest belegg: ' + peak.pct + ' % (' + BELEGG_WEEKDAYS_SHORT[d.getDay()] + ' ' + d.getDate() + '. ' +
    TL_MONTHS_SHORT[d.getMonth()] + ')';
}

// beleggStripCols: søylene i stripen, bare arbeidsdager. h er høyden som andel
// av skalaen (0–BELEGG_CURVE_MAX_PCT); over: mer enn 100 % (rød); capped:
// høyere enn skalaen (▲ på toppen).
var BELEGG_CURVE_MAX_PCT = 200;
function beleggStripCols(curve) {
  return (curve || []).filter(function(o) { return o.workday; }).map(function(o) {
    return { offset: o.offset, pct: o.pct, h: Math.min(o.pct, BELEGG_CURVE_MAX_PCT) / BELEGG_CURVE_MAX_PCT,
      over: o.pct > 100, capped: o.pct > BELEGG_CURVE_MAX_PCT };
  });
}

// today (valgfri, lokal midnatt): dagen det regnes fra. beleggBreakdown gir
// sin, så tallet og delene regnes fra samme dag også rundt midnatt.
function computeBelegg(horizonDays, log, today) {
  // Medlesingsloggen: saker sendt til medlesing teller ikke (countsInBelegg)
  if (log === undefined) log = typeof medlLog !== 'undefined' ? medlLog : [];
  if (!today) { today = new Date(); today.setHours(0, 0, 0, 0); }

  // Beregn arbeidsdager i perioden (ekskl. helger, røde dager, ferie)
  function workdaysInRange(startOffset, endOffset) {
    var count = 0;
    for (var i = startOffset; i < endOffset; i++) {
      if (!isNonWorkday(addDaysLocal(today, i))) count++;
    }
    return count;
  }

  var period1Work = workdaysInRange(0, horizonDays);
  var period2Work = workdaysInRange(horizonDays, horizonDays * 2);

  // Opptatte dager = summen av arbeidsdager i arbeidsvinduet til hver sak som
  // faktisk er ditt arbeid (se countsInBelegg).
  //
  // Merk: dette er en sum, ikke et sett med unike datoer — to saker med
  // overlappende vinduer teller den samme datoen to ganger. Det er med vilje.
  // Arbeidsvinduet er et estimat på arbeidsmengde (se workWindowDays),
  // og belegg = estimert arbeid / tilgjengelig kapasitet. Med unike datoer
  // ville ti saker med frist samme dag gitt samme belegg som én sak — altså
  // stille i det ene tilfellet der du mest trenger et varsel. Derfor kan
  // prosenten passere 100, og skal gjøre det: det betyr overbooket.
  function busyWorkdays(startOffset, endOffset, counts) {
    var busyCount = 0;
    beleggCountedCases(log, counts).forEach(function(c) {
      busyCount += beleggCaseDays(c, today, startOffset, endOffset).days;
    });
    return busyCount;
  }

  var busy1 = busyWorkdays(0, horizonDays);
  var busy2 = busyWorkdays(horizonDays, horizonDays * 2);

  var pct1 = period1Work > 0 ? Math.round((busy1 / period1Work) * 100) : 0;
  var pct2 = period2Work > 0 ? Math.round((busy2 / period2Work) * 100) : 0;

  // Det saker du har meldt deg på, men ikke fått ennå, ville lagt til i
  // periode 1. Holdes utenfor pct1 og vises som et eget tillegg.
  var potentialBusy = busyWorkdays(0, horizonDays, countsAsPotentialBelegg);
  var potentialPct  = period1Work > 0 ? Math.round((potentialBusy / period1Work) * 100) : 0;

  // Feriedager i periode 1
  var vacDays = 0;
  for (var i = 0; i < horizonDays; i++) {
    var d = addDaysLocal(today, i);
    var ds = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    if (vacations.some(function(v) { return ds >= v.from && ds <= v.to; })) vacDays++;
  }

  return { pct1: pct1, pct2: pct2, busy: busy1, avail: period1Work, vac: vacDays,
           potentialBusy: potentialBusy, potentialPct: potentialPct };
}

// beleggBreakdown: «Hva teller?» — hva belegget i periode 1 består av. Tallene
// kommer fra computeBelegg og beleggCaseDays, så delene summerer til tallet på
// kortet (items[].days → busy). Hver sak er enten et bidrag (items) eller holdt
// utenfor med en grunn (excluded, se beleggExclusionReason); en OP-sak kan i
// tillegg ha sin anslåtte Avgjørelse-blokk som bidrag. Ren funksjon gitt
// cases/medlLog/isNonWorkday — se test/beleggBreakdown.test.js.
function beleggBreakdown(horizonDays, log) {
  if (log === undefined) log = typeof medlLog !== 'undefined' ? medlLog : [];
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var res   = computeBelegg(horizonDays, log, today);
  var excluded = {};
  BELEGG_EXCLUSION_ORDER.forEach(function(k) { excluded[k] = []; });
  function ref(c) { return { id: c.id, caseNumber: c.caseNumber || '', title: c.title || '', dueDate: c.dueDate || '' }; }

  var potentialCount = 0;
  (cases || []).forEach(function(c) {
    var why = beleggExclusionReason(c, log);
    if (why) excluded[why].push(ref(c));
    // Tillegget nevner bare de ikke-fordelte som faktisk gir noe i perioden
    if (why === 'unassigned' && countsAsPotentialBelegg(c) && beleggCaseDays(c, today, 0, horizonDays).days > 0) potentialCount++;
  });
  var todayIso = isoLocalDate(today);

  var items = [];
  cases.concat(opProvisionalCases(cases)).filter(function(c) { return countsInBelegg(c, log); }).forEach(function(c) {
    var d = beleggCaseDays(c, today, 0, horizonDays);
    if (d.days <= 0) {
      if (d.kind === 'prio_overdue') excluded.prio_overdue.push(ref(c));
      else if (!c.provisional) excluded.later.push(ref(c));
      return;
    }
    var op = isOpCase(c);
    items.push({
      id: c.id, caseNumber: c.caseNumber || '', title: c.title || '',
      source: op ? (c.provisional ? 'op_provisional' : 'op') : c.type === 'oppdrag' ? 'oppdrag' : c.status,
      // Tatt med av en bryter i Innstillinger › Belegg (beleggCounts)
      unassigned: !op && isUnassigned(c),
      medl: !op && !!(log && log.length && isMedlDone(c, log)),
      phase: op ? opPhaseLabel(c.status) : '',
      provisional: !!c.provisional,
      kind: d.kind, days: d.days, due: d.planDue, windowDays: workWindowDays(c),
      // Fristen som vises: den faktiske (deadlineFor), ikke planen tellingen følger
      deadline: deadlineFor(c) || d.planDue, overdue: (deadlineFor(c) || d.planDue) < todayIso
    });
  });
  items.sort(function(a, b) { return b.days - a.days || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0); });

  return { horizon: horizonDays, busy: res.busy, avail: res.avail, pct: res.pct1,
           vac: res.vac, offDays: horizonDays - res.avail,
           potentialPct: res.potentialPct, potentialCount: potentialCount,
           items: items, excluded: excluded };
}

// Teksten for hver grunn i «Teller ikke». Rekkefølgen er BELEGG_EXCLUSION_ORDER.
var BELEGG_EXCLUSION_LABELS = {
  fristarkiv: 'Fristarkiv — søkerens frist, ikke ditt arbeid',
  medl:       'Sendt til medlesing — så godt som ferdig (kan slås på over)',
  vb_off:     'Viderebehandling (slått av)',
  op_wait:    'OP i ventefase — en milepæl, ikke arbeid',
  unassigned: 'Ikke fordelt ennå (kan slås på over)',
  oppdrag:    'Oppdrag — tar tid i planen, men teller ikke i belegget (kan slås på over)',
  later:      'Arbeidet ligger etter perioden',
  prio_overdue: 'Prioritet fra annen søknad, forfalt — myk frist, ingen straff',
  no_due:     'Mangler frist',
  other:      'Annen status',
  avsluttet:  'Avsluttet'
};

// Bryterne øverst i «Hva teller?» (samme som i Innstillinger › Belegg).
var BELEGG_COUNT_SWITCHES = [
  ['oppdrag', 'Oppdrag'], ['unassigned', 'Ikke fordelt'],
  ['medl', 'Hos medleser'], ['viderebehandling', 'Viderebehandling']
];

// beleggBreakdownHtml: innholdet i «Hva teller?»-panelet fra beleggBreakdown.
// opts (valgfri): { counts: beleggCounts, readOnly } tegner bryterne for hva
// som teller; deaktivert i en skrivebeskyttet fane. All sakstekst går gjennom
// esc. Ren funksjon — se test/beleggBreakdown.test.js og test/beleggCounts.test.js.
function beleggBreakdownHtml(b, opts) {
  function dager(n) { return n + (n === 1 ? ' arbeidsdag' : ' arbeidsdager'); }
  function what(i) {
    if (i.source === 'op_provisional') return 'OP · Avgjørelse (anslått)' + (i.kind === 'overdue' ? ' · forfalt' : '');
    // Saker en bryter i Innstillinger har tatt med, sier hvorfor de er med
    var extra = (i.unassigned ? ' · ikke fordelt' : '') + (i.medl ? ' · hos medleser' : '');
    if (i.source === 'oppdrag') return 'Oppdrag · ' + (i.kind === 'overdue' ? 'forfalt · ' : '') + 'varighet ' + i.windowDays + ' d';
    if (i.kind === 'overdue') return 'Forfalt · vindu ' + i.windowDays + ' d' + extra;
    if (i.source === 'op') return 'OP · ' + i.phase + ' · vindu ' + i.windowDays + ' d';
    return (i.source === 'viderebehandling' ? 'Viderebehandling' : 'Ny') + ' · vindu ' + i.windowDays + ' d' + extra;
  }
  var off = b.offDays > 0
    ? ' ' + b.offDays + (b.offDays === 1 ? ' dag' : ' dager') + ' er helg, fridag eller ferie' +
      (b.vac > 0 ? ' (herav ' + b.vac + ' feriedager)' : '') + '.'
    : '';
  var html = '<h3 class="bw-title" id="belegg-why-title" tabindex="-1">' + b.pct + ' % = ' + b.busy + ' av ' + dager(b.avail) + '</h3>' +
    '<p class="bw-cap">Neste ' + b.horizon + ' dager: ' + dager(b.avail) + ' å jobbe på.' + off + '</p>';

  if (opts && opts.counts) {
    html += '<fieldset class="bw-counts"><legend class="bw-counts-legend">Ta med</legend>' +
      BELEGG_COUNT_SWITCHES.map(function(sw) {
        return '<label class="bw-count-opt"><input type="checkbox" id="bw-count-' + sw[0] + '" data-bw-count="' + sw[0] + '"' +
          ' data-feature="belegg-why-count"' + (opts.counts[sw[0]] === true ? ' checked' : '') + (opts.readOnly ? ' disabled' : '') + '> ' +
          sw[1] + '</label>';
      }).join('') + '</fieldset>';
  }

  if (!b.items.length) {
    html += '<p class="bw-empty">Ingen saker teller i belegget nå.</p>';
  } else {
    html += '<table class="bw-table"><caption class="sr-only">Saker som teller i belegget</caption>' +
      '<thead><tr><th scope="col">Sak</th><th scope="col">Hva</th><th scope="col">Frist</th><th scope="col" class="bw-num">Dager</th></tr></thead><tbody>' +
      b.items.map(function(i) {
        return '<tr' + (i.kind === 'overdue' ? ' class="bw-overdue"' : '') + '>' +
          '<td><a href="#" class="bw-case" data-feature="belegg-why-case" data-sak-id="' + esc(i.id) + '">' + esc(i.caseNumber || '(uten nummer)') + '</a></td>' +
          '<td>' + esc(what(i)) + '</td>' +
          '<td class="bw-date' + (i.overdue ? ' bw-date-late' : '') + '">' + esc(i.deadline ? formatDate(i.deadline) : '') +
            (i.overdue ? ' <span class="bw-flag">forfalt</span>' : '') +
            (i.due && i.due !== i.deadline ? '<span class="bw-plan">planlagt ' + esc(formatDate(i.due)) + '</span>' : '') + '</td>' +
          '<td class="bw-num">' + i.days + '</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><th scope="row" colspan="3">Sum</th><td class="bw-num">' + b.busy + '</td></tr></tfoot></table>';
  }
  if (b.potentialPct > 0) {
    html += '<p class="bw-extra">+' + b.potentialPct + ' % hvis du får ' +
      (b.potentialCount === 1 ? 'den ikke-fordelte saken' : 'de ' + b.potentialCount + ' ikke-fordelte sakene') + '.</p>';
  }

  var groups = BELEGG_EXCLUSION_ORDER.filter(function(k) { return b.excluded[k] && b.excluded[k].length; });
  if (groups.length) {
    html += '<h4 class="bw-sub">Teller ikke</h4><div class="bw-excl">' + groups.map(function(k) {
      var list = b.excluded[k];
      var head = '<span class="bw-reason">' + esc(BELEGG_EXCLUSION_LABELS[k] || k) + '</span> <span class="bw-count">' + list.length + '</span>';
      // Avsluttede saker kan være hundrevis: bare antallet
      if (k === 'avsluttet') return '<div class="bw-excl-row">' + head + '</div>';
      return '<details class="bw-excl-row" data-group="' + k + '"><summary data-feature="belegg-why-group">' + head + '</summary><ul class="bw-excl-list">' +
        list.map(function(x) {
          return '<li><a href="#" class="bw-case" data-feature="belegg-why-case" data-sak-id="' + esc(x.id) + '">' + esc(x.caseNumber || '(uten nummer)') + '</a></li>';
        }).join('') + '</ul></details>';
    }).join('') + '</div>';
  }
  html += '<p class="bw-foot">Hver sak teller arbeidsdagene i arbeidsvinduet sitt som ligger i perioden; en forfalt sak teller hele arbeidsvinduet sitt fra i dag. ' +
    'Overlapp telles dobbelt med vilje, så belegget kan gå over 100 %.</p>';
  return html;
}

// Belegg-søylen i prosent av sin egen bredde. Over 100 % vokser skalaen, så
// det som går over kapasiteten, blir et eget felt etter 100 %-merket; skalaen
// stopper på 200 % så merket ikke krymper bort. overPct er alltid det sanne
// overskuddet. Ren funksjon — se test/beleggBar.test.js.
function beleggBar(pct) {
  var p = (typeof pct === 'number' && isFinite(pct) && pct > 0) ? pct : 0;
  var scale = Math.min(Math.max(p, 100), 200);
  var fill  = Math.round(Math.min(p, 100) / scale * 100);
  var over  = p > 100 ? 100 - fill : 0;
  return { fill: fill, over: over, mark: Math.round(100 / scale * 100), overPct: Math.max(p - 100, 0) };
}

// Fargen på belegget: grønn under 60 %, gul under 80 %, ellers rød.
// Ren funksjon — se test/glide.test.js.
function beleggColor(pct) {
  return pct < 60 ? 'var(--belegg-low)' : pct < 80 ? 'var(--belegg-mid)' : 'var(--danger)';
}

// beleggCountSteps: tallene prosenten teller gjennom fra forrige verdi til
// den nye (frames + 1 trinn, avtagende fart). Det siste trinnet er alltid
// `to`, tallet computeBelegg ga. Uten forrige verdi (første tegning), uten
// endring eller uten bilder: bare `to`. Ren funksjon — se test/glide.test.js.
function beleggCountSteps(from, to, frames) {
  if (typeof from !== 'number' || !isFinite(from) || from === to || !(frames > 0)) return [to];
  var out = [];
  for (var i = 0; i <= frames; i++) {
    var t = i / frames, e = 1 - Math.pow(1 - t, 3);
    out.push(i === frames ? to : Math.round(from + (to - from) * e));
  }
  return out;
}

// Glid på Belegg-kortet (bare visning): søylen og fargen glir i CSS
// (.belegg-glide), og tallet teller opp over 300 ms. Det endelige tallet står
// i elementet med en gang (skjermlesere); tellingen tegnes over det med
// ::after (data-count) og er skjult for skjermlesere. Første tegning og
// «redusert bevegelse» viser tallet med en gang.
var BELEGG_GLIDE_MS = 300;
var _beleggShownPct = null, _beleggCountRaf = 0, _beleggCountNow = null;
function beleggMotionOk() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) &&
    !!(window.CSS && CSS.supports && CSS.supports('content', '"x" / ""'));
}
function beleggCountUp(pctEl, from, to) {
  // Endres tallet midt i en telling, fortsetter den fra det som vises nå
  if (_beleggCountRaf) { cancelAnimationFrame(_beleggCountRaf); if (_beleggCountNow !== null) from = _beleggCountNow; }
  _beleggCountRaf = 0;
  var steps = beleggMotionOk() ? beleggCountSteps(from, to, 18) : [to];
  if (steps.length < 2) { pctEl.classList.remove('is-counting'); return; }
  var t0 = performance.now();
  function frame(now) {
    var k = Math.min(1, (now - t0) / BELEGG_GLIDE_MS);
    var v = steps[Math.round(k * (steps.length - 1))];
    _beleggCountNow = v;
    pctEl.dataset.count = v + '%';
    pctEl.style.setProperty('--belegg-count-color', beleggColor(v));
    if (k < 1) { _beleggCountRaf = requestAnimationFrame(frame); return; }
    _beleggCountRaf = 0;
    _beleggCountNow = null;
    pctEl.classList.remove('is-counting');
  }
  pctEl.classList.add('is-counting');
  frame(t0);
}

function renderBeleggCard() {
  var res   = computeBelegg(beleggHorizon);
  var pct   = res.pct1;
  var pct2  = res.pct2;
  var card  = document.getElementById('home-card-belegg');
  var pctEl = document.getElementById('belegg-pct');
  var subEl = document.getElementById('belegg-sub');
  if (!pctEl || !subEl) return;

  var color = beleggColor(pct);
  // Glid bare etter første tegning (CSS-overgangene står i .belegg-glide)
  var prev = _beleggShownPct;
  _beleggShownPct = pct;
  if (card && prev !== null) card.classList.add('belegg-glide');
  if (card) card.style.borderLeftColor = color;
  pctEl.textContent = pct + '%';
  pctEl.style.color = color;
  beleggCountUp(pctEl, prev, pct);
  var hzEl = document.getElementById('belegg-horizon');
  if (hzEl) hzEl.textContent = 'neste ' + beleggHorizon + ' dager';

  var bar = beleggBar(pct);
  var fillEl = document.getElementById('belegg-bar-fill');
  var overEl = document.getElementById('belegg-bar-over');
  var markEl = document.getElementById('belegg-bar-mark');
  if (fillEl) { fillEl.style.width = bar.fill + '%'; fillEl.style.background = color;
                fillEl.style.borderRadius = bar.over ? '3px 0 0 3px' : '3px'; }
  if (overEl) overEl.style.width = bar.over + '%';
  if (markEl) markEl.style.left = bar.mark + '%';

  var diff = pct2 - pct;
  var arrow = diff > 2 ? '↑' : diff < -2 ? '↓' : '→';
  var cls2  = diff > 2 ? 'belegg-sub-up' : diff < -2 ? 'belegg-sub-down' : 'belegg-sub-same';
  subEl.innerHTML = (bar.overPct ? '<span class="belegg-over">' + bar.overPct + '% over kapasitet</span>&nbsp;·&nbsp;' : '') +
    '<span class="' + cls2 + '">' + arrow + ' ' + pct2 + '%</span> neste periode' +
    (res.potentialPct > 0
      ? '&nbsp;·&nbsp;<span class="belegg-potential" title="Saker du har meldt deg på, men ikke fått fordelt ennå">+' + res.potentialPct + '% hvis du får de ikke-fordelte</span>'
      : '');
  renderBeleggWhy();
}

// «Hva teller?»-panelet tegnes bare når det er åpent; renderBeleggCard tegner
// det på nytt når tallene endres.
// Fokus og åpne grupper beholdes når panelet tegnes på nytt mens det er åpent.
var _beleggWhyHtml = '';
function renderBeleggWhy() {
  var panel = document.getElementById('belegg-why');
  if (!panel || panel.hidden) return;
  var act = document.activeElement, focusSel = null;
  if (act && panel.contains(act)) {
    if (act.id) focusSel = '#' + act.id;
    else if (act.dataset && act.dataset.sakId) focusSel = '.bw-case[data-sak-id="' + CSS.escape(act.dataset.sakId) + '"]';
    else if (act.tagName === 'SUMMARY' && act.parentNode.dataset.group) focusSel = 'details[data-group="' + act.parentNode.dataset.group + '"] > summary';
  }
  var html = beleggBreakdownHtml(beleggBreakdown(beleggHorizon), { counts: beleggCounts, readOnly: isReadOnlyTab() });
  // Uendret innhold: ingen ny tegning, så åpne grupper, rulling og fokus står
  if (panel.innerHTML && _beleggWhyHtml === html) return;
  _beleggWhyHtml = html;
  var openGroups = Array.prototype.map.call(panel.querySelectorAll('details[open][data-group]'), function(d) { return d.dataset.group; });
  var scroll = panel.scrollTop;
  panel.innerHTML = html;
  panel.scrollTop = scroll;
  openGroups.forEach(function(g) { var d = panel.querySelector('details[data-group="' + g + '"]'); if (d) d.open = true; });
  if (act && panel.contains(act) === false && focusSel) {
    var t = panel.querySelector(focusSel) || document.getElementById('belegg-why-title');
    if (t) t.focus();
  }
}

// Lukker panelet (ved sidebytte o.l.) uten å flytte fokus.
function closeBeleggWhy() {
  var panel = document.getElementById('belegg-why');
  var btn = document.getElementById('belegg-why-btn');
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

// ── Hjem: saksflyt ─────────────────────────────────
// Undertekst på Viderebehandling-kortet. Saker i 3.+ runde får et varselmerke
// med ⚠, som «⚠ R3» i sakslistene.
// Ren funksjon — se test/homePipe.test.js.
function homePipeVidereSub(late) {
  var n = typeof late === 'number' && late > 0 ? Math.floor(late) : 0;
  return 'svar til behandling' + (n
    ? ' <span class="home-pipe-flag"><svg class="ti" aria-hidden="true"><use href="#ti-alert-triangle"/></svg>' + n + ' i 3.+ runde</span>'
    : '');
}

// Fyller de fire chevronkortene på Oversikt fra pipelineCounts. «Avgjort» er
// kalenderåret; saker avsluttet uten registrert utfall telles ikke med.
function renderPipeline() {
  var now  = new Date();
  var year = now.getFullYear();
  var p    = pipelineCounts(cases, year, todayStr());
  function set(id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; }
  function setHtml(id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; }

  set('home-count-ny', p.ny);
  set('home-pipe-ny-sub', 'til 1. brev' +
    (p.nyUnassigned > 0 ? ' · ' + p.nyUnassigned + ' ikke fordelt' : ''));

  set('home-count-fristarkiv', p.fristarkiv);
  set('home-pipe-frist-sub', p.fristarkivSoon > 0
    ? 'venter på svar · ' + p.fristarkivSoon + ' innen 30 dager'
    : 'venter på søkerens svar');

  set('home-count-videre', p.videre);
  setHtml('home-pipe-videre-sub', homePipeVidereSub(p.videreLate));

  var d = p.decided;
  set('home-pipe-done-label', 'Avgjort i ' + year);
  set('home-count-decided', d.total);
  setHtml('home-pipe-bar', d.total
    ? ['meddelt', 'avslatt', 'henlagt'].map(function(k) {
        return d[k] ? '<span style="flex:' + d[k] + ' 1 0;background:var(--trk-' + OUTCOMES[k].state + ')"></span>' : '';
      }).join('')
    : '');
  set('home-pipe-done-sub', d.total
    ? d.meddelt + ' meddelt · ' + d.avslatt + ' avslått · ' + d.henlagt + ' henlagt'
    : 'Ingen avgjørelser registrert ennå');
}

// ── Hjem: status-kort klikk/tastatur → side ───────
function _bindCardActivate(card, fn) {
  if (!card) return;
  card.addEventListener('click', fn);
  card.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); }
  });
}
['ny','fristarkiv','viderebehandling','avsluttet','oppdrag'].forEach(function(page) {
  _bindCardActivate(document.getElementById('home-card-' + page), function() { navigateTo(page); });
});

// ── Årsnavigering ──────────────────────────────────
document.getElementById('btn-year-prev').addEventListener('click', function() { statYear--; renderStats(); });
document.getElementById('btn-year-next').addEventListener('click', function() {
  if (statYear < lastStatYear(cases, new Date(), effDueFor)) { statYear++; renderStats(); }
});

// ── Toast ──────────────────────────────────────────
// Avstand fra bunnen for det n-te samtidige varselet (0-indeksert), så flere
// varsler i rask rekkefølge stables i stedet for å overlappe hverandre.
function toastStackOffset(existingCount) {
  return 24 + existingCount * 54;
}

// Hvor lenge et varsel står: vanlig 2,8 s, feil til det lukkes (null),
// Angre minst 10 s, og et varsel med tekst å lese 10 s.
function toastDuration(isError, isUndo, hasText) {
  if (isError) return null;
  return isUndo || hasText ? 10000 : 2800;
}

// Tid igjen etter en periode der timeren gikk fra startedAt til now. Null (feil) forblir null.
function toastRemaining(remaining, startedAt, now) {
  if (remaining == null) return null;
  return Math.max(0, remaining - Math.max(0, now - startedAt));
}

// Er fokus i et felt der Ctrl+Z hører til tekstredigering?
function toastIsTextField(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName !== 'INPUT') return false;
  return ['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image'].indexOf(el.type) === -1;
}

// Ctrl/Cmd+Z angrer bare mens Angre-varselet vises, ingen dialog er åpen og fokus ikke er i et felt.
function toastUndoKeyApplies(e, undoVisible, activeEl, dialogOpen) {
  if (!undoVisible || dialogOpen || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return false;
  if (String(e.key).toLowerCase() !== 'z') return false;
  return !toastIsTextField(activeEl);
}

// Tekst på et feilvarsel som er utløst n ganger mens det står åpent.
function toastErrorText(msg, count) {
  return count > 1 ? (msg ? msg + ' ' : '') + '(\u00d7' + count + ')' : msg;
}

// Et åpent feilvarsel med samme melding (ikke på vei ut), eller null.
// Andre feil, og andre typer varsler, får sitt eget varsel.
function toastFindDuplicate(openToasts, msg) {
  for (var i = 0; i < openToasts.length; i++) {
    var t = openToasts[i];
    if (t.isError && !t.leaving && t.msg === msg) return t.el || t;
  }
  return null;
}

// Hvor fokus går når et feilvarsel lukkes: stedet brukeren kom fra (sist
// registrert ved fokus inn i varselet), ellers stedet fokus var da varselet
// åpnet, ellers et annet feilvarsels lukkeknapp, ellers ingenting (null).
// Et mål teller bare om det finnes i siden, ikke er body og ikke ligger i varselet.
function toastFocusTarget(returnTo, prevFocus, nextClose, isInsideToast) {
  var cand = [returnTo, prevFocus];
  for (var i = 0; i < cand.length; i++) {
    var c = cand[i];
    if (c && c.isConnected && c.tagName !== 'BODY' && !isInsideToast(c)) return c;
  }
  return nextClose || null;
}

// Avstand fra bunnen for hvert av n synlige varsler, nederst først. Med
// heights (px) skyver et høyt varsel dem over det opp.
function toastOffsets(n, heights) {
  var out = [], lift = 0;
  var step = toastStackOffset(1) - toastStackOffset(0);
  for (var i = 0; i < n; i++) {
    out.push(toastStackOffset(i) + lift);
    if (heights) lift += Math.max(0, heights[i] + 14 - step);
  }
  return out;
}

// Hvor mye varslene til høyre må løftes for ikke å dekke Angre, som står midt
// på nederst: 0 når ingen av dem (lefts = venstrekantene) rekker bort til det.
function toastUndoLift(lefts, viewW, undoW, undoH) {
  var undoRight = (viewW + undoW) / 2;
  return lefts.some(function(x) { return x < undoRight; }) ? undoH + 14 : 0;
}

// Legg varslene (som ikke er på vei ut) på plass igjen; CSS glir dem ned.
function toastRestack() {
  var list = document.querySelectorAll('.save-toast:not(.toast-leaving)');
  var offs = toastOffsets(list.length, Array.prototype.map.call(list, function(t) { return t.offsetHeight; }));
  var undo = document.querySelector('.undo-toast:not(.toast-leaving)');
  var lift = undo ? toastUndoLift(Array.prototype.map.call(list, function(t) { return t.offsetLeft; }),
    document.documentElement.clientWidth, undo.offsetWidth, undo.offsetHeight) : 0;
  for (var i = 0; i < list.length; i++) {
    list[i].style.bottom = 'calc(' + (offs[i] + lift) + 'px + var(--toast-lift, 0px))';
  }
}

// Fjern et varsel med glidende utgang (200 ms), så glir de over det ned.
function toastLeave(t) {
  if (!t.parentNode || t.classList.contains('toast-leaving')) return;
  t.classList.add('toast-leaving');
  toastRestack();
  setTimeout(function() { if (t.parentNode) t.parentNode.removeChild(t); }, 200);
}

// Timer som kan pauses: kaller onDone etter ms, eller aldri når ms er null.
// Returnerer { pause, resume, stop }.
function toastTimer(ms, onDone) {
  var left = ms, startedAt = 0, id = null, done = false;
  function run() {
    if (left == null || done || id !== null) return;
    startedAt = Date.now();
    id = setTimeout(function() { id = null; done = true; onDone(); }, left);
  }
  function pause() {
    if (id === null) return;
    clearTimeout(id); id = null;
    left = toastRemaining(left, startedAt, Date.now());
  }
  run();
  return { pause: pause, resume: run, stop: function() { pause(); done = true; } };
}

// Pauser en timer mens peker eller fokus er på elementet.
function toastPauseOnHover(el, timer) {
  var hover = false, focus = false;
  function sync() {
    var paused = hover || focus;
    el.classList.toggle('toast-paused', paused);
    if (paused) timer.pause(); else timer.resume();
  }
  el.addEventListener('mouseenter', function() { hover = true; sync(); });
  el.addEventListener('mouseleave', function() { hover = false; sync(); });
  el.addEventListener('focusin', function() { focus = true; sync(); });
  el.addEventListener('focusout', function() { focus = false; sync(); });
}

function showToast(msg, isError) {
  if (isError) {
    // Samme feil som allerede står åpen: tell opp i stedet for å stable og lese opp igjen
    var open = Array.prototype.map.call(document.querySelectorAll('.save-toast'), function(el) {
      return { el: el, isError: el.classList.contains('toast-error'), leaving: el.classList.contains('toast-leaving'), msg: el.dataset.msg };
    });
    var dup = toastFindDuplicate(open, msg);
    if (dup) {
      var n = (parseInt(dup.dataset.count, 10) || 1) + 1;
      dup.dataset.count = String(n);
      // Telleren ligger utenfor meldingsteksten og er aria-hidden, så skjermleseren leser ikke feilen på nytt
      var cnt = dup.querySelector('.toast-count');
      cnt.textContent = toastErrorText('', n);
      return;
    }
  }
  var t = document.createElement('div');
  t.className = 'save-toast' + (isError ? ' toast-error' : '');
  var span = document.createElement('span');
  span.textContent = msg;
  t.appendChild(span);
  if (isError) {
    var cntSpan = document.createElement('span');
    cntSpan.className = 'toast-count'; cntSpan.setAttribute('aria-hidden', 'true');
    t.appendChild(cntSpan);
    t.dataset.msg = msg; t.dataset.count = '1';
    t.setAttribute('role', 'alert');
    var prevFocus = document.activeElement, returnTo = null;
    t.addEventListener('focusin', function(e) {
      if (e.relatedTarget && !t.contains(e.relatedTarget)) returnTo = e.relatedTarget;
    });
    var close = document.createElement('button');
    close.type = 'button'; close.className = 'toast-close'; close.dataset.feature = 'toast-close';
    close.setAttribute('aria-label', 'Lukk'); close.textContent = '\u00d7';
    var dismiss = function() {
      var hadFocus = t.contains(document.activeElement);
      var next = null, others = document.querySelectorAll('.save-toast.toast-error:not(.toast-leaving) .toast-close');
      for (var i = 0; i < others.length; i++) if (others[i] !== close) next = others[i];
      toastLeave(t);
      if (!hadFocus) return;
      var target = toastFocusTarget(returnTo, prevFocus, next, function(x) { return t.contains(x); });
      if (target) target.focus();
    };
    close.addEventListener('click', dismiss);
    t.addEventListener('keydown', function(e) { if (e.key === 'Escape') { e.stopPropagation(); dismiss(); } });
    t.appendChild(close);
  }
  document.body.appendChild(t);
  toastRestack();
  var ms = toastDuration(!!isError, false);
  if (ms !== null) setTimeout(function() { toastLeave(t); }, ms);
  // Feil kunngjøres av role="alert"; andre via aria-live-området
  var announcer = document.getElementById('toast-announcer');
  if (announcer && !isError) { announcer.textContent = ''; setTimeout(function() { announcer.textContent = msg; }, 50); }
}

// Varsel som viser teksten som ble kopiert. Bare ett om gangen; tiden står
// stille mens musen eller fokus er på det. opener får fokus når det lukkes.
var copiedToast = null; // { el, timer }

function closeCopiedToast() {
  if (!copiedToast) return;
  copiedToast.timer.stop();
  toastLeave(copiedToast.el);
  copiedToast = null;
}

function showCopiedToast(msg, text, opener) {
  closeCopiedToast();
  var t = document.createElement('div');
  t.className = 'save-toast copied-toast';
  t.setAttribute('role', 'group'); t.setAttribute('aria-label', 'Kopiert tekst');
  var head = document.createElement('div');
  head.className = 'copied-toast-head';
  var span = document.createElement('span');
  span.textContent = msg;
  var close = document.createElement('button');
  close.type = 'button'; close.className = 'toast-close'; close.dataset.feature = 'toast-close';
  close.setAttribute('aria-label', 'Lukk'); close.textContent = '\u00d7';
  head.appendChild(span); head.appendChild(close);
  var body = document.createElement('div');
  body.className = 'copied-toast-text'; body.tabIndex = 0;
  body.textContent = text;
  var ms = toastDuration(false, false, true);
  var bar = document.createElement('div');
  bar.className = 'undo-bar'; bar.style.animationDuration = ms + 'ms';
  t.appendChild(head); t.appendChild(body); t.appendChild(bar);
  document.body.appendChild(t);
  toastRestack();
  var dismiss = function() {
    var hadFocus = t.contains(document.activeElement);
    closeCopiedToast();
    // Uten rulling: du kan ha gått videre på siden mens varselet sto
    if (hadFocus && opener && opener.isConnected) opener.focus({ preventScroll: true });
  };
  close.addEventListener('click', dismiss);
  t.addEventListener('keydown', function(e) { if (e.key === 'Escape') { e.stopPropagation(); dismiss(); } });
  copiedToast = { el: t, timer: toastTimer(ms, closeCopiedToast) };
  toastPauseOnHover(t, copiedToast.timer);
  var announcer = document.getElementById('toast-announcer');
  if (announcer) { announcer.textContent = ''; setTimeout(function() { announcer.textContent = msg; }, 50); }
}

// ── Angre ──────────────────────────────────────────
var undoSnapshot = null;

var undoToastTimerObj = null;

function showUndoToast(msg) {
  var old = document.getElementById('undo-toast');
  if (old) old.parentNode.removeChild(old);
  if (undoToastTimerObj) undoToastTimerObj.stop();
  var t = document.createElement('div');
  t.id = 'undo-toast'; t.className = 'undo-toast';
  // Bygg trygt: msg inneholder brukerangitt saksnummer, så det settes via textContent
  var span = document.createElement('span');
  span.textContent = msg;
  var undoBtn = document.createElement('button');
  undoBtn.id = 'btn-undo-action';
  undoBtn.textContent = 'Angre';
  var ms = toastDuration(false, true);
  var bar = document.createElement('div');
  bar.className = 'undo-bar';
  bar.style.animationDuration = ms + 'ms';
  t.appendChild(span);
  t.appendChild(undoBtn);
  t.appendChild(bar);
  document.body.appendChild(t);
  toastRestack();
  undoBtn.addEventListener('click', doUndo);
  undoToastTimerObj = toastTimer(ms, function() {
    toastLeave(t);
    undoSnapshot = null;
  });
  toastPauseOnHover(t, undoToastTimerObj);
}

function doUndo() {
  var t = document.getElementById('undo-toast');
  if (!undoSnapshot) return;
  dispatch('CASE_UNDO');
  santRefreshIfOpen();
  if (undoToastTimerObj) undoToastTimerObj.stop();
  if (t) toastLeave(t);
}

document.addEventListener('keydown', function(e) {
  var t = document.getElementById('undo-toast');
  if (!toastUndoKeyApplies(e, !!(t && undoSnapshot && !t.classList.contains('toast-leaving')), document.activeElement, !!document.querySelector('.modal-backdrop.open'))) return;
  e.preventDefault();
  doUndo();
});

// Forkast «Angre»: øyeblikksbildet tømmes og toasten fjernes.
function dropUndo() {
  undoSnapshot = null;
  if (undoToastTimerObj) undoToastTimerObj.stop();
  var t = document.getElementById('undo-toast');
  if (t) toastLeave(t);
}


// sakKey(), loadSakData(), saveSakData() er definert i SEKSJON 3

function defaultSakData(numClaims) {
  var n = numClaims || 0;
  var checklist = {};
  getChecklistTemplate().forEach(function(phase) {
    phase.items.forEach(function(item) { checklist[item.id] = null; });
  });
  var claims = [];
  for (var i = 1; i <= n; i++) {
    claims.push({ num: i, novelty: null, inventive: null, formal: null, notes: '', independent: false, dep: nearestIndependentClaim(claims, claims.length), depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] });
  }
  return { numClaims: n, filingDate: '', priorityDate: '', checklist: checklist, classes: [], docs: [], claims: claims, rounds: [] };
}

function ensureClaims(data) {
  var n = data.numClaims || 0;
  if (!Array.isArray(data.claims)) data.claims = [];
  while (data.claims.length < n) {
    var i = data.claims.length + 1;
    data.claims.push({ num: i, novelty: null, inventive: null, formal: null, notes: '', independent: false, dep: nearestIndependentClaim(data.claims, data.claims.length), depManual: false, label: '', noveltyDoc: null, inventiveDocs: [] });
  }
  if (data.claims.length > n) data.claims = data.claims.slice(0, n);
  return data;
}

// Et krav kan bare avhenge av et krav som kommer før det. null betyr at
// kravet er selvstendig. Ren funksjon — se test/claimMutations.test.js.
function isValidDep(claimNum, val) {
  if (val === null) return true;
  return typeof val === 'number' && !isNaN(val) && val >= 1 && val < claimNum;
}

// Nummeret på nærmeste selvstendige krav (dep === null) før posisjon idx i
// claims, eller null hvis det ikke finnes noe. Brukes som standardavhengighet:
// et nytt eller kaskadert krav henger på det selvstendige kravet det står
// under, ikke på kravet rett over. Ren funksjon — se test/claimMutations.test.js.
function nearestIndependentClaim(claims, idx) {
  for (var i = Math.min(idx, claims.length) - 1; i >= 0; i--) {
    if (claims[i] && claims[i].dep === null) return claims[i].num;
  }
  return null;
}

// Setter avhengigheten på ett krav og lar den renne nedover til etterfølgende
// krav som ikke er satt manuelt — kravsett er som regel skrevet slik at en
// hel hale av uselvstendige krav henger på det samme selvstendige kravet.
// Kravene i halen peker på nærmeste selvstendige krav over seg, ikke på
// kravet over. Et krav brukeren setter (også til selvstendig) er manuelt og
// stopper kaskaden, slik at et nytt kravsett ikke viskes ut av en endring
// lenger opp. Muterer claims og returnerer kravnumrene som ble berørt.
function applyDepChange(claims, claimNum, val) {
  var idx = claims.findIndex(function(c) { return c.num === claimNum; });
  if (idx < 0) return [];
  var touched = [claimNum];
  claims[idx].dep = val;
  claims[idx].depManual = true;
  for (var i = idx + 1; i < claims.length; i++) {
    if (claims[i].depManual) break;
    claims[i].dep = nearestIndependentClaim(claims, i);
    touched.push(claims[i].num);
  }
  return touched;
}

// Setter et krav tilbake til automatisk tilhørighet: det peker igjen på
// nærmeste selvstendige krav over seg (krav 1 blir selvstendig), og kravene
// under som ikke er satt manuelt følger med. Muterer claims og returnerer
// kravnumrene som ble berørt. Ren funksjon — se test/claimMutations.test.js.
function resetDep(claims, claimNum) {
  var idx = claims.findIndex(function(c) { return c.num === claimNum; });
  if (idx < 0) return [];
  var touched = [claimNum];
  claims[idx].depManual = false;
  claims[idx].dep = nearestIndependentClaim(claims, idx);
  for (var i = idx + 1; i < claims.length; i++) {
    if (claims[i].depManual) break;
    claims[i].dep = nearestIndependentClaim(claims, i);
    touched.push(claims[i].num);
  }
  return touched;
}

// S/U-knappen: bytter mellom selvstendig og uselvstendig. Et uselvstendig krav
// henges på nærmeste selvstendige krav over. Valget er manuelt. Krav 1 er
// alltid selvstendig og kan ikke byttes.
function toggleDepIndependent(claims, claimNum) {
  var idx = claims.findIndex(function(c) { return c.num === claimNum; });
  if (idx <= 0) return [];
  var val = claims[idx].dep === null ? nearestIndependentClaim(claims, idx) : null;
  if (val === null && claims[idx].dep === null) return [];
  return applyDepChange(claims, claimNum, val);
}

// Tastaturnavigasjon i kravtabellens felt. Enter går til samme felt på neste
// krav (siste krav blir stående); Tab/Shift+Tab fra tallfeltet styres
// eksplisitt fordi tabellen tegnes på nytt når verdien lagres. null = la
// nettleseren håndtere tasten.
function claimFieldKeyNav(key, shiftKey, field, claimNum, numClaims) {
  if (key === 'Enter' && !shiftKey && (field === 'dep' || field === 'note')) {
    return { claim: Math.min(claimNum + 1, numClaims), field: field };
  }
  if (key === 'Tab' && field === 'dep') {
    return { claim: claimNum, field: shiftKey ? 'label' : 'novelty' };
  }
  return null;
}

// Et manuelt selvstendig krav har allerede et tomt felt, så «tømme» det gir
// ingen endring. Backspace/Delete i et tomt, manuelt felt nullstiller derfor
// kravet til automatisk — også krav 1 og krav fra eldre data.
function depKeyResets(key, value, isManual) {
  return (key === 'Backspace' || key === 'Delete') && value === '' && isManual === true;
}

// Kravnotater ble en periode skrevet til `note` mens de ble lest fra `notes`,
// så de forsvant ved neste tegning av kravstabellen. Teksten ligger fortsatt
// lagret, og hentes tilbake her. Returnerer true hvis noe ble endret.
function migrateClaimNotes(sakData) {
  if (!sakData || !Array.isArray(sakData.claims)) return false;
  var changed = false;
  sakData.claims.forEach(function(c) {
    if (!c || typeof c.note !== 'string') return;
    if (c.note && !c.notes) c.notes = c.note;
    delete c.note;
    changed = true;
  });
  return changed;
}

// Motholdene hadde tidligere et eget tittelfelt ved siden av referansen. Det
// er fjernet fra raden — publikasjonsnummeret er det som brukes — men tekst som
// allerede er skrevet skal ikke bli liggende usynlig: en tittel uten referanse
// blir referansen. Returnerer true hvis noe ble endret.
function migrateDocTitles(sakData) {
  if (!sakData || !Array.isArray(sakData.docs)) return false;
  var changed = false;
  sakData.docs.forEach(function(d) {
    if (!d || typeof d.title !== 'string') return;
    if (d.title && !d.ref) d.ref = d.title;
    delete d.title;
    changed = true;
  });
  return changed;
}

// Schema 10: formelle feil har undertyper. Håndhever formen (normalizeClaimFormal:
// gamle formal: true blir uspesifisert, []; ugyldige lister ryddes) på de
// nåværende kravene og kravene i hver frosne runde. Muterer; returnerer true
// hvis noe ble endret. Ren funksjon — se test/formalTypes.test.js.
function migrateFormalTypes(sakData) {
  if (!sakData || typeof sakData !== 'object' || Array.isArray(sakData)) return false;
  var changed = false;
  var fix = function(list) {
    if (!Array.isArray(list)) return;
    list.forEach(function(c) { if (normalizeClaimFormal(c)) changed = true; });
  };
  fix(sakData.claims);
  if (Array.isArray(sakData.rounds)) {
    sakData.rounds.forEach(function(r) { if (r && typeof r === 'object') fix(r.claims); });
  }
  return changed;
}

// Feltene i kravtabellen har bare plassholdere («—», «Notat…»), så de trenger
// et navn som sier hvilket krav og hvilken kolonne de står i.
// Ren funksjon — se test/sakFristCountdown.test.js.
function claimFieldAriaLabel(claimNum, kind) {
  var what = kind === 'dep'   ? 'avhengig av'
           : kind === 'note'  ? 'notat'
           : kind === 'label' ? 'etikett' : '';
  return 'Krav ' + claimNum + (what ? ' — ' + what : '');
}

// Kravnummeret er bryteren for selvstendig/uselvstendig, så navnet må si
// tilstand og handling.
function depToggleAriaLabel(claimNum, isIndependent, isManual) {
  return 'Krav ' + claimNum + ' — ' + (isIndependent ? 'selvstendig' : 'uselvstendig') +
    (isManual ? ' (manuelt satt)' : ' (automatisk)') +
    (claimNum === 1 ? '' : '. Bytt til ' + (isIndependent ? 'uselvstendig' : 'selvstendig'));
}

// Nullstill-knappen (↺) i «Avh. av»: vises bare når tilhørigheten er satt
// manuelt, og aldri på krav 1, som alltid er selvstendig. Den har ingen egen
// Tab-stopp — fra tastaturet nullstiller Backspace i et tomt felt.
// Ren funksjon — se test/depReset.test.js.
function depResetAriaLabel(claimNum) {
  return 'Krav ' + claimNum + ' — tilbake til automatisk tilhørighet';
}

function depResetHtml(c) {
  if (!c || !c.depManual || c.num === 1) return '';
  return '<button type="button" class="sak-dep-reset" data-claim-dep-reset="' + esc(c.num) + '" tabindex="-1"' +
    ' aria-label="' + esc(depResetAriaLabel(c.num)) + '"' +
    ' title="Manuelt satt — klikk for automatisk tilhørighet" data-feature="claim-dependency-reset">↺</button>';
}

// Visningen av etiketten er en knapp som åpner redigering. Et rent «Krav 2 —
// etikett» ville overstyrt teksten i knappen, slik at en utfylt etikett aldri
// ble lest opp — så verdien må være med i navnet.
function claimLabelAriaLabel(claimNum, label) {
  var v = (label || '').trim();
  return claimFieldAriaLabel(claimNum, 'label') + (v ? ': ' + v : ' (ikke satt)');
}

// Tri-state-knappene i kravstabellen viser bare en glyf, så de trenger et
// tilgjengelig navn som sier hvilket krav og hvilken kolonne de hører til.
function triAriaLabel(claimNum, field, val, isCascade, isLocked) {
  var fieldLabel = field === 'novelty'   ? 'nyhet'
                 : field === 'inventive' ? 'oppfinnelseshøyde'
                 : 'formelle feil';
  var valLabel = val === true ? 'ja' : val === false ? 'nei' : 'ikke vurdert';
  var label = 'Krav ' + claimNum + ' — ' + fieldLabel + ': ' + valLabel;
  if (isLocked)       label += ' (låst, krav mangler nyhet)';
  else if (isCascade) label += ' (arvet fra overordnet krav)';
  return label;
}

// Leseteksten til formelle feil-knappen: som triAriaLabel, men med typene
// når formelle feil = ja, så en skjermleser hører dem etter en typetast.
function formalAriaLabel(c) {
  var label = triAriaLabel(c.num, 'formal', c.formal, false, false);
  if (c.formal !== true) return label;
  var types = activeFormalTypes(c);
  return label + ', ' + (types.length ? formalTypesText(types) : 'uspesifisert');
}

// Nye saker (søknad og oppdrag) starter med tom filliste; den fylles fra
// saksmappen når saken åpnes (dpSyncFolder). En lagret liste røres ikke.
function ensureSakFiles(data) {
  if (!Array.isArray(data.files)) data.files = [];
  return data;
}

