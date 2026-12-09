'use strict';
// Datasikkerhet: lagringsmåler, varsellinjer, skrivevakt og kun-lesing i en
// annen fane (src/js/05-storage.js, src/js/09c-tab-lock-banners.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extractFunctions');

// Et enkelt localStorage-lager til testene
function fakeStore(init) {
  const m = new Map(Object.entries(init || {}));
  return {
    map: m,
    get length() { return m.size; },
    key(i) { return Array.from(m.keys())[i] === undefined ? null : Array.from(m.keys())[i]; },
    getItem(k) { return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { m.set(k, String(v)); },
    removeItem(k) { m.delete(k); },
  };
}

// ── lsUsage ─────────────────────────────────────────
const { lsUsage } = loadFunctions(['lsUsage'], { vars: ['STORAGE_KEY', 'SAK_KEY_PREFIX'] });

test('lsUsage: (key + value) × 2 bytes, split into cases, details, other PatentDesk and other apps', () => {
  const u = lsUsage(fakeStore({
    pt_cases: 'abcd',            // 8 + 4 = 12 tegn → 24
    pt_sak_1: 'xy',              // 8 + 2 = 10 → 20
    pt_sak_22: '',               // 9 → 18
    pt_palette: 'mork',          // 10 + 4 = 14 → 28
    'other-app': '123',          // 9 + 3 = 12 → 24
  }));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(u)), { cases: 24, details: 38, other: 28, foreign: 24, total: 114 });
});

test('lsUsage: empty or missing storage gives zeros, no crash', () => {
  const zero = { cases: 0, details: 0, other: 0, foreign: 0, total: 0 };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(lsUsage(fakeStore()))), zero);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(lsUsage(null))), zero);
});

test('lsUsage: a store that throws on read counts what it could read', () => {
  const s = fakeStore({ pt_cases: 'a' });
  s.getItem = () => { throw new Error('blocked'); };
  const u = lsUsage(s);
  assert.strictEqual(u.cases, 16); // bare nøkkelen
});

// ── storageLevel ────────────────────────────────────
const { storageLevel } = loadFunctions(['storageLevel']);

test('storageLevel: ok below 70 %, warn from 70 %, danger from 90 %', () => {
  assert.strictEqual(storageLevel(0, 1000).level, 'ok');
  assert.strictEqual(storageLevel(699, 1000).level, 'ok');
  assert.strictEqual(storageLevel(700, 1000).level, 'warn');
  assert.strictEqual(storageLevel(899, 1000).level, 'warn');
  assert.strictEqual(storageLevel(900, 1000).level, 'danger');
  assert.strictEqual(storageLevel(1500, 1000).level, 'danger');
});

test('storageLevel: percent rounded down, capped at 100; bad input is ok at 0 %', () => {
  assert.strictEqual(storageLevel(745, 1000).pct, 74);
  assert.strictEqual(storageLevel(2000, 1000).pct, 100);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(storageLevel(10, 0))), { pct: 0, level: 'ok' });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(storageLevel(NaN, 1000))), { pct: 0, level: 'ok' });
});

// ── fmtMB ───────────────────────────────────────────
const { fmtMB } = loadFunctions(['fmtMB']);
test('fmtMB: one decimal with a Norwegian comma', () => {
  assert.strictEqual(fmtMB(0), '0,0');
  assert.strictEqual(fmtMB(5 * 1024 * 1024), '5,0');
  assert.strictEqual(fmtMB(1.25 * 1024 * 1024), '1,3');
  assert.strictEqual(fmtMB(52429), '0,1');
});

// ── storageCheckDue ─────────────────────────────────
const { storageCheckDue } = loadFunctions(['storageCheckDue'], { vars: ['STORAGE_CHECK_MS'] });
test('storageCheckDue: first check always, then at most every 30 s, forced at once', () => {
  assert.strictEqual(storageCheckDue(null, 1000, false), true);
  assert.strictEqual(storageCheckDue(1000, 1000 + 29999, false), false);
  assert.strictEqual(storageCheckDue(1000, 1000 + 30000, false), true);
  assert.strictEqual(storageCheckDue(1000, 1001, true), true);
});

