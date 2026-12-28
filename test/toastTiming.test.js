'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions(['toastDuration', 'toastRemaining', 'toastIsTextField', 'toastUndoKeyApplies', 'toastStackOffset', 'toastOffsets', 'toastErrorText', 'toastFindDuplicate', 'toastFocusTarget', 'toastUndoLift']);

test('toastDuration: normal 2.8 s, error sticky, undo at least 10 s', () => {
  assert.strictEqual(F.toastDuration(false, false), 2800);
  assert.strictEqual(F.toastDuration(true, false), null);
  assert.ok(F.toastDuration(false, true) >= 10000);
});

test('toastRemaining: counts down only the running time and never below zero', () => {
  assert.strictEqual(F.toastRemaining(10000, 1000, 4000), 7000);
  assert.strictEqual(F.toastRemaining(10000, 1000, 1000), 10000);
  assert.strictEqual(F.toastRemaining(500, 0, 9000), 0);
  assert.strictEqual(F.toastRemaining(null, 0, 9000), null);
});

test('toastRemaining: pause then resume keeps the time left', () => {
  let left = 10000;
  left = F.toastRemaining(left, 0, 3000);      // ran 3 s, then paused
  left = F.toastRemaining(left, 50000, 50000); // paused for a long time: no change
  assert.strictEqual(left, 7000);
});

test('toastIsTextField: fields and contenteditable, not buttons or body', () => {
  assert.strictEqual(F.toastIsTextField({ tagName: 'INPUT', type: 'text' }), true);
  assert.strictEqual(F.toastIsTextField({ tagName: 'INPUT' }), true);
  assert.strictEqual(F.toastIsTextField({ tagName: 'TEXTAREA' }), true);
  assert.strictEqual(F.toastIsTextField({ tagName: 'DIV', isContentEditable: true }), true);
  assert.strictEqual(F.toastIsTextField({ tagName: 'INPUT', type: 'checkbox' }), false);
  assert.strictEqual(F.toastIsTextField({ tagName: 'BUTTON' }), false);
  assert.strictEqual(F.toastIsTextField({ tagName: 'BODY' }), false);
  assert.strictEqual(F.toastIsTextField(null), false);
});

test('toastUndoKeyApplies: Ctrl/Cmd+Z only while the undo toast is visible and focus is not in a field', () => {
  const body = { tagName: 'BODY' };
  const field = { tagName: 'TEXTAREA' };
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'z', ctrlKey: true }, true, body), true);
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'Z', metaKey: true }, true, body), true);
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'z', ctrlKey: true }, false, body), false);
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'z', ctrlKey: true }, true, field), false);
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'z' }, true, body), false);
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'z', ctrlKey: true, shiftKey: true }, true, body), false);
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'z', ctrlKey: true, altKey: true }, true, body), false);
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'x', ctrlKey: true }, true, body), false);
});

test('toastOffsets: no toasts gives no offsets; several stack without sharing a position', () => {
  assert.deepStrictEqual(Array.from(F.toastOffsets(0)), []);
  assert.deepStrictEqual(Array.from(F.toastOffsets(3)), [24, 78, 132]);
});

test('toastUndoKeyApplies: ignored while a dialog is open', () => {
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'z', ctrlKey: true }, true, { tagName: 'BODY' }, true), false);
  assert.strictEqual(F.toastUndoKeyApplies({ key: 'z', ctrlKey: true }, true, { tagName: 'BODY' }, false), true);
});

test('toastErrorText: repeated identical errors are counted, not stacked', () => {
  assert.strictEqual(F.toastErrorText('Feil', 1), 'Feil');
  assert.strictEqual(F.toastErrorText('Feil', 3), 'Feil (\u00d73)');
  assert.strictEqual(F.toastErrorText('', 2), '(\u00d72)');
});

// ── toastTimer / toastPauseOnHover with a fake clock ──
function fakeClock() {
  const c = { now: 0, timers: [], nextId: 1 };
  c.setTimeout = (fn, ms) => { const id = c.nextId++; c.timers.push({ id, at: c.now + ms, fn }); return id; };
  c.clearTimeout = (id) => { c.timers = c.timers.filter((t) => t.id !== id); };
  c.advance = (ms) => {
    const end = c.now + ms;
    for (;;) {
      c.timers.sort((a, b) => a.at - b.at);
      const t = c.timers[0];
      if (!t || t.at > end) break;
      c.timers.shift(); c.now = t.at; t.fn();
    }
    c.now = end;
  };
  return c;
}
function loadTimer(c) {
  return loadFunctions(['toastTimer', 'toastRemaining', 'toastPauseOnHover'], {
    globals: { setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, Date: { now: () => c.now } },
  });
}

test('toastTimer: fires after the duration', () => {
  const c = fakeClock(); const T = loadTimer(c); let n = 0;
  T.toastTimer(10000, () => n++);
  c.advance(9999); assert.strictEqual(n, 0);
  c.advance(1); assert.strictEqual(n, 1);
});

