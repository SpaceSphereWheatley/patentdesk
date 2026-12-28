const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const plain = (v) => JSON.parse(JSON.stringify(v));
const { savedLabelText, checklistHtml, checklistGroupsShown, checklistGroupNames, checklistOpenKey } = loadFunctions(
  ['savedLabelText', 'checklistHtml', 'checklistGroupsShown', 'checklistGroupNames', 'checklistOpenKey', 'isChecklistOpen',
    'checklistGroupCounts', '_checklistFoldHtml', '_checklistItemsHtml', 'checklistFoldOpen', 'esc']
);

// ── Sjekklisten er én seksjon, i malens rekkefølge ───────────────────────────

const folds = (html) => [...html.matchAll(/data-fold="([^"]*)"/g)].map((m) => m[1]);
const ids = (html) => [...html.matchAll(/data-item-id="([^"]*)"/g)].map((m) => m[1]);
const DATA = { checklist: {} };

test('checklistHtml: gruppene står i malens rekkefølge, også egne grupper', () => {
  const html = checklistHtml(DATA, [
    { phase: 'Forberedelse', items: [{ id: 'a', label: 'A' }] },
    { phase: 'Mitt eget steg', items: [{ id: 'x', label: 'X' }] },
    { phase: 'Gransking', items: [{ id: 'b', label: 'B' }] },
    { phase: 'Rapport', items: [{ id: 'c', label: 'C' }] }
  ], {});
  assert.deepStrictEqual(folds(html), ['forberedelse', 'mitt eget steg', 'gransking', 'rapport']);
  assert.deepStrictEqual(ids(html), ['a', 'x', 'b', 'c']); // ingen punkter går tapt
});

test('checklistHtml: grupper uten punkter vises ikke; tom eller manglende mal gir ingenting', () => {
  assert.deepStrictEqual(folds(checklistHtml(DATA, [{ phase: 'Tom', items: [] }, { phase: 'B', items: [{ id: 'b', label: 'B' }] }], {})), ['b']);
  for (const tpl of [[], null, undefined, [{ phase: 'Tom', items: [] }], [null, { phase: 'X' }]]) {
    assert.strictEqual(checklistHtml(DATA, tpl, {}), '');
  }
});

test('checklistHtml: lukket som standard, og lagret valg per gruppe gjelder', () => {
  const tpl = [{ phase: 'Forberedelse', items: [{ id: 'a', label: 'A' }] }, { phase: 'Rapport', items: [{ id: 'c', label: 'C' }] }];
  const html = checklistHtml(DATA, tpl, { [checklistOpenKey('Rapport')]: true });
  assert.deepStrictEqual([...html.matchAll(/aria-expanded="(\w+)"/g)].map((m) => m[1]), ['false', 'true']);
});