// ── pdBanners ───────────────────────────────────────
const { pdBanners } = loadFunctions(['pdBanners', 'fmtMB', 'storageLevel'], { vars: ['LS_LIMIT_BYTES'] });
const MB = 1024 * 1024;
const NO_FOLDER = { warn: true, sub: 'x', sub2: 'y', btn: 'Velg mappe' };
const NO_ACCESS = { warn: true, sub: 'Tilgang ikke gitt til PatentDesk-data — …', sub2: 'z', btn: 'Gi tilgang' };
const UNSUPPORTED = { warn: true, sub: 'x', sub2: 'Denne nettleseren kan ikke lagre til en mappe — eksporter JSON jevnlig.', btn: null };
function base(over) {
  return Object.assign({ readOnly: false, roReason: null, usage: { total: 1 * MB }, folder: null, folderName: null, folderDismissed: false }, over);
}
const kinds = (list) => Array.from(list, (b) => b.kind + ':' + b.level);

test('pdBanners: nothing when below 70 % and the folder is fine (or not known yet)', () => {
  assert.strictEqual(pdBanners(base()).length, 0);
  assert.strictEqual(pdBanners(base({ usage: null })).length, 0);
});

test('pdBanners: storage warn at 70 %, danger at 90 % with an export button', () => {
  const w = pdBanners(base({ usage: { total: 3.6 * MB } }));
  assert.deepStrictEqual(kinds(w), ['storage:warn']);
  assert.match(w[0].text, /72 %/);
  assert.match(w[0].text, /3,6 MB av ~5 MB/);
  const d = pdBanners(base({ usage: { total: 4.6 * MB } }));
  assert.deepStrictEqual(kinds(d), ['storage:danger']);
  assert.match(d[0].text, /[Ee]ksporter JSON/);
  assert.ok(d[0].buttons.some((b) => b.action === 'export'));
  assert.ok(d[0].buttons.some((b) => b.action === 'storage-settings'));
});

test('pdBanners: folder banner per dataFolderNotice state, with «Ikke nå»', () => {
  const a = pdBanners(base({ folder: NO_FOLDER }));
  assert.deepStrictEqual(kinds(a), ['folder:warn']);
  assert.deepStrictEqual(Array.from(a[0].buttons, (b) => b.label), ['Velg mappe', 'Ikke nå']);
  assert.match(a[0].text, /kun i nettleseren/);
  const b = pdBanners(base({ folder: NO_ACCESS, folderName: 'PatentDesk-data' }));
  assert.deepStrictEqual(Array.from(b[0].buttons, (x) => x.label), ['Gi tilgang', 'Ikke nå']);
  assert.match(b[0].text, /PatentDesk-data/);
  const c = pdBanners(base({ folder: UNSUPPORTED }));
  assert.match(c[0].text, /eksporter JSON jevnlig/i);
  assert.ok(!c[0].buttons.some((x) => /mappe|tilgang/i.test(x.label)), 'no folder button');
  assert.ok(c[0].buttons.some((x) => x.action === 'export'));
});

test('pdBanners: «Ikke nå» hides the folder banner, not the storage banner', () => {
  const l = pdBanners(base({ folder: NO_FOLDER, folderDismissed: true, usage: { total: 3.6 * MB } }));
  assert.deepStrictEqual(kinds(l), ['storage:warn']);
});

test('pdBanners: storage and folder together, storage first', () => {
  const l = pdBanners(base({ folder: NO_FOLDER, usage: { total: 4.7 * MB } }));
  assert.deepStrictEqual(kinds(l), ['storage:danger', 'folder:warn']);
});

test('pdBanners: read-only tab shows its banner first and hides the folder banner', () => {
  const l = pdBanners(base({ readOnly: true, roReason: 'other', folder: NO_FOLDER, usage: { total: 3.6 * MB } }));
  assert.deepStrictEqual(kinds(l), ['readonly:info', 'storage:warn']);
  assert.match(l[0].text, /Åpen i en annen fane — kun lesing/);
  assert.deepStrictEqual(Array.from(l[0].buttons, (b) => b.action), ['takeover']);
});

test('pdBanners: read-only text per reason (stolen, other tab closed)', () => {
  const s = pdBanners(base({ readOnly: true, roReason: 'stolen' }))[0];
  assert.match(s.text, /Redigeres i en annen fane/);
  assert.strictEqual(s.buttons[0].label, 'Ta over');
  const c = pdBanners(base({ readOnly: true, roReason: 'closed' }))[0];
  assert.match(c.text, /andre fanen er lukket/);
  assert.strictEqual(c.buttons[0].label, 'Rediger her');
});

