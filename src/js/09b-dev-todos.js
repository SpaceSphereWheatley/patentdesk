// ── Utviklingsliste ────────────────────────────────
// Eierens egne gjøremål for videreutvikling av appen. Påvirker ingen saker,
// frister eller belegg. Lagres i pt_dev_todos og følger med eksportfilen som
// devTodos; import fletter på id (lokale punkter vinner, nye legges til).
// Element: { id, text, done, created, doneAt }.
var DEV_TODO_KEY     = 'pt_dev_todos';
var DEV_TODO_MAX_LEN = 500;

// ── Rene funksjoner — se test/devTodos.test.js ─────
function _devTodoText(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, DEV_TODO_MAX_LEN);
}

function _devTodoIso(v) {
  return (typeof v === 'string' && !isNaN(Date.parse(v))) ? v : null;
}

// Gyldig liste fra lagret eller importert data. Punkter uten tekst droppes;
// manglende, ugyldige eller dupliserte id-er får ny id (idGen, standard uid).
function normalizeDevTodos(raw, idGen) {
  if (!Array.isArray(raw)) return [];
  var gen = idGen || uid;
  var seen = Object.create(null);
  var out = [];
  raw.forEach(function(t) {
    if (!t || typeof t !== 'object') return;
    var text = _devTodoText(t.text);
    if (!text) return;
    var id = (typeof t.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(t.id)) ? t.id : '';
    while (!id || seen[id]) id = String(gen());
    seen[id] = true;
    var done = t.done === true;
    out.push({ id: id, text: text, done: done, created: _devTodoIso(t.created), doneAt: done ? _devTodoIso(t.doneAt) : null });
  });
  return out;
}

// Nytt punkt etter de åpne (før de ferdige). Tom tekst: samme liste tilbake.
function devTodoAdd(list, text, now, id) {
  var t = _devTodoText(text);
  if (!t) return list;
  var open = list.filter(function(x) { return !x.done; });
  var done = list.filter(function(x) { return x.done; });
  return open.concat([{ id: id, text: t, done: false, created: now, doneAt: null }], done);
}

// Kryss av / fjern krysset. Et punkt som åpnes igjen, havner sist blant de åpne.
function devTodoToggle(list, id, now) {
  var hit = list.find(function(x) { return x.id === id; });
  if (!hit) return list;
  if (!hit.done) {
    return list.map(function(x) { return x.id === id ? Object.assign({}, x, { done: true, doneAt: now }) : x; });
  }
  var rest = list.filter(function(x) { return x.id !== id; });
  var open = rest.filter(function(x) { return !x.done; });
  var done = rest.filter(function(x) { return x.done; });
  return open.concat([Object.assign({}, hit, { done: false, doneAt: null })], done);
}

function devTodoEdit(list, id, text) {
  var t = _devTodoText(text);
  if (!t || !list.some(function(x) { return x.id === id; })) return list;
  return list.map(function(x) { return x.id === id ? Object.assign({}, x, { text: t }) : x; });
}

function devTodoDelete(list, id) {
  return list.filter(function(x) { return x.id !== id; });
}

// Flytt et åpent punkt ett hakk opp (dir -1) eller ned (dir 1) blant de åpne.
// Ferdige punkter står der de står. Ingen flytting: samme liste tilbake.
function devTodoMove(list, id, dir) {
  var open = list.filter(function(x) { return !x.done; });
  var i = open.findIndex(function(x) { return x.id === id; });
  var j = i + dir;
  if (i === -1 || j < 0 || j >= open.length) return list;
  var moved = open.slice();
  moved[i] = open[j]; moved[j] = open[i];
  var k = 0;
  return list.map(function(x) { return x.done ? x : moved[k++]; });
}

function devTodoOpenCount(list) {
  return list.filter(function(x) { return !x.done; }).length;
}

// Import: lokale punkter beholdes som de er; punkter fra filen med ny id legges til.
function mergeDevTodos(local, imported) {
  var have = Object.create(null);
  local.forEach(function(x) { have[x.id] = true; });
  return local.concat(imported.filter(function(x) { return !have[x.id]; }));
}

// Hvilken kontroll fokus skal tilbake til etter at lista er tegnet på nytt
// (innerHTML erstatter knappene). Selektor, eller '' for alt annet.
function devTodoFocusKey(el) {
  var d = el && el.dataset;
  if (!d) return '';
  if (d.dtToggle) return '[data-dt-toggle="' + d.dtToggle + '"]';
  if (d.dtDel) return '[data-dt-del="' + d.dtDel + '"]';
  if (d.dtMove) return '[data-dt-move="' + d.dtMove + '"][data-dt-id="' + d.dtId + '"]';
  if (d.dtEditbtn) return '[data-dt-editbtn="' + d.dtEditbtn + '"]';
  if (d.dtEdit) return '[data-dt-editbtn="' + d.dtEdit + '"]';
  return '';
}

