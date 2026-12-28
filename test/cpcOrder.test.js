'use strict';
// CPC-klasser på saken: velg hvilke som kopieres, sorter etter hierarki,
// flytt for hånd. Rene funksjoner i src/js/13-cpc-prior-art-render.js.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions([
  'cpcParse', '_cpcSubgCompare', 'cpcCompare', 'cpcDisplayCode', 'cpcClassRole', 'cpcCleanNote', 'cpcSortClasses', 'cpcIsAncestor', 'cpcIndentLevels',
  'cpcCopyList', 'cpcMoveClass', 'cpcInsertToIndex', 'cpcCopyText', 'cpcRowHtml', 'esc'
]);

const codes = (arr) => JSON.parse(JSON.stringify(arr.map((c) => c.code)));
const cls = (list, inUse) => list.map((code) => ({ code, inUse: !!(inUse && inUse.indexOf(code) > -1) }));

// ── Sortering (AC 4) ───────────────────────────────
test('cpcSortClasses: CPC-rekkefølge — seksjon, klasse, underklasse, hovedgruppe numerisk', () => {
  const out = F.cpcSortClasses(cls(['H04L9/00', 'A61B5/00', 'G06F21/60', 'H04L29/06', 'H04L9/08', 'A01B1/00', 'H04W12/00']));
  assert.deepStrictEqual(codes(out), ['A01B1/00', 'A61B5/00', 'G06F21/60', 'H04L9/00', 'H04L9/08', 'H04L29/06', 'H04W12/00']);
});

test('cpcSortClasses: undergruppe sorteres som desimalbrøk (1/02 < 1/021 < 1/03 < 1/1)', () => {
  const out = F.cpcSortClasses(cls(['B63B1/1', 'B63B1/03', 'B63B1/021', 'B63B1/02', 'B63B1/00']));
  assert.deepStrictEqual(codes(out), ['B63B1/00', 'B63B1/02', 'B63B1/021', 'B63B1/03', 'B63B1/1']);
});

test('cpcSortClasses: underklasse alene kommer før gruppene sine', () => {
  const out = F.cpcSortClasses(cls(['H04L9/00', 'H04L', 'H04L1/00']));
  assert.deepStrictEqual(codes(out), ['H04L', 'H04L1/00', 'H04L9/00']);
});

test('cpcSortClasses: tåler mellomrom og små bokstaver; ugyldige koder sist', () => {
  const out = F.cpcSortClasses(cls(['tull', 'h04l 9/08', 'A01B1/00']));
  assert.deepStrictEqual(codes(out), ['A01B1/00', 'h04l 9/08', 'tull']);
});

test('cpcSortClasses: like nøkler beholder rekkefølgen; inUse følger med; originalen endres ikke', () => {
  // Alle valgte (samme I-gruppe, 4.118.0), så bare CPC-rekkefølgen skiller dem
  const inp = [{ code: 'H04L9/00', inUse: true, note: 'a' }, { code: 'H04L 9/00', inUse: true, note: 'b' }, { code: 'A01B1/00', inUse: true }];
  const out = F.cpcSortClasses(inp);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(out.map((c) => [c.code, c.inUse, c.note || '']))),
    [['A01B1/00', true, ''], ['H04L9/00', true, 'a'], ['H04L 9/00', true, 'b']]);
  assert.strictEqual(inp[0].code, 'H04L9/00');
});

test('cpcSortClasses: tom liste', () => {
  assert.strictEqual(F.cpcSortClasses([]).length, 0);
  assert.strictEqual(F.cpcSortClasses(null).length, 0);
});

// ── Forelder/barn (AC 6) ───────────────────────────
test('cpcIsAncestor uten database: underklasse og /00 er forelder', () => {
  assert.strictEqual(F.cpcIsAncestor('H04L', 'H04L9/08'), true);
  assert.strictEqual(F.cpcIsAncestor('H04L9/00', 'H04L9/08'), true);
  assert.strictEqual(F.cpcIsAncestor('H04L9/00', 'H04L29/06'), false);
  assert.strictEqual(F.cpcIsAncestor('H04L9/08', 'H04L9/0819'), false); // prikknivå krever databasen
  assert.strictEqual(F.cpcIsAncestor('H04L9/08', 'H04L9/08'), false);
  assert.strictEqual(F.cpcIsAncestor('H04W', 'H04L9/08'), false);
});

