// ════════════════════════════════════════════════════
// «Til fordeling»: popupen (logikken: 04e-fordeling.js)
// ════════════════════════════════════════════════════
// Tabellen og avkrysningen ligger bare i minnet og lagres aldri (bare at
// bokmerket virker). Avkryssede saker vises som utkast i tidslinjen nederst. «Legg til N saker» oppretter dem
// direkte (Ny, ikke fordelt); de uten gyldig frist går til «Flere saker».
// «Opprett sak» fyller ut «Legg til sak»; saken lagres først når du lagrer der.

var FD_WAIT_MS = 60000;
var _fd = { data: null, at: null, win: null, waiting: false, timedOut: false, blocked: false,
  error: '', outdated: false, timer: null, query: '', group: '', hideExisting: false, sel: {} };

// Tabellen som HTML. Ren funksjon — se test/fordeling.test.js.
// opts: { readOnly, dueSoon(iso) → bool, sel: { nøkkel: true } }
function fdTableHtml(p, idxs, existing, opts) {
  opts = opts || {};
  var ci = fdColumnIndex(p.fields, FD_COLS.caseNumber);
  var fi = fdColumnIndex(p.fields, FD_COLS.feedback);
  var ti = fdColumnIndex(p.fields, FD_COLS.title);
  var di = fdColumnIndex(p.fields, FD_COLS.due);
  var keys = fdRowKeys(p), sel = opts.sel || {};
  var head = '<th scope="col" class="fd-chk"><span class="sr-only">Velg</span></th>' + p.fields.map(function(f) { return '<th scope="col">' + esc(f.title) + '</th>'; }).join('') +
    '<th scope="col" class="fd-act"><span class="sr-only">Handling</span></th>';
  var body = idxs.map(function(i) {
    var r = p.rows[i];
    var exists = ci !== -1 && !!existing[fdCaseKey(r[ci])];
    var on = !exists && !!keys[i] && !!sel[keys[i]];
    var check = '<td class="fd-chk">' + (exists || !keys[i] ? '' : '<input type="checkbox" class="fd-check" data-feature="fd-select-row" data-fd-key="' +
      esc(keys[i]) + '" aria-label="' + esc('Velg ' + fdCaseNumberForApp(r[ci])) + '"' + (on ? ' checked' : '') + '>') + '</td>';
    var cells = r.map(function(v, j) {
      var type = p.fields[j].type;
      if (j === di && !exists && !fdDateIso(v)) {
        return '<td class="fd-nw"><span class="fd-nodue" title="' + esc(v || 'Ingen leveringsfrist i listen') + '">Mangler frist</span></td>';
      }
      if (type === 'DateTime') {
        var iso = fdDateIso(v);
        var txt = iso ? toDisplay(iso) : v;
        var soon = j === fi && iso && opts.dueSoon && opts.dueSoon(iso);
        return '<td class="fd-nw">' + (soon ? '<span class="fd-soon" title="Snart frist for tilbakemelding">' + esc(txt) + '</span>' : esc(txt)) + '</td>';
      }
      // Uten kolonnen Leveringsfrist i visningen står merket ved saksnummeret
      if (j === ci) return '<td class="fd-nw fd-num">' + esc(v) + (di === -1 && !exists && v ? ' <span class="fd-nodue" title="Listen har ingen leveringsfrist">Mangler frist</span>' : '') + '</td>';
      if (j === ti) return '<td class="fd-desc">' + esc(v) + '</td>';
      if (v.length > 40) return '<td><span class="fd-cut" title="' + esc(v) + '">' + esc(v) + '</span></td>';
      return '<td>' + esc(v) + '</td>';
    }).join('');
    var action = exists ? '<span class="fd-exists-pill">Finnes</span>'
      : '<button type="button" class="btn-secondary fd-create" data-feature="fd-create" data-fd-row="' + i + '"' +
        (opts.readOnly ? ' disabled title="Fanen er skrivebeskyttet"' : '') + '>Opprett sak</button>';
    return '<tr' + (exists ? ' class="fd-exists"' : on ? ' class="is-selected"' : '') + '>' + check + cells + '<td class="fd-nw fd-act">' + action + '</td></tr>';
  }).join('');
  return '<div class="fd-wrap"><table class="fd-table"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
}

