// ── Store dialoger som kan endre størrelse ─────────
// «Legg til sak» og «Rediger sjekkliste-mal» (.modal-lg med data-modal-size)
// har håndtak på venstre, høyre og nedre kant og i de nedre hjørnene. Vinduet
// står alltid i midten: en kant som dras dx, endrer bredden med 2·dx, så kanten
// følger pekeren. Størrelsen huskes per dialog i pt_modal_size (bare dialoger og
// retninger du har endret: en dialog du bare har gjort bredere, beholder sin
// naturlige høyde), og følger ikke med i eksport/import — den hører til skjermen.
// Høyden går aldri under det topp, faner og bunnlinje trenger (contentMinH), så
// knappene alltid står inne i dialogen.

var MODAL_SIZE_KEYS = ['add', 'cle'];
var MODAL_SIZE_MIN = { w: 420, h: 320 };
// Smalere vindu enn dette: ingen håndtak, standard størrelse
var MODAL_SIZE_NARROW = 600;

function _mrValidAxis(v) { return typeof v === 'number' && isFinite(v) && v > 0; }

// Lagrede størrelser renses: bare kjente dialoger, og per retning (w, h) bare
// endelige positive tall, løftet til minstestørrelsen. En dialog uten gyldig
// retning får standardstørrelse.
function normalizeModalSizes(raw) {
  var out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  MODAL_SIZE_KEYS.forEach(function(k) {
    var s = raw[k];
    if (!s || typeof s !== 'object' || Array.isArray(s)) return;
    var e = {};
    if (_mrValidAxis(s.w)) e.w = Math.max(MODAL_SIZE_MIN.w, Math.round(s.w));
    if (_mrValidAxis(s.h)) e.h = Math.max(MODAL_SIZE_MIN.h, Math.round(s.h));
    if ('w' in e || 'h' in e) out[k] = e;
  });
  return out;
}

// Grenser for et vindu av størrelsen vp: 96vw × 92vh. Minstehøyden er den
// største av 320 og contentMinH (det dialogens faste deler trenger). Er vinduet
// så lite at maksimum er under minimum, vinner maksimum.
function modalSizeLimits(vp, contentMinH) {
  var maxW = Math.floor(vp.w * 0.96), maxH = Math.floor(vp.h * 0.92);
  var minH = Math.max(MODAL_SIZE_MIN.h, Math.ceil(contentMinH || 0));
  return { minW: Math.min(MODAL_SIZE_MIN.w, maxW), minH: Math.min(minH, maxH), maxW: maxW, maxH: maxH };
}

// Holder hver retning som finnes i size innenfor grensene.
function clampModalSize(size, vp, contentMinH) {
  var l = modalSizeLimits(vp, contentMinH), out = {};
  if ('w' in size) out.w = Math.round(Math.min(Math.max(size.w, l.minW), l.maxW));
  if ('h' in size) out.h = Math.round(Math.min(Math.max(size.h, l.minH), l.maxH));
  return out;
}

// Ny lagret størrelse etter at kanten `edge` har gitt dialogen størrelsen
// size: bare retningene kanten endrer, tas fra size; resten beholdes.
function mergeModalSize(saved, size, edge) {
  var out = {};
  if (saved && 'w' in saved) out.w = saved.w;
  if (saved && 'h' in saved) out.h = saved.h;
  if (edge !== 's') out.w = size.w;
  if (edge === 's' || edge === 'se' || edge === 'sw') out.h = size.h;
  return out;
}

// Symmetrisk endring fra startstørrelsen når kanten `edge` er dratt (dx, dy).
function dragModalSize(start, edge, dx, dy) {
  var w = start.w, h = start.h;
  if (edge === 'e' || edge === 'se') w = start.w + 2 * dx;
  if (edge === 'w' || edge === 'sw') w = start.w - 2 * dx;
  if (edge === 's' || edge === 'se' || edge === 'sw') h = start.h + 2 * dy;
  return { w: w, h: h };
}

