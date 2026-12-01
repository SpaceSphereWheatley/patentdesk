// ── Store dialoger som kan endre størrelse ─────────
// «Legg til sak» og «Rediger sjekkliste-mal» (.modal-lg med data-modal-size)
// har håndtak på venstre, høyre og nedre kant og i de nedre hjørnene. Vinduet
// står alltid i midten: en kant som dras dx, endrer bredden med 2·dx, så kanten
// følger pekeren. Størrelsen huskes per dialog i pt_modal_size (bare dialoger du
// har endret), og følger ikke med i eksport/import — den hører til skjermen.

var MODAL_SIZE_KEYS = ['add', 'cle'];
var MODAL_SIZE_MIN = { w: 420, h: 320 };
// Smalere vindu enn dette: ingen håndtak, standard størrelse
var MODAL_SIZE_NARROW = 600;

// Lagrede størrelser renses: bare kjente dialoger, endelige positive tall,
// løftet til minstestørrelsen. Alt annet gir standardstørrelse.
function normalizeModalSizes(raw) {
  var out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  MODAL_SIZE_KEYS.forEach(function(k) {
    var s = raw[k];
    if (!s || typeof s !== 'object' || Array.isArray(s)) return;
    if (typeof s.w !== 'number' || typeof s.h !== 'number') return;
    if (!isFinite(s.w) || !isFinite(s.h) || s.w <= 0 || s.h <= 0) return;
    out[k] = { w: Math.max(MODAL_SIZE_MIN.w, Math.round(s.w)), h: Math.max(MODAL_SIZE_MIN.h, Math.round(s.h)) };
  });
  return out;
}

// Grenser for et vindu av størrelsen vp: 96vw × 92vh. Er vinduet så lite at
// maksimum er under minimum, vinner maksimum.
function modalSizeLimits(vp) {
  var maxW = Math.floor(vp.w * 0.96), maxH = Math.floor(vp.h * 0.92);
  return { minW: Math.min(MODAL_SIZE_MIN.w, maxW), minH: Math.min(MODAL_SIZE_MIN.h, maxH), maxW: maxW, maxH: maxH };
}

function clampModalSize(size, vp) {
  var l = modalSizeLimits(vp);
  return {
    w: Math.round(Math.min(Math.max(size.w, l.minW), l.maxW)),
    h: Math.round(Math.min(Math.max(size.h, l.minH), l.maxH))
  };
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
  else { try { localStorage.removeItem(MODAL_SIZE_KEY); } catch(e) {} }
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

function _mrSetSize(modal, size) {
  if (size) {
    modal.classList.add('mr-sized');
    modal.style.width = size.w + 'px';
    modal.style.height = size.h + 'px';
  } else {
    modal.classList.remove('mr-sized');
    modal.style.width = '';
    modal.style.height = '';
  }
}

// Setter dialogens lagrede størrelse, tilpasset vinduet. Kalles når dialogen
// åpnes og når vinduet endrer størrelse. Den lagrede verdien røres ikke.
function applyModalSize(modal) {
  var key = modal && modal.dataset.modalSize;
  if (!key) return;
  var saved = window.innerWidth < MODAL_SIZE_NARROW ? null : loadModalSizes()[key];
  _mrSetSize(modal, saved ? clampModalSize(saved, _mrViewport()) : null);
  if (key === 'add') refitTimelineScroll('modal-timeline');
}

function _mrCommit(modal, size) {
  var sizes = loadModalSizes();
  sizes[modal.dataset.modalSize] = size;
  saveModalSizes(sizes);
  if (modal.dataset.modalSize === 'add') refitTimelineScroll('modal-timeline');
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
      start: { w: modal.offsetWidth, h: modal.offsetHeight }, size: null };
    h.setPointerCapture(e.pointerId);
    document.body.classList.add('mr-dragging', 'mr-dragging-' + drag.edge);
    e.preventDefault();
  });
  document.addEventListener('pointermove', function(e) {
    if (!drag) return;
    var next = dragModalSize(drag.start, drag.edge, e.clientX - drag.x, e.clientY - drag.y);
    drag.size = clampModalSize(next, _mrViewport());
    _mrSetSize(drag.modal, drag.size);
  });
  function endDrag() {
    if (!drag) return;
    document.body.classList.remove('mr-dragging', 'mr-dragging-' + drag.edge);
    if (drag.size) {
      _mrCommit(drag.modal, drag.size);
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
    var size = clampModalSize(next, _mrViewport());
    _mrSetSize(modal, size);
    _mrCommit(modal, size);
  });

  var timer;
  window.addEventListener('resize', function() {
    clearTimeout(timer);
    timer = setTimeout(function() {
      modals.forEach(function(m) { if (m.closest('.modal-backdrop.open')) applyModalSize(m); });
    }, 150);
  });
})();