// Det som står under verktøyraden. Ren funksjon — se test/fordeling.test.js.
// s: { sourceOk, appOk, waiting, timedOut, blocked, error, hasData, total, shown }
function fdStatusHtml(s) {
  if (!s.sourceOk) return '<div class="fd-empty is-warn">Legg inn lenken til SharePoint-siden under Innstillinger › Lenke til nye saker.</div>';
  if (!s.appOk) return '<div class="fd-empty is-warn">Henting fra SharePoint virker bare når PatentDesk er startet med Start-Apper (http://localhost), ikke når filen er åpnet direkte.</div>';
  if (s.blocked) return '<div class="fd-empty is-warn" role="alert">Edge stoppet det nye vinduet. Tillat popup-vinduer for PatentDesk og prøv igjen.</div>';
  if (s.error) return '<div class="fd-empty is-warn" role="alert">' + esc(s.error) + '</div>';
  if (s.waiting) return '<div class="fd-empty"><b>SharePoint-siden er åpnet i et nytt vindu.</b><br>Klikk på bokmerket «Send til PatentDesk» der, så kommer sakene hit.</div>';
  if (s.timedOut) return '<div class="fd-empty is-warn">Fikk ikke svar. Klikket du på bokmerket «Send til PatentDesk» på SharePoint-siden? Svaret tas fortsatt imot.</div>';
  if (!s.hasData) return '<div class="fd-empty">Klikk «Hent fra SharePoint» for å se sakene som er til fordeling.</div>';
  if (!s.total) return '<div class="fd-empty">Ingen saker til fordeling akkurat nå.</div>';
  if (!s.shown) return '<div class="fd-empty">Ingen saker passer filteret.</div>';
  return '';
}

function _fdSourceUrl() { return loadCaseSource().url; }

function fdRender() {
  var bd = document.getElementById('fd-backdrop');
  if (!bd) return;
  var url = _fdSourceUrl();
  var app = fdAppOrigin(location);
  var p = _fd.data;
  var sub = document.getElementById('fd-sub');
  sub.textContent = p ? [p.list, p.view ? '«' + p.view + '»' : '', 'hentet ' + _fdTime(_fd.at),
    p.rows.length + (p.rows.length === 1 ? ' sak' : ' saker')].filter(Boolean).join(' · ') : '';
  var groups = p ? fdGroups(p) : [];
  if (_fd.group && groups.indexOf(_fd.group) === -1) _fd.group = '';
  var sel = document.getElementById('fd-group');
  sel.innerHTML = '<option value="">Alle faggrupper</option>' + groups.map(function(g) {
    return '<option value="' + esc(g) + '"' + (g === _fd.group ? ' selected' : '') + '>' + esc(g) + '</option>';
  }).join('');
  document.getElementById('fd-tools').hidden = !p || !p.rows.length;
  var existing = fdExistingKeys(cases);
  if (p) _fd.sel = fdPruneSelection(p, _fd.sel, existing);
  var idxs = p ? fdFilterRows(p, { query: _fd.query, group: _fd.group, hideExisting: _fd.hideExisting }, existing) : [];
  var status = fdStatusHtml({ sourceOk: !!fdSourceOrigin(url), appOk: !!app, waiting: _fd.waiting, timedOut: _fd.timedOut,
    blocked: _fd.blocked, error: _fd.error, hasData: !!p, total: p ? p.rows.length : 0, shown: idxs.length });
  var table = p && idxs.length ? fdTableHtml(p, idxs, existing, { readOnly: isReadOnlyTab(),
    sel: _fd.sel, dueSoon: function(iso) { return fdDueSoon(iso, workDaysUntil, MEDL_DUE_WARN_WORKDAYS); } }) : '';
  document.getElementById('fd-result').innerHTML = status + table;
  var fetchBtn = document.getElementById('btn-fd-fetch');
  fetchBtn.disabled = !fdSourceOrigin(url) || !app;
  var bm = document.getElementById('fd-bm');
  if (app) bm.href = fdBookmarkletHref(app, FD_VERSION); else bm.removeAttribute('href');
  document.getElementById('btn-fd-copy').disabled = !app;
  // «Legg til» er hovedknappen når det er saker å velge
  var hasRows = !!p && !!p.rows.length;
  fetchBtn.className = hasRows ? 'btn-secondary' : 'btn-primary';
  document.getElementById('btn-fd-add').hidden = !hasRows;
  // Fast høyde når listen er hentet: tabellen skal ikke flytte seg under musen
  document.querySelector('.fd-modal').classList.toggle('has-list', hasRows);
  document.querySelector('.fd-body').style.paddingBottom = '';
  fdRenderSelection();
}