test('toastTimer: pause saves the remaining time and resume restarts with it', () => {
  const c = fakeClock(); const T = loadTimer(c); let n = 0;
  const t = T.toastTimer(10000, () => n++);
  c.advance(4000); t.pause();
  c.advance(60000); assert.strictEqual(n, 0);
  t.resume();
  c.advance(5999); assert.strictEqual(n, 0);
  c.advance(1); assert.strictEqual(n, 1);
});

test('toastTimer: stop then resume does not fire', () => {
  const c = fakeClock(); const T = loadTimer(c); let n = 0;
  const t = T.toastTimer(1000, () => n++);
  t.stop(); t.resume(); c.advance(5000);
  assert.strictEqual(n, 0);
});

test('toastTimer: null duration never fires', () => {
  const c = fakeClock(); const T = loadTimer(c); let n = 0;
  T.toastTimer(null, () => n++); c.advance(1e9);
  assert.strictEqual(n, 0);
});

test('toastPauseOnHover: hover and focus both pause; resumes only when both are gone', () => {
  const c = fakeClock(); const T = loadTimer(c); let n = 0;
  const timer = T.toastTimer(10000, () => n++);
  const ls = {}; const classes = new Set();
  const el = { addEventListener: (k, f) => { ls[k] = f; }, classList: { toggle: (k, on) => (on ? classes.add(k) : classes.delete(k)) } };
  T.toastPauseOnHover(el, timer);
  c.advance(2000); ls.mouseenter(); ls.focusin();
  c.advance(30000); assert.strictEqual(n, 0); assert.ok(classes.has('toast-paused'));
  ls.mouseleave(); c.advance(30000); assert.strictEqual(n, 0);
  ls.focusout(); assert.ok(!classes.has('toast-paused'));
  c.advance(7999); assert.strictEqual(n, 0);
  c.advance(1); assert.strictEqual(n, 1);
});

test('toastFindDuplicate: same open error matches; other message, non-error and leaving do not', () => {
  const a = { isError: true, leaving: false, msg: 'Feil A' };
  const b = { isError: true, leaving: false, msg: 'Feil B' };
  const ok = { isError: false, leaving: false, msg: 'Feil A' };
  const gone = { isError: true, leaving: true, msg: 'Feil C' };
  assert.strictEqual(F.toastFindDuplicate([ok, a, b, gone], 'Feil A'), a);
  assert.strictEqual(F.toastFindDuplicate([a, b], 'Feil B'), b);
  assert.strictEqual(F.toastFindDuplicate([a], 'Feil D'), null);
  assert.strictEqual(F.toastFindDuplicate([ok], 'Feil A'), null);
  assert.strictEqual(F.toastFindDuplicate([gone], 'Feil C'), null);
  assert.strictEqual(F.toastFindDuplicate([], 'Feil A'), null);
});

test('toastFocusTarget: origin first, then focus at open, then another toast, else null', () => {
  const el = (tag) => ({ tagName: tag || 'BUTTON', isConnected: true });
  const inside = new Set();
  const isIn = (x) => inside.has(x);
  const from = el(), prev = el(), next = el('BUTTON');
  assert.strictEqual(F.toastFocusTarget(from, prev, next, isIn), from);
  assert.strictEqual(F.toastFocusTarget(null, prev, next, isIn), prev);
  assert.strictEqual(F.toastFocusTarget(null, null, next, isIn), next);
  assert.strictEqual(F.toastFocusTarget(null, null, null, isIn), null);
  const gone = { tagName: 'BUTTON', isConnected: false };
  assert.strictEqual(F.toastFocusTarget(gone, prev, null, isIn), prev);
  assert.strictEqual(F.toastFocusTarget(el('BODY'), null, next, isIn), next);
  inside.add(from);
  assert.strictEqual(F.toastFocusTarget(from, prev, null, isIn), prev);
});

test('toastOffsets with heights: ordinary toasts keep their places, a tall one pushes the rest up', () => {
  assert.deepStrictEqual(Array.from(F.toastOffsets(0, [])), []);
  assert.deepStrictEqual(Array.from(F.toastOffsets(3, [36, 36, 36])), [24, 78, 132]);
  assert.deepStrictEqual(Array.from(F.toastOffsets(3, [200, 36, 36])), [24, 238, 292]);
});

test('toastDuration: a popup with copied text stays 10 s', () => {
  assert.strictEqual(F.toastDuration(false, false, true), 10000);
});

test('toastUndoLift: lifts the toasts over Angre only when one of them reaches it', () => {
  assert.strictEqual(F.toastUndoLift([956], 1400, 250, 40), 0);
  assert.strictEqual(F.toastUndoLift([356], 800, 250, 40), 54);
  assert.strictEqual(F.toastUndoLift([700, 356], 800, 250, 40), 54);
  assert.strictEqual(F.toastUndoLift([], 800, 250, 40), 0);
});