test('cpcIsAncestor med database: følger prikknivåene', () => {
  const hier = (code) => code === 'H04L9/0819'
    ? [{ code: 'H04L9/00' }, { code: 'H04L9/08' }, { code: 'H04L9/0819' }] : [];
  assert.strictEqual(F.cpcIsAncestor('H04L9/08', 'H04L9/0819', hier), true);
  assert.strictEqual(F.cpcIsAncestor('H04L9/32', 'H04L9/0819', hier), false);
});

test('cpcIndentLevels: innrykk bare i forelderens blokk', () => {
  const list = ['H04L9/00', 'H04L9/08', 'H04L9/32', 'G06F21/60', 'H04L9/14'];
  assert.deepStrictEqual(F.cpcIndentLevels(list), [0, 1, 1, 0, 0]);
});

test('cpcIndentLevels: flere nivåer; barn over forelderen får ikke innrykk', () => {
  const hier = (code) => code === 'H04L9/0819'
    ? [{ code: 'H04L9/00' }, { code: 'H04L9/08' }, { code: 'H04L9/0819' }] : [];
  assert.deepStrictEqual(F.cpcIndentLevels(['H04L', 'H04L9/00', 'H04L9/08', 'H04L9/0819'], hier), [0, 1, 2, 3]);
  assert.deepStrictEqual(F.cpcIndentLevels(['H04L9/08', 'H04L9/00']), [0, 0]);
  assert.deepStrictEqual(F.cpcIndentLevels([]), []);
});

// ── Kopiering (AC 1–3) ─────────────────────────────
test('cpcCopyList: «alle» tar alle klasser, «valgte» bare de «I bruk»', () => {
  const arr = cls(['H04L9/00', 'G06F21/60', 'H04L9/08'], ['G06F21/60', 'H04L9/08']);
  assert.deepStrictEqual(codes(F.cpcCopyList(arr, 'all')), ['G06F21/60', 'H04L9/00', 'H04L9/08']);
  assert.deepStrictEqual(codes(F.cpcCopyList(arr, 'selected')), ['G06F21/60', 'H04L9/08']);
});

test('cpcCopyList: kopieres alltid i CPC-rekkefølge, uansett listerekkefølge og I/A', () => {
  const arr = [{ code: 'H04L9/32', inUse: true, role: 'A' }, { code: 'G06F21/60', inUse: true, role: 'I' }, { code: 'H04L 9/08' }, { code: 'A01B1/00', inUse: true }];
  assert.deepStrictEqual(codes(F.cpcCopyList(arr, 'all')), ['A01B1/00', 'G06F21/60', 'H04L 9/08', 'H04L9/32']);
  assert.deepStrictEqual(codes(F.cpcCopyList(arr, 'selected')), ['A01B1/00', 'G06F21/60', 'H04L9/32']);
  assert.strictEqual(F.cpcCopyText(F.cpcCopyList(arr, 'all'), 'rough'), 'A01B, G06F, H04L');
  assert.strictEqual(arr[0].code, 'H04L9/32'); // listen er ikke endret
});

test('cpcCopyList: «valgte» uten noen valgte gir tom liste (ingen reserve til alle)', () => {
  const none = cls(['H04L9/00', 'G06F21/60']);
  assert.strictEqual(F.cpcCopyList(none, 'selected').length, 0);
  assert.strictEqual(F.cpcCopyList(none, 'all').length, 2);
  assert.strictEqual(F.cpcCopyList([], 'all').length, 0);
  assert.strictEqual(F.cpcCopyList(null, 'selected').length, 0);
});

test('cpcCopyList: tomme oppføringer hoppes over', () => {
  const arr = [null, { code: 'H04L9/00' }, undefined];
  assert.strictEqual(F.cpcCopyList(arr, 'all').length, 1);
  assert.strictEqual(F.cpcCopyList(arr, 'selected').length, 0);
});