// Bunnlinjen og tidslinjen etter avkrysningen. Tabellen tegnes ikke på nytt,
// så avkrysningsboksen beholder fokus.
function fdRenderSelection(revealKey) {
  var p = _fd.data;
  var idxs = fdSelectedRows(p, _fd.sel, fdExistingKeys(cases));
  var n = idxs.length;
  var hint = document.getElementById('fd-hint');
  hint.textContent = p && p.rows.length ? 'Kryss av saker for å se dem i tidslinjen. «Opprett sak» åpner skjemaet for én sak.'
    : '«Hent fra SharePoint» lagrer ingenting.';
  hint.hidden = !!n;
  document.getElementById('fd-sel').hidden = !n;
  var visible = p ? fdFilterRows(p, { query: _fd.query, group: _fd.group, hideExisting: _fd.hideExisting }, fdExistingKeys(cases)) : [];
  var hiddenN = idxs.filter(function(i) { return visible.indexOf(i) === -1; }).length;
  document.getElementById('fd-sel-count').textContent = n + (n === 1 ? ' valgt' : ' valgte') + (hiddenN ? ' (' + hiddenN + ' skjult av filteret)' : '');
  var add = document.getElementById('btn-fd-add');
  var ro = isReadOnlyTab();
  add.textContent = fdAddLabel(n);
  add.disabled = !n || ro;
  add.title = ro ? 'Fanen er skrivebeskyttet' : '';
  var host = document.getElementById('fd-tl-host');
  var wasShown = !host.hidden;
  host.hidden = !n;
  // En skjult tidslinje har ingen bredde å tegne i
  if (n && document.getElementById('fd-backdrop').classList.contains('open')) {
    fdRenderTimeline(wasShown);
    fdRevealDraft(revealKey);
  }
}
// keep: utsnittet beholdes når bare avkrysningen er endret. Et bytte av horisont
// endrer tettheten, og da gjelder standardutsnittet.
function fdRenderTimeline(keep) {
  var idxs = fdSelectedRows(_fd.data, _fd.sel, fdExistingKeys(cases));
  var sc = document.getElementById('fd-tl-scroll');
  var left = sc.scrollLeft, top = sc.scrollTop, ppd = sc._tlPxPerDay;
  renderTimeline({ target: 'fd-timeline', draftRows: fdDraftRows(_fd.data, idxs), draftLanes: true });
  if (keep && ppd && ppd === sc._tlPxPerDay) {
    sc.scrollLeft = left;
    _layoutTimelineLanes(sc);
    _updateOverduePin(sc);
    sc.scrollTop = top;
  } else sc.scrollTop = sc.scrollHeight; // utkastene og aksen ligger nederst
}

// Ruller tidslinjen så utkastet synes (sidelengs først: det kan endre radene)
function fdRevealDraft(key) {
  var el = key && Array.prototype.find.call(document.querySelectorAll('#fd-timeline .tl-bar-draft'), function(d) { return d.dataset.key === key; });
  if (!el) return;
  var sc = document.getElementById('fd-tl-scroll');
  sc.scrollLeft = fdRevealScroll(sc.scrollLeft, sc.clientWidth, el.offsetLeft, el.offsetLeft + el.offsetWidth, 40);
  _layoutTimelineLanes(sc);
  _updateOverduePin(sc);
  var y = sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top;
  // 26 px under: måneden på aksen synes når utkastet ligger nederst
  sc.scrollTop = fdRevealScroll(sc.scrollTop, sc.clientHeight, y, y + el.offsetHeight, 26);
}

function fdToggleRow(box) {
  var k = box.getAttribute('data-fd-key');
  if (box.checked) _fd.sel[k] = true; else delete _fd.sel[k];
  box.closest('tr').classList.toggle('is-selected', box.checked);
  var body = document.querySelector('.fd-body');
  var top = body.scrollTop;
  fdRenderSelection(box.checked ? k : null);
  // Skjules tidslinjen når du er rullet langt ned, blir feltet høyere og
  // tabellen ville sklidd ned. Luft nederst holder raden der den er.
  if (body.scrollTop < top) {
    var end = document.getElementById('fd-result').getBoundingClientRect().bottom - body.getBoundingClientRect().top + body.scrollTop;
    body.style.paddingBottom = Math.ceil(top + body.clientHeight - end) + 'px';
    body.scrollTop = top;
  }
  fdLinkDraft(box.checked ? k : null);
}