// ── tabModeAfter ────────────────────────────────────
const { tabModeAfter } = loadFunctions(['tabModeAfter']);
const W = { readOnly: false, reason: null };
test('tabModeAfter: granted → writer; denied → read-only (other)', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(tabModeAfter(W, 'granted'))), W);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(tabModeAfter(W, 'denied'))), { readOnly: true, reason: 'other' });
});
test('tabModeAfter: a writer whose lock is stolen becomes read-only', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(tabModeAfter(W, 'stolen'))), { readOnly: true, reason: 'stolen' });
});
test('tabModeAfter: freed lock keeps a read-only tab read-only (stale memory), but says so', () => {
  const ro = { readOnly: true, reason: 'other' };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(tabModeAfter(ro, 'freed'))), { readOnly: true, reason: 'closed' });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(tabModeAfter(W, 'freed'))), W);
});
test('tabModeAfter: no Locks API → writer (today\'s behaviour); unknown event → unchanged', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(tabModeAfter({ readOnly: true, reason: 'other' }, 'unsupported'))), W);
  const ro = { readOnly: true, reason: 'other' };
  assert.strictEqual(tabModeAfter(ro, 'nonsense'), ro);
});

// ── readOnlyAllowsAction ────────────────────────────
const { readOnlyAllowsAction } = loadFunctions(['readOnlyAllowsAction'], { vars: ['READ_ONLY_VIEW_ACTIONS'] });
test('readOnlyAllowsAction: only view actions run in a read-only tab', () => {
  ['TAG_FILTER_SET', 'HOME_DEADLINE_FILTER_SET', 'DOC_LAYOUT_SET'].forEach((a) => assert.strictEqual(readOnlyAllowsAction(a), true, a));
  ['CASE_CREATE', 'CASE_EDIT', 'CASE_STATUS_CHANGE', 'CASE_DELETE', 'CASE_COMPLETE_OPPDRAG', 'OP_UPDATE',
    'CLAIM_TOGGLE', 'DATA_IMPORT', 'DATA_DELETE_ALL', 'VACATION_ADD', 'CASES_PLAN_APPLY', 'CASE_UNDO',
    'MEDL_SEND', 'STATS_RESET', 'DEV_TODOS_SET', 'ACTIVE_CASE_TOGGLE', 'whatever'].forEach((a) =>
    assert.strictEqual(readOnlyAllowsAction(a), false, a));
});

// ── pdSetItem / pdRemoveItem: skrivevakten ──────────
function guard(readOnly, store) {
  const tab = { readOnly };
  const fns = loadFunctions(['pdSetItem', 'pdRemoveItem'], { globals: { localStorage: store, _pdTab: tab } });
  return Object.assign(fns, { tab });
}

test('pdSetItem / pdRemoveItem write through in a writer tab', () => {
  const s = fakeStore({ pt_old: '1' });
  const g = guard(false, s);
  assert.strictEqual(g.pdSetItem('pt_cases', '[]'), true);
  assert.strictEqual(g.pdRemoveItem('pt_old'), true);
  assert.strictEqual(s.getItem('pt_cases'), '[]');
  assert.strictEqual(s.getItem('pt_old'), null);
});

test('pdSetItem / pdRemoveItem write nothing in a read-only tab (every key)', () => {
  const s = fakeStore({ pt_cases: 'A', pt_sak_1: 'B', pt_usage_buf: 'C' });
  const g = guard(true, s);
  ['pt_cases', 'pt_sak_1', 'pt_onboarded', 'pt_drawer_collapsed', 'pt_usage_buf', 'pt_workfile_last', 'pt_schema_version']
    .forEach((k) => assert.strictEqual(g.pdSetItem(k, 'X'), false, k));
  ['pt_cases', 'pt_sak_1', 'pt_usage_buf'].forEach((k) => assert.strictEqual(g.pdRemoveItem(k), false, k));
  assert.deepStrictEqual(Object.fromEntries(s.map), { pt_cases: 'A', pt_sak_1: 'B', pt_usage_buf: 'C' });
});

test('pdSetItem: a tab that turns read-only stops writing at once', () => {
  const s = fakeStore();
  const g = guard(false, s);
  g.pdSetItem('pt_cases', '1');
  g.tab.readOnly = true;
  g.pdSetItem('pt_cases', '2');
  assert.strictEqual(s.getItem('pt_cases'), '1');
});

