'use strict';
// CPC-klasser: I/A-merke og notat per klasse (schema 12). Se CHANGELOG 4.118.0.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const F = loadFunctions([
  'cpcClassRole', 'cpcCleanNote', 'cpcParse', '_cpcSubgCompare', 'cpcCompare', 'cpcSortClasses',
  'cpcDisplayCode', 'cpcRowHtml', 'cpcCopyText', 'cpcCompare', 'cpcParse', '_cpcSubgCompare', 'esc', '_stripClassDesc', 'cpcKeepClassFields', 'undoInvalidatedBy', '_detailsMatch',
  'normalizePubNumber'
]);
const plain = (x) => JSON.parse(JSON.stringify(x));
const codes = (arr) => plain(arr.map((c) => c.code));

// ── Effektivt merke (AC 1, 2, 3, 8) ────────────────
test('cpcClassRole: bare valgte har merke; uten lagret merke er det I', () => {
  assert.strictEqual(F.cpcClassRole({ code: 'X', inUse: false }), null);
  assert.strictEqual(F.cpcClassRole({ code: 'X', inUse: false, role: 'A' }), null); // sovende
  assert.strictEqual(F.cpcClassRole({ code: 'X', inUse: true }), 'I');               // gamle data
  assert.strictEqual(F.cpcClassRole({ code: 'X', inUse: true, role: 'A' }), 'A');
  assert.strictEqual(F.cpcClassRole({ code: 'X', inUse: true, role: 'tull' }), 'I');
  assert.strictEqual(F.cpcClassRole(null), null);
});

// ── Sortering: I, så A, så uvalgte (AC 5) ──────────
test('cpcSortClasses: valgte I først, så valgte A, så uvalgte — hver gruppe i CPC-rekkefølge', () => {
  const out = F.cpcSortClasses([
    { code: 'H04L9/32', inUse: false },
    { code: 'G06F21/60', inUse: true, role: 'A' },
    { code: 'H04L9/08', inUse: true },             // gammel valgt = I
    { code: 'A01B1/00', inUse: false, role: 'I' }, // sovende I teller ikke
    { code: 'B63B1/00', inUse: true, role: 'I' },
    { code: 'A61B5/00', inUse: true, role: 'A' },
  ]);
  assert.deepStrictEqual(codes(out), ['B63B1/00', 'H04L9/08', 'A61B5/00', 'G06F21/60', 'A01B1/00', 'H04L9/32']);
});

test('cpcSortClasses: uten noen valgte er det ren CPC-rekkefølge som før', () => {
  const out = F.cpcSortClasses([{ code: 'H04L9/00' }, { code: 'A01B1/00' }]);
  assert.deepStrictEqual(codes(out), ['A01B1/00', 'H04L9/00']);
});

// ── Notat (AC 16) ──────────────────────────────────
test('cpcCleanNote: trimmer, linjeskift blir mellomrom, maks 500 tegn', () => {
  assert.strictEqual(F.cpcCleanNote('  signatur\ni krav 1 \r\n '), 'signatur i krav 1');
  assert.strictEqual(F.cpcCleanNote(''), '');
  assert.strictEqual(F.cpcCleanNote(null), '');
  assert.strictEqual(F.cpcCleanNote('   '), '');
  assert.strictEqual(F.cpcCleanNote('x'.repeat(600)).length, 500);
});