// Raden du peker på (eller har fokus i) markeres i tidslinjen. Ligger utkastet
// utenfor utsnittet, rulles det fram når du blir stående, ikke mens du farer over.
var FD_REVEAL_MS = 250;
var _fdRevealTimer = null, _fdLinked = null;
function fdLinkDraft(key) {
  if (key !== _fdLinked) {
    clearTimeout(_fdRevealTimer);
    _fdLinked = key;
    if (key) _fdRevealTimer = setTimeout(function() { fdRevealDraft(key); }, FD_REVEAL_MS);
  }
  document.querySelectorAll('#fd-timeline .tl-bar-draft').forEach(function(el) {
    el.classList.toggle('is-linked', !!key && el.dataset.key === key);
  });
}
function _fdRowKeyAt(target) {
  var tr = target && target.closest && target.closest('tr');
  var box = tr && tr.querySelector('.fd-check');
  return box ? box.getAttribute('data-fd-key') : null;
}

function fdAddSelected() {
  if (isReadOnlyTab()) return;
  var existing = fdExistingKeys(cases);
  // Alle avkryssede, også en som er kommet inn i mellomtiden: den telles som hoppet over
  var plan = fdAddPlan(_fd.data, fdSelectedRows(_fd.data, _fd.sel, {}), existing);
  plan.create.forEach(function(pre) {
    dispatch('CASE_CREATE', { caseNumber: pre.caseNumber, dueDate: pre.dueDate, status: 'ny', title: pre.title,
      notes: '', tags: '', type: 'sak', unassigned: true });
  });
  // Tegner på nytt: de opprettede er nå «Finnes», og de uten frist er fortsatt krysset av
  fdRender();
  var msg = fdAddMessage(plan.create.length, plan.missing.length, plan.skipped, plan.repeated);
  if (msg) showToast(msg);
  if (plan.missing.length) fdOpenBulk(plan.missing);
  else document.getElementById('btn-fd-close').focus();
}

// Saker uten frist: «Flere saker» med et datofelt på hver rad
function fdOpenBulk(list) {
  closeFordeling();
  openModal(null);
  _modalSwitchTab('bulk');
  document.getElementById('f-bulk-unassigned').checked = true;
  _setModalBulkRows(list.map(function(pre) {
    return { id: _bulkRowId(), cn: pre.caseNumber, title: pre.title, date: '', checked: true };
  }));
  setTimeout(function() {
    var el = document.querySelector('#modal-bulk-preview .bulk-date');
    if (el) el.focus();
  }, 60);
}

