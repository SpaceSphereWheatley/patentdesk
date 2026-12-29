// ════════════════════════════════════════════════════
// «Til fordeling»: popupen (logikken: 04e-fordeling.js)
// ════════════════════════════════════════════════════
// Tabellen ligger bare i minnet og lagres aldri (bare at bokmerket virker). «Opprett sak» fyller ut
// «Legg til sak» (status Ny, «Ikke tildelt»); saken lagres først når du
// lagrer skjemaet, som før.

var FD_WAIT_MS = 60000;
var _fd = { data: null, at: null, win: null, waiting: false, timedOut: false, blocked: false,
  error: '', outdated: false, timer: null, query: '', group: '', hideExisting: false };

// Tabellen som HTML. Ren funksjon — se test/fordeling.test.js.
// opts: { readOnly, dueSoon(iso) → bool }
function fdTableHtml(p, idxs, existing, opts) {
  opts = opts || {};
  var ci = fdColumnIndex(p.fields, FD_COLS.caseNumber);
  var fi = fdColumnIndex(p.fields, FD_COLS.feedback);
  var ti = fdColumnIndex(p.fields, FD_COLS.title);
  var head = p.fields.map(function(f) { return '<th scope="col">' + esc(f.title) + '</th>'; }).join('') +
    '<th scope="col" class="fd-act"><span class="sr-only">Handling</span></th>';
  var body = idxs.map(function(i) {
    var r = p.rows[i];
    var exists = ci !== -1 && !!existing[fdCaseKey(r[ci])];
    var cells = r.map(function(v, j) {
      var type = p.fields[j].type;
      if (type === 'DateTime') {
        var iso = fdDateIso(v);
        var txt = iso ? toDisplay(iso) : v;
        var soon = j === fi && iso && opts.dueSoon && opts.dueSoon(iso);
        return '<td class="fd-nw">' + (soon ? '<span class="fd-soon" title="Snart frist for tilbakemelding">' + esc(txt) + '</span>' : esc(txt)) + '</td>';
      }
      if (j === ci) return '<td class="fd-nw fd-num">' + esc(v) + '</td>';
      if (j === ti) return '<td class="fd-desc">' + esc(v) + '</td>';
      if (v.length > 40) return '<td><span class="fd-cut" title="' + esc(v) + '">' + esc(v) + '</span></td>';
      return '<td>' + esc(v) + '</td>';
    }).join('');
    var action = exists ? '<span class="fd-exists-pill">Finnes</span>'
      : '<button type="button" class="btn-secondary fd-create" data-feature="fd-create" data-fd-row="' + i + '"' +
        (opts.readOnly ? ' disabled title="Fanen er skrivebeskyttet"' : '') + '>Opprett sak</button>';
    return '<tr' + (exists ? ' class="fd-exists"' : '') + '>' + cells + '<td class="fd-nw fd-act">' + action + '</td></tr>';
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
  var idxs = p ? fdFilterRows(p, { query: _fd.query, group: _fd.group, hideExisting: _fd.hideExisting }, existing) : [];
  var status = fdStatusHtml({ sourceOk: !!fdSourceOrigin(url), appOk: !!app, waiting: _fd.waiting, timedOut: _fd.timedOut,
    blocked: _fd.blocked, error: _fd.error, hasData: !!p, total: p ? p.rows.length : 0, shown: idxs.length });
  var table = p && idxs.length ? fdTableHtml(p, idxs, existing, { readOnly: isReadOnlyTab(),
    dueSoon: function(iso) { return fdDueSoon(iso, workDaysUntil, MEDL_DUE_WARN_WORKDAYS); } }) : '';
  document.getElementById('fd-result').innerHTML = status + table;
  var fetchBtn = document.getElementById('btn-fd-fetch');
  fetchBtn.disabled = !fdSourceOrigin(url) || !app;
  var bm = document.getElementById('fd-bm');
  if (app) bm.href = fdBookmarkletHref(app, FD_VERSION); else bm.removeAttribute('href');
  document.getElementById('btn-fd-copy').disabled = !app;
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
  fdRender();
  openBackdrop('fd-backdrop');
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
  if (b && !b.disabled) fdCreateCase(+b.getAttribute('data-fd-row'));
});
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