test('cpcCopyList: enkeltvis — én rad etter indeks, ellers tom', () => {
  const arr = cls(['H04L9/00', 'G06F21/60']);
  assert.deepStrictEqual(codes(F.cpcCopyList(arr, 'one', 1)), ['G06F21/60']);
  assert.strictEqual(F.cpcCopyList(arr, 'one', 5).length, 0);
  assert.strictEqual(F.cpcCopyList(arr, 'one', -1).length, 0);
});

test('cpcRowHtml: radknappene viser begge verdiene som tekst, uten mellomrom', () => {
  const html = F.cpcRowHtml({ code: 'B63B 35/00' }, 0, '', '');
  assert.match(html, /data-kind="rough"[^>]*>B63B<\/button>/);
  assert.match(html, /data-kind="low"[^>]*>B63B35\/low<\/button>/);
});

test('cpcCopyText: grovklasse og hovedgruppe uten mellomrom i alle tre valg', () => {
  const arr = [{ code: 'B63B 35/00', inUse: true }, { code: 'b63b 35/44' }, { code: 'H04L 9/08' }];
  assert.strictEqual(F.cpcCopyText(F.cpcCopyList(arr, 'all'), 'rough'), 'B63B, H04L');
  assert.strictEqual(F.cpcCopyText(F.cpcCopyList(arr, 'selected'), 'low'), 'B63B35/low');
  assert.strictEqual(F.cpcCopyText(F.cpcCopyList(arr, 'one', 2), 'low'), 'H04L9/low');
  assert.ok(!/\s(?!$)/.test(F.cpcCopyText(F.cpcCopyList(arr, 'one', 0), 'rough')));
});

test('cpcCopyText: hele koden uten mellomrom', () => {
  const one = (code) => F.cpcCopyText(F.cpcCopyList([{ code }], 'one', 0), 'full');
  assert.strictEqual(one('H04L 9/0819'), 'H04L9/0819');
  assert.strictEqual(one('h04l9/0819'), 'H04L9/0819');
  assert.strictEqual(one(' B63B\u00a035 / 00 '), 'B63B35/00');
  assert.strictEqual(one('H04L'), 'H04L');       // uten hovedgruppe: det som står
  assert.strictEqual(one(''), '');
});

test('cpcRowHtml: klassekoden er en knapp som kopierer hele koden, escapet', () => {
  const html = F.cpcRowHtml({ code: 'H04L9/0819', inUse: true }, 2, '', '');
  const tag = /<button type="button" class="sak-class-tag[^>]*>[^<]*<\/button>/.exec(html);
  assert.ok(tag);
  assert.match(tag[0], /data-idx="2" data-kind="full"/);
  assert.match(tag[0], /title="Klikk for å kopiere H04L9\/0819"/);
  assert.match(tag[0], />H04L 9\/0819<\/button>/);   // vises fortsatt med mellomrom
  assert.doesNotMatch(F.cpcRowHtml({ code: '"><img src=x>' }, 0, '', ''), /<img/i);
});

test('cpcCopyText: grovklasser og /low, deduplisert i listerekkefølge', () => {
  const arr = cls(['H04L9/32', 'G06F21/60', 'H04L 9/08', 'H04L29/06']);
  assert.strictEqual(F.cpcCopyText(arr, 'rough'), 'H04L, G06F');
  assert.strictEqual(F.cpcCopyText(arr, 'low'), 'H04L9/low, G06F21/low, H04L29/low');
  assert.strictEqual(F.cpcCopyText([], 'low'), '');
});

