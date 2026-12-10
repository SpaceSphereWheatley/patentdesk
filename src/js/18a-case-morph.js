// ═══════════════════════════════════════════════════
// Utvid i stedet for å bytte (v4.92.0)
// ═══════════════════════════════════════════════════
// En sak åpnet fra et kort i en saksliste eller en rad på Hjem vokser ut av
// kortet på 100 ms (nettleserens View Transitions). «Tilbake» krymper saken inn
// i samme kort, og kortet får en kantlinje som blekner på 0,6 s. Andre veier inn
// (skuff, søk, tidslinje, adresse …) bytter som før. Lagrer ingenting.

var CASE_MORPH_NAME = 'pd-case';
var CASE_BACK_MARK_MS = 600;
// Kortet saken sist ble åpnet fra: { id, page }. Brukes bare av neste
// «Tilbake» fra den saken til den lista.
var _caseMorphOrigin = null;
var _caseMorphVt = null;

// Ren funksjon — se test/caseMorph.test.js.
function caseMorphAllowed(env) {
  return !!(env && env.supported && !env.reduced && env.inView);
}

// Ren funksjon — se test/caseMorph.test.js.
function rectInView(r, vw, vh) {
  return !!(r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw);
}

// Saken «Tilbake» skal krympe inn i, eller null. Bare når du forlater nettopp
// den saken og kommer til lista den ble åpnet fra.
// Ren funksjon — se test/caseMorph.test.js.
function caseReturnTarget(origin, leaving, arriving) {
  if (!origin || !leaving || !arriving) return null;
  if (leaving.page !== 'sak' || leaving.sakId !== origin.id) return null;
  if (arriving.page !== origin.page) return null;
  return origin.id;
}

// Høyden saken klippes til under overgangen, så den slutter i bunnen av
// vinduet. Uten klipp vokser kortet til hele sakens høyde: bunnen forsvinner
// ut av skjermen i første bilde, og bare toppen sees gli opp nedenfra.
// top: sakens øvre kant i vinduet (negativ når saken er rullet ned).
// Ren funksjon — se test/caseMorph.test.js.
function caseMorphClipHeight(top, vh) {
  return Math.max(0, Math.ceil(vh - Math.round(top)));
}

// Klipp saken i bunnen av vinduet (bare under overgangen; _clearMorphNames
// tar det bort). Er saken rullet, står alt over vinduets bunn urørt, så
// rullingen ikke flytter seg.
function _clipSakToWindow(sak) {
  sak.style.maxHeight = caseMorphClipHeight(sak.getBoundingClientRect().top, window.innerHeight) + 'px';
  sak.style.overflow = 'clip';
}

function _reducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function _vtSupported() { return typeof document.startViewTransition === 'function'; }
function _elInView(el) {
  return !!el && rectInView(el.getBoundingClientRect(), window.innerWidth, window.innerHeight);
}

// Kortet eller Hjem-raden for en sak på siden som vises nå.
function caseRowFor(page, id) {
  var sel = page === 'hjem' ? '#home-upcoming-list .home-upcoming-row, #home-op-list .home-op-row' : '#case-list .case-card';
  var rows = document.querySelectorAll(sel);
  for (var i = 0; i < rows.length; i++) if (rows[i].dataset.id === id) return rows[i];
  return null;
}

function _clearMorphNames() {
  document.documentElement.classList.remove('pd-vt-open', 'pd-vt-back');
  var sak = document.getElementById('view-sak');
  if (sak) { sak.style.viewTransitionName = ''; sak.style.maxHeight = ''; sak.style.overflow = ''; }
  document.querySelectorAll('.case-card, .home-upcoming-row, .home-op-row').forEach(function(el) {
    if (el.style.viewTransitionName) el.style.viewTransitionName = '';
  });
}

// En ny navigering mens en overgang går: hopp over den gamle, så siste vinner.
function _skipRunningMorph() {
  if (_caseMorphVt) { try { _caseMorphVt.skipTransition(); } catch (e) { /* allerede ferdig */ } }
  _caseMorphVt = null;
  _clearMorphNames();
}

