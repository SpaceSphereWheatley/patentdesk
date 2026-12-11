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
  const fns = loadFunctions(['pdSetItem', 'pdRemoveItem', 'pdWriterFenceOk'], { vars: ['PD_WRITER_KEY'], globals: { localStorage: store, _pdTab: tab } });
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
  const { pdSetItem } = loadFunctions(['pdSetItem', 'pdWriterFenceOk'], { vars: ['PD_WRITER_KEY'], globals: { localStorage: s, _pdTab: undefined } });
  assert.strictEqual(pdSetItem('pt_x', '1'), true);
});

// ── lsSetSafe ───────────────────────────────────────
function safe(readOnly, store) {
  const calls = { toast: [], full: 0, blocked: 0, check: 0 };
  const fns = loadFunctions(['lsSetSafe', 'pdSetItem', 'pdWriterFenceOk', 'lsIsQuotaError'], { vars: ['PD_WRITER_KEY'], globals: {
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
// Hele filer (også kall over flere linjer) og de innebygde skriptene i
// src/index.html. Fanger også alias, ['setItem'], delete, Object.assign og
// Storage.prototype. Lesing (getItem, key, length, lsUsage(localStorage)) er lov.
function scanSources() {
  const dir = path.join(__dirname, '..', 'src', 'js');
  const out = fs.readdirSync(dir).filter((f) => f.endsWith('.js'))
    .map((f) => ({ name: f, text: fs.readFileSync(path.join(dir, f), 'utf8') }));
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const inline = [];
  html.replace(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g, (m, body) => { inline.push(body); return m; });
  out.push({ name: 'index.html', text: inline.join('\n') });
  return out;
}
function lineOf(text, i) { return text.slice(0, i).split('\n').length; }

// Bytter ut kommentarer med mellomrom (linjeskift beholdes, så posisjoner og
// linjenumre står). Strenger, malstrenger og regex-litteraler hoppes over, så
// 'http://' eller /\/\// ikke leses som kommentarer.
function stripComments(text) {
  let out = '';
  let i = 0;
  let prev = ''; // siste tegn som ikke er mellomrom, utenfor kommentarer
  const blank = (str) => str.replace(/[^\n]/g, ' ');
  while (i < text.length) {
    const c = text[i], d = text[i + 1];
    if (c === '/' && d === '/') {
      let j = text.indexOf('\n', i); if (j === -1) j = text.length;
      out += blank(text.slice(i, j)); i = j; continue;
    }
    if (c === '/' && d === '*') {
      let j = text.indexOf('*/', i + 2); j = j === -1 ? text.length : j + 2;
      out += blank(text.slice(i, j)); i = j; continue;
    }
    if (c === '"' || c === "'" || c === '`' || (c === '/' && (prev === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev)))) {
      let j = i + 1, inClass = false;
      while (j < text.length) {
        const e = text[j];
        if (e === '\\') { j += 2; continue; }
        if (c === '/' && e === '[') inClass = true;
        else if (c === '/' && e === ']') inClass = false;
        else if (e === c && !inClass) break;
        else if (e === '\n' && c !== '`') break;
        j++;
      }
      out += text.slice(i, j + 1); i = j + 1; prev = c; continue;
    }
    out += c;
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}

// Argumentene (som tekst) til kallet som åpner med '(' på plass open: delt på
// kommaer på øverste nivå, til den tilhørende ')'.
function callArgs(text, open) {
  const args = [];
  let depth = 0, start = open + 1, i = open;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1;
      i = j; continue;
    }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) break;
    } else if (c === ',' && depth === 1) { args.push(text.slice(start, i).trim()); start = i + 1; }
  }
  const last = text.slice(start, i).trim();
  if (last || args.length) args.push(last);
  return args;
}