// ── Flytting (AC 7–8) ──────────────────────────────
test('cpcMoveClass: flytter én; utenfor eller samme plass gir null', () => {
  const arr = cls(['A', 'B', 'C', 'D']);
  assert.deepStrictEqual(codes(F.cpcMoveClass(arr, 0, 2)), ['B', 'C', 'A', 'D']);
  assert.deepStrictEqual(codes(F.cpcMoveClass(arr, 3, 0)), ['D', 'A', 'B', 'C']);
  assert.strictEqual(F.cpcMoveClass(arr, 1, 1), null);
  assert.strictEqual(F.cpcMoveClass(arr, 0, -1), null);
  assert.strictEqual(F.cpcMoveClass(arr, 3, 4), null);
  assert.strictEqual(F.cpcMoveClass(arr, 5, 0), null);
  assert.deepStrictEqual(codes(arr), ['A', 'B', 'C', 'D']);
});

test('cpcInsertToIndex: innsettingsplass (0..n) blir endelig indeks', () => {
  assert.strictEqual(F.cpcInsertToIndex(0, 3), 2); // A slippes før D
  assert.strictEqual(F.cpcInsertToIndex(0, 4), 3); // helt nederst
  assert.strictEqual(F.cpcInsertToIndex(3, 0), 0);
  assert.strictEqual(F.cpcInsertToIndex(1, 1), 1); // samme plass
  assert.strictEqual(F.cpcInsertToIndex(1, 2), 1); // rett under seg selv = samme plass
});

// ── Raden (AC 6, 7, 12) ────────────────────────────
test('cpcRowHtml: grep med Alt-hint bare når raden kan flyttes', () => {
  const med = F.cpcRowHtml({ code: 'H04L9/00', inUse: false }, 2, '', '', { movable: true, depth: 0 });
  assert.match(med, /sak-class-grip/);
  assert.match(med, /data-idx="2"/);
  assert.match(med, /Alt \+ ↑\/↓/);
  const uten = F.cpcRowHtml({ code: 'H04L9/00', inUse: false }, 0, '', '');
  assert.doesNotMatch(uten, /sak-class-grip/);
});

test('cpcRowHtml: innrykk som klasse, kappet', () => {
  assert.match(F.cpcRowHtml({ code: 'H04L9/08' }, 1, '', '', { movable: true, depth: 1 }), /sak-class-depth-1/);
  assert.match(F.cpcRowHtml({ code: 'H04L9/08' }, 1, '', '', { movable: true, depth: 9 }), /sak-class-depth-4/);
  assert.doesNotMatch(F.cpcRowHtml({ code: 'H04L9/08' }, 1, '', '', { depth: 0 }), /sak-class-depth/);
});

// ── Angre etter sortering (AC 5) ───────────────────
// En senere endring i klassene på samme sak skal ikke overskrives av «Angre».
const { undoInvalidatedBy } = loadFunctions(['undoInvalidatedBy']);
test("undoInvalidatedBy: klasse-endringer på samme sak forkaster en 'classes'-angring", () => {
  const s = { mode: 'classes', caseId: 'X', logIds: [], before: { classes: [] } };
  for (const t of ['CPC_ADD', 'CPC_REMOVE', 'CPC_INUSE_TOGGLE', 'CPC_MOVE', 'CPC_SORT']) {
    assert.strictEqual(undoInvalidatedBy(s, t, { id: 'X' }), true, t);
    assert.strictEqual(undoInvalidatedBy(s, t, { id: 'Y' }), false, t + ' annen sak');
  }
  assert.strictEqual(undoInvalidatedBy(s, 'CLAIM_TOGGLE', { id: 'X' }), false);
});

// ── Handlingene (AC 5, 7) ──────────────────────────
function actHarness(classes) {
  const store = { X: { classes } };
  const calls = { undo: [], toast: [], render: 0, saved: 0 };
  const g = {
    loadSakData: (id) => store[id] ? JSON.parse(JSON.stringify(store[id])) : null,
    saveSakData: (id, d) => { store[id] = d; calls.saved++; },
    renderSakClasses: () => { calls.render++; },
    showUndoToast: (m) => calls.undo.push(m),
    showToast: (m) => calls.toast.push(m),
    cases: [{ id: 'X', caseNumber: '2026 0001' }],
    activeCase: null, medlLog: [], AppState: {}
  };
  const f = loadFunctions(['act_CPC_SORT', 'act_CPC_MOVE', 'cpcClassRole', 'cpcSortClasses', 'cpcCompare', 'cpcParse', '_cpcSubgCompare', 'cpcMoveClass'], { globals: g });
  return { f, store, calls, g };
}