function _fdTime(d) {
  if (!d) return '';
  return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '. kl. ' +
    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function _fdLoadBmOk() { try { return localStorage.getItem(FD_BM_OK_KEY); } catch(e) { return null; } }
function _fdSaveBmOk() {
  if (_fdLoadBmOk() === String(FD_VERSION)) return;
  try { pdSetItem(FD_BM_OK_KEY, String(FD_VERSION)); } catch(e) { /* bare et visningsvalg */ }
}
function _fdSyncSetup() {
  document.getElementById('fd-setup').open = fdSetupOpen(_fdLoadBmOk(), !!_fd.data, _fd.outdated);
}

function openFordeling() {
  _fdSyncSetup();
  document.getElementById('fd-tl-host').hidden = true; // åpnes med standardutsnittet
  openBackdrop('fd-backdrop');
  fdRender();
}
function closeFordeling() { closeBackdrop('fd-backdrop'); }

function fdFetch() {
  var url = _fdSourceUrl();
  if (!fdSourceOrigin(url) || !fdAppOrigin(location)) { fdRender(); return; }
  clearTimeout(_fd.timer);
  _fd.error = ''; _fd.outdated = false; _fd.timedOut = false;
  var w = window.open(url, 'pd-fordeling');
  _fd.blocked = !w;
  _fd.waiting = !!w;
  if (w) {
    _fd.win = w;
    _fd.timer = setTimeout(function() {
      if (!_fd.waiting) return;
      _fd.waiting = false; _fd.timedOut = true; fdRender();
    }, FD_WAIT_MS);
  }
  fdRender();
}

function fdOnMessage(ev) {
  if (!fdAcceptMessage(ev, fdSourceOrigin(_fdSourceUrl()), _fd.win)) return;
  // Kvittering: da lukker bokmerket SharePoint-vinduet
  try { ev.source.postMessage({ pdFordelingAck: true }, ev.origin); }
  catch (e) { /* vinduet er alt lukket; tabellen vises uansett */ }
  var p = fdParsePayload(ev.data);
  clearTimeout(_fd.timer);
  _fd.waiting = false; _fd.timedOut = false; _fd.blocked = false;
  if (p.error) { _fd.error = p.error; _fd.outdated = !!p.outdated; }
  else { _fd.data = p; _fd.at = new Date(); _fd.error = ''; _fd.outdated = false; _fdSaveBmOk(); }
  var bd = document.getElementById('fd-backdrop');
  if (!bd.classList.contains('open')) {
    // En annen dialog er åpen (f.eks. «Legg til sak»): ikke legg popupen over den
    if (document.querySelector('.modal-backdrop.open')) {
      fdRender();
      showToast(_fd.error ? 'Til fordeling: ' + _fd.error : 'Sakene til fordeling er hentet. Åpne «Til fordeling» for å se dem.', !!_fd.error);
      return;
    }
    openFordeling();
  } else {
    // Bokmerket virket: lukk oppsettet. Utdatert: åpne det. Andre feil: la det stå.
    if (_fd.outdated || !_fd.error) _fdSyncSetup();
    fdRender();
  }
  window.focus();
}

// «Opprett sak»: «Legg til sak» på fanen «Én sak», utfylt
function fdCreateCase(i) {
  if (isReadOnlyTab()) return;
  var pre = fdRowPrefill(_fd.data, i);
  if (!pre) return;
  closeFordeling();
  openModal(null);
  _modalSwitchTab('sak');
  fCaseNum.value = pre.caseNumber;
  fTitle.value = pre.title;
  fDueDate.value = toDisplay(pre.dueDate);
  setSelectedStatus('ny');
  document.getElementById('f-unassigned').checked = true;
  renderModalSingleDraft();
  setTimeout(function() { fCaseNum.focus(); }, 60);
}

window.addEventListener('message', fdOnMessage);
['fd-open-home', 'fd-open-cases'].forEach(function(id) {
  document.getElementById(id).addEventListener('click', openFordeling);
});
document.getElementById('btn-fd-close').addEventListener('click', closeFordeling);
document.getElementById('fd-backdrop').addEventListener('click', function(e) { if (e.target === this) closeFordeling(); });
document.getElementById('btn-fd-fetch').addEventListener('click', fdFetch);
document.getElementById('fd-search').addEventListener('input', function() { _fd.query = this.value; fdRender(); });
document.getElementById('fd-group').addEventListener('change', function() { _fd.group = this.value; fdRender(); });
document.getElementById('fd-hide-existing').addEventListener('change', function() { _fd.hideExisting = this.checked; fdRender(); });
document.getElementById('fd-result').addEventListener('click', function(e) {
  var b = e.target.closest('.fd-create');
  if (b) { if (!b.disabled) fdCreateCase(+b.getAttribute('data-fd-row')); return; }
  // Klikk på raden krysser av; ikke når du merker tekst
  if (e.target.closest('input') || String(window.getSelection())) return;
  var tr = e.target.closest('tr');
  var box = tr && tr.querySelector('.fd-check');
  if (!box) return;
  box.checked = !box.checked;
  fdToggleRow(box);
});
document.getElementById('fd-result').addEventListener('change', function(e) {
  if (e.target.classList.contains('fd-check')) fdToggleRow(e.target);
});
['mouseover', 'focusin'].forEach(function(t) {
  document.getElementById('fd-result').addEventListener(t, function(e) { fdLinkDraft(_fdRowKeyAt(e.target)); });
});
['mouseleave', 'focusout'].forEach(function(t) {
  document.getElementById('fd-result').addEventListener(t, function() { fdLinkDraft(null); });
});
document.getElementById('btn-fd-clear').addEventListener('click', function() {
  _fd.sel = {};
  fdRender();
  document.getElementById('fd-search').focus();
});
document.getElementById('btn-fd-add').addEventListener('click', fdAddSelected);
// Bokmerket skal dras til favorittlinjen, ikke kjøres her
document.getElementById('fd-bm').addEventListener('click', function(e) {
  e.preventDefault();
  showToast('Dra knappen til favorittlinjen i Edge. Den virker bare på SharePoint-siden.');
});
document.getElementById('btn-fd-copy').addEventListener('click', function() {
  var app = fdAppOrigin(location);
  if (!app) return;
  navigator.clipboard.writeText(fdBookmarkletHref(app, FD_VERSION)).then(function() {
    showToast('Kopiert. Lag et nytt bokmerke og lim inn koden som adresse (URL).');
  }, function() { showToast('Fikk ikke kopiert. Dra knappen til favorittlinjen i stedet.', true); });
});