// Piltast på et håndtak flytter kanten 10 px (Shift: 50 px). Null betyr at
// tasten ikke endrer størrelsen med dette håndtaket.
function keyModalSize(start, edge, key, shift) {
  var step = shift ? 50 : 10;
  var dx = key === 'ArrowRight' ? step : key === 'ArrowLeft' ? -step : 0;
  var dy = key === 'ArrowDown' ? step : key === 'ArrowUp' ? -step : 0;
  var horiz = edge !== 's', vert = edge === 's' || edge === 'se' || edge === 'sw';
  if (!(dx && horiz) && !(dy && vert)) return null;
  return dragModalSize(start, edge, horiz ? dx : 0, vert ? dy : 0);
}

function loadModalSizes() {
  try { return normalizeModalSizes(JSON.parse(localStorage.getItem(MODAL_SIZE_KEY))); }
  catch(e) { return {}; }
}
function saveModalSizes(sizes) {
  if (Object.keys(sizes).length) lsSetSafe(MODAL_SIZE_KEY, JSON.stringify(sizes));
  else { try { localStorage.removeItem(MODAL_SIZE_KEY); } catch(e) { /* bare et visningsvalg */ } }
}

// Tidslinjen i en dialog følger bredden (samme justering som ved vindusendring).
function refitTimelineScroll(id) {
  var tlDiv = document.getElementById(id);
  if (!tlDiv) return;
  var track = tlDiv.querySelector('.tl-track');
  var scrollEl = tlDiv.closest('.tl-scroll-wrap');
  if (!track || !scrollEl || !scrollEl.clientWidth) return;
  var cfg = _tlConfig[id] || _tlConfig['home-timeline'];
  _applyTimelineScroll(scrollEl, track, cfg.horizon || 90);
}

function _mrViewport() { return { w: window.innerWidth, h: window.innerHeight }; }

// Det dialogens faste deler (topp, tidslinje, faner, bunnlinje) trenger, pluss
// litt plass til innholdet som ruller.
var MR_BODY_MIN_H = 100;
function _mrContentMinH(modal) {
  var h = MR_BODY_MIN_H + 2; // + rammen
  Array.prototype.forEach.call(modal.children, function(c) {
    if (c.classList.contains('modal-body-scroll') || c.classList.contains('mr-handle')) return;
    h += c.offsetHeight;
  });
  return h;
}

function _mrSetSize(modal, size) {
  size = size || {};
  modal.classList.toggle('mr-sized-w', 'w' in size);
  modal.classList.toggle('mr-sized-h', 'h' in size);
  modal.style.width = 'w' in size ? size.w + 'px' : '';
  modal.style.height = 'h' in size ? size.h + 'px' : '';
  _mrUpdateAria(modal);
}

// Håndtakene er separatorer med verdi: bredden for sidekantene og hjørnene,
// høyden for nedre kant.
function _mrUpdateAria(modal) {
  var l = modalSizeLimits(_mrViewport(), _mrContentMinH(modal));
  var w = modal.offsetWidth, h = modal.offsetHeight;
  modal.querySelectorAll('.mr-handle').forEach(function(el) {
    var vert = el.dataset.mrEdge === 's';
    el.setAttribute('aria-valuenow', String(vert ? h : w));
    el.setAttribute('aria-valuemin', String(vert ? l.minH : l.minW));
    el.setAttribute('aria-valuemax', String(vert ? l.maxH : l.maxW));
    el.setAttribute('aria-valuetext', w + ' × ' + h + ' px');
  });
}

// Setter dialogens lagrede størrelse, tilpasset vinduet. Kalles når dialogen
// åpnes og når vinduet endrer størrelse. Den lagrede verdien røres ikke.
function applyModalSize(modal) {
  var key = modal && modal.dataset.modalSize;
  if (!key) return;
  var saved = window.innerWidth < MODAL_SIZE_NARROW ? null : loadModalSizes()[key];
  _mrSetSize(modal, saved ? clampModalSize(saved, _mrViewport(), _mrContentMinH(modal)) : null);
  if (key === 'add') refitTimelineScroll('modal-timeline');
}

function _mrCommit(modal, size, edge) {
  var key = modal.dataset.modalSize;
  var sizes = loadModalSizes();
  sizes[key] = mergeModalSize(sizes[key], size, edge);
  saveModalSizes(sizes);
  if (key === 'add') refitTimelineScroll('modal-timeline');
}