test('act_CPC_SORT: sorterer, lagrer og gir ett angresteg med listen som var', () => {
  const h = actHarness(cls(['H04L9/08', 'A01B1/00'], ['H04L9/08', 'A01B1/00']));
  h.f.act_CPC_SORT({ id: 'X' });
  assert.deepStrictEqual(codes(h.store.X.classes), ['A01B1/00', 'H04L9/08']);
  assert.strictEqual(h.store.X.classes[1].inUse, true);
  assert.strictEqual(h.g.AppState.undoSnapshot.mode, 'classes');
  assert.deepStrictEqual(codes(h.g.AppState.undoSnapshot.before.classes), ['H04L9/08', 'A01B1/00']);
  assert.deepStrictEqual(h.calls.undo, ['Klasser sortert']);
});

test('act_CPC_SORT: allerede sortert — ingenting lagres, ingen angring', () => {
  const h = actHarness(cls(['A01B1/00', 'H04L9/08']));
  h.f.act_CPC_SORT({ id: 'X' });
  assert.strictEqual(h.calls.saved, 0);
  assert.strictEqual(h.g.AppState.undoSnapshot, undefined);
  assert.strictEqual(h.calls.undo.length, 0);
});

test('act_CPC_MOVE: flytter og lagrer; samme plass lagrer ingenting', () => {
  const h = actHarness(cls(['A', 'B', 'C']));
  h.f.act_CPC_MOVE({ id: 'X', from: 2, to: 0 });
  assert.deepStrictEqual(codes(h.store.X.classes), ['C', 'A', 'B']);
  assert.strictEqual(h.calls.saved, 1);
  h.f.act_CPC_MOVE({ id: 'X', from: 1, to: 1 });
  assert.strictEqual(h.calls.saved, 1);
  assert.strictEqual(h.g.AppState.undoSnapshot, undefined);
});

// Ytelse: databasens oppslag er dyrt (indexOf over 253K nøkler).
test('cpcIndentLevels: slår opp hver kode høyst én gang, og aldri på tvers av underklasser', () => {
  const calls = {};
  const hier = (code) => { calls[code] = (calls[code] || 0) + 1; return []; };
  F.cpcIndentLevels(['A01B1/00', 'G06F21/60', 'H04L9/00', 'H04L9/08', 'H04L9/32', 'H04W12/00'], hier);
  assert.ok(Object.values(calls).every((n) => n === 1), JSON.stringify(calls));
  assert.strictEqual(calls['G06F21/60'], undefined);
  assert.strictEqual(calls['H04W12/00'], undefined);
});

// ── Visning med mellomrom etter underklassen; kopiering uten ──
test('cpcDisplayCode: mellomrom etter underklassen', () => {
  assert.strictEqual(F.cpcDisplayCode('B63B35/00'), 'B63B 35/00');
  assert.strictEqual(F.cpcDisplayCode('b63b 35/00'), 'B63B 35/00');
  assert.strictEqual(F.cpcDisplayCode('H04L9/0819'), 'H04L 9/0819');
  assert.strictEqual(F.cpcDisplayCode('H04L'), 'H04L');
  assert.strictEqual(F.cpcDisplayCode('Y02E10/50'), 'Y02E 10/50');
  assert.strictEqual(F.cpcDisplayCode('tull 1'), 'tull 1'); // ukjent form vises som lagret
  assert.strictEqual(F.cpcDisplayCode(''), '');
});

test('cpcRowHtml: koden vises med mellomrom', () => {
  const html = F.cpcRowHtml({ code: 'B63B35/00', inUse: false }, 0, '', '', { movable: true });
  assert.match(html, />B63B 35\/00</);
  assert.match(html, /aria-label="Flytt klasse B63B 35\/00"/);
});

test('cpcCopyText: kopieres uten mellomrom', () => {
  assert.strictEqual(F.cpcCopyText([{ code: 'B63B 35/00' }], 'low'), 'B63B35/low');
});
