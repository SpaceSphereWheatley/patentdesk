// ── Bevegelse når noe flytter seg eller arves ──────
// Dataene og tegningen skjer straks som før; her vises bare hva som endret
// seg et annet sted enn der du klikket. Beskrevet i docs/claims.md,
// docs/prior-art.md og docs/case-list.md. Rene funksjoner — se
// test/listMotion.test.js.
var SLIDE_MS = 180;
var CASE_MOVE_WAIT_MS = 100;

// ── Kravene som arver ──────────────────────────────
// Det kravtabellen og kravtreet viser per krav, før eller etter en endring.
function claimShownValues(claims) {
  var out = {};
  (claims || []).forEach(function(c) {
    var skip = claimSkipSource(claims, c) !== null;
    out[c.num] = {
      novelty:   skip ? 'skip' : effectiveClaimValue(claims, c, 'novelty'),
      inventive: skip ? 'skip' : effectiveClaimValue(claims, c, 'inventive'),
      dot: claimDotClass(c, claims)
    };
  });
  return out;
}

// Kravene som viser noe nytt fordi krav num ble endret, uten kravet selv.
function claimCascadeChanges(before, after, num) {
  return Object.keys(after).filter(function(k) { return Number(k) !== Number(num) && before[k]; }).map(function(k) {
    return {
      num: Number(k),
      fields: ['novelty', 'inventive'].filter(function(f) { return before[k][f] !== after[k][f]; }),
      dot: before[k].dot !== after[k].dot
    };
  }).filter(function(x) { return x.fields.length || x.dot; });
}

// Kort lys i cellene og på radene i kravtreet som fulgte med. Kalles etter at
// verdiene er tegnet, og rører verken fokus eller innhold.
function lightClaimCascade(caseId, before, claims, num) {
  if (caseId !== activeSakId) return;
  var root = document.getElementById('view-sak');
  if (!root) return;
  root.querySelectorAll('.cascade-lit').forEach(function(el) { el.classList.remove('cascade-lit'); });
  if (!_rowMotionOk()) return;
  claimCascadeChanges(before, claimShownValues(claims), num).forEach(function(x) {
    var n = claimSelVal(x.num);
    x.fields.forEach(function(f) {
      var btn = root.querySelector('#sak-claims-tbody .sak-tri-btn[data-claim="' + n + '"][data-field="' + f + '"]');
      if (btn) lightOnce(btn.closest('td'));
    });
    if (x.dot) lightOnce(root.querySelector('#sak-claims-tree [data-kt-num="' + n + '"]'));
  });
}

function lightOnce(el) {
  if (!el) return;
  el.classList.add('cascade-lit');
  el.addEventListener('animationend', function done(e) {
    if (e.target !== el) return;
    el.removeEventListener('animationend', done);
    el.classList.remove('cascade-lit');
  });
}

// ── Rader som glir ─────────────────────────────────
// Hvor langt en rad skal gli (px fra ny til gammel plass). 0 når den står
// stille eller er utenfor synsfeltet begge steder; aldri lenger enn feltet.
function slideDelta(oldTop, newTop, height, viewTop, viewBottom) {
  var d = oldTop - newTop;
  var seen = function(top) { return top + height > viewTop && top < viewBottom; };
  if (Math.abs(d) < 1 || (!seen(oldTop) && !seen(newTop))) return 0;
  var max = Math.max(0, viewBottom - viewTop);
  return Math.max(-max, Math.min(max, d));
}

// Står hele raden i synsfeltet?
function rowFullyInView(top, height, viewTop, viewBottom) {
  return top >= viewTop && top + height <= viewBottom;
}

// Raden på ny plass i sto på gammel plass n i lista før from ble flyttet til to.
function docTopsAfterMove(tops, from, to) {
  var out = [];
  (tops || []).forEach(function(top, i) { out[docIndexAfterMove(i, from, to)] = top; });
  return out;
}

function rowTops(rows) {
  return Array.prototype.map.call(rows, function(r) { return r.getBoundingClientRect().top; });
}

