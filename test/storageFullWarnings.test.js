'use strict';
// Important writes that fail because storage is full reach the owner through
// the existing «not saved» path (showStorageFull); other failures stay a
// console warning with only the error name.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extractFunctions');

function quotaErr() { const e = new Error('full'); e.name = 'QuotaExceededError'; return e; }
function other() { const e = new Error('NO 20261234 Hemmelig'); e.name = 'SecurityError'; return e; }
function spies() {
  const s = { warns: [], full: 0, toasts: 0, checks: 0 };
  s.globals = {
    console: { warn: (...a) => s.warns.push(a), log() {} },
    showStorageFull: () => { s.full++; }, showToast: () => { s.toasts++; }, pdStorageCheck: () => { s.checks++; },
  };
  return s;
}

test('_lsSet: quota -> storage-full message; other error -> warning with the name only', () => {
  for (const [err, full, warns] of [[quotaErr(), 1, 0], [other(), 0, 1]]) {
    const s = spies();
    const { _lsSet } = loadFunctions(['_lsSet'], { globals: Object.assign({ pdSetItem: () => { throw err; } }, s.globals) });
    _lsSet('pt_x', '1');
    assert.equal(s.full, full);
    assert.equal(s.warns.length, warns);
    if (warns) assert.deepEqual(s.warns[0].slice(1), ['SecurityError']);
  }
});

test('loadSakData: corrupt data + full storage -> the lost backup copy is announced', () => {
  const s = spies();
  const ls = { getItem: () => '{oops' };
  const fns = loadFunctions(['loadSakData', 'sakKey', 'lsSetSafe', 'lsIsQuotaError'], {
    vars: ['SAK_KEY_PREFIX', '_warnedCorruptSak'],
    globals: Object.assign({ localStorage: ls, pdSetItem: () => { throw quotaErr(); } }, s.globals),
  });
  assert.equal(fns.loadSakData('a'), null);
  assert.ok(s.full >= 1, 'showStorageFull called');
});

test('loadSakData: corrupt data, readable storage -> copy saved, no storage-full message', () => {
  const s = spies(); const saved = {};
  const fns = loadFunctions(['loadSakData', 'sakKey', 'lsSetSafe', 'lsIsQuotaError'], {
    vars: ['SAK_KEY_PREFIX', '_warnedCorruptSak'],
    globals: Object.assign({ localStorage: { getItem: () => '{oops' }, pdSetItem: (k, v) => { saved[k] = v; return true; } }, s.globals),
  });
  fns.loadSakData('b');
  assert.equal(saved.pt_korrupt_b, '{oops');
  assert.equal(s.full, 0);
});

test('migrateAll: a failing step logs only the error name (never stored text)', () => {
  const s = spies();
  const SECRET = 'NO 20261234 Hemmelig';
  const ls = { getItem: (k) => (k === 'pt_schema_version' ? '3' : null) };
  const { migrateAll } = loadFunctions(['migrateAll'], {
    vars: ['SCHEMA_VERSION'],
    globals: Object.assign({ localStorage: ls, pdSetItem: () => true, SCHEMA_MIGRATIONS: { 3: () => { JSON.parse(SECRET); } } }, s.globals),
  });
  migrateAll();
  const text = s.warns.map((w) => w.map((a) => String(a && a.message || a)).join(' ')).join(' ');
  assert.ok(!/Hemmelig|20261234/.test(text), text);
  assert.equal(s.warns[0][1], 'SyntaxError');
});

test('migrateAll: schema-version write failing on full storage -> storage-full message', () => {
  const s = spies();
  const ls = { getItem: (k) => (k === 'pt_schema_version' ? '3' : null) };
  const { migrateAll } = loadFunctions(['migrateAll'], {
    vars: ['SCHEMA_VERSION'],
    globals: Object.assign({ localStorage: ls, pdSetItem: () => { throw quotaErr(); }, SCHEMA_MIGRATIONS: {} }, s.globals),
  });
  migrateAll();
  assert.ok(s.full >= 1);
});

test('loadWorkWindows: unit-flag write failing on full storage -> storage-full message; other error -> warning', () => {
  for (const [err, full, warns] of [[quotaErr(), 1, 0], [other(), 0, 1]]) {
    const s = spies();
    const { loadWorkWindows } = loadFunctions(['loadWorkWindows'], {
      vars: ['WORK_WINDOW_KEY', 'WORK_WINDOW_UNIT_KEY'],
      globals: Object.assign({
        localStorage: { getItem: () => null }, pdSetItem: () => { throw err; },
        migrateWorkWindowsToWorkdays: (r) => r, normalizeWorkWindows: (r) => r,
      }, s.globals),
    });
    loadWorkWindows();
    assert.equal(s.full, full);
    assert.equal(s.warns.length, warns);
  }
});

test('deleteAllData: blocked storage gives one warning, not one per key', () => {
  const s = spies();
  const keys = ['pt_cases', 'pt_sak_1', 'pt_sak_2', 'pt_sak_3'];
  const { deleteAllData } = loadFunctions(['deleteAllData'], {
    globals: Object.assign({
      localStorage: { length: keys.length, key: (i) => keys[i] },
      keysForDeleteAll: (k) => k, pdRemoveItem: () => { throw other(); }, _cpcResetState: () => {},
    }, s.globals),
  });
  deleteAllData('all');
  assert.equal(s.warns.length, 1);
  assert.match(String(s.warns[0][0]), /4/);
  assert.equal(s.warns[0][1], 'SecurityError');
});