test('checklistHtml: egne grupper arver valget fra den gamle fellesraden til de får sitt eget', () => {
  const tpl = [{ phase: 'Rapport', items: [{ id: 'a', label: 'A' }] }, { phase: 'Eget', items: [{ id: 'b', label: 'B' }] }];
  const open = (st) => [...checklistHtml(DATA, tpl, st).matchAll(/aria-expanded="(\w+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(open({ sjekkliste: true }), ['false', 'true']); // standardgruppene hadde egne valg
  assert.deepStrictEqual(open({ sjekkliste: true, eget: false }), ['false', 'false']);
});

test('checklistHtml: hver gruppe har sin egen id, også når navnene ligner', () => {
  const html = checklistHtml(DATA, [{ phase: 'Søk', items: [{ id: 'a', label: 'A' }] }, { phase: 'Såk', items: [{ id: 'b', label: 'B' }] }], {});
  const bodies = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.strictEqual(bodies.length, 2);
  assert.strictEqual(new Set(bodies).size, 2);
  assert.deepStrictEqual([...html.matchAll(/aria-controls="([^"]+)"/g)].map((m) => m[1]), bodies);
});

test('checklistHtml: gruppenavn og punkter fra malen escapes', () => {
  const html = checklistHtml(DATA, [{ phase: '<img src=x>', items: [{ id: 'a', label: '<b>A</b>' }] }], {});
  assert.doesNotMatch(html, /<img|<b>A/);
});

test('checklistGroupNames: undertittelen følger malens grupper', () => {
  const g = (...n) => n.map((phase) => ({ phase, items: [{ id: phase }] }));
  assert.strictEqual(checklistGroupNames(g('Forberedelse', 'Gransking', 'Rapport')), 'Forberedelse, Gransking og Rapport');
  assert.strictEqual(checklistGroupNames(g('A', 'B')), 'A og B');
  assert.strictEqual(checklistGroupNames(g('A')), 'A');
  assert.strictEqual(checklistGroupNames([]), '');
  assert.strictEqual(plain(checklistGroupsShown(null)).length, 0);
});

// ── savedLabelText ───────────────────────────────────────────────────────────

test('savedLabelText: nullpadder time og minutt', () => {
  assert.strictEqual(savedLabelText(new Date(2026, 0, 5, 9, 7)), 'Lagret 09:07');
  assert.strictEqual(savedLabelText(new Date(2026, 0, 5, 14, 30)), 'Lagret 14:30');
  assert.strictEqual(savedLabelText(new Date(2026, 0, 5, 0, 0)), 'Lagret 00:00');
  assert.strictEqual(savedLabelText(new Date(2026, 0, 5, 23, 59)), 'Lagret 23:59');
});

// ── claimLabelAriaLabel ──────────────────────────────────────────────────────

const aria = loadFunctions(['claimLabelAriaLabel', 'claimFieldAriaLabel']);

test('claimLabelAriaLabel: utfylt etikett leses opp med verdien sin', () => {
  assert.strictEqual(aria.claimLabelAriaLabel(1, 'fremgangsmåte'), 'Krav 1 — etikett: fremgangsmåte');
});

test('claimLabelAriaLabel: tom etikett sier at den ikke er satt', () => {
  assert.strictEqual(aria.claimLabelAriaLabel(2, ''), 'Krav 2 — etikett (ikke satt)');
  assert.strictEqual(aria.claimLabelAriaLabel(2, null), 'Krav 2 — etikett (ikke satt)');
  assert.strictEqual(aria.claimLabelAriaLabel(2, undefined), 'Krav 2 — etikett (ikke satt)');
  assert.strictEqual(aria.claimLabelAriaLabel(2, '   '), 'Krav 2 — etikett (ikke satt)');
});

// ── Standardmalen ────────────────────────────────────────────────────────────

const { CHECKLIST_DEFAULT } = loadFunctions([], { vars: ['CHECKLIST_DEFAULT'] });

test('CHECKLIST_DEFAULT: Formalia 2 er første punkt i Forberedelse', () => {
  const first = CHECKLIST_DEFAULT[0];
  assert.strictEqual(first.phase, 'Forberedelse');
  assert.strictEqual(first.items[0].id, 'formalia-2');
  assert.strictEqual(first.items[0].label, 'Formalia 2');
});

test('CHECKLIST_DEFAULT: alle punkt-id-er er unike', () => {
  const ids = CHECKLIST_DEFAULT.flatMap((g) => g.items.map((i) => i.id));
  assert.strictEqual(new Set(ids).size, ids.length);
});

test('CHECKLIST_DEFAULT: punktene som statusen alt registrerer, er ikke med', () => {
  const ids = CHECKLIST_DEFAULT.flatMap((g) => g.items.map((i) => i.id));
  assert.ok(!ids.includes('send-brev') && !ids.includes('utvalg'));
  assert.deepStrictEqual(Array.from(CHECKLIST_DEFAULT, (g) => g.items.length), [9, 17, 7]);
});