// Lar radene gli fra der de sto (oldTops, samme rekkefølge som rows) til der
// de står nå. lead er raden som ble flyttet; den ligger øverst mens den glir.
function slideRows(rows, oldTops, bounds, lead) {
  if (!_rowMotionOk()) return;
  // Mål alt først, så animasjonene ikke tvinger fram en utregning per rad
  var plan = Array.prototype.map.call(rows, function(el, i) {
    if (oldTops[i] == null || !el.animate) return 0;
    var r = el.getBoundingClientRect();
    return slideDelta(oldTops[i], r.top, r.height, bounds.top, bounds.bottom);
  });
  Array.prototype.forEach.call(rows, function(el, i) {
    if (!plan[i]) return;
    var z = el === lead ? 2 : 1;
    el.animate([{ transform: 'translateY(' + plan[i] + 'px)', position: 'relative', zIndex: z },
                { transform: 'none', position: 'relative', zIndex: z }],
      { duration: SLIDE_MS, easing: 'cubic-bezier(.4,0,.2,1)' });
  });
}

// ── Sakslista: ny frist, ny plass ──────────────────
// Lagringen i «Rediger sak» tegner lista flere ganger på rad. Plassene før den
// første tegningen huskes, og bevegelsen spilles én gang når alt er tegnet.
var _caseMove = null;       // { id, key, idx, cls, tops, ghost, seen }
var _caseMoveNotice = null; // { el, timer, id, key }

// Den synlige delen av lista: over Arbeidsplan-feltet når det vises.
function caseListBounds() {
  var dock = document.getElementById('cases-tl-dock');
  var bottom = window.innerHeight;
  if (dock && !dock.hidden && dock.offsetHeight) bottom = Math.min(bottom, dock.getBoundingClientRect().top);
  return { top: 0, bottom: bottom };
}

function caseListRow(listEl, id) {
  return Array.prototype.find.call(listEl.children, function(k) { return k.dataset && k.dataset.id === id; }) || null;
}

// Kalles før lista tegnes på nytt, for raden som får ny frist.
function captureCaseMove(listEl, snap, id) {
  if (_caseMove && _caseMove.id === id && _caseMove.key === snap.key) return;
  var queued = !!_caseMove;
  _caseMove = null;
  var row = listEl.offsetParent ? caseListRow(listEl, id) : null;
  if (row) {
    var b = caseListBounds(), tops = {}, r = row.getBoundingClientRect();
    Array.prototype.forEach.call(listEl.children, function(k) {
      if (k.dataset && k.dataset.id) tops[k.dataset.id] = k.getBoundingClientRect().top;
    });
    var ghost = row.cloneNode(true);
    ghost.style.cssText = 'position:absolute;margin:0;top:' + row.offsetTop + 'px;left:' + row.offsetLeft + 'px;width:' + row.offsetWidth + 'px';
    _caseMove = { id: id, key: snap.key, idx: snap.ids.indexOf(id), cls: snap.rows[id].cls, tops: tops,
                  ghost: ghost, seen: rowFullyInView(r.top, r.height, b.top, b.bottom) };
  }
  if (_caseMove && !queued) requestAnimationFrame(playCaseMove);
}