// Først en kontroll fra samme punkt, ellers feltet for nytt punkt.
function devTodoFocusFallback(sel) {
  var m = /"([A-Za-z0-9_-]+)"\]$/.exec(sel || '');
  return m ? '[data-dt-toggle="' + m[1] + '"]' : '';
}

// Lista etter en import. «Importer» og gjenoppretting fletter; arbeidsfilen
// (replace) erstatter, så sletting og avkryssing følger med mellom PC-er.
// En fil uten devTodos endrer ingenting (samme array tilbake).
function devTodosAfterImport(local, data, replace) {
  var imp = readImportSettings(data || {}).devTodos;
  if (!imp) return local;
  return replace ? imp : mergeDevTodos(local, imp);
}

// ── Lagring ────────────────────────────────────────
function loadDevTodos() {
  try { return normalizeDevTodos(JSON.parse(localStorage.getItem(DEV_TODO_KEY))); }
  catch(e) { return []; }
}
function saveDevTodos(list) { lsSetSafe(DEV_TODO_KEY, JSON.stringify(list)); }

var devTodos = loadDevTodos();

// ── Visning ────────────────────────────────────────
var _devTodoEditing = null;

function _devTodoRow(t, isFirst, isLast) {
  var id = esc(t.id);
  var text = _devTodoEditing === t.id
    ? '<input class="dt-edit" type="text" maxlength="' + DEV_TODO_MAX_LEN + '" data-dt-edit="' + id + '" value="' + esc(t.text) + '" aria-label="Rediger punkt" />'
    : '<span class="dt-text">' + esc(t.text) + '</span>';
  var tools = t.done
    ? '<button type="button" class="dt-icon" data-feature="devtodo-delete" data-dt-del="' + id + '" title="Slett" aria-label="Slett">' +
        '<svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg></button>'
    : '<button type="button" class="dt-icon" data-feature="devtodo-up" data-dt-move="-1" data-dt-id="' + id + '" title="Flytt opp" aria-label="Flytt opp"' + (isFirst ? ' disabled' : '') + '>↑</button>' +
      '<button type="button" class="dt-icon" data-feature="devtodo-down" data-dt-move="1" data-dt-id="' + id + '" title="Flytt ned" aria-label="Flytt ned"' + (isLast ? ' disabled' : '') + '>↓</button>' +
      '<button type="button" class="dt-icon" data-feature="devtodo-edit" data-dt-editbtn="' + id + '" title="Rediger" aria-label="Rediger">' +
        '<svg class="ti" aria-hidden="true"><use href="#ti-pencil"/></svg></button>' +
      '<button type="button" class="dt-icon" data-feature="devtodo-delete" data-dt-del="' + id + '" title="Slett" aria-label="Slett">' +
        '<svg class="ti" aria-hidden="true"><use href="#ti-x"/></svg></button>';
  return '<li class="dt-item' + (t.done ? ' is-done' : '') + '">' +
    '<input type="checkbox" class="dt-check" data-feature="devtodo-toggle" data-dt-toggle="' + id + '"' + (t.done ? ' checked' : '') + ' aria-label="Ferdig" />' +
    text + '<span class="dt-tools">' + tools + '</span></li>';
}

function renderDevTodoBadge() {
  var b = document.getElementById('nav-devtodo-count');
  if (!b) return;
  var n = devTodoOpenCount(devTodos);
  b.textContent = n ? String(n) : '';
  b.hidden = !n;
  // Fanens navn for skjermleser: «Utviklingsliste, 3 åpne» (merket er skjult for den)
  var tab = document.getElementById('settings-tab-utvikling');
  if (tab) tab.setAttribute('aria-label', 'Utviklingsliste' + (n ? ', ' + n + ' åpne' : ''));
}

var _devTodoFocusNext = null;

function renderDevTodos() {
  renderDevTodoBadge();
  var host = document.getElementById('dt-list');
  if (!host) return;
  var focusSel = _devTodoFocusNext !== null ? _devTodoFocusNext
    : (host.contains(document.activeElement) ? devTodoFocusKey(document.activeElement) : '');
  _devTodoFocusNext = null;
  var open = devTodos.filter(function(x) { return !x.done; });
  var done = devTodos.filter(function(x) { return x.done; });
  var doneWrap = document.getElementById('dt-done');
  var wasOpen = doneWrap ? doneWrap.open : false;
  var html = open.length
    ? '<ul class="dt-ul">' + open.map(function(t, i) { return _devTodoRow(t, i === 0, i === open.length - 1); }).join('') + '</ul>'
    : '<p class="dt-empty">Ingen punkter</p>';
  if (done.length) {
    html += '<details class="dt-done" id="dt-done"' + (wasOpen ? ' open' : '') + '><summary data-feature="devtodo-done">Ferdige (' + done.length + ')</summary>' +
      '<ul class="dt-ul">' + done.map(function(t) { return _devTodoRow(t, true, true); }).join('') + '</ul></details>';
  }
  host.innerHTML = html;
  var ed = host.querySelector('.dt-edit');
  if (ed) { ed.focus(); ed.select(); return; }
  if (!focusSel) return;
  var target = host.querySelector(focusSel);
  if (!target || target.disabled) target = host.querySelector(devTodoFocusFallback(focusSel) || '#none');
  if (target) target.focus();
  // Et avkrysset punkt havner i den lukkede «Ferdige»-lista og kan ikke få
  // fokus: da det første åpne punktet, ellers feltet for nytt punkt
  if (!target || document.activeElement !== target) {
    target = host.querySelector(':scope > .dt-ul .dt-check') || document.getElementById('dt-input');
    if (target) target.focus();
  }
}

