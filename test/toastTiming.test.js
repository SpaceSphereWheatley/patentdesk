'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions(['toastDuration', 'toastRemaining', 'toastIsTextField', 'toastUndoKeyApplies', 'toastStackOffset', 'toastOffsets']);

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
