'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extractFunctions');

const { navHasBadge } = loadFunctions(['navHasBadge'], { vars: ['NAV_PAGES_WITHOUT_BADGE'] });

test('work lists and Medlesing carry a count badge', () => {
  ['ny', 'viderebehandling', 'oppdrag', 'fristarkiv', 'medlesing'].forEach((p) =>
    assert.strictEqual(navHasBadge(p), true, p));
});

test('Alle saker has no badge — its list is every case, so a count of closed cases misleads', () => {
  assert.strictEqual(navHasBadge('avsluttet'), false);
});

test('pages that are not case lists have no badge', () => {
  ['hjem', 'statistikk', 'innstillinger'].forEach((p) =>
    assert.strictEqual(navHasBadge(p), false, p));
});

// ── «Nye saker»: egne saker i merket, saker som ikke er fordelt som et tillegg ──
const { navCountParts: _navCountParts } = loadFunctions(['navCountParts', 'isUnassigned', 'canBeUnassigned', 'isApplication']);
const navCountParts = (page, list) => ({ ...(_navCountParts(page, list)) });

const sak = (extra) => Object.assign({ type: 'sak', status: 'ny' }, extra);

test('Nye saker: the badge counts only your own cases, waiting ones are counted separately', () => {
  const list = [sak(), sak(), sak({ unassigned: true }), sak({ unassigned: true }), sak({ unassigned: true })];
  assert.deepStrictEqual(navCountParts('ny', list), { own: 2, waiting: 3 });
});

test('Nye saker: no waiting cases gives waiting 0 (no extra shown)', () => {
  assert.deepStrictEqual(navCountParts('ny', [sak(), sak()]), { own: 2, waiting: 0 });
});

test('Nye saker: only waiting cases gives own 0 and the waiting count', () => {
  assert.deepStrictEqual(navCountParts('ny', [sak({ unassigned: true })]), { own: 0, waiting: 1 });
});

test('empty list gives zero on both', () => {
  assert.deepStrictEqual(navCountParts('ny', []), { own: 0, waiting: 0 });
});

test('other pages never show a waiting count, even with a stale flag left on a case', () => {
  const list = [sak({ status: 'viderebehandling', unassigned: true }), sak({ status: 'viderebehandling' })];
  assert.deepStrictEqual(navCountParts('viderebehandling', list), { own: 2, waiting: 0 });
  assert.deepStrictEqual(navCountParts('oppdrag', [{ type: 'oppdrag', unassigned: true }]), { own: 1, waiting: 0 });
});
