'use strict';
// v4.92.0 «Expand instead of swap»: the pure rules for when a case page may
// grow out of a card, and when going back may shrink it into that card again.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { caseMorphAllowed, rectInView, caseReturnTarget } =
  loadFunctions(['caseMorphAllowed', 'rectInView', 'caseReturnTarget']);

// ── caseMorphAllowed ────────────────────────────────
test('morphs only when supported, motion is allowed and the card is in view', () => {
  assert.equal(caseMorphAllowed({ supported: true, reduced: false, inView: true }), true);
});
test('no morph without View Transitions', () => {
  assert.equal(caseMorphAllowed({ supported: false, reduced: false, inView: true }), false);
});
test('no morph with reduced motion', () => {
  assert.equal(caseMorphAllowed({ supported: true, reduced: true, inView: true }), false);
});
test('no morph when the card is out of view', () => {
  assert.equal(caseMorphAllowed({ supported: true, reduced: false, inView: false }), false);
});
test('no morph without information', () => {
  assert.equal(caseMorphAllowed(null), false);
  assert.equal(caseMorphAllowed(undefined), false);
});

// ── rectInView ──────────────────────────────────────
const R = (top, left, w, h) => ({ top, left, width: w, height: h, bottom: top + h, right: left + w });
test('a card fully on screen is in view', () => {
  assert.equal(rectInView(R(100, 200, 600, 60), 1440, 900), true);
});
test('a card partly on screen counts as in view', () => {
  assert.equal(rectInView(R(870, 200, 600, 60), 1440, 900), true);
  assert.equal(rectInView(R(-30, 200, 600, 60), 1440, 900), true);
});
test('a card below or above the screen is not in view', () => {
  assert.equal(rectInView(R(900, 200, 600, 60), 1440, 900), false);
  assert.equal(rectInView(R(-60, 200, 600, 60), 1440, 900), false);
});
test('a hidden card (no size) is not in view', () => {
  assert.equal(rectInView(R(100, 200, 0, 0), 1440, 900), false);
  assert.equal(rectInView(null, 1440, 900), false);
});

// ── caseReturnTarget ────────────────────────────────
const ORIGIN = { id: 'a1', page: 'ny', scrollY: 400 };
test('back from the case to the list it was opened from returns that case', () => {
  assert.equal(caseReturnTarget(ORIGIN, { page: 'sak', sakId: 'a1' }, { page: 'ny' }), 'a1');
});
test('works for every list page and Hjem', () => {
  ['ny', 'fristarkiv', 'viderebehandling', 'avsluttet', 'oppdrag', 'op', 'hjem'].forEach((p) => {
    assert.equal(caseReturnTarget({ id: 'a1', page: p }, { page: 'sak', sakId: 'a1' }, { page: p }), 'a1', p);
  });
});
test('no return target when arriving at a different page', () => {
  assert.equal(caseReturnTarget(ORIGIN, { page: 'sak', sakId: 'a1' }, { page: 'hjem' }), null);
});
test('no return target when leaving a different case', () => {
  assert.equal(caseReturnTarget(ORIGIN, { page: 'sak', sakId: 'b2' }, { page: 'ny' }), null);
});
test('no return target when going back to another case', () => {
  assert.equal(caseReturnTarget(ORIGIN, { page: 'sak', sakId: 'a1' }, { page: 'sak', sakId: 'b2' }), null);
});
test('no return target when not leaving a case page (e.g. forward to it)', () => {
  assert.equal(caseReturnTarget(ORIGIN, { page: 'ny' }, { page: 'sak', sakId: 'a1' }), null);
});
test('no return target without an origin (opened from search, drawer, address …)', () => {
  assert.equal(caseReturnTarget(null, { page: 'sak', sakId: 'a1' }, { page: 'ny' }), null);
});

// ── caseOpenScrollsTop (v4.92.1) ────────────────────
// A case you open starts at the top; re-showing the case you are on keeps
// your place. Back/forward restore the page's own scroll (no new entry).
const { caseOpenScrollsTop } = loadFunctions(['caseOpenScrollsTop']);
test('opening a case from a list scrolls to the top', () => {
  assert.equal(caseOpenScrollsTop({ page: 'ny', sakId: null }, 'a1', true), true);
});
test('opening another case from a case page scrolls to the top', () => {
  assert.equal(caseOpenScrollsTop({ page: 'sak', sakId: 'b2' }, 'a1', true), true);
});
test('opening the case you are already on keeps the scroll', () => {
  assert.equal(caseOpenScrollsTop({ page: 'sak', sakId: 'a1' }, 'a1', true), false);
});
test('a navigation without a new history entry keeps the scroll', () => {
  assert.equal(caseOpenScrollsTop({ page: 'ny', sakId: null }, 'a1', false), false);
});

// ── historyScrollY (v4.92.1) ────────────────────────
// Each history entry remembers its scroll; back/forward restore it.
const { historyScrollY } = loadFunctions(['historyScrollY']);
test('a saved scroll position is restored', () => {
  assert.equal(historyScrollY({ page: 'ny', scrollY: 500 }), 500);
  assert.equal(historyScrollY({ page: 'ny', scrollY: 0 }), 0);
});
test('no saved position (older entry, no state) → leave the scroll alone', () => {
  assert.equal(historyScrollY({ page: 'ny' }), null);
  assert.equal(historyScrollY(null), null);
});
test('a broken saved position is ignored', () => {
  assert.equal(historyScrollY({ scrollY: 'x' }), null);
  assert.equal(historyScrollY({ scrollY: -5 }), null);
  assert.equal(historyScrollY({ scrollY: Infinity }), null);
});

// ── caseMorphClipHeight (v4.92.2) ───────────────────
// During the morph the case page is cut off at the bottom of the window, so
// the card visibly grows both up and down instead of a page-tall sheet
// sliding up from below.
const { caseMorphClipHeight } = loadFunctions(['caseMorphClipHeight']);
test('the case page reaches exactly to the bottom of the window', () => {
  assert.equal(caseMorphClipHeight(40, 900), 860);
});
test('a case page scrolled up past the top still reaches the bottom of the window', () => {
  assert.equal(caseMorphClipHeight(-500, 900), 1400);
});
test('fractional positions round up so no gap is left at the bottom', () => {
  assert.equal(caseMorphClipHeight(40.4, 900), 860);
});
test('a page starting below the window gets no height, never a negative one', () => {
  assert.equal(caseMorphClipHeight(950, 900), 0);
});