function _runMorph(cls, update) {
  document.documentElement.classList.add(cls);
  var vt = document.startViewTransition(update);
  _caseMorphVt = vt;
  vt.finished.catch(function() { /* overgangen ble hoppet over */ }).then(function() {
    if (_caseMorphVt !== vt) return;
    _caseMorphVt = null;
    _clearMorphNames();
  });
  vt.ready.catch(function() { /* overgangen ble hoppet over */ });
  vt.updateCallbackDone.catch(function() { /* overgangen ble hoppet over */ });
  return vt;
}

// Åpne en sak fra kortet/raden el.
function caseOpenFrom(el, id) {
  _skipRunningMorph();
  var page = activePage;
  var env = { supported: _vtSupported(), reduced: _reducedMotion(), inView: _elInView(el) };
  if (!caseMorphAllowed(env)) {
    _caseMorphOrigin = null;
    navigateTo('sak/' + id);
    return;
  }
  _caseMorphOrigin = { id: id, page: page };
  el.style.viewTransitionName = CASE_MORPH_NAME;
  _runMorph('pd-vt-open', function() {
    el.style.viewTransitionName = '';
    navigateTo('sak/' + id);
    var sak = document.getElementById('view-sak');
    _clipSakToWindow(sak);
    sak.style.viewTransitionName = CASE_MORPH_NAME;
  });
}

// Tegn siden etter et steg i historikken. Tilbake fra saken til lista den
// ble åpnet fra krymper saken inn i kortet; alt annet tegnes som før.
// scrollY: plassen oppføringen husket (null = la rullingen være).
function caseHistoryRender(leaving, arriving, scrollY) {
  _skipRunningMorph();
  var origin = _caseMorphOrigin;
  var id = caseReturnTarget(origin, leaving, arriving);
  if (leaving.page === 'sak' && arriving.page !== 'sak') _caseMorphOrigin = null;
  var restore = function() { if (scrollY !== null && scrollY !== undefined) window.scrollTo(0, scrollY); };
  if (!id || !_vtSupported() || _reducedMotion()) { render(); restore(); return; }
  var target = null;
  var sak = document.getElementById('view-sak');
  _clipSakToWindow(sak);
  sak.style.viewTransitionName = CASE_MORPH_NAME;
  var vt = _runMorph('pd-vt-back', function() {
    sak.style.viewTransitionName = '';
    sak.style.maxHeight = '';
    sak.style.overflow = '';
    render();
    // Rullingen settes etter at lista er tegnet, før kortet måles.
    restore();
    var row = caseRowFor(arriving.page, id);
    if (row && _elInView(row)) { target = row; row.style.viewTransitionName = CASE_MORPH_NAME; }
  });
  vt.updateCallbackDone.then(function() { if (!target) vt.skipTransition(); });
  vt.finished.catch(function() { /* overgangen ble hoppet over */ }).then(function() { if (target && target.isConnected) caseMarkBack(target); });
}

// Kortet du kom fra får en kantlinje som blekner.
function caseMarkBack(el) {
  el.classList.remove('case-came-back');
  void el.offsetWidth;
  el.classList.add('case-came-back');
  setTimeout(function() { el.classList.remove('case-came-back'); }, CASE_BACK_MARK_MS + 50);
}

// ── Seksjoner på sakssiden: åpne/lukke over 150 ms ──
// Tilstanden (klasse, hidden, aria, lagret valg) settes straks som før; dette
// er bare bevegelsen. Lukking holder innholdet synlig til høyden er 0.
var SECTION_MOTION_MS = 150;

function animateSection(body, opening) {
  if (!body || typeof body.animate !== 'function' || _reducedMotion()) return;
  body._secAnim = null;
  body.getAnimations().forEach(function(x) { x.cancel(); });
  body.classList.remove('sec-closing');
  if (!opening) body.classList.add('sec-closing');
  var cs = getComputedStyle(body);
  var full = { height: body.getBoundingClientRect().height + 'px', paddingTop: cs.paddingTop,
    paddingBottom: cs.paddingBottom, marginTop: cs.marginTop };
  var zero = { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: '0px' };
  body.classList.add('sec-anim');
  var a = body.animate(opening ? [zero, full] : [full, zero],
    { duration: SECTION_MOTION_MS, easing: 'cubic-bezier(.4,0,.2,1)' });
  body._secAnim = a;
  var done = function() {
    if (body._secAnim !== a) return;
    body._secAnim = null;
    body.classList.remove('sec-anim', 'sec-closing');
  };
  a.onfinish = done;
  a.oncancel = done;
}
