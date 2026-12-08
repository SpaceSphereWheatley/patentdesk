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