// En fane som bare leser, lagrer ikke: da tegnes lista på nytt, så et kryss
// eller en redigering som ble stoppet, ikke ser lagret ut.
function _devTodoSet(next) {
  if (next === devTodos) { renderDevTodos(); return; }
  if (typeof isReadOnlyTab === 'function' && isReadOnlyTab()) { onReadOnlyWriteBlocked(); renderDevTodos(); return; }
  dispatch('DEV_TODOS_SET', { list: next });
}

// Nytt punkt fra feltet. I en fane som bare leser, blir teksten stående.
function _devTodoAddFrom(input) {
  var next = devTodoAdd(devTodos, input.value, new Date().toISOString(), uid());
  if (next === devTodos) { input.focus(); return; }
  if (typeof isReadOnlyTab === 'function' && isReadOnlyTab()) { onReadOnlyWriteBlocked(); input.focus(); return; }
  input.value = '';
  _devTodoSet(next);
  input.focus();
}

function _devTodoCommitEdit(inp, nextEl) {
  var id = inp.dataset.dtEdit;
  _devTodoEditing = null;
  // Fokus flyttet ut av lista (f.eks. til feltet for nytt punkt): la det være der
  var host = document.getElementById('dt-list');
  _devTodoFocusNext = (nextEl && !(host && host.contains(nextEl))) ? ''
    : (devTodoFocusKey(nextEl) || ('[data-dt-editbtn="' + id + '"]'));
  var next = devTodoEdit(devTodos, id, inp.value);
  if (next === devTodos) renderDevTodos(); else _devTodoSet(next);
}

function initDevTodos() {
  var input = document.getElementById('dt-input');
  var list = document.getElementById('dt-list');
  if (!input || !list) return;
  renderDevTodoBadge();
  function add() { _devTodoAddFrom(input); }
  document.getElementById('dt-add').addEventListener('click', add);
  input.addEventListener('keydown', function(e) { if (e.key === 'Enter') { e.preventDefault(); add(); } });

  // Under redigering: et klikk på en annen kontroll skal ikke flytte fokus
  // (da ville lista tegnes på nytt før klikket). Endringen lagres sammen med
  // handlingen i stedet.
  list.addEventListener('mousedown', function(e) {
    if (_devTodoEditing && e.target.closest('button, .dt-check')) e.preventDefault();
  });
  function pending() {
    var inp = list.querySelector('.dt-edit');
    if (!inp || _devTodoEditing === null) return devTodos;
    _devTodoEditing = null;
    return devTodoEdit(devTodos, inp.dataset.dtEdit, inp.value);
  }
  list.addEventListener('change', function(e) {
    var id = e.target.dataset && e.target.dataset.dtToggle;
    if (!id) return;
    _devTodoFocusNext = devTodoFocusKey(e.target);
    _devTodoSet(devTodoToggle(pending(), id, new Date().toISOString()));
  });
  list.addEventListener('click', function(e) {
    var b = e.target.closest('button');
    if (!b || b.disabled) return;
    var key = devTodoFocusKey(b);
    if (b.dataset.dtDel) { _devTodoFocusNext = key; _devTodoSet(devTodoDelete(pending(), b.dataset.dtDel)); }
    else if (b.dataset.dtMove) { _devTodoFocusNext = key; _devTodoSet(devTodoMove(pending(), b.dataset.dtId, Number(b.dataset.dtMove))); }
    else if (b.dataset.dtEditbtn) {
      var base = pending();
      _devTodoEditing = b.dataset.dtEditbtn;
      if (base !== devTodos) _devTodoSet(base); else renderDevTodos();
    }
  });
  list.addEventListener('keydown', function(e) {
    if (!e.target.classList.contains('dt-edit')) return;
    if (e.key === 'Enter') { e.preventDefault(); _devTodoCommitEdit(e.target); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); _devTodoEditing = null; renderDevTodos(); }
  });
  list.addEventListener('focusout', function(e) {
    if (e.target.classList.contains('dt-edit') && _devTodoEditing === e.target.dataset.dtEdit) _devTodoCommitEdit(e.target, e.relatedTarget);
  });
}