test('pdSetItem: quota errors still throw, so callers see them as before', () => {
  const s = fakeStore();
  s.setItem = () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
  const g = guard(false, s);
  assert.throws(() => g.pdSetItem('pt_cases', 'x'), { name: 'QuotaExceededError' });
});

test('pdSetItem: no tab state yet (script start) counts as writer', () => {
  const s = fakeStore();
  const { pdSetItem } = loadFunctions(['pdSetItem'], { globals: { localStorage: s, _pdTab: undefined } });
  assert.strictEqual(pdSetItem('pt_x', '1'), true);
});

// ── lsSetSafe ───────────────────────────────────────
function safe(readOnly, store) {
  const calls = { toast: [], full: 0, blocked: 0, check: 0 };
  const fns = loadFunctions(['lsSetSafe', 'pdSetItem'], { globals: {
    localStorage: store, _pdTab: { readOnly },
    showToast: (m, e) => calls.toast.push([m, e]),
    showStorageFull: () => { calls.full++; },
    onReadOnlyWriteBlocked: () => { calls.blocked++; },
    pdStorageCheck: () => { calls.check++; },
  } });
  return Object.assign(fns, { calls });
}

test('lsSetSafe: quota error → persistent «not saved» message and a storage check, returns false', () => {
  const s = fakeStore();
  s.setItem = () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
  const g = safe(false, s);
  assert.strictEqual(g.lsSetSafe('pt_cases', 'x'), false);
  assert.strictEqual(g.calls.full, 1);
  assert.strictEqual(g.calls.check, 1);
  assert.strictEqual(g.calls.toast.length, 0);
});

test('lsSetSafe: other errors keep the short error toast', () => {
  const s = fakeStore();
  s.setItem = () => { throw new Error('weird'); };
  const g = safe(false, s);
  assert.strictEqual(g.lsSetSafe('pt_cases', 'x'), false);
  assert.strictEqual(g.calls.toast.length, 1);
  assert.strictEqual(g.calls.full, 0);
});

test('lsSetSafe: read-only tab → nothing written, silently (the banner says it), returns false', () => {
  const s = fakeStore();
  const g = safe(true, s);
  assert.strictEqual(g.lsSetSafe('pt_cases', 'x'), false);
  assert.strictEqual(s.getItem('pt_cases'), null);
  assert.strictEqual(g.calls.blocked, 0);
  assert.strictEqual(g.calls.toast.length, 0);
  assert.strictEqual(g.calls.full, 0);
});

// ── Ingen andre localStorage-skrivinger i src/js ────
test('only pdSetItem / pdRemoveItem write to localStorage (src/js scan)', () => {
  const dir = path.join(__dirname, '..', 'src', 'js');
  const hits = [];
  fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/localStorage\s*\.\s*(setItem|removeItem|clear)\s*\(|localStorage\s*\[[^\]]*\]\s*=[^=]|localStorage\s*\.\s*[A-Za-z_$][\w$]*\s*=[^=]/.test(line)) {
        hits.push(f + ':' + (i + 1) + ': ' + line.trim());
      }
    });
  });
  const allowed = hits.filter((h) => /^05-storage\.js:\d+: (try \{ )?localStorage\.(setItem|removeItem)\((key, value|key)\);/.test(h));
  assert.deepStrictEqual(hits.filter((h) => allowed.indexOf(h) === -1), []);
  assert.strictEqual(allowed.length, 2, 'pdSetItem and pdRemoveItem each write once');
});

// ── pdBannersDefer ──────────────────────────────────
const { pdBannersDefer } = loadFunctions(['pdBannersDefer']);
test('pdBannersDefer: a late folder/yellow banner waits while the page is scrolled; urgent ones never wait', () => {
  const folder = { kind: 'folder', level: 'warn' }, warn = { kind: 'storage', level: 'warn' };
  const red = { kind: 'storage', level: 'danger' }, ro = { kind: 'readonly', level: 'info' };
  assert.strictEqual(pdBannersDefer([], [folder], true), true);
  assert.strictEqual(pdBannersDefer([], [warn, folder], true), true);
  assert.strictEqual(pdBannersDefer([], [folder], false), false, 'at the top: show at once');
  assert.strictEqual(pdBannersDefer([], [red], true), false);
  assert.strictEqual(pdBannersDefer([], [ro, folder], true), false);
  assert.strictEqual(pdBannersDefer(['folder:warn'], [folder], true), false, 'nothing new');
  assert.strictEqual(pdBannersDefer(['folder:warn'], [], true), false, 'removal shows at once');
});