// ── Raden (AC 1, 14, 15, 18) ───────────────────────
test('cpcRowHtml: I/A-knapp bare på valgte klasser', () => {
  const on = F.cpcRowHtml({ code: 'H04L9/32', inUse: true, role: 'A' }, 3, '', '', { movable: true });
  assert.match(on, /class="sak-class-role[^"]*"[^>]*data-idx="3"/);
  assert.match(on, /data-feature="cpc-role"/);
  assert.match(on, />A</);
  const old = F.cpcRowHtml({ code: 'H04L9/32', inUse: true }, 0, '', '');
  assert.match(old, /sak-class-role[^>]*>I</);
  const off = F.cpcRowHtml({ code: 'H04L9/32', inUse: false, role: 'A' }, 0, '', '');
  assert.doesNotMatch(off, /sak-class-role"/);
  assert.doesNotMatch(off, /sak-class-role /);
});

// 4.119.0: notatet er et felt i en egen kolonne til høyre for beskrivelsen
test('cpcRowHtml: notatfelt på alle rader, mellom beskrivelsen og krysset', () => {
  const none = F.cpcRowHtml({ code: 'H04L9/32', inUse: false }, 4, 'Desc', '');
  assert.match(none, /<input type="text" class="sak-class-note-input"[^>]*data-idx="4"/);
  assert.match(none, /maxlength="500"/);
  assert.match(none, /placeholder="Notat"/);
  assert.match(none, /value=""/);
  assert.doesNotMatch(none, /btn-sak-class-note|sak-class-note-text/);
  const iDesc = none.indexOf('sak-class-desc'), iNote = none.indexOf('sak-class-note-input'), iDel = none.indexOf('btn-sak-class-del');
  assert.ok(iDesc < iNote && iNote < iDel, 'beskrivelse → notat → kryss');
});

test('cpcRowHtml: notatet står i feltet, escapet i value og title', () => {
  const evil = '<img src=x onerror=alert(1)> "q"';
  const html = F.cpcRowHtml({ code: 'H04L9/32', inUse: true, note: evil }, 0, '', '');
  assert.doesNotMatch(html, /<img/);
  const enc = '&lt;img src=x onerror=alert\\(1\\)&gt; &quot;q&quot;';
  assert.match(html, new RegExp('value="' + enc + '"'));
  assert.match(html, new RegExp('title="' + enc + '"'));
  assert.match(F.cpcRowHtml({ code: 'X', note: 5 }, 0, '', ''), /value=""/); // ikke tekst fra import
});

test('cpcRowHtml: kun-lesing gir et låst notatfelt', () => {
  assert.match(F.cpcRowHtml({ code: 'X', note: 'n' }, 0, '', '', { readOnly: true }), /sak-class-note-input[^>]* readonly/);
  assert.doesNotMatch(F.cpcRowHtml({ code: 'X', note: 'n' }, 0, '', ''), /readonly/);
});

// ── Eksport beholder merke og notat (AC 9, 19) ─────
test('_stripClassDesc: beholder role og note, fjerner desc', () => {
  const out = F._stripClassDesc({ classes: [
    { code: 'H04L9/32', inUse: true, role: 'A', note: 'n', desc: 'gammel' },
    { code: 'G06F21/60', inUse: false },
  ] });
  assert.deepStrictEqual(plain(out.classes), [
    { code: 'H04L9/32', inUse: true, role: 'A', note: 'n' },
    { code: 'G06F21/60', inUse: false },
  ]);
});

// ── Angre (AC 11, 22) ──────────────────────────────
test("undoInvalidatedBy: I/A og notat på samme sak forkaster en 'classes'-angring", () => {
  const s = { mode: 'classes', caseId: 'X', logIds: [], before: { classes: [] } };
  for (const t of ['CPC_ROLE_SET', 'CPC_NOTE_SET']) {
    assert.strictEqual(F.undoInvalidatedBy(s, t, { id: 'X' }), true, t);
    assert.strictEqual(F.undoInvalidatedBy(s, t, { id: 'Y' }), false, t);
  }
});

// ── Søk (AC 20) ────────────────────────────────────
test('_detailsMatch: finner tekst i klassenotater', () => {
  const d = { docs: [], classes: [{ code: 'H04L9/32', note: 'Signaturen i krav 1' }], sakNotes: '' };
  assert.strictEqual(F._detailsMatch('signaturen', d), true);
  assert.strictEqual(F._detailsMatch('ankerline', d), false);
  assert.strictEqual(F._detailsMatch('x', { docs: [], classes: [{ code: 'H04L9/32' }] }), false);
});

// ── Handlingene (AC 2, 3, 4, 12, 16, 17) ───────────
function actHarness(classes) {
  const store = { X: { classes } };
  const calls = { saved: 0 };
  const g = {
    loadSakData: (id) => store[id] ? JSON.parse(JSON.stringify(store[id])) : null,
    saveSakData: (id, d) => { store[id] = d; calls.saved++; },
    defaultSakData: () => ({ classes: [] }),
    renderSakClasses: () => {},
  };
  const f = loadFunctions(['act_CPC_ROLE_SET', 'act_CPC_NOTE_SET', 'act_CPC_INUSE_TOGGLE', 'cpcCleanNote'], { globals: g });
  return { f, store, calls };
}

test('act_CPC_INUSE_TOGGLE: første avkryssing gir I; av og på igjen beholder A', () => {
  const h = actHarness([{ code: 'H04L9/32', inUse: false }]);
  h.f.act_CPC_INUSE_TOGGLE({ id: 'X', idx: 0, checked: true });
  assert.strictEqual(h.store.X.classes[0].role, 'I');
  h.f.act_CPC_ROLE_SET({ id: 'X', idx: 0, role: 'A' });
  h.f.act_CPC_INUSE_TOGGLE({ id: 'X', idx: 0, checked: false });
  assert.strictEqual(h.store.X.classes[0].role, 'A');
  h.f.act_CPC_INUSE_TOGGLE({ id: 'X', idx: 0, checked: true });
  assert.strictEqual(h.store.X.classes[0].role, 'A');
});

test('act_CPC_ROLE_SET: avvist på uvalgt klasse og for ugyldig verdi', () => {
  const h = actHarness([{ code: 'H04L9/32', inUse: false }, { code: 'G06F21/60', inUse: true, role: 'I' }]);
  h.f.act_CPC_ROLE_SET({ id: 'X', idx: 0, role: 'A' });
  assert.strictEqual(h.store.X.classes[0].role, undefined);
  h.f.act_CPC_ROLE_SET({ id: 'X', idx: 1, role: 'Q' });
  assert.strictEqual(h.store.X.classes[1].role, 'I');
  h.f.act_CPC_ROLE_SET({ id: 'X', idx: 9, role: 'A' });
  assert.strictEqual(h.calls.saved, 0);
  h.f.act_CPC_ROLE_SET({ id: 'X', idx: 1, role: 'A' });
  assert.strictEqual(h.store.X.classes[1].role, 'A');
});

test('act_CPC_NOTE_SET: renset notat lagres; tomt fjerner feltet; uendret lagrer ikke', () => {
  const h = actHarness([{ code: 'H04L9/32', inUse: false }]);
  h.f.act_CPC_NOTE_SET({ id: 'X', idx: 0, note: '  se\nfig. 3 ' });
  assert.strictEqual(h.store.X.classes[0].note, 'se fig. 3');
  const n = h.calls.saved;
  h.f.act_CPC_NOTE_SET({ id: 'X', idx: 0, note: 'se fig. 3' });
  assert.strictEqual(h.calls.saved, n);
  h.f.act_CPC_NOTE_SET({ id: 'X', idx: 0, note: '   ' });
  assert.strictEqual('note' in h.store.X.classes[0], false);
});

// ── Etter review (4.118.0) ─────────────────────────
const G = loadFunctions(['cpcIndentLevels', 'cpcIsAncestor', 'cpcParse', 'cpcKeepClassFields', 'cpcCleanNote',
  'normalizeImportSakDetails', 'readOnlyAllowsAction'], {
  vars: ['READ_ONLY_VIEW_ACTIONS'],
  globals: { normalizeRounds: (r) => r || [], normalizeClaimMapping: () => null, normalizeClaimFormal: () => {}, isPositiveInt: () => true,
    capDocText: (s) => s, capCpcText: (s) => s, normalizeDocFlags: (d) => d, normalizeObjections: (o) => o },
});

test('cpcIndentLevels: innrykk bare innenfor samme gruppe (I, A, uvalgt)', () => {
  const list = ['H04L9/00', 'H04L9/32', 'H04L9/08'];
  assert.deepStrictEqual(plain(G.cpcIndentLevels(list, null, ['I', 'A', null])), [0, 0, 0]);
  assert.deepStrictEqual(plain(G.cpcIndentLevels(list, null, ['I', 'I', 'A'])), [0, 1, 0]);
  assert.deepStrictEqual(plain(G.cpcIndentLevels(list)), [0, 1, 1]); // uten grupper som før
});

test('notatfeltets maxlength er grensen cpcCleanNote bruker', () => {
  const max = Number(/maxlength="(\d+)"/.exec(F.cpcRowHtml({ code: 'X' }, 0, '', ''))[1]);
  assert.strictEqual(G.cpcCleanNote('x'.repeat(max + 50)).length, max);
});

test('cpcKeepClassFields: renser notatet; tomt eller ikke-tekst fjernes; ukjent merke fjernes', () => {
  assert.deepStrictEqual(plain(G.cpcKeepClassFields({ code: 'A', inUse: true, role: 'A', note: ' a\nb ', x: 1 })),
    { code: 'A', inUse: true, role: 'A', note: 'a b' });
  assert.deepStrictEqual(plain(G.cpcKeepClassFields({ code: 'A', inUse: false, role: 'Q', note: 5 })), { code: 'A', inUse: false });
  assert.deepStrictEqual(plain(G.cpcKeepClassFields({ code: 'A', note: '   ' })), { code: 'A' });
});

test('normalizeImportSakDetails: klassene normaliseres ved import; ugyldige rader forkastes', () => {
  const out = G.normalizeImportSakDetails({ classes: [
    { code: 'H04L9/32', inUse: true, role: 'A', note: 'x'.repeat(700) },
    { code: 'G06F21/60', inUse: false, note: 'linje1\nlinje2', desc: 'gammel' },
    null, 'tekst', { inUse: true }, { code: 7 },
  ] });
  const c = plain(out.classes);
  assert.strictEqual(c.length, 2);
  assert.strictEqual(c[0].note.length, 500);
  assert.deepStrictEqual(c[1], { code: 'G06F21/60', inUse: false, note: 'linje1 linje2' });
});

test('kun-lesing-fane: I/A og notat er ikke tillatt', () => {
  for (const a of ['CPC_ROLE_SET', 'CPC_NOTE_SET', 'CPC_SORT', 'CPC_MOVE']) assert.strictEqual(G.readOnlyAllowsAction(a), false, a);
});

test('stripStoredClassDescs: den gamle desc-ryddingen beholder merke og notat', () => {
  const store = { pt_sak_a: JSON.stringify({ classes: [{ code: 'A', inUse: true, role: 'A', note: 'n', desc: 'gammel' }] }) };
  const ls = {
    get length() { return Object.keys(store).length; },
    key: (i) => Object.keys(store)[i],
    getItem: (k) => (k in store ? store[k] : null),
  };
  const S = loadFunctions(['stripStoredClassDescs', 'cpcKeepClassFields', 'cpcCleanNote'], {
    vars: ['SAK_KEY_PREFIX'],
    globals: { localStorage: ls, pdSetItem: (k, v) => { store[k] = v; } },
  });
  S.stripStoredClassDescs();
  assert.deepStrictEqual(JSON.parse(store.pt_sak_a).classes, [{ code: 'A', inUse: true, role: 'A', note: 'n' }]);
});