var MR_EDGE_LABELS = { w: 'venstre kant', e: 'høyre kant', s: 'nedre kant', sw: 'nedre venstre hjørne', se: 'nedre høyre hjørne' };

(function() {
  var modals = document.querySelectorAll('.modal[data-modal-size]');
  modals.forEach(function(modal) {
    ['w', 'e', 's', 'sw', 'se'].forEach(function(edge) {
      var h = document.createElement('div');
      h.className = 'mr-handle mr-' + edge;
      h.dataset.mrEdge = edge;
      h.tabIndex = 0;
      h.setAttribute('role', 'separator');
      h.setAttribute('aria-orientation', edge === 's' ? 'horizontal' : 'vertical');
      h.setAttribute('aria-label', 'Endre størrelse på dialogen (' + MR_EDGE_LABELS[edge] + '). Piltaster endrer, dobbeltklikk tilbakestiller.');
      modal.appendChild(h);
    });
  });

  var drag = null;
  var suppressClick = false;

  document.addEventListener('pointerdown', function(e) {
    var h = e.target.closest && e.target.closest('.mr-handle');
    if (!h || e.button !== 0) return;
    var modal = h.closest('.modal');
    // offsetWidth/-Height: uten åpningsanimasjonens skalering
    drag = { modal: modal, handle: h, edge: h.dataset.mrEdge, x: e.clientX, y: e.clientY,
      start: { w: modal.offsetWidth, h: modal.offsetHeight }, minH: _mrContentMinH(modal),
      saved: loadModalSizes()[modal.dataset.modalSize], size: null };
    h.setPointerCapture(e.pointerId);
    document.body.classList.add('mr-dragging', 'mr-dragging-' + drag.edge);
    e.preventDefault();
  });
  document.addEventListener('pointermove', function(e) {
    if (!drag) return;
    var next = dragModalSize(drag.start, drag.edge, e.clientX - drag.x, e.clientY - drag.y);
    var clamped = clampModalSize(next, _mrViewport(), drag.minH);
    // Bare retningene kanten endrer, settes; resten følger fortsatt innholdet
    drag.size = clamped;
    _mrSetSize(drag.modal, clampModalSize(mergeModalSize(drag.saved, clamped, drag.edge), _mrViewport(), drag.minH));
  });
  function endDrag() {
    if (!drag) return;
    document.body.classList.remove('mr-dragging', 'mr-dragging-' + drag.edge);
    if (drag.size) {
      _mrCommit(drag.modal, drag.size, drag.edge);
      // Et klikk som avslutter draget utenfor dialogen skal ikke lukke den
      suppressClick = true;
      setTimeout(function() { suppressClick = false; }, 0);
    }
    drag = null;
  }
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
  window.addEventListener('click', function(e) {
    if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); }
  }, true);

  document.addEventListener('dblclick', function(e) {
    var h = e.target.closest && e.target.closest('.mr-handle');
    if (!h) return;
    var modal = h.closest('.modal');
    var sizes = loadModalSizes();
    delete sizes[modal.dataset.modalSize];
    saveModalSizes(sizes);
    applyModalSize(modal);
  });

  document.addEventListener('keydown', function(e) {
    var h = e.target.closest && e.target.closest('.mr-handle');
    if (!h || e.altKey || e.ctrlKey || e.metaKey) return;
    var modal = h.closest('.modal');
    var next = keyModalSize({ w: modal.offsetWidth, h: modal.offsetHeight }, h.dataset.mrEdge, e.key, e.shiftKey);
    if (!next) return;
    e.preventDefault();
    var minH = _mrContentMinH(modal), edge = h.dataset.mrEdge;
    var size = clampModalSize(next, _mrViewport(), minH);
    _mrCommit(modal, size, edge);
    applyModalSize(modal);
  });

  var timer;
  window.addEventListener('resize', function() {
    clearTimeout(timer);
    timer = setTimeout(function() {
      modals.forEach(function(m) { if (m.closest('.modal-backdrop.open')) applyModalSize(m); });
    }, 150);
  });
})();