function playCaseMove() {
  var m = _caseMove;
  var listEl = document.getElementById('case-list');
  // Et sidebytte eller et nytt filter: ingenting å vise
  var gone = !m || !listEl || !listEl.offsetParent || !_caseListSnap || _caseListSnap.key !== m.key;
  // Lagringen kan åpne en dialog til (et statusbytte). Vent til den er lukket:
  // avbrytes byttet, har saken fortsatt fått ny frist og ny plass.
  if (!gone && document.querySelector('.modal-backdrop.open')) { setTimeout(playCaseMove, CASE_MOVE_WAIT_MS); return; }
  _caseMove = null;
  if (gone) return;
  var row = caseListRow(listEl, m.id);
  if (!row) return;
  var newIdx = _caseListSnap.ids.indexOf(m.id);
  var b = caseListBounds(), r = row.getBoundingClientRect();
  var inView = rowFullyInView(r.top, r.height, b.top, b.bottom);
  // «Alle saker» har sin egen sortering: bare lyset, ingen flytting
  var moves = newIdx !== m.idx && !(PAGES[activePage] && PAGES[activePage].showAll);
  if (moves) {
    var rows = Array.prototype.filter.call(listEl.children, function(k) { return k.dataset && k.dataset.id && (inView || k !== row); });
    slideRows(rows, rows.map(function(k) { return m.tops[k.dataset.id]; }), b, row);
    if (!inView) {
      if (m.seen) fadeCaseGhost(listEl, m.ghost);
      showCaseMoveNotice(m.id, newIdx > m.idx);
    }
  }
  if (_rowMotionOk()) animateDueChange(row, m.cls, _caseListSnap.rows[m.id].cls);
}

// Den gamle raden toner ut der den sto, mens naboene lukker hullet.
function fadeCaseGhost(listEl, g) {
  if (!_rowMotionOk() || !g.animate) return;
  inertCaseGhost(g);
  listEl.appendChild(g);
  g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SLIDE_MS, easing: 'ease-out', fill: 'forwards' });
  setTimeout(function() { if (g.parentNode) g.parentNode.removeChild(g); }, SLIDE_MS + 40);
}

function caseMoveText(caseNumber, down) {
  return caseNumber + ' er flyttet ' + (down ? 'ned' : 'opp') + ' i lista';
}

function closeCaseMoveNotice() {
  if (!_caseMoveNotice) return;
  _caseMoveNotice.timer.stop();
  toastLeave(_caseMoveNotice.el);
  _caseMoveNotice = null;
}

// Varselet gjelder bare så lenge saken står i den samme lista.
function syncCaseMoveNotice(key, ids) {
  if (_caseMoveNotice && (_caseMoveNotice.key !== key || ids.indexOf(_caseMoveNotice.id) === -1)) closeCaseMoveNotice();
}

// Raden havnet utenfor synsfeltet. Siden ruller aldri av seg selv; «Vis» gjør det.
function showCaseMoveNotice(id, down) {
  closeCaseMoveNotice();
  var c = cases.find(function(x) { return x.id === id; });
  if (!c) return;
  var t = document.createElement('div');
  t.className = 'save-toast move-notice';
  // Saksnummeret er skrevet av brukeren: settes med textContent
  var span = document.createElement('span');
  span.textContent = caseMoveText(c.caseNumber, down);
  var btn = document.createElement('button');
  btn.type = 'button'; btn.textContent = 'Vis'; btn.dataset.feature = 'case-moved-show';
  btn.setAttribute('aria-label', 'Vis ' + c.caseNumber + ' i lista');
  btn.addEventListener('click', function() { closeCaseMoveNotice(); revealCaseRow(id); });
  t.appendChild(span); t.appendChild(btn);
  document.body.appendChild(t);
  toastRestack();
  _caseMoveNotice = { el: t, id: id, key: _caseListSnap.key, timer: toastTimer(toastDuration(false, false, true), closeCaseMoveNotice) };
  toastPauseOnHover(t, _caseMoveNotice.timer);
  var announcer = document.getElementById('toast-announcer');
  if (announcer) { announcer.textContent = ''; setTimeout(function() { announcer.textContent = span.textContent; }, 50); }
}

function revealCaseRow(id) {
  var listEl = document.getElementById('case-list');
  var row = listEl && caseListRow(listEl, id);
  if (!row) return;
  var b = caseListBounds(), r = row.getBoundingClientRect();
  window.scrollBy(0, (r.top + r.height / 2) - (b.top + b.bottom) / 2);
  setRovingRow(listEl, _caseListSnap.ids.indexOf(id));
  row.focus({ preventScroll: true });
  if (_rowMotionOk()) animateDueChange(row, '', _caseListSnap.rows[id].cls || 'ok');
}
