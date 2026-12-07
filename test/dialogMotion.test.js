'use strict';
// Dialog motion by how often a dialog is used (v4.91.0, spec B): dialogs you
// open many times a day fade in fast with no scale; rare ones are staged.
// The list is fixed in code (QUICK_DIALOGS / STAGED_DIALOGS), so every dialog
// in the page must be in exactly one of them — a new dialog can't be forgotten.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extractFunctions');

const { dialogMotion, QUICK_DIALOGS, STAGED_DIALOGS } =
  loadFunctions(['dialogMotion'], { vars: ['QUICK_DIALOGS', 'STAGED_DIALOGS'] });
const plain = (a) => JSON.parse(JSON.stringify(a));

const INDEX = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
// Every tag whose class list contains the token modal-backdrop, whatever
// other classes it has and in whatever order the attributes come.
const BACKDROPS = Array.from(INDEX.matchAll(/<[a-z][^>]*>/gi)).map((m) => m[0]).filter((tag) => {
  const cls = /\bclass="([^"]*)"/.exec(tag);
  return cls && cls[1].split(/\s+/).includes('modal-backdrop');
}).map((tag) => (/\bid="([^"]+)"/.exec(tag) || [])[1]);

test('every dialog in the page has an id', () => {
  BACKDROPS.forEach((id, i) => assert.ok(id, 'dialog #' + i + ' has no id'));
});

test('the page has dialogs to check', () => {
  assert.ok(BACKDROPS.length >= 20, 'found ' + BACKDROPS.length);
});

test('every dialog in the page is in exactly one motion list', () => {
  const quick = plain(QUICK_DIALOGS), staged = plain(STAGED_DIALOGS);
  BACKDROPS.forEach((id) => {
    const n = (quick.includes(id) ? 1 : 0) + (staged.includes(id) ? 1 : 0);
    assert.equal(n, 1, id + ' is in ' + n + ' lists');
  });
});

test('the motion lists name only dialogs that exist, once each', () => {
  const all = plain(QUICK_DIALOGS).concat(plain(STAGED_DIALOGS));
  all.forEach((id) => assert.ok(BACKDROPS.includes(id), id + ' is not a dialog in the page'));
  assert.equal(new Set(all).size, all.length, 'duplicate entry');
});

test('daily dialogs are quick (usage data: Rediger sak, status steps, dev to-do list)', () => {
  ['modal-backdrop', 'complete-backdrop', 'fristarkiv-choice-backdrop', 'videre-choice-backdrop',
   'tag-backdrop', 'frist-backdrop', 'medl-send-backdrop', 'search-backdrop', 'history-backdrop',
   'devtodo-backdrop'].forEach((id) => assert.equal(dialogMotion(id), 'quick', id));
});

test('rare dialogs are staged', () => {
  ['about-backdrop', 'onboarding-backdrop', 'import-backdrop', 'backup-restore-backdrop',
   'delete-all-backdrop-1', 'delete-all-backdrop-2', 'reset-backdrop', 'shortcuts-backdrop',
   'cle-backdrop', 'big-tl-backdrop', 'workfile-conflict-backdrop']
    .forEach((id) => assert.equal(dialogMotion(id), 'staged', id));
});

test('an unknown id falls back to staged, the calmer default', () => {
  assert.equal(dialogMotion('no-such-backdrop'), 'staged');
  assert.equal(dialogMotion(undefined), 'staged');
});