// Skriver kallet? transaction(store) og transaction(store, 'readonly') leser;
// get…Handle(navn) og get…Handle(navn, { create: false }) lager ingenting.
function isWriteCall(token, args) {
  if (args.length < 2) return false;
  const second = args[1].replace(/\s+/g, '');
  if (/^\.transaction/.test(token)) return !/^(['"`])readonly\1$/.test(second);
  return second !== '{create:false}';
}
const LS_WRITE_PATTERNS = [
  /localStorage\s*(?:\.\s*|\[\s*['"`])(?:setItem|removeItem|clear)\b/g,
  /localStorage\s*\[[^\]]*\]\s*=(?!=)/g,
  /localStorage\s*\.\s*[A-Za-z_$][\w$]*\s*=(?!=)/g,
  /(?:[=:,]|\breturn)\s*(?:window\s*\.\s*)?localStorage\s*(?=[;,)}\n])/g, // alias: var s = localStorage;
  /\bdelete\s+(?:window\s*\.\s*)?localStorage\b/g,
  /\bStorage\s*\.\s*prototype\b/g,
  /Object\s*\.\s*assign\s*\(\s*(?:window\s*\.\s*)?localStorage\b/g,
  /(['"`])localStorage\1/g, // window['localStorage']
  // Sendt videre til en hjelper: f(localStorage). lsUsage(localStorage) bare leser.
  /(?<!\blsUsage\s*)\(\s*(?:window\s*\.\s*)?localStorage\s*[,)]/g,
];
function lsWriteHits(files) {
  const hits = [];
  files.forEach(({ name, text }) => {
    const code = stripComments(text); // samme posisjoner, uten kommentarer
    LS_WRITE_PATTERNS.forEach((re) => {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(code))) {
        const ln = lineOf(text, m.index);
        hits.push(name + ':' + ln + ': ' + text.split('\n')[ln - 1].trim());
      }
    });
  });
  return hits;
}

test('only pdSetItem / pdRemoveItem / pdClaimWriter write to localStorage (src/js + index.html scan)', () => {
  const hits = lsWriteHits(scanSources());
  const allowed = hits.filter((h) => /^05-storage\.js:\d+: (try \{ )?localStorage\.(setItem|removeItem)\((key, value|key|PD_WRITER_KEY, id)\);/.test(h));
  assert.deepStrictEqual(hits.filter((h) => allowed.indexOf(h) === -1), []);
  assert.strictEqual(allowed.length, 3, 'pdSetItem, pdRemoveItem and pdClaimWriter each write once');
});

test('the localStorage scan catches aliases, bracket calls, multi-line calls, delete, Object.assign and Storage.prototype', () => {
  const bad = [
    "var s = localStorage;\ns.setItem('a', 1);",
    "localStorage['setItem']('a', 1);",
    'localStorage["removeItem"]("a");',
    "localStorage\n  .setItem('a',\n 1);",
    'delete localStorage.pt_x;',
    'Object.assign(localStorage, { a: 1 });',
    "Storage.prototype.setItem.call(localStorage, 'a', 1);",
    "localStorage.pt_x = '1';",
    "localStorage['pt_x'] = '1';",
    'const { setItem } = window.localStorage;',
    'localStorage.clear();',
    "window['localStorage'].setItem('a', 1);",
    'window["localStorage"]["removeItem"]("a");',
    'save(localStorage);',
    'helper(window.localStorage, 1);',
  ];
  bad.forEach((code) => assert.ok(lsWriteHits([{ name: 'x.js', text: code }]).length > 0, code));
  const ok = [
    "localStorage.getItem('pt_cases');",
    'for (var i = 0; i < localStorage.length; i++) localStorage.key(i);',
    '_pdUsage = lsUsage(localStorage);',
    "if (localStorage.getItem('a') === localStorage.getItem('b')) {}",
    '// alle saker (localStorage, pt_doc_layout) følger med',
    "/* save(localStorage); */ var x = 1;",
    "var u = 'http://x/'; localStorage.getItem('a');",
  ];
  ok.forEach((code) => assert.deepStrictEqual(lsWriteHits([{ name: 'x.js', text: code }]), [], code));
});

// ── IndexedDB- og filskriving: hver skriver er vaktet ──
// Hver 'readwrite'-transaksjon, createWritable(, removeEntry( og { create: true }
// i src/js må ligge i en toppnivåfunksjon som sjekker isReadOnlyTab(), eller
// stå på listen under med en begrunnelse (som tomme catch-blokker).
const WRITE_GUARD_ALLOW = {
  _cpcSaveToDb: 'CPC database: reference data, loaded in a read-only tab too (decision)',
};
// Skrivinger som må vaktes: 'readwrite' og transaksjoner med en modus som ikke
// er bokstavelig 'readonly' (en variabel kan være 'readwrite'), createWritable,
// removeEntry, { create: true } og getFileHandle/getDirectoryHandle med et
// andre argument som ikke er bokstavelig { create: false }. Kommentarer telles
// ikke, verken som skriving eller som vakt.
function guardHits(files) {
  const { extractFunctionSource } = require('./extractFunctions');
  const re = /\.transaction\s*\(|\.get(?:File|Directory)Handle\s*\(|createWritable\s*\(|removeEntry\s*\(|\bcreate\s*:\s*true/g;
  const bad = [];
  const seen = {};
  files.forEach(({ name, text: raw }) => {
    const text = stripComments(raw);
    const tops = [];
    const fre = /^function\s+([\w$]+)\s*\(/gm;
    let fm;
    while ((fm = fre.exec(text))) {
      const src = extractFunctionSource(text.slice(fm.index), fm[1]);
      tops.push({ name: fm[1], start: fm.index, end: fm.index + src.length, src });
    }
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      if (/^\.(transaction|get)/.test(m[0]) && !isWriteCall(m[0], callArgs(text, m.index + m[0].length - 1))) continue;
      const fn = tops.find((t) => m.index >= t.start && m.index < t.end);
      const where = name + ':' + lineOf(text, m.index) + ' ' + m[0];
      if (!fn) { bad.push(where + ' (top-level code)'); continue; }
      seen[fn.name] = true;
      if (WRITE_GUARD_ALLOW[fn.name]) continue;
      if (!/isReadOnlyTab\(\)/.test(fn.src)) bad.push(where + ' in ' + fn.name);
    }
  });
  return { bad, seen };
}

test('every IndexedDB / file write sits in a function that checks isReadOnlyTab() (or is allow-listed)', () => {
  const dir = path.join(__dirname, '..', 'src', 'js');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'))
    .map((f) => ({ name: f, text: fs.readFileSync(path.join(dir, f), 'utf8') }));
  const { bad, seen } = guardHits(files);
  assert.deepStrictEqual(bad, []);
  ['_fhSave', '_bkSaveSnapshot', '_fsWriteText', '_wfEnsureDailyCopy'].forEach((n) => assert.ok(seen[n], n + ' is scanned'));
});

test('the write-guard scan catches a mode variable, create via a variable and a guard only in a comment', () => {
  const bad = [
    "function f(db, mode) { db.transaction('s', mode); }",
    "function f(db) { db.transaction(['a', 'b'], 'readwrite'); }",
    "function f(d, opts) { return d.getFileHandle('x', opts); }",
    "function f(d, c) { return d.getDirectoryHandle('x', { create: c }); }",
    "function f() { var o = { create: true }; return o; }",
    "function f(db) {\n  // isReadOnlyTab() is checked by the caller\n  db.transaction('s', 'readwrite');\n}",
    "function f(db) { /* if (isReadOnlyTab()) return; */ db.transaction('s', 'readwrite'); }",
    "db.transaction('s', 'readwrite');",
  ];
  bad.forEach((code) => assert.ok(guardHits([{ name: 'x.js', text: code }]).bad.length > 0, code));
  const ok = [
    "function f(db) { db.transaction('s', 'readonly'); db.transaction(\"s\", \"readonly\"); db.transaction('s'); }",
    "function f(d) { return d.getFileHandle('x').then(function() { return d.getDirectoryHandle('y', { create: false }); }); }",
    "function f(db, mode) { if (isReadOnlyTab()) return; db.transaction('s', mode); }",
    "function f(d, o) { if (isReadOnlyTab()) return; return d.getFileHandle('x', o); }",
    "function f() { var u = 'http://x/' + 'readwrite'; return u; }",
    "// db.transaction('s', 'readwrite');\nfunction f() {}",
  ];
  ok.forEach((code) => assert.deepStrictEqual(guardHits([{ name: 'x.js', text: code }]).bad, [], code));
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

// ── Skrivelåsens livsløp (opus-gjennomgang 1, sikkerhetsgjennomgang 1) ──
const plain = (o) => JSON.parse(JSON.stringify(o));
test('tabModeAfter: a read-only tab whose queued lock is stolen keeps its reason (no «stolen» text for a reload)', () => {
  assert.deepStrictEqual(plain(tabModeAfter({ readOnly: true, reason: 'other' }, 'stolen')), { readOnly: true, reason: 'other' });
  assert.deepStrictEqual(plain(tabModeAfter({ readOnly: true, reason: 'closed' }, 'stolen')), { readOnly: true, reason: 'stolen' });
  assert.deepStrictEqual(plain(tabModeAfter({ readOnly: true, reason: 'stolen' }, 'stolen')), { readOnly: true, reason: 'stolen' });
});

test('tabModeAfter: yield → steal → freed: the old writer stays read-only and only learns that the other tab closed', () => {
  let m = tabModeAfter({ readOnly: false, reason: null }, 'granted');
  m = tabModeAfter(m, 'stolen');   // gave way on «yield»
  assert.deepStrictEqual(plain(m), { readOnly: true, reason: 'stolen' });
  m = tabModeAfter(m, 'stolen');   // the steal itself arrives later
  assert.deepStrictEqual(plain(m), { readOnly: true, reason: 'stolen' });
  m = tabModeAfter(m, 'freed');    // the new writer closed
  assert.deepStrictEqual(plain(m), { readOnly: true, reason: 'closed' });
});

function fenced(store, writerId, hooks) {
  const tab = { readOnly: false, writerId: writerId };
  const calls = { lost: 0 };
  const fns = loadFunctions(['pdSetItem', 'pdRemoveItem', 'pdWriterFenceOk', 'pdClaimWriter'], { vars: ['PD_WRITER_KEY'], globals: Object.assign({
    localStorage: store, _pdTab: tab,
  }, hooks === false ? {} : { onWriterLost: () => { calls.lost++; tab.readOnly = true; } }) });
  return Object.assign(fns, { tab, calls });
}

test('fencing: a writer whose token was taken by another tab writes nothing and turns read-only', () => {
  const s = fakeStore({ pt_writer: 'B', pt_cases: 'fra B', pt_sak_1: 'x' });
  const g = fenced(s, 'A');
  assert.strictEqual(g.pdSetItem('pt_cases', 'gammelt fra A'), false);
  assert.strictEqual(g.pdRemoveItem('pt_sak_1'), false);
  assert.deepStrictEqual(Object.fromEntries(s.map), { pt_writer: 'B', pt_cases: 'fra B', pt_sak_1: 'x' });
  assert.strictEqual(g.calls.lost, 1, 'told once, then read-only');
});

test('fencing: without the hook (early start) the tab still turns read-only at once', () => {
  const s = fakeStore({ pt_writer: 'B' });
  const g = fenced(s, 'A', false);
  assert.strictEqual(g.pdSetItem('pt_cases', 'x'), false);
  assert.strictEqual(g.tab.readOnly, true);
});

test('fencing: own token or no token → writes; a tab that never claimed (no Locks API) is not fenced', () => {
  const s = fakeStore({ pt_writer: 'A' });
  assert.strictEqual(fenced(s, 'A').pdSetItem('pt_cases', '1'), true);
  const s2 = fakeStore();
  assert.strictEqual(fenced(s2, 'A').pdSetItem('pt_cases', '1'), true, 'token removed (e.g. by another app): keep writing');
  const s3 = fakeStore({ pt_writer: 'B' });
  assert.strictEqual(fenced(s3, null).pdSetItem('pt_cases', '1'), true, 'no Locks API: unchanged');
  assert.strictEqual(s3.getItem('pt_cases'), '1');
});

test('pdClaimWriter: stores the token and fences this tab with it', () => {
  const s = fakeStore({ pt_writer: 'old' });
  const g = fenced(s, null);
  g.pdClaimWriter('A');
  assert.strictEqual(s.getItem('pt_writer'), 'A');
  assert.strictEqual(g.tab.writerId, 'A');
  s.setItem('pt_writer', 'B');
  assert.strictEqual(g.pdSetItem('pt_cases', 'x'), false);
});

const { pdStartMode, pdFreedWait } = loadFunctions(['pdStartMode', 'pdFreedWait'], { vars: ['PD_RELOAD_FRESH_MS', 'PD_FREED_GRACE_MS', 'PD_RELOAD_GRACE_MS'] });

test('pdStartMode: «Ta over» or a fresh writer-reload mark → steal; otherwise ask if free', () => {
  const now = 1000000;
  assert.strictEqual(pdStartMode('1', null, now), 'steal');
  assert.strictEqual(pdStartMode(null, String(now - 500), now), 'steal', 'the writer reloaded (F5, «Installer»)');
  assert.strictEqual(pdStartMode(null, String(now - 60000), now), 'ifAvailable', 'old mark (a tab restored much later)');
  assert.strictEqual(pdStartMode(null, 'rubbish', now), 'ifAvailable');
  assert.strictEqual(pdStartMode(null, String(now + 5000), now), 'ifAvailable', 'clock moved back');
  assert.strictEqual(pdStartMode(null, null, now), 'ifAvailable');
});

test('pdFreedWait: a freed lock is announced after a short grace, longer when the writer said it reloads', () => {
  const g = 5000;
  assert.strictEqual(pdFreedWait(0, g, g), 1000);
  assert.strictEqual(pdFreedWait(0, g, g + 1000), 0, 'closed for real: announce');
  assert.strictEqual(pdFreedWait(g - 50, g, g + 1000), 4950 - 1000, 'writer reloading: wait for it to take the lock back');
  assert.strictEqual(pdFreedWait(g + 300, g, g + 1000), 4300, 'the reload message may come just after the lock');
  assert.strictEqual(pdFreedWait(g - 60000, g, g + 1000), 0, 'an old reload message does not count');
  assert.strictEqual(pdFreedWait(g - 50, g, g + 20000), 0, 'never waits forever');
});

test('lsSetSafe: old Firefox quota code 1014 counts as full storage', () => {
  const s = fakeStore();
  s.setItem = () => { const e = new Error('full'); e.name = 'NS_ERROR_DOM_QUOTA_REACHED_OLD'; e.code = 1014; throw e; };
  const g = safe(false, s);
  assert.strictEqual(g.lsSetSafe('pt_cases', 'x'), false);
  assert.strictEqual(g.calls.full, 1);
});

test('_fhSave: a read-only tab does not overwrite the stored case-folder handle', () => {
  let opened = 0, err = null;
  const { _fhSave } = loadFunctions(['_fhSave'], { globals: { isReadOnlyTab: () => true, _fhOpenDb: () => { opened++; } } });
  _fhSave({}, (e) => { err = e; });
  assert.strictEqual(opened, 0);
  assert.ok(err && /Kun lesing/.test(err.message));
});

// Review round 2, finding 1: the fence also guards file/IndexedDB writes,
// which ask isReadOnlyTab() rather than pdSetItem.
test('isReadOnlyTab: a writer whose token was taken is read-only before it writes any file', () => {
  const s = fakeStore({ pt_writer: 'B' });
  const tab = { readOnly: false, writerId: 'A' };
  let lost = 0;
  const g = loadFunctions(['isReadOnlyTab', 'pdWriterFenceOk'], { vars: ['PD_WRITER_KEY'], globals: {
    localStorage: s, _pdTab: tab, onWriterLost: () => { lost++; tab.readOnly = true; } } });
  assert.strictEqual(g.isReadOnlyTab(), true);
  assert.strictEqual(lost, 1);
  assert.strictEqual(g.isReadOnlyTab(), true);
  assert.strictEqual(lost, 1, 'told once; later calls read only the flag');
});

test('isReadOnlyTab: own token, no token or no Locks API → still the writer', () => {
  const mk = (init, writerId) => loadFunctions(['isReadOnlyTab', 'pdWriterFenceOk'], { vars: ['PD_WRITER_KEY'], globals: {
    localStorage: fakeStore(init), _pdTab: { readOnly: false, writerId: writerId }, onWriterLost: () => { throw new Error('not lost'); } } });
  assert.strictEqual(mk({ pt_writer: 'A' }, 'A').isReadOnlyTab(), false);
  assert.strictEqual(mk({}, 'A').isReadOnlyTab(), false);
  assert.strictEqual(mk({ pt_writer: 'B' }, null).isReadOnlyTab(), false);
});

// Review round 2, finding 2: full storage must not lock out the only tab.
test('pdClaimWriter: when the token cannot be stored (storage full), the tab is not fenced out', () => {
  const s = fakeStore({ pt_writer: 'old' });
  s.setItem = () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
  const g = fenced(s, null);
  g.pdClaimWriter('A');
  assert.strictEqual(g.tab.writerId, null, 'no token stored → no fence (as without Web Locks)');
  assert.strictEqual(g.pdWriterFenceOk(), true);
  assert.strictEqual(g.tab.readOnly, false);
  assert.strictEqual(g.calls.lost, 0);
});

// Review round 3: a fixed-length tab id means replacing pt_writer never needs
// more space, so a claim can't fail on full storage just because the id grew.
test('pdNewTabId: always 12 characters, base 36', () => {
  const { pdNewTabId } = loadFunctions(['pdNewTabId']);
  for (const r of [0, 0.5, 0.123, 0.999999999999, 1e-9, undefined]) {
    const id = pdNewTabId(r);
    assert.strictEqual(id.length, 12, String(r));
    assert.match(id, /^[0-9a-z]{12}$/);
  }
  assert.notStrictEqual(pdNewTabId(0.1), pdNewTabId(0.2));
});
